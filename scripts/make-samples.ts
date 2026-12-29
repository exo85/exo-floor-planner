/**
 * Writes the files for the import tests. Everything is made here, from an invented flat, so
 * there is no licence and no real home in them.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import type { Point } from "../frontend/src/core/types.ts";
import { drawFloor, type FloorDrawing } from "./samples/drawing.ts";
import {
  DxfWriter,
  arc,
  bulge,
  hatch,
  insert,
  label,
  line,
  mtext,
  polyline,
} from "./samples/dxf.ts";
import { BLOCKS, LOOSE, LOOSE_TEXTS, STAIRS } from "./samples/furniture.ts";
import { sampleHome } from "./samples/home.ts";
import { writePdf } from "./samples/pdf.ts";

const out = new URL("../tests/fixtures/import/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const save = (name: string, data: string | Uint8Array): void => writeFileSync(out + name, data);

const home = drawFloor(sampleHome());
type Place = (p: Point) => Point;
/** Metres in the flat to units of the file. In DXF, `y` points up. */
const place =
  (perMetre: number, dx = 0, dy = 0): Place =>
  ([x, y]) => [dx + x * perMetre, dy - y * perMetre];
const degrees = (a: Point, b: Point): number =>
  (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;

interface Names {
  walls: string;
  doors: string;
  windows: string;
  text: string;
}
const ENGLISH: Names = { walls: "A-WALL", doors: "A-DOOR", windows: "A-GLAZ", text: "A-ANNO" };

/** Doors as a line and an arc, windows as lines, names as text. */
function details(d: FloorDrawing, at: Place, size: number, l: Names): ReturnType<typeof line>[] {
  return [
    ...d.doors.flatMap(({ hinge, closed, open }) => {
      const [h, c, o] = [at(hinge), at(closed), at(open)];
      let from = degrees(h, c);
      let to = degrees(h, o);
      if ((to - from + 360) % 360 > 180) [from, to] = [to, from];
      const r = Math.hypot(c[0] - h[0], c[1] - h[1]);
      return [line(l.doors, h, o), arc(l.doors, h, r, from, to)];
    }),
    ...d.passages.map((box) => polyline(l.doors, box.map(at))),
    ...d.windows.flatMap(({ box, lines }) => [
      polyline(l.windows, box.map(at)),
      ...lines.map(([a, b]) => line(l.windows, at(a), at(b))),
    ]),
    ...d.names.map((n) => label(l.text, at(n.at), 0.2 * size, n.text)),
  ];
}

// The same flat in different units.
for (const [name, unit, perMetre] of [
  ["mm", 4, 1000],
  ["cm", 5, 100],
  ["m", 6, 1],
  ["inch", 1, 1 / 0.0254],
  ["no-units", undefined, 100],
] as const) {
  const at = place(perMetre);
  const file = new DxfWriter(unit === undefined ? {} : { units: unit });
  file.add(...home.faces.map(([a, b]) => line(ENGLISH.walls, at(a), at(b))));
  file.add(...details(home, at, perMetre, ENGLISH));
  // Dimensions have to be left out.
  file.add(
    line("A-ANNO-DIMS", at([0, -1]), at([9, -1])),
    label("A-ANNO-DIMS", at([4.5, -1.2]), 0.15 * perMetre, "900"),
  );
  save(`flat-${name}.dxf`, file.toString());
}

// Everything in blocks. The walls are two blocks deep, and turned and moved on the way. Door
// blocks are one size, mirrored and turned as needed, as CAD programs do it.
{
  const at = place(1000);
  const file = new DxfWriter({ units: 4 });
  const turned: Place = ([x, y]) => [y, -x]; // Turned back by the insert below.
  file.block(
    "WALL-PARTS",
    home.faces.map(([a, b]) => line("0", turned(at(a)), turned(at(b)))),
  );
  file.block("GROUND", [insert("0", "WALL-PARTS", [250, 100], { rotation: 90 })]);
  file.block("Door 100", [
    line("0", [0, 0], [0, 100]),
    bulge("0", [100, 0], [0, 100], Math.tan(Math.PI / 8)),
  ]);
  file.block("Window", [
    polyline("0", [
      [0, -150],
      [1000, -150],
      [1000, 150],
      [0, 150],
    ]),
    line("0", [0, 0], [1000, 0]),
  ]);
  file.add(insert("WALLS", "GROUND", [-250, -100]));
  for (const { hinge, closed, open } of home.doors) {
    const [h, c, o] = [at(hinge), at(closed), at(open)];
    const width = Math.hypot(c[0] - h[0], c[1] - h[1]);
    const rotation = degrees(h, c);
    const left = (c[0] - h[0]) * (o[1] - h[1]) - (c[1] - h[1]) * (o[0] - h[0]) > 0;
    const s = width / 100;
    file.add(insert("DOORS", "Door 100", h, { rotation, sx: s, sy: left ? s : -s }));
  }
  for (const { lines } of home.windows) {
    const [a, b] = [at(lines[0]![0]), at(lines[0]![1])];
    const [c, d] = [at(lines[1]![0]), at(lines[1]![1])];
    const from: Point = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    const to: Point = [(b[0] + d[0]) / 2, (b[1] + d[1]) / 2];
    const width = Math.hypot(to[0] - from[0], to[1] - from[1]);
    file.add(insert("WINDOWS", "Window", from, { rotation: degrees(from, to), sx: width / 1000 }));
  }
  for (const box of home.passages) file.add(polyline("DOORS", box.map(at)));
  for (const n of home.names) file.add(label("TEXT", at(n.at), 200, n.text));
  save("flat-blocks.dxf", file.toString());
}

// Walls as closed, hatched areas. Two floors next to each other, with a frame around them,
// far away from zero.
{
  const upper = drawFloor(sampleHome({ rooms: ["Living room", "Kitchen", "Hall"] }));
  const file = new DxfWriter({ units: 4 });
  const layers = { walls: "Mury", doors: "Drzwi", windows: "Okna", text: "Opisy pomieszczeń" };
  [home, upper].forEach((d, i) => {
    const at = place(1000, 5_400_000 + i * 14_000, 2_100_000);
    for (const body of d.bodies) {
      file.add(polyline(layers.walls, body.map(at)), hatch(layers.walls, body.map(at)));
    }
    file.add(...details(d, at, 1000, layers));
  });
  const at = place(1000, 5_400_000, 2_100_000);
  file.add(
    polyline(
      "Ramka",
      (
        [
          [-3, -3],
          [27, -3],
          [27, 12],
          [-3, 12],
        ] as Point[]
      ).map(at),
    ),
  );
  save("two-floors.dxf", file.toString());
}

// Walls as single lines.
{
  const at = place(100);
  const file = new DxfWriter({ units: 5 });
  file.add(...home.middles.map(([a, b]) => line("Walls", at(a), at(b))));
  file.add(
    ...details(home, at, 100, {
      walls: "Walls",
      doors: "Doors",
      windows: "Windows",
      text: "Rooms",
    }),
  );
  save("single-lines.dxf", file.toString());
}

// Places that a person has to look at: an open kitchen with two names, a gap without a door,
// a window that is only one line, a room without a name, a shaft and a pillar.
{
  const at = place(1000);
  const file = new DxfWriter({ units: 4 });
  const wall = (x0: number, y0: number, x1: number, y1: number): void => {
    const corners: Point[] = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
    file.add(polyline("WALLS", corners.map(at)));
  };
  // Outer walls, 30 cm. On top, there is a hole for the window.
  wall(0, 0, 2, 0.3);
  wall(3.5, 0, 10, 0.3);
  wall(0, 0.3, 0.3, 7.7);
  wall(9.7, 0.3, 10, 7.7);
  wall(0, 7.7, 10, 8);
  file.add(line("WALLS", at([2, 0.15]), at([3.5, 0.15])));
  // Between kitchen and living room, only a short piece of wall.
  wall(4, 0.3, 4.1, 2.3);
  // The bedroom wall, with a gap of 90 cm that nothing explains.
  wall(0.3, 4.5, 3, 4.6);
  wall(3.9, 4.5, 9.7, 4.6);
  wall(6, 4.6, 6.1, 7.7);
  // A shaft in the corner, and a pillar.
  wall(9.1, 4.6, 9.2, 5.3);
  wall(9.2, 5.2, 9.7, 5.3);
  wall(7.4, 2.4, 7.65, 2.65);
  file.add(
    label("NAMES", at([2, 2.4]), 200, "KITCHEN"),
    label("NAMES", at([6.5, 1.5]), 200, "LIVING ROOM"),
  );
  file.add(label("NAMES", at([3, 6.2]), 200, "BEDROOM"));
  save("open-plan.dxf", file.toString());
}

// German names in the old encoding of Windows, and formatted text.
{
  const at = place(1000);
  const german: Record<string, string> = {
    "Living room": "Wohnraum",
    Kitchen: "Küche",
    Hall: "Flur",
    Bedroom: "Gästezimmer",
    Bathroom: "Bad",
    Study: "Büro",
  };
  const file = new DxfWriter({ units: 4, version: "AC1015", codepage: "ANSI_1252" });
  const layers = { walls: "Wände", doors: "Türen", windows: "Fenster", text: "Möbel" };
  file.add(...home.faces.map(([a, b]) => line(layers.walls, at(a), at(b))));
  file.add(...details({ ...home, names: [] }, at, 1000, layers));
  for (const { text, at: p } of home.names) {
    file.add(
      mtext("Raumnamen", at(p), 200, `{\\fArial|b1;${german[text]!}}\\P\\H0.7x;12,3 m²`),
      line("Möbel", at([p[0] - 0.5, p[1] + 0.5]), at([p[0] + 0.5, p[1] + 0.5])),
    );
  }
  save("german.dxf", Buffer.from(file.toString(), "latin1"));
}

// The flat with furniture: loose lines in the bathroom and the kitchen, blocks for the rest.
{
  const at = place(1000);
  const file = new DxfWriter({ units: 4 });
  file.add(...home.faces.map(([a, b]) => line(ENGLISH.walls, at(a), at(b))));
  file.add(...details(home, at, 1000, ENGLISH));
  file.add(...LOOSE.map((l) => polyline("A-FIXTURES", l.points.map(at), l.closed)));
  file.add(...STAIRS.map((l) => polyline("A-STAIRS", l.points.map(at), l.closed)));
  file.add(...LOOSE_TEXTS.map((t) => label(ENGLISH.text, at(t.at), 90, t.text)));
  for (const { name, at: middle, turn, lines } of BLOCKS) {
    // Everything in a block is on layer 0, as CAD programs like it.
    file.block(
      name,
      lines.map((l) => polyline("0", l.points.map(place(1000)), l.closed)),
    );
    // In DXF, `y` points up, so a turn to the right is a negative angle.
    file.add(insert("A-FURN", name, at(middle), { rotation: -turn }));
  }
  save("furnished.dxf", Buffer.from(file.toString(), "latin1"));
}

// Broken in different ways.
{
  const at = place(1000);
  const file = new DxfWriter({ units: 4 });
  file.add(...home.faces.map(([a, b]) => line("WALLS", at(a), at(b))));
  const text = file.toString();
  save("damaged.dxf", text.slice(0, Math.floor(text.length * 0.6)));
  save("binary.dxf", Buffer.from("AutoCAD Binary DXF\r\n\x1a\0\0\0SECTION\0", "latin1"));
  save("empty.dxf", new DxfWriter().toString());
  // A block that contains itself.
  save(
    "endless-blocks.dxf",
    new DxfWriter({ units: 4 })
      .block("A", [insert("0", "B", [0, 0]), insert("0", "B", [1, 1])])
      .block("B", [insert("0", "A", [0, 0]), insert("0", "A", [1, 1]), line("0", [0, 0], [5, 5])])
      .add(insert("WALLS", "A", [0, 0]))
      .toString(),
  );
}

// ----------------------------------------------------------------------------------------
// PDF. The flat at 1:50 on A3 across, so 1 m is 20 mm.

const MM = 72 / 25.4;
const A3 = [420 * MM, 297 * MM] as const;
const onPaper: Place = ([x, y]) => [(60 + x * 20) * MM, (250 - y * 20) * MM];
const n = (v: number): string => v.toFixed(3);
const xy = (p: Point): string => p.map(n).join(" ");
const path = (points: readonly Point[], end: string): string =>
  `${points.map((p, i) => `${xy(onPaper(p))} ${i ? "l" : "m"}`).join(" ")} ${end}`;
const pdfText = (at: Point, size: number, words: string): string => {
  const [x, y] = onPaper(at);
  const start = x - words.length * size * 0.25;
  return `BT /F1 ${size} Tf ${n(start)} ${n(y)} Td (${words.replace(/([()\\])/g, "\\$1")}) Tj ET`;
};

/** Grey walls with a black line, doors as one path with a curve, everything on one page. */
function pdfPage(d: FloorDrawing, title: string, scale: string | null): string {
  const quarter = 0.5523;
  return [
    // A frame around the page.
    `2 w ${n(20)} ${n(20)} ${n(A3[0] - 40)} ${n(A3[1] - 40)} re S`,
    "0.6 G 0.4 w",
    // Dimensions.
    path(
      [
        [0, -1],
        [9, -1],
      ],
      "S",
    ),
    path(
      [
        [0, -1.2],
        [0, -0.8],
      ],
      "S",
    ),
    path(
      [
        [9, -1.2],
        [9, -0.8],
      ],
      "S",
    ),
    "0 G 1.1 w 0.6 g",
    ...d.bodies.map((b) => path(b, "h B")),
    "0.7 w 1 g",
    ...d.windows.flatMap(({ box, lines }) => [path(box, "h B"), ...lines.map((l) => path(l, "S"))]),
    ...d.passages.map((box) => path(box, "h B")),
    ...d.doors.map(({ hinge, closed, open }) => {
      const mix = (p: Point, q: Point): Point => [
        p[0] + (q[0] - hinge[0]) * quarter,
        p[1] + (q[1] - hinge[1]) * quarter,
      ];
      const curve = [mix(open, closed), mix(closed, open), closed].map((p) => xy(onPaper(p)));
      return `${xy(onPaper(hinge))} m ${xy(onPaper(open))} l ${curve.join(" ")} c S`;
    }),
    "0 g",
    ...d.names.map((name) => pdfText(name.at, 12, name.text)),
    ...d.names.map((name) => pdfText([name.at[0], name.at[1] + 0.35], 8, "12.3 m\xb2")),
    pdfText([14, 0], 20, title),
    ...(scale ? [pdfText([14, 1], 10, `Scale ${scale}`)] : []),
  ].join("\n");
}

const ground = pdfPage(home, "Ground floor", "1:50");
// The same with furniture in thin blue lines. No name tells what they are.
save(
  "furnished.pdf",
  writePdf(
    [
      [
        ground,
        "0.2 0.3 0.7 RG 0.35 w",
        ...[...LOOSE, ...STAIRS].map((l) => path(l.points, l.closed ? "h S" : "S")),
        ...LOOSE_TEXTS.map((t) => pdfText(t.at, 6, t.text)),
      ].join("\n"),
    ],
    { size: A3 },
  ),
);
const pdf = writePdf([ground], { size: A3 });
save("flat.pdf", pdf);
save(
  "three-pages.pdf",
  writePdf([pdfText([4, 4], 30, "Cover page"), ground, pdfPage(home, "First floor", "1:50")], {
    size: A3,
  }),
);
save("password.pdf", writePdf([ground], { size: A3, password: "open sesame" }));
save("rotated.pdf", writePdf([ground], { size: A3, rotate: 90 }));
save("no-scale.pdf", writePdf([pdfPage(home, "Ground floor", null)], { size: A3 }));
save("damaged.pdf", pdf.subarray(0, 300));

// A scan: only a picture of lines, no lines.
{
  const width = 420;
  const height = 297;
  const data = new Uint8Array(width * height).fill(250);
  for (const [a, b] of home.faces) {
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 40);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(60 + (a[0] + ((b[0] - a[0]) * i) / steps) * 20);
      const y = Math.round(47 + (a[1] + ((b[1] - a[1]) * i) / steps) * 20);
      if (x >= 0 && x < width && y >= 0 && y < height) data[y * width + x] = 40;
    }
  }
  const page = `q ${n(A3[0])} 0 0 ${n(A3[1])} 0 0 cm /Im1 Do Q`;
  save("scan.pdf", writePdf([page], { size: A3, image: { width, height, data } }));
}
