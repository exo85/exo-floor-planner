import { readFileSync } from "node:fs";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, test } from "vitest";
import {
  analyseDxf,
  analysePdf,
  PART_MARGIN,
  type Analysis,
} from "../../../src/core/import/analyse.ts";
import { detectFloor, type Detected } from "../../../src/core/import/detect.ts";
import { turnDrawing } from "../../../src/core/import/drawing.ts";
import { findFurniture, type Part } from "../../../src/core/import/furniture/index.ts";
import {
  machineKind,
  pieceKind,
  roomUse,
  typeFor,
} from "../../../src/core/import/furniture/names.ts";
import { withMargin } from "../../../src/core/import/parts.ts";
import { placeFloors } from "../../../src/core/import/place.ts";
import { openChecks } from "../../../src/core/import/review.ts";
import { suggestRole } from "../../../src/core/import/roles.ts";
import { sheetFloor } from "../../../src/core/import/sheet.ts";
import { furnitureType } from "../../../src/core/furniture.ts";
import { boundsOf } from "../../../src/core/geometry/polygon.ts";
import { distance, rotate } from "../../../src/core/geometry/vec.ts";
import { addRoom, addWall, emptyFloor, emptyPlan, swapPiece } from "../../../src/core/ops.ts";
import { setThickness } from "../../../src/core/arrange.ts";
import type { Floor, Furniture, Point } from "../../../src/core/types.ts";
import { flattenDxf } from "../../../src/import/dxf/flatten.ts";
import { parseDxf } from "../../../src/import/dxf/parse.ts";
import { decodeDxf } from "../../../src/import/dxf/text.ts";
import { readPdfPage } from "../../../src/import/pdf-drawing.ts";
import { BLOCKS, EXPECTED, UNSURE } from "../../../../scripts/samples/furniture.ts";

const read = (name: string): Uint8Array =>
  new Uint8Array(
    readFileSync(new URL(`../../../../tests/fixtures/import/${name}`, import.meta.url)),
  );

function openDxf(name = "furnished.dxf"): Analysis {
  const file = parseDxf(decodeDxf(read(name)));
  return analyseDxf(flattenDxf(file), file.units);
}

async function openPdf(): Promise<Analysis> {
  const pdf = await getDocument({ data: read("furnished.pdf"), verbosity: 0 }).promise;
  return analysePdf(await readPdfPage((await pdf.getPage(1)) as never, OPS as never));
}

const detect = ({ drawing, roles, parts }: Analysis, furniture = true): Detected =>
  detectFloor(drawing, {
    roles,
    metresPerUnit: drawing.metresPerUnit,
    crop: withMargin(parts[0]!.bounds, PART_MARGIN / drawing.metresPerUnit),
    furniture,
  });

/** Type, middle, width, depth and rotation, measured from the corner of the house. */
type Row = (typeof EXPECTED)[number];

function rows(floor: Floor): Row[] {
  const box = boundsOf(floor.walls.flatMap((w) => [w.a, w.b]))!;
  return floor.furniture.map((f) => [f.type, f.x - box.minX, f.y - box.minY, f.w, f.d, f.rotation]);
}

function expectPieces(found: readonly Row[], expected: readonly Row[], precision: number): void {
  const left = [...found];
  for (const row of expected) {
    const [type, x, y, w, d, rotation] = row;
    const i = left.findIndex((f) => f[0] === type && distance([f[1], f[2]], [x, y]) < precision);
    expect(i, `${row.join(" ")}\nfound: ${left.map((f) => f.join(" ")).join("\n")}`).not.toBe(-1);
    const [piece] = left.splice(i, 1);
    expect(Math.abs(piece![3] - w), `width of ${type}`).toBeLessThan(precision);
    expect(Math.abs(piece![4] - d), `depth of ${type}`).toBeLessThan(precision);
    expect(piece![5], `rotation of ${type}`).toBe(rotation);
  }
  expect(left).toEqual([]);
}

