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
import { withMargin } from "../../../src/core/import/parts.ts";
import { openChecks } from "../../../src/core/import/review.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { boundsOf } from "../../../src/core/geometry/polygon.ts";
import { add, distance, rotate, sub } from "../../../src/core/geometry/vec.ts";
import type { Floor, Point } from "../../../src/core/types.ts";
import { flattenDxf } from "../../../src/import/dxf/flatten.ts";
import { parseDxf } from "../../../src/import/dxf/parse.ts";
import { decodeDxf } from "../../../src/import/dxf/text.ts";
import { ImportError } from "../../../src/import/files.ts";
import { readPdfPage } from "../../../src/import/pdf-drawing.ts";
import { sampleHome } from "../../../../scripts/samples/home.ts";

const read = (name: string): Uint8Array =>
  new Uint8Array(
    readFileSync(new URL(`../../../../tests/fixtures/import/${name}`, import.meta.url)),
  );

function openDxf(name: string): Analysis {
  const file = parseDxf(decodeDxf(read(name)));
  return analyseDxf(flattenDxf(file), file.units);
}

async function openPdf(name: string, page = 1): Promise<Analysis & { images: number }> {
  const pdf = await getDocument({ data: read(name), verbosity: 0 }).promise;
  const raw = await readPdfPage((await pdf.getPage(page)) as never, OPS as never);
  return { ...analysePdf(raw), images: raw.images };
}

const detectPart = ({ drawing, roles, parts }: Analysis, i = 0): Detected =>
  detectFloor(drawing, {
    roles,
    metresPerUnit: drawing.metresPerUnit,
    crop: withMargin(parts[i]!.bounds, PART_MARGIN / drawing.metresPerUnit),
  });

const truth = sampleHome();

/** The found floor, moved so that its outer corner is where it is in the truth. */
function movedToTruth(floor: Floor): (p: Point) => Point {
  const corner = (f: Floor): Point => {
    const box = boundsOf(f.walls.flatMap((w) => [w.a, w.b]))!;
    return [box.minX, box.minY];
  };
  const by = sub(corner(truth), corner(floor));
  return (p) => add(p, by);
}

/** Compares rooms, wall lengths, and the place, size and direction of every opening. */
function expectSameHome(
  floor: Floor,
  { precision, names = (name) => name }: { precision: number; names?: (name: string) => string },
): void {
  const move = movedToTruth(floor);
  const found = floorGeometry(floor);
  const real = floorGeometry(truth);

  expect(found.rooms.map((r) => r.room.name).sort()).toEqual(
    real.rooms.map((r) => names(r.room.name)).sort(),
  );
  for (const r of real.rooms) {
    const same = found.rooms.find((f) => f.room.name === names(r.room.name))!;
    const size = (b: typeof r.bounds): Point => [b.maxX - b.minX, b.maxY - b.minY];
    expect(distance(size(same.bounds), size(r.bounds))).toBeLessThan(precision * 2);
  }

  // Every wall is there, with both ends in the right place.
  expect(floor.walls).toHaveLength(truth.walls.length);
  for (const w of truth.walls) {
    const error = Math.min(
      ...floor.walls.map((f) => {
        const [a, b] = [move(f.a), move(f.b)];
        return Math.min(
          Math.max(distance(a, w.a), distance(b, w.b)),
          Math.max(distance(a, w.b), distance(b, w.a)),
        );
      }),
    );
    expect(error).toBeLessThan(precision);
  }

  expect(floor.openings).toHaveLength(truth.openings.length);
  for (const o of real.openings) {
    const same = found.openings.find((f) => distance(move(f.center), o.center) < precision);
    expect(same, `${o.opening.type} at ${o.center.join()}`).toBeDefined();
    expect(same!.opening.type).toBe(o.opening.type);
    expect(Math.abs(same!.opening.width - o.opening.width)).toBeLessThan(precision);
    if (o.opening.type !== "door") continue;
    // The hinge is on the right side, and the door opens to the right side.
    expect(distance(move(same!.hinge), o.hinge)).toBeLessThan(precision * 1.5);
    expect(distance(same!.swing, o.swing)).toBeLessThan(0.01);
  }
}

