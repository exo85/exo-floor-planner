/** Pools, ponds and what belongs to them. */
import {
  ball,
  box,
  four,
  group,
  noise,
  place,
  rod,
  round,
  row,
  slide,
  times,
  type FurnitureType,
  type MakeParts,
  type Part,
  type Tone,
} from "./parts.ts";

const water = group("water");

/** The surface of water is only a thin sheet. */
const SHEET = 0.004;

/** Two rails that lead over the edge of a pool, seen along `y`. */
const ladder = (x: number, y: number, z: number, h: number, w = 0.46): Part[] => [
  ...[-1, 1].flatMap((i) => [
    rod(x + (i * w) / 2, y - 0.16, z, h, 0.04),
    rod(x + (i * w) / 2, y + 0.16, z, h, 0.04),
    box(x + (i * w) / 2, y, z + h - 0.02, 0.04, 0.36, 0.04, "metal", 0.02),
  ]),
  box(x, y + 0.16, z + h * 0.08, w, 0.06, 0.03, "metal", 0),
];

/** Steps under water, lighter than the rest. */
const steps = (x: number, y: number, z: number, w: number, d: number, count = 3): Part[] =>
  times(count, (i) =>
    box(x, y + (i - (count - 1) / 2) * (d / count), z, w, d / count - 0.03, SHEET, "glass", 0),
  );

const stones = (
  count: number,
  w: number,
  d: number,
  size: number,
  h: number,
  tones: readonly Tone[] = ["main", "soft", "main"],
): Part[] =>
  times(count, (i) => {
    const a = (i / count) * 2 * Math.PI;
    const big = size * (0.8 + noise(i) * 0.4);
    return {
      ...ball(
        Math.cos(a) * (w / 2 - size / 2),
        Math.sin(a) * (d / 2 - size / 2),
        0,
        big,
        big * 0.8,
        h * (0.6 + noise(i, 0.5698) * 0.4),
        tones[i % tones.length]!,
      ),
      turn: (a * 180) / Math.PI,
    };
  });

const reeds = (count: number, x: number, y: number, r: number, z: number, h: number): Part[] =>
  times(count, (i) => {
    const a = i * 2.4;
    const far = Math.sqrt((i + 0.5) / count) * r;
    const [px, py] = [x + Math.cos(a) * far, y + Math.sin(a) * far];
    const tall = h * (0.7 + noise(i) * 0.3);
    return [
      rod(px, py, z, tall, 0.025, i % 3 ? "leaf" : "leaf_dark"),
      ...(i % 3 === 0 ? [round(px, py, z + tall - 0.16, 0.05, 0.05, 0.14, "wood")] : []),
    ];
  });

const lily = (x: number, y: number, z: number, size: number, flower: Tone | null): Part[] => [
  round(x, y, z, size, size, 0.015, "leaf"),
  ...(flower
    ? [
        ball(x + size * 0.1, y, z + 0.01, size * 0.42, size * 0.42, 0.1, flower),
        ball(x + size * 0.1, y, z + 0.07, size * 0.16, size * 0.16, 0.06, "yellow"),
      ]
    : []),
];

const ring = (
  count: number,
  w: number,
  d: number,
  z: number,
  thick: number,
  tone: (i: number) => Tone,
): Part[] =>
  times(count, (i) => {
    const a = (i / count) * 2 * Math.PI;
    return ball(
      Math.cos(a) * (w / 2 - thick / 2),
      Math.sin(a) * (d / 2 - thick / 2),
      z,
      thick * 1.25,
      thick * 1.25,
      thick,
      tone(i),
    );
  });

const poolWith =
  (rim: number, more: MakeParts): MakeParts =>
  (w, d, h) => [
    box(0, 0, 0, w, d, h, "sand", 0.08),
    box(0, 0, h, w - rim * 2, d - rim * 2, SHEET, "water", 0.06),
    ...more(w - rim * 2, d - rim * 2, h + SHEET),
  ];

/** A long boat, from the front: the bow is at `-y`. */
const hullOf = (w: number, d: number, h: number, tone: Tone, inside: Tone): Part[] => [
  ball(0, 0, 0, w, d, h * 1.5, tone),
  ball(0, 0, h * 0.72, w * 0.76, d * 0.86, h * 0.8, inside),
];