describe("a drawing with furniture", () => {
  test("DXF: loose lines and blocks become pieces of the catalogue", () => {
    const { floor, notes } = detect(openDxf());
    expectPieces(rows(floor), EXPECTED, 0.01);
    expect(notes.guesses.map((g) => g.type)).toEqual([UNSURE]);
    // Furniture does not confuse the walls and the names.
    expect(floor.rooms.map((r) => r.name).sort()).toEqual([
      "Bathroom",
      "Bedroom",
      "Hall",
      "Kitchen",
      "Living room",
      "Study",
    ]);
    expect(floor.furniture.find((f) => f.type === "wall_cabinet")!.z).toBe(
      furnitureType("wall_cabinet")!.z,
    );
  });

  test("PDF: without any names, the lines tell what they are", async () => {
    const { floor, notes } = detect(await openPdf());
    const blocks = new Set(BLOCKS.map((b) => b.at.join()));
    expectPieces(
      rows(floor),
      EXPECTED.filter(([, x, y]) => !blocks.has([x, y].join())),
      0.02,
    );
    expect(notes.guesses.map((g) => g.type)).toEqual([UNSURE]);
  });

  test("a page that lies on its side", () => {
    const { drawing, roles, parts } = openDxf();
    const straight = detect({ drawing, roles, parts } as Analysis).floor;
    const turned = turnDrawing(drawing, 1);
    const { floor } = detectFloor(turned, {
      roles,
      metresPerUnit: turned.metresPerUnit,
      furniture: true,
    });
    expect(floor.furniture.map((f) => f.type).sort()).toEqual(
      straight.furniture.map((f) => f.type).sort(),
    );
    for (const type of ["toilet", "double_bed", "sofa", "stairs", "hob_counter"]) {
      const [a, b] = [straight, floor].map((s) => s.furniture.find((f) => f.type === type)!);
      expect((b!.rotation - a!.rotation + 360) % 360, type).toBe(90);
      expect(b!.w).toBeCloseTo(a!.w, 2);
    }
  });

  test("it is only looked for when somebody wants it", () => {
    expect(detect(openDxf(), false).floor.furniture).toEqual([]);
  });

  test("the pieces come along: to the sheet, to the plan, and into the check", () => {
    const found = detect(openDxf());
    const sheet = sheetFloor("sheet", [found], 0.001);
    expect(sheet.furniture).toHaveLength(EXPECTED.length);
    const { plan, ids } = placeFloors(emptyPlan("Home", "Ground floor"), [
      { floor: found.floor, name: "Ground floor", target: "floor1" },
    ]);
    const placed = plan.floors.find((f) => f.id === ids[0])!;
    expectPieces(rows(placed), EXPECTED, 0.01);

    const checks = openChecks(placed, found.notes, new Set());
    expect(checks.filter((c) => c.kind === "furniture")).toMatchObject([{ type: UNSURE }]);
    // Another piece at the same place is an answer.
    const { id } = placed.furniture.find((f) => f.type === UNSURE)!;
    const swapped = swapPiece(placed, id, "low_bookshelf");
    expect(openChecks(swapped, found.notes, new Set()).some((c) => c.kind === "furniture")).toBe(
      false,
    );
  });
});