describe("DXF", () => {
  test.each([
    ["flat-mm", 0.001, "file"],
    ["flat-cm", 0.01, "file"],
    ["flat-m", 1, "file"],
    ["flat-inch", 0.0254, "file"],
    ["flat-no-units", 0.01, "guess"],
    ["flat-blocks", 0.001, "file"],
    ["two-floors", 0.001, "file"],
  ] as const)("%s: every room, wall, door and window within 1 cm", (name, unit, source) => {
    const file = openDxf(`${name}.dxf`);
    expect(file.drawing.metresPerUnit).toBe(unit);
    expect(file.drawing.scaleSource).toBe(source);
    const { floor, notes } = detectPart(file);
    expectSameHome(floor, { precision: 0.01 });
    expect(notes).toMatchObject({ gaps: [], unsure: [] });
  });

  test("walls as single lines", () => {
    const { floor, mode } = detectPart(openDxf("single-lines.dxf"));
    expect(mode).toBe("single");
    // The thickness is not in the file, so the rooms are a little larger.
    expectSameHome({ ...floor }, { precision: 0.1 });
    expect(new Set(floor.walls.map((w) => w.thickness))).toEqual(new Set([0.12]));
  });

  test("places that nobody can be sure about are listed", () => {
    const { floor, notes } = detectPart(openDxf("open-plan.dxf"));
    expect(notes.gaps).toHaveLength(1);
    expect(notes.gaps[0]!.thickness).toBeCloseTo(0.1);
    expect(notes.unsure).toHaveLength(1);
    expect(floor.openings).toMatchObject([{ type: "window", width: 1.5 }]);
    expect(notes.skipped).toEqual({ small: 1, pillars: 1 });
    const checks = openChecks(floor, notes, new Set());
    expect(checks.map((c) => c.kind).sort()).toEqual(["gap", "names", "unnamed", "window"]);
  });

  test("German names in the old Windows encoding", () => {
    const file = openDxf("german.dxf");
    const names: Record<string, string> = {
      "Living room": "Wohnraum",
      Kitchen: "Küche",
      Hall: "Flur",
      Bedroom: "Gästezimmer",
      Bathroom: "Bad",
      Study: "Büro",
    };
    expectSameHome(detectPart(file).floor, { precision: 0.01, names: (n) => names[n]! });
    // Furniture is off at first.
    expect(file.drawing.layers.find((l) => l.name === "Möbel")?.role ?? "ignore").toBe("furniture");
  });

  test("two floors on one sheet, far away from zero, with a frame around them", () => {
    const file = openDxf("two-floors.dxf");
    expect(file.parts).toHaveLength(2);
    expect(file.parts.every((p) => p.likely)).toBe(true);
    const upper = detectPart(file, 1).floor;
    expect(upper.rooms.map((r) => r.name).sort()).toEqual(["Hall", "Kitchen", "Living room"]);
    // Numbers near zero stay exact.
    for (const w of upper.walls) expect(Math.max(...w.a, ...w.b)).toBeLessThan(20);
  });

  test("names of areas in Home Assistant are matched", () => {
    const { drawing, roles } = openDxf("flat-mm.dxf");
    const { floor } = detectFloor(drawing, {
      roles,
      metresPerUnit: drawing.metresPerUnit,
      areas: [
        { area_id: "kitchen", name: "Kitchen" },
        { area_id: "living_room", name: "Living Room" },
        { area_id: "garage", name: "Garage" },
      ],
    });
    const linked = Object.fromEntries(floor.rooms.map((r) => [r.name, r.area_id]));
    expect(linked).toMatchObject({
      Kitchen: "kitchen",
      "Living room": "living_room",
      Hall: null,
    });
  });

  test("a drawing that is turned by a few degrees becomes straight", () => {
    const { drawing, roles } = openDxf("flat-mm.dxf");
    const turn = (p: Point): Point => rotate(p, 7.5);
    const turned = {
      ...drawing,
      shapes: drawing.shapes.map((s) => ({
        ...s,
        points: s.points.map(turn),
        arc: s.arc && { ...s.arc, center: turn(s.arc.center) },
      })),
      texts: drawing.texts.map((t) => ({ ...t, at: turn(t.at) })),
      bounds: { minX: -5000, minY: -5000, maxX: 15000, maxY: 15000 },
    };
    const result = detectFloor(turned, { roles, metresPerUnit: 0.001 });
    expect(result.turned).toBeCloseTo(7.5, 2);
    expectSameHome(result.floor, { precision: 0.01 });
  });

  test("damaged and unusual files get a message", () => {
    const key = (name: string): string => {
      try {
        const file = openDxf(name);
        return `${file.parts.length} parts`;
      } catch (error) {
        return error instanceof ImportError ? error.key : String(error);
      }
    };
    expect(key("binary.dxf")).toBe("error_binary_dxf");
    expect(key("empty.dxf")).toBe("error_empty");
    expect(key("damaged.dxf")).toBe("error_damaged");
    // A block that contains itself does not hang.
    expect(key("endless-blocks.dxf")).toMatch(/parts|error_empty/);
  });
});

describe("PDF", () => {
  test("finds the walls by their line style, and the scale in the text", async () => {
    const file = await openPdf("flat.pdf");
    expect(file.drawing).toMatchObject({ scaleSource: "text", scaleText: "1:50" });
    expect(file.parts).toMatchObject([{ likely: true, title: "Ground floor" }]);
    expectSameHome(detectPart(file).floor, { precision: 0.02 });
  });

  test("takes the right page of several", async () => {
    const cover = await openPdf("three-pages.pdf", 1);
    expect(cover.parts).toEqual([]);
    const file = await openPdf("three-pages.pdf", 3);
    expect(file.parts[0]!.title).toBe("First floor");
    expectSameHome(detectPart(file).floor, { precision: 0.02 });
  });

  test("a page on its side can be turned", async () => {
    const file = await openPdf("rotated.pdf");
    const flat = detectPart(file).floor;
    expect(flat.rooms).toHaveLength(6);
    const drawing = turnDrawing(file.drawing, 3);
    const { floor } = detectFloor(drawing, {
      roles: file.roles,
      metresPerUnit: drawing.metresPerUnit,
    });
    expectSameHome(floor, { precision: 0.02 });
  });

  test("without a scale, the doors tell how large the home is", async () => {
    const file = await openPdf("no-scale.pdf");
    expect(file.drawing.scaleSource).toBe("guess");
    expectSameHome(detectPart(file).floor, { precision: 0.02 });
  });

  test("a scan has a picture, but no lines", async () => {
    const file = await openPdf("scan.pdf");
    expect(file.images).toBe(1);
    expect(file.parts).toEqual([]);
  });
});