export const WATER: readonly FurnitureType[] = [
  water.free("oval_pool", [6, 3.4, 0.12], (w, d, h) => [
    round(0, 0, 0, w, d, h, "sand"),
    round(0, 0, h, w - 0.7, d - 0.7, SHEET, "water"),
    ...ladder(w * 0.18, -d * 0.36, h, 0.46),
  ]),
  water.free("kidney_pool", [6.4, 3.8, 0.12], (w, d, h) => [
    round(-w * 0.2, -d * 0.08, 0, w * 0.6, d * 0.84, h, "sand"),
    round(w * 0.2, d * 0.08, 0, w * 0.6, d * 0.84, h, "sand"),
    round(0, 0, 0, w * 0.6, d * 0.72, h, "sand"),
    round(-w * 0.2, -d * 0.08, h, w * 0.6 - 0.7, d * 0.84 - 0.7, SHEET, "water"),
    round(w * 0.2, d * 0.08, h, w * 0.6 - 0.7, d * 0.84 - 0.7, SHEET, "water"),
    round(0, 0, h, w * 0.6 - 0.3, d * 0.72 - 0.7, SHEET, "water"),
    ...steps(-w * 0.41, -d * 0.08, h + SHEET, 0.3, d * 0.2, 1),
  ]),
  water.free("l_shaped_pool", [7, 5, 0.12], (w, d, h) => [
    box(0, -d * 0.2, 0, w, d * 0.6, h, "sand", 0.08),
    box(-w * 0.28, d * 0.24, 0, w * 0.44, d * 0.52, h, "sand", 0.08),
    box(0, -d * 0.2, h, w - 0.6, d * 0.6 - 0.6, SHEET, "water", 0.06),
    box(-w * 0.28, d * 0.1, h, w * 0.44 - 0.6, d * 0.8 - 0.6, SHEET, "water", 0.06),
    ...steps(-w * 0.28, d * 0.36, h + SHEET, w * 0.44 - 0.6, d * 0.18),
  ]),
  water.free(
    "pool_with_steps",
    [8, 4, 0.12],
    poolWith(0.35, (w, d, z) => [
      ...times(3, (i) => box(-w / 2 + 0.2 + i * 0.36, 0, z, 0.33, d - 0.1, SHEET, "glass", 0)),
      ...ladder(w * 0.4, -d / 2, z, 0.46),
    ]),
  ),
  water.free("infinity_pool", [8, 3.6, 0.6], (w, d, h) => [
    box(0, -0.06, 0, w, d - 0.12, h * 0.86, "sand", 0.04),
    box(0, d / 2 - 0.16, 0, w, 0.32, h * 0.2, "main", 0.02),
    box(0, d / 2 - 0.14, h * 0.2, w - 0.1, 0.2, SHEET, "water", 0),
    // The water runs over the edge.
    box(0, d / 2 - 0.11, h * 0.2, w - 0.6, 0.02, h * 0.66, "water", 0),
    box(0, 0.09, h * 0.86, w - 0.6, d - 0.44, SHEET, "water", 0.02),
    ...steps(-w * 0.44, -d * 0.1, h * 0.87, 0.34, d * 0.5, 1),
  ]),
  water.free(
    "lap_pool",
    [12, 2.8, 0.12],
    poolWith(0.3, (w, d, z) => [
      box(0, 0, z, w - 1.4, 0.18, SHEET, "shade", 0),
      ...[-1, 1].map((i) => box(i * (w / 2 - 0.7), 0, z, 0.18, 0.7, SHEET, "shade", 0)),
      ...ladder(-w * 0.42, -d / 2, z, 0.46),
    ]),
  ),
  water.free(
    "plunge_pool",
    [2.6, 2.6, 0.45],
    poolWith(0.28, (w, d, z) => [
      box(0, -d / 2 + 0.22, z, w - 0.04, 0.4, SHEET, "glass", 0),
      box(-w / 2 + 0.22, 0, z, 0.4, d - 0.04, SHEET, "glass", 0),
    ]),
  ),
  water.free("natural_pool", [8, 5, 0.7], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.14, "leaf"),
    ...stones(26, w, d, 0.5, h * 0.4),
    round(0, 0, h * 0.15, w - 0.9, d - 0.9, SHEET, "water"),
    ...reeds(16, w * 0.3, -d * 0.16, 0.62, h * 0.15, h * 0.85),
    ...reeds(9, w * 0.2, d * 0.28, 0.4, h * 0.15, h * 0.7),
    ...lily(w * 0.1, -d * 0.22, h * 0.16, 0.36, "bloom"),
    ...lily(w * 0.16, 0, h * 0.16, 0.3, null),
    ...lily(w * 0.04, -d * 0.08, h * 0.16, 0.26, "white"),
    // A wooden jetty.
    ...row(8, 1.6, (x, each) =>
      box(x - w * 0.36, 0, h * 0.24, each - 0.015, d * 0.24, 0.05, "wood", 0),
    ),
  ]),
  water.free("frame_pool", [4.6, 2.4, 1.1], (w, d, h) => [
    box(0, 0, 0, w - 0.3, d - 0.3, h * 0.92, "main", 0.1),
    ...[-1, 1].map((j) => box(0, j * (d / 2 - 0.15), h * 0.92, w - 0.1, 0.09, 0.07, "metal", 0.03)),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.15), 0, h * 0.92, 0.09, d - 0.1, 0.07, "metal", 0.03)),
    ...[-1, 1].flatMap((j) =>
      row(Math.max(3, Math.round(w / 1.1)), w - 0.2, (x) =>
        rod(x, j * (d / 2 - 0.05), 0, h * 0.92, 0.05),
      ),
    ),
    box(0, 0, h * 0.92, w - 0.4, d - 0.4, SHEET, "water", 0.06),
    ...ladder(w * 0.34, d / 2 - 0.2, 0, h).map((p) => ({ ...p, h: Math.min(p.h, h - p.z) })),
  ]),
  water.free("paddling_pool", [1.7, 1.7, 0.36], (w, d, h) => [
    ...(["main", "yellow", "main"] as const).map((tone, i) =>
      round(0, 0, (i * h) / 3, w - (i % 2) * 0.04, d - (i % 2) * 0.04, h / 3, tone),
    ),
    round(0, 0, h, w - 0.3, d - 0.3, SHEET, "water"),
    ball(w * 0.12, -d * 0.1, h, 0.2, 0.16, 0.12, "yellow"),
    ball(w * 0.18, -d * 0.1, h + 0.08, 0.1, 0.1, 0.09, "yellow"),
  ]),
  water.free("swim_spa", [4.4, 2.3, 1.35], (w, d, h) => [
    box(0, 0, 0, w - 0.1, d - 0.1, h * 0.88, "wood", 0.12),
    box(0, 0, h * 0.88, w, d, h * 0.12, "white", 0.16),
    box(0, 0, h, w - 0.5, d - 0.5, SHEET, "water", 0.2),
    ...[-1, 1].map((j) =>
      box(w * 0.32, j * d * 0.22, h + SHEET, w * 0.16, d * 0.26, SHEET, "glass", 0.1),
    ),
    ...times(3, (i) => round(-w / 2 + 0.24, (i - 1) * 0.42, h, 0.12, 0.12, 0.012, "metal")),
  ]),
  water.free("round_hot_tub", [2, 2, 1.05], (w, d, h) => [
    // Staves with hoops between them, and a small oven at the side.
    round(0, 0, 0, w * 0.96, d * 0.96, h * 0.16, "wood"),
    round(0, 0, h * 0.16, w * 0.985, d * 0.985, 0.045, "dark"),
    round(0, 0, h * 0.16 + 0.045, w * 0.96, d * 0.96, h * 0.54, "wood"),
    round(0, 0, h * 0.7 + 0.045, w * 0.985, d * 0.985, 0.045, "dark"),
    round(0, 0, h * 0.7 + 0.09, w * 0.96, d * 0.96, h * 0.16, "wood"),
    round(0, 0, h * 0.86 + 0.09, w, d, 0.04, "wood"),
    round(0, 0, h * 0.86 + 0.13, w - 0.34, d - 0.34, SHEET, "water"),
    round(w * 0.32, 0, h * 0.86 + 0.13, 0.13, 0.13, h * 0.38, "metal"),
    round(w * 0.32, 0, h * 1.24 + 0.13, 0.22, 0.22, 0.05, "metal", 0.4),
  ]),
  water.free("pool_house", [3.4, 2.4, 2.5], (w, d, h) => [
    box(0, -d * 0.1, 0, w * 0.96, d * 0.7, h * 0.9, "white", 0),
    ...row(3, w * 0.72, (x, each) =>
      box(x, d * 0.26, 0.05, each - 0.04, 0.04, h * 0.76, "soft", 0),
    ),
    box(0, 0, h * 0.9, w, d, h * 0.06, "main", 0),
    box(0, 0, h * 0.96, w * 0.94, d * 0.92, h * 0.04, "dark", 0),
  ]),
  water.free("pool_enclosure", [7, 4, 1.6], (w, d, h) => [
    ...times(6, (i) => {
      const t = (i + 0.5) / 6;
      return box(0, 0, h * t * 0.96, w, d * Math.sqrt(1 - (t * 0.86) ** 2), 0.02, "glass", 0);
    }),
    ...times(Math.max(3, Math.round(w / 1.6)) + 1, (i) => {
      const x = -w / 2 + 0.04 + (i * (w - 0.08)) / Math.max(3, Math.round(w / 1.6));
      return [
        ...[-1, 1].map((j) => box(x, j * (d / 2 - 0.03), 0, 0.06, 0.06, h * 0.6, "metal", 0)),
        box(x, 0, h * 0.94, 0.06, d * 0.62, 0.06, "metal", 0),
        ...[-1, 1].map((j) => box(x, j * d * 0.39, h * 0.6, 0.06, d * 0.2, 0.06, "metal", 0)),
      ];
    }),
  ]),
  water.free("pool_cover", [6, 3.2, 0.42], (w, d, h) => [
    ...[-1, 1].map((j) => box(-w / 2 + 0.2, j * (d / 2 - 0.05), 0, 0.3, 0.08, h * 0.6, "metal", 0)),
    { ...round(-w / 2 + 0.2, 0, h * 0.3, 0.32, d - 0.2, h * 0.7, "main"), shape: "box", r: 0.1 },
    ...row(Math.max(6, Math.round(w / 0.4)), w - 0.4, (x, each, i) =>
      box(x + 0.2, 0, 0.02, each - 0.02, d - 0.3, 0.035, i % 2 ? "main" : "soft", 0),
    ),
  ]),
  water.free("pool_ladder", [0.6, 0.6, 1], (w, d, h) =>
    ladder(0, 0, 0, h * 0.98, w - 0.08).map((p) => ({ ...p, y: p.y * (d / 0.6) })),
  ),
  water.free("pool_slide", [1.1, 3.4, 2.1], (w, d, h) => [
    ...four((i, j) => rod(i * w * 0.36, -d * 0.36 + j * 0.26, 0, h * 0.72, 0.05)),
    box(0, -d * 0.36, h * 0.7, w * 0.8, 0.66, 0.04, "white", 0),
    ...[-1, 1].map((i) =>
      box(i * w * 0.38, -d * 0.36, h * 0.72, 0.03, 0.66, h * 0.28, "metal", 0.02),
    ),
    ...times(4, (i) =>
      box(0, -d / 2 + 0.06, h * (0.14 + i * 0.16), w * 0.72, 0.08, 0.03, "white", 0),
    ),
    ...slide(w * 0.68, -d * 0.27, d * 0.76, h * 0.72, 0.2),
  ]),
  water.free("diving_board", [0.6, 3, 0.9], (w, d, h) => [
    box(0, -d * 0.3, 0, w * 0.9, d * 0.24, h * 0.42, "white", 0.03),
    box(0, 0, h * 0.42, w * 0.8, d, 0.06, "main", 0.02),
    ...[-1, 1].flatMap((i) => [
      rod(i * w * 0.44, -d * 0.4, 0, h, 0.04),
      rod(i * w * 0.44, -d * 0.18, h * 0.42, h * 0.58, 0.04),
      box(i * w * 0.44, -d * 0.29, h - 0.04, 0.04, d * 0.22, 0.04, "metal", 0.02),
    ]),
  ]),
  water.free("pool_filter", [1, 0.55, 0.85], (w, d, h) => [
    box(0, 0, 0, w, d, 0.05, "dark", 0),
    round(-w * 0.22, 0, 0.05, d * 0.86, d * 0.86, h * 0.56, "sand"),
    ball(-w * 0.22, 0, h * 0.4, d * 0.86, d * 0.86, h * 0.44, "sand"),
    round(-w * 0.22, 0, h * 0.8, 0.18, 0.18, h * 0.2, "dark"),
    box(w * 0.26, 0, 0.05, w * 0.36, d * 0.36, h * 0.3, "main", 0.05),
    round(w * 0.12, 0, 0.05, 0.16, 0.16, h * 0.42, "glass"),
  ]),
  water.free("pool_robot", [0.45, 0.45, 0.26], (w, d, h) => [
    ...[-1, 1].map((j) => box(0, j * d * 0.4, 0, w * 0.96, d * 0.18, h * 0.44, "dark", 0.04)),
    box(0, 0, h * 0.2, w * 0.86, d * 0.72, h * 0.6, "main", 0.06),
    box(0, 0, h * 0.8, w * 0.5, 0.05, h * 0.2, "white", 0.02),
  ]),
  water.free("solar_shower", [0.45, 0.45, 2.15], (w, d, h) => [
    box(0, 0, 0, w, d, 0.03, "metal", 0.03),
    box(0, -d * 0.14, 0.03, 0.18, 0.14, h * 0.93, "dark", 0.05),
    box(0, d * 0.08, h * 0.95, 0.04, d * 0.5, 0.03, "metal", 0),
    round(0, d * 0.24, h * 0.92, 0.2, 0.2, 0.03, "metal"),
    round(0, 0, h * 0.5, 0.06, 0.1, 0.06, "metal"),
  ]),
  water.free("swim_ring", [1, 1, 0.26], (w, d, h) =>
    ring(18, w, d, 0, h, (i) => (i % 6 < 3 ? "main" : "white")),
  ),
  water.free("air_mattress", [0.8, 1.9, 0.24], (w, d, h) => [
    ...row(5, w, (x, each, i) =>
      box(x, d * 0.06, 0, each - 0.01, d * 0.88, h * 0.66, i % 2 ? "white" : "main", 0.06),
    ),
    box(0, -d / 2 + 0.16, 0, w, 0.32, h, "main", 0.1),
  ]),
  water.free("flamingo_float", [1.3, 1.5, 1.2], (w, d, h) => [
    ...ring(16, w, d * 0.86, 0, h * 0.24, () => "bloom"),
    ball(0, -d * 0.4, h * 0.1, 0.24, 0.26, h * 0.3, "bloom"),
    ...times(6, (i) =>
      ball(
        0,
        d * (0.36 + Math.sin(i * 0.55) * 0.06),
        h * (0.12 + i * 0.12),
        0.17,
        0.17,
        h * 0.2,
        "bloom",
      ),
    ),
    ball(0, d * 0.38, h * 0.8, 0.24, 0.26, h * 0.2, "bloom"),
    ball(0, d * 0.47, h * 0.8, 0.09, 0.14, h * 0.1, "dark"),
  ]),
  water.free("beach_ball", [0.45, 0.45, 0.45], (w, d, h) => [
    ball(0, 0, 0, w, d, h, "white"),
    ball(-w * 0.03, 0, h * 0.02, w * 0.62, d * 0.99, h * 0.99, "red"),
    ball(0, w * 0.02, h * 0.03, w * 0.99, d * 0.4, h * 0.975, "yellow"),
  ]),
  water.free("pond", [3.6, 2.6, 0.75], (w, d, h) => [
    ...stones(20, w, d, 0.44, h * 0.34),
    round(0, 0, 0, w - 0.4, d - 0.4, h * 0.1, "leaf_dark"),
    round(0, 0, h * 0.1, w - 0.6, d - 0.6, SHEET, "water"),
    ...lily(-w * 0.12, d * 0.14, h * 0.11, 0.34, "bloom"),
    ...lily(w * 0.04, d * 0.2, h * 0.11, 0.26, null),
    ...lily(-w * 0.24, -d * 0.02, h * 0.11, 0.28, "white"),
    ...reeds(12, w * 0.26, -d * 0.2, 0.28, h * 0.1, h * 0.9),
  ]),
  water.free("koi_pond", [4, 2.6, 0.5], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.9, "main", 0),
    box(0, 0, h * 0.9, w + 0.04, d + 0.04, h * 0.1, "soft", 0),
    box(0, 0, h, w - 0.5, d - 0.5, SHEET, "water", 0),
    ...times(6, (i) => {
      const [x, y] = [(noise(i + 0.6) - 0.5) * w * 0.7, (noise(i + 0.6, 0.5698) - 0.5) * d * 0.6];
      const turn = noise(i, 0.31) * 360;
      return place(
        [
          ball(0, 0, 0, 0.34, 0.12, 0.05, i % 3 === 1 ? "white" : "fire"),
          ball(-0.18, 0, 0.01, 0.12, 0.14, 0.03, i % 3 ? "fire" : "white"),
        ],
        x,
        y,
        turn,
        h,
      );
    }),
    ...lily(w * 0.3, -d * 0.24, h + 0.01, 0.36, "bloom"),
    ...lily(w * 0.36, -d * 0.06, h + 0.01, 0.24, null),
  ]),
  water.free("water_lilies", [1.4, 1.1, 0.18], (w, d, h) => [
    ...times(9, (i) => {
      const a = i * 2.4;
      const far = Math.sqrt((i + 0.5) / 9) * 0.36;
      const flower = (["bloom", null, "white"] as const)[i % 3]!;
      return lily(
        Math.cos(a) * far * w,
        Math.sin(a) * far * d,
        0,
        0.3 * (0.8 + noise(i) * 0.3),
        flower,
      ).map((p) => ({ ...p, z: p.z * (h / 0.18) }));
    }),
  ]),
  water.free("waterfall", [2.4, 2, 1.7], (w, d, h) => [
    ...times(3, (i) => {
      const z = h * (0.66 - i * 0.28);
      const y = d * (-0.28 + i * 0.18);
      return [
        ...[-1, 1].map((j) =>
          ball(j * w * 0.32, y, 0, w * 0.36, d * 0.42, z + h * 0.32, j > 0 ? "main" : "soft"),
        ),
        box(0, y - d * 0.04, 0, w * 0.44, d * 0.24, z, "main", 0.06),
        box(0, y - d * 0.04, z, w * 0.34, d * 0.24, 0.02, "water", 0),
        box(0, y + d * 0.09, Math.max(0.06, z - h * 0.28), w * 0.3, 0.03, h * 0.28, "water", 0.01),
      ];
    }),
    round(0, d * 0.28, 0, w * 0.8, d * 0.42, 0.06, "water"),
    ...times(7, (i) => {
      const a = ((i + 0.5) / 7) * Math.PI;
      return ball(
        Math.cos(a) * w * 0.4,
        d * 0.26 + Math.sin(a) * d * 0.19,
        0,
        0.3,
        0.24,
        0.2,
        i % 2 ? "main" : "soft",
      );
    }),
  ]),
  water.free("stream", [1.4, 5, 0.2], (w, d, h) =>
    times(Math.max(6, Math.round(d / 0.45)), (i) => {
      const count = Math.max(6, Math.round(d / 0.45));
      const t = (i + 0.5) / count;
      const x = Math.sin(t * Math.PI * 3) * w * 0.16;
      const y = (t - 0.5) * (d - 0.5);
      const long = (d - 0.5) / count + 0.4;
      return [
        round(x, y, 0.02, w * 0.5, long, SHEET, "water"),
        ...[-1, 1].map((j) =>
          ball(
            x + j * w * 0.29,
            y + noise(i) * 0.1 - 0.05,
            0,
            0.24,
            0.3,
            h * (0.6 + noise(i + j) * 0.4),
            (i + j) % 2 ? "main" : "soft",
          ),
        ),
      ];
    }),
  ),
  water.free("water_wall", [1.4, 0.5, 1.9], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.12, "main", 0.02),
    box(0, 0.04, h * 0.12, w - 0.16, d - 0.18, SHEET, "water", 0),
    box(0, -d * 0.24, h * 0.12, w * 0.9, 0.1, h * 0.88, "metal", 0),
    box(0, -d * 0.24 + 0.06, h * 0.12, w * 0.78, 0.015, h * 0.82, "water", 0),
  ]),
  water.wall("wall_fountain", [0.8, 0.55, 1.5], (w, d, h) => [
    box(0, -d / 2 + 0.06, 0, w, 0.12, h * 0.9, "brick", 0),
    ball(0, -d / 2 + 0.06, h * 0.68, w * 0.8, 0.12, h * 0.32, "brick"),
    box(0, 0.04, 0, w * 0.9, d - 0.1, h * 0.34, "main", 0.06),
    box(0, 0.05, h * 0.34, w * 0.76, d - 0.24, SHEET, "water", 0.03),
    ball(0, -d / 2 + 0.16, h * 0.62, 0.2, 0.14, 0.2, "main"),
    box(0, -d / 2 + 0.22, h * 0.34, 0.05, 0.04, h * 0.3, "water", 0.02),
  ]),
  water.free("bubbling_stone", [1.1, 1.1, 0.65], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.12, "sand"),
    ...stones(13, w, d, 0.2, h * 0.24, ["soft", "white", "main"]),
    ball(0, 0, 0, w * 0.66, d * 0.62, h * 0.86, "main"),
    ball(0, 0, h * 0.78, 0.14, 0.14, h * 0.22, "water"),
    ball(0, 0, h * 0.7, w * 0.36, d * 0.34, h * 0.17, "water"),
  ]),
  water.free("water_bowls", [0.8, 0.8, 1.1], (w, d, h) => [
    round(0, 0, 0, w * 0.5, d * 0.5, h * 0.14, "main", 1.9),
    round(0, 0, h * 0.14, w * 0.88, d * 0.88, SHEET, "water"),
    round(0, 0, h * 0.14, 0.1, 0.1, h * 0.4, "main"),
    round(0, 0, h * 0.48, w * 0.34, d * 0.34, h * 0.1, "main", 1.9),
    round(0, 0, h * 0.58, w * 0.58, d * 0.58, SHEET, "water"),
    round(0, 0, h * 0.58, 0.08, 0.08, h * 0.24, "main"),
    round(0, 0, h * 0.78, w * 0.2, d * 0.2, h * 0.07, "main", 1.9),
    ball(0, 0, h * 0.84, 0.1, 0.1, h * 0.16, "water"),
  ]),
  water.free("garden_tap", [0.3, 0.3, 1], (w, d, h) => [
    box(0, 0, 0, w, d, 0.04, "sand", 0.02),
    box(0, -d * 0.1, 0.04, 0.12, 0.12, h - 0.04, "main", 0.02),
    box(0, d * 0.1, h * 0.72, 0.035, d * 0.34, 0.035, "metal", 0),
    box(0, d * 0.25, h * 0.64, 0.035, 0.035, h * 0.1, "metal", 0),
  ]),
  water.free("hand_pump", [0.45, 0.8, 1.2], (w, d, h) => [
    round(0, -d * 0.1, 0, w * 0.6, w * 0.6, 0.06, "main"),
    round(0, -d * 0.1, 0.06, 0.13, 0.13, h * 0.7, "main"),
    round(0, -d * 0.1, h * 0.74, 0.2, 0.2, h * 0.1, "main"),
    box(0, d * 0.08, h * 0.6, 0.06, d * 0.34, 0.06, "main", 0.02),
    ball(0, -d * 0.1, h * 0.84, 0.12, 0.12, h * 0.12, "main"),
    { ...box(0, -d * 0.28, h * 0.8, 0.035, d * 0.42, 0.035, "main", 0) },
    round(0, d * 0.28, 0, 0.3, 0.3, h * 0.26, "metal", 1.2),
    round(0, d * 0.28, h * 0.26, 0.3, 0.3, SHEET, "water"),
  ]),
  water.free("sprinkler", [2.4, 2.4, 0.9], (w, d, h) => [
    round(0, 0, 0, 0.22, 0.22, 0.05, "main"),
    rod(0, 0, 0.05, h * 0.2, 0.04),
    box(0, 0, h * 0.24, 0.34, 0.03, 0.03, "metal", 0),
    ...times(24, (i) => {
      const a = i * 0.785 + Math.floor(i / 8) * 0.2;
      const t = (Math.floor(i / 8) + 1) / 3;
      return ball(
        Math.cos(a) * w * 0.46 * t,
        Math.sin(a) * d * 0.46 * t,
        h * (0.24 + Math.sin(t * Math.PI * 0.86) * 0.66),
        0.045,
        0.045,
        0.07,
        "water",
      );
    }),
  ]),
  water.free("jetty", [1.4, 4, 0.55], (w, d, h) => [
    ...times(Math.max(2, Math.round(d / 1.4)) + 1, (i) => {
      const y = -d / 2 + 0.1 + (i * (d - 0.2)) / Math.max(2, Math.round(d / 1.4));
      return [-1, 1].map((j) => round(j * (w / 2 - 0.08), y, 0, 0.13, 0.13, h, "wood"));
    }),
    ...times(Math.round(d / 0.16), (i) =>
      box(
        0,
        -d / 2 + ((i + 0.5) * d) / Math.round(d / 0.16),
        h * 0.72,
        w,
        d / Math.round(d / 0.16) - 0.012,
        0.04,
        "wood",
        0,
      ),
    ),
  ]),
  water.free("rowing_boat", [1.4, 3.6, 0.55], (w, d, h) => [
    ...hullOf(w, d, h * 0.6, "main", "wood"),
    ...[-0.18, 0.12].map((y) => box(0, d * y, h * 0.72, w * 0.8, 0.24, 0.04, "wood", 0)),
    ...[-1, 1].map((i) => ({
      ...box(i * w * 0.24, d * 0.02, h * 0.86, 0.05, d * 0.6, 0.04, "wood", 0.02),
      turn: i * 7,
    })),
  ]),
  water.free("kayak", [0.75, 3.4, 0.4], (w, d, h) => [
    ball(0, 0, 0, w, d, h * 0.9, "main"),
    round(0, d * 0.03, h * 0.74, w * 0.6, d * 0.24, h * 0.16, "dark"),
    { ...box(0, -d * 0.04, h * 0.94, w * 0.98, 0.04, 0.03, "metal", 0), turn: 12 },
    ...[-1, 1].map((i) => ({
      ...box(i * w * 0.4, -d * 0.04 + i * 0.07, h * 0.92, 0.2, 0.13, 0.03, "yellow", 0.05),
      turn: 12,
    })),
  ]),
  water.free("paddle_board", [0.8, 3.2, 0.2], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.7, "main"),
    round(0, 0, h * 0.7, w * 0.84, d * 0.9, 0.01, "white"),
    box(0, d * 0.1, h * 0.72, w * 0.6, d * 0.42, 0.015, "soft", 0.08),
    box(w * 0.2, 0, h * 0.8, 0.035, d * 0.56, 0.03, "dark", 0),
    round(w * 0.2, -d * 0.32, h * 0.8, 0.17, 0.34, 0.03, "dark"),
  ]),
  water.free("ducks", [1.3, 0.8, 0.36], (w, d, h) =>
    [
      [-0.26, -0.1, 1, "white"],
      [0.12, 0.14, 0.62, "yellow"],
      [0.3, -0.12, 0.62, "yellow"],
      [0.4, 0.2, 0.62, "yellow"],
    ].flatMap(([x, y, k, tone]) => {
      const size = Number(k);
      return place(
        [
          ball(0, 0, 0, 0.42 * size, 0.24 * size, h * 0.62 * size, tone as Tone),
          ball(
            -0.17 * size,
            0,
            h * 0.44 * size,
            0.15 * size,
            0.14 * size,
            h * 0.5 * size,
            tone as Tone,
          ),
          ball(-0.26 * size, 0, h * 0.6 * size, 0.1 * size, 0.07 * size, h * 0.13 * size, "fire"),
        ],
        Number(x) * w,
        Number(y) * d,
        Number(y) * 40,
      );
    }),
  ),
];