describe("names", () => {
  test.each([
    ["BED_160x200", "bed"],
    ["Doppelbett", "bed"],
    ["Waschmaschine", "washing_machine"],
    ["Waschbecken 60", "washbasin"],
    ["Kühlschrank", "fridge"],
    ["Kleiderschrank", "wardrobe"],
    ["Nachttisch", "nightstand"],
    ["Küchentisch", "table"],
    ["WC wall-hung", "toilet"],
    ["Bathtub", "bathtub"],
    ["Pralka", "washing_machine"],
    ["Łóżko 140", "bed"],
    ["Umywalka", "washbasin"],
    ["Canapé", "sofa"],
    ["Dishwasher", "dishwasher"],
    ["DoubleBed", "bed"],
    ["Treppe", "stairs"],
    ["Living room", null],
    ["Bathroom", null],
    ["Badezimmer", null],
    ["Window 90", null],
    ["A-ANNO-DIMS", null],
  ])("%s", (name, kind) => {
    expect(pieceKind(name)).toBe(kind);
  });

  test("letters only count in the box of a machine", () => {
    expect(machineKind("DW")).toBe("dishwasher");
    expect(machineKind("W/M")).toBe("washing_machine");
    expect(pieceKind("DW")).toBe("dishwasher");
    expect(pieceKind("D")).toBeNull();
  });

  test("the size decides which piece it is", () => {
    expect(typeFor("bed", 0.9, 2)).toBe("single_bed");
    expect(typeFor("bed", 2, 1.6)).toBe("double_bed");
    expect(typeFor("sofa", 1.5, 0.9)).toBe("two_seater");
    expect(typeFor("sofa", 2.2, 0.9)).toBe("sofa");
    // A block with this name, but as large as a room.
    expect(typeFor("toilet", 2, 1.5)).toBeNull();
  });

  test("what is done in a room", () => {
    expect(roomUse("Schlafzimmer")).toBe("bedroom");
    expect(roomUse("Küche / Essen")).toBe("kitchen");
    expect(roomUse("WC")).toBe("bath");
    expect(roomUse("Hall")).toBeNull();
  });

  test("layers with furniture are found by their name", () => {
    expect(suggestRole("A-FURN")).toBe("furniture");
    expect(suggestRole("Sanitär")).toBe("furniture");
    expect(suggestRole("Möbel")).toBe("furniture");
    expect(suggestRole("Treppen")).toBe("furniture");
    expect(suggestRole("Wände")).toBe("walls");
  });

  test("every piece that can come out is in the catalogue", () => {
    const kinds = ["bed", "sofa", "table", "stove", "fridge", "washbasin", "cabinet"] as const;
    for (const kind of kinds) {
      for (let a = 0.2; a < 3; a += 0.1) {
        for (let b = a; b < 3; b += 0.1) {
          const type = typeFor(kind, a, b);
          if (type) expect(furnitureType(type), type).toBeDefined();
        }
      }
    }
  });
});

// ----------------------------------------------------------------------------------------
// Single rules. The room is 6 × 5 m between the middles of its walls, which are 20 cm thick.

function room(name = "", w = 6, d = 5): Floor {
  const { floor } = addRoom(
    emptyFloor("floor1", "Test"),
    [
      [0, 0],
      [w, 0],
      [w, d],
      [0, d],
    ],
    { name },
  );
  return setThickness(setThickness(floor, "outer", 0.2), "inner", 0.2);
}

const line = (...points: Point[]): Part => ({ points, closed: false, layer: 1, vague: false });
const outline = (...points: Point[]): Part => ({ ...line(...points), closed: true });
const box = (x0: number, y0: number, x1: number, y1: number): Part =>
  outline([x0, y0], [x1, y0], [x1, y1], [x0, y1]);
const ring = (x: number, y: number, r: number): Part =>
  outline(
    ...Array.from({ length: 24 }, (_, i): Point => {
      const angle = (i / 24) * Math.PI * 2;
      return [x + Math.cos(angle) * r, y + Math.sin(angle) * r];
    }),
  );
const hob = (x: number, y: number): Part[] => [
  box(x - 0.29, y - 0.25, x + 0.29, y + 0.25),
  ...[-0.14, 0.14].flatMap((i) => [-0.12, 0.12].map((j) => ring(x + i, y + j, 0.09))),
];
const sink = (x: number, y: number): Part[] => [
  box(x - 0.4, y - 0.22, x + 0.4, y + 0.22),
  box(x - 0.35, y - 0.17, x + 0.05, y + 0.17),
];
const block = (name: string, angle: number, ...parts: Part[]) => ({ name, angle, parts });

interface Scene {
  floor?: Floor;
  parts?: readonly Part[];
  symbols?: Parameters<typeof findFurniture>[0]["symbols"];
  texts?: readonly (readonly [string, number, number])[];
}
const look = ({ floor = room(), parts = [], symbols = [], texts = [] }: Scene) =>
  findFurniture({
    floor,
    parts,
    symbols,
    texts: texts.map(([text, x, y]) => ({ text, at: [x, y] as Point, height: 0.1 })),
  });
const short = (f: Furniture): string =>
  `${f.type} ${f.w.toFixed(2)}×${f.d.toFixed(2)} at ${f.x.toFixed(2)},${f.y.toFixed(2)} turned ${f.rotation}`;
const pieces = (scene: Scene): string[] => look(scene).furniture.map(short).sort();
const types = (scene: Scene): string[] =>
  look(scene)
    .furniture.map((f) => f.type)
    .sort();

describe("kitchens", () => {
  const CORNER = [
    "hob_counter 0.68×0.60 at 2.50,0.40 turned 0",
    "kitchen_counter 0.96×0.60 at 3.32,0.40 turned 0",
    "kitchen_counter 2.06×0.60 at 1.13,0.40 turned 0",
    "kitchen_counter 2.30×0.60 at 0.40,1.85 turned 270",
  ];

  test("an L is a row of cupboards on each wall", () => {
    const shape = outline([0.1, 0.1], [3.8, 0.1], [3.8, 0.7], [0.7, 0.7], [0.7, 3], [0.1, 3]);
    expect(pieces({ parts: [shape, ...hob(2.5, 0.4)] })).toEqual(CORNER);
  });

  test("only the front edge is drawn, and the walls are the other sides", () => {
    const front = line([3.8, 0.1], [3.8, 0.7], [0.7, 0.7], [0.7, 3], [0.1, 3]);
    expect(pieces({ parts: [front, ...hob(2.5, 0.4)] })).toEqual(CORNER);
    // The lines end a little before the wall, and are not one piece.
    const loose = [
      line([3.8, 0.12], [3.8, 0.7]),
      line([3.8, 0.7], [0.7, 0.7]),
      line([0.7, 0.7], [0.7, 3]),
      line([0.7, 3], [0.13, 3]),
    ];
    expect(pieces({ parts: [...loose, ...hob(2.5, 0.4)] })).toEqual(CORNER);
  });

  test("blocks for sink and hob go into the counter that is drawn around them", () => {
    expect(
      pieces({
        parts: [box(0.1, 0.1, 3.1, 0.7)],
        symbols: [
          block("Spüle", 0, box(0.5, 0.18, 1.3, 0.62)),
          block("Cooktop 60", 0, box(2.1, 0.15, 2.7, 0.65)),
        ],
      }),
    ).toEqual([
      "hob_counter 0.70×0.60 at 2.40,0.40 turned 0",
      "kitchen_counter 0.30×0.60 at 0.25,0.40 turned 0",
      "kitchen_counter 0.35×0.60 at 2.92,0.40 turned 0",
      "kitchen_counter 0.65×0.60 at 1.73,0.40 turned 0",
      "kitchen_sink 1.00×0.60 at 0.90,0.40 turned 0",
    ]);
  });

  test("machines below the counter and next to it", () => {
    const found = types({
      parts: [
        box(0.1, 0.1, 3.1, 0.7),
        ...sink(1, 0.4),
        box(1.6, 0.1, 2.2, 0.7),
        box(3.1, 0.1, 3.7, 0.7),
      ],
      texts: [
        ["DW", 1.9, 0.4],
        ["Fridge", 3.4, 0.4],
      ],
    });
    expect(found).toEqual([
      "dishwasher",
      "fridge",
      "kitchen_counter",
      "kitchen_counter",
      "kitchen_sink",
    ]);
  });

  test("a hob without a counter is a stove", () => {
    expect(types({ parts: hob(3, 0.4) })).toEqual(["stove"]);
  });

  test("a boiler in its own small space", () => {
    let floor = addWall(room("Utility"), [0, 0.9], [0.9, 0.9], 0.1);
    floor = addWall(floor, [0.9, 0], [0.9, 0.9], 0.1);
    expect(pieces({ floor, texts: [["Boiler", 0.45, 0.45]] })).toEqual([
      "boiler 0.60×0.60 at 0.47,0.47 turned 0",
    ]);
    // The name of a room says nothing about a machine.
    expect(types({ floor, texts: [["WC", 0.45, 0.45]] })).toEqual([]);
    expect(types({ floor, texts: [["Boiler", 3, 3]] })).toEqual([]);
  });
});

describe("bathrooms", () => {
  test("a toilet looks away from its cistern, also when it is turned", () => {
    const turned = (part: Part): Part => ({
      ...part,
      points: part.points.map((p) => rotate(p, 30, [3, 2.5])),
    });
    const oval = (x: number, y: number): Part => ({
      ...ring(0, 0, 1),
      points: ring(0, 0, 1).points.map(([i, j]) => [x + i * 0.18, y + j * 0.25]),
    });
    const parts = [box(2.8, 2, 3.2, 2.18), oval(3, 2.43)];
    expect(look({ parts }).furniture).toMatchObject([{ type: "toilet", rotation: 0, w: 0.4 }]);
    expect(look({ parts: parts.map(turned) }).furniture).toMatchObject([
      { type: "toilet", rotation: 30, w: 0.4, d: 0.68 },
    ]);
  });

  test("a shower in a corner: two sides are walls, and a drain", () => {
    const tray = line([1, 0.1], [1, 0.7], [0.7, 1], [0.1, 1]);
    expect(pieces({ floor: room("Bath"), parts: [tray, ring(0.5, 0.5, 0.05)] })).toEqual([
      "shower 0.90×0.90 at 0.55,0.55 turned 0",
    ]);
  });

  test("a basin in a cabinet is one piece", () => {
    expect(
      pieces({
        parts: [box(2, 0.1, 3.2, 0.6)],
        symbols: [block("Washbasin", 0, box(2.3, 0.15, 2.9, 0.55))],
      }),
    ).toEqual(["washbasin 1.20×0.50 at 2.60,0.35 turned 0"]);
  });
});

describe("other rooms", () => {
  test("a bed with pillows and two nightstands", () => {
    expect(
      pieces({
        parts: [
          box(2, 0.1, 3.6, 2.1),
          box(2.1, 0.15, 2.75, 0.55),
          box(2.85, 0.15, 3.5, 0.55),
          box(1.5, 0.1, 1.95, 0.5),
          box(3.65, 0.1, 4.1, 0.5),
        ],
      }),
    ).toEqual([
      "double_bed 1.60×2.00 at 2.80,1.10 turned 0",
      "nightstand 0.45×0.40 at 1.73,0.30 turned 0",
      "nightstand 0.45×0.40 at 3.88,0.30 turned 0",
    ]);
  });

  test("in a bedroom, a box of this size is a bed. Elsewhere it is a guess", () => {
    const parts = [box(2, 0.1, 3.4, 2.1)];
    expect(look({ floor: room("Bedroom"), parts })).toMatchObject({
      furniture: [{ type: "double_bed" }],
      unsure: [],
    });
    expect(look({ floor: room("Hall"), parts })).toMatchObject({
      furniture: [{ type: "double_bed" }],
      unsure: ["f1"],
    });
  });

  test("a sofa has its back where the cushions are not, and a corner sofa its corner", () => {
    const sofa = [box(2, 2, 4.2, 2.9), box(2.1, 2.25, 3.1, 2.9), box(3.1, 2.25, 4.1, 2.9)];
    expect(pieces({ parts: sofa })).toEqual(["sofa 2.20×0.90 at 3.10,2.45 turned 0"]);
    const corner = outline([1, 1], [3.6, 1], [3.6, 2.8], [2.7, 2.8], [2.7, 1.9], [1, 1.9]);
    expect(pieces({ parts: [corner] })).toEqual(["corner_sofa 2.60×1.80 at 2.30,1.90 turned 0"]);
    const other = outline([1, 1], [3.6, 1], [3.6, 1.9], [1.9, 1.9], [1.9, 2.8], [1, 2.8]);
    expect(pieces({ parts: [other] })).toEqual([
      "corner_sofa_left 2.60×1.80 at 2.30,1.90 turned 0",
    ]);
  });

  test("chairs from blocks look at their table", () => {
    const chair = (x: number, y: number) =>
      block("Chair", 0, box(x - 0.22, y - 0.24, x + 0.22, y + 0.24));
    const found = look({
      symbols: [
        block("TABLE 160", 0, box(2, 2, 3.6, 2.9)),
        chair(2.4, 1.8),
        chair(2.4, 3.1),
        chair(1.8, 2.45),
        chair(5, 4),
      ],
    }).furniture;
    const at = (x: number, y: number): Furniture =>
      found.find((f) => distance([f.x, f.y], [x, y]) < 0.01)!;
    expect(at(2.4, 1.8).rotation).toBe(0);
    expect(at(2.4, 3.1).rotation).toBe(180);
    expect(at(1.8, 2.45).rotation).toBe(270);
    expect(at(5, 4).rotation).toBe(0);
  });

  test("a table with its chairs in one block", () => {
    const set = block(
      "Table_4_Chairs",
      0,
      box(2, 2, 3.4, 2.8),
      ...[2.4, 3].flatMap((x) => [
        box(x - 0.2, 1.6, x + 0.2, 1.95),
        box(x - 0.2, 2.85, x + 0.2, 3.2),
      ]),
    );
    expect(types({ symbols: [set] })).toEqual(["dining_set_4"]);
  });

  test("one chair at a table on the wall is a desk", () => {
    expect(types({ parts: [box(2, 0.1, 3.4, 0.8), box(2.5, 0.9, 3, 1.4)] })).toEqual([
      "desk",
      "office_chair",
    ]);
  });
});

describe("stairs", () => {
  const steps = (n: number, x: number, y0: number, y1: number, tread = 0.26): Part[] =>
    Array.from({ length: n }, (_, i) => line([x + i * tread, y0], [x + i * tread, y1]));

  test("straight ones go up where the arrow points", () => {
    const parts = [...steps(10, 2, 1, 1.9), line([2.15, 1.35], [2, 1.45], [2.15, 1.55])];
    expect(look({ parts }).furniture).toMatchObject([{ type: "stairs", w: 0.9, rotation: 270 }]);
  });

  test("two flights with a landing turn around there", () => {
    const parts = [...steps(7, 2, 1, 1.9), ...steps(7, 2, 2, 2.9), box(3.56, 1, 4.5, 2.9)];
    expect(look({ parts }).furniture).toMatchObject([
      { type: "stairs_u", w: 1.9, d: 2.5, rotation: 90 },
    ]);
  });

  test("tiles are not stairs", () => {
    const tiles = [
      ...steps(9, 1, 1, 2.6, 0.3),
      ...Array.from({ length: 6 }, (_, i) => line([1, 1 + i * 0.3], [3.4, 1 + i * 0.3])),
    ];
    expect(types({ parts: tiles.map((p) => ({ ...p, vague: true })) })).not.toContain("stairs");
  });
});

describe("what is left out", () => {
  test.each(["flat-mm", "flat-blocks", "german", "single-lines", "open-plan", "two-floors"])(
    "nothing is made up in a drawing without furniture: %s",
    (name) => {
      const analysis = openDxf(`${name}.dxf`);
      // Not even when somebody says that all lines may be anything.
      const roles = analysis.roles.map((r) => (r === "ignore" ? "other" : r));
      expect(detect(analysis).floor.furniture).toEqual([]);
      expect(detect({ ...analysis, roles }).floor.furniture).toEqual([]);
    },
  );

  test("a legend next to the house", () => {
    expect(
      types({
        symbols: [block("Sofa", 0, box(8, 1, 10, 1.9)), block("WC", 0, box(8, 3, 8.4, 3.7))],
      }),
    ).toEqual([]);
    // But trees and cars belong there.
    expect(types({ symbols: [block("Tree 3", 0, ring(8, 2, 1.2))] })).toEqual(["tree"]);
  });

  test("lines that may be anything are not guessed at", () => {
    const vague = (p: Part): Part => ({ ...p, vague: true });
    const parts = [box(2, 0.1, 3.4, 0.7), box(1, 2, 2.2, 3)];
    expect(types({ parts: parts.map(vague) })).toEqual([]);
    // With a hob among them, they are furniture.
    expect(types({ parts: [...parts, ...hob(4, 0.4)].map(vague) })).toEqual([
      "dining_table",
      "kitchen_counter",
      "stove",
    ]);
  });
});

test("another piece at the same place keeps a size that fits", () => {
  const { furniture } = look({ parts: [box(2, 0.1, 3.4, 0.5)] });
  const floor = { ...room(), furniture };
  const [old] = furniture;
  const shelf = swapPiece(floor, old!.id, "bookshelf").furniture[0]!;
  expect(shelf).toMatchObject({ type: "bookshelf", x: old!.x, w: 1.4, d: 0.4, h: 2, z: 0 });
  const chair = swapPiece(floor, old!.id, "chair").furniture[0]!;
  expect(chair).toMatchObject({ type: "chair", w: 0.45, d: 0.5, rotation: old!.rotation });
});
