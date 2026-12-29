/**
 * The built-in furniture, made of boxes and cylinders in code.
 * The same parts are the 2D symbol (seen from above) and the 3D model.
 *
 * Coordinates of parts: `x`/`y` is the middle, relative to the middle of the piece, and `z`
 * the bottom. The back of a piece, the side that stands against a wall, is at `-y`.
 */
import type { Furniture } from "./types.ts";

export const TONES = [
  "main",
  "soft",
  "wood",
  "dark",
  "metal",
  "white",
  "glass",
  "water",
  "green",
  "screen",
] as const;
/** `main` can be changed with the colour of the piece. */
export type Tone = (typeof TONES)[number];

export interface Part {
  readonly shape: "box" | "cylinder";
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
  /** Corner radius, for boxes seen from above. */
  readonly r: number;
  readonly tone: Tone;
}

export const FURNITURE_GROUPS = [
  "living",
  "dining",
  "sleeping",
  "kitchen",
  "bath",
  "other",
] as const;
export type FurnitureGroup = (typeof FURNITURE_GROUPS)[number];

export interface FurnitureType {
  readonly type: string;
  readonly group: FurnitureGroup;
  readonly w: number;
  readonly d: number;
  readonly h: number;
  /** Stands with its back against a wall, so the editor snaps it there. */
  readonly againstWall: boolean;
  readonly parts: (w: number, d: number, h: number) => Part[];
}

const box = (
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  tone: Tone = "main",
  r = 0.02,
): Part => ({ shape: "box", x, y, z, w, d, h, r, tone });

const round = (
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  tone: Tone = "main",
): Part => ({ shape: "cylinder", x, y, z, w, d, h, r: 0, tone });

/** Four legs, a little inside the edges. */
const legs = (w: number, d: number, h: number, size = 0.05, tone: Tone = "wood"): Part[] =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) =>
    box((i! * (w - size * 2)) / 2, (j! * (d - size * 2)) / 2, 0, size, size, h, tone, 0),
  );

/** `count` equal pieces next to each other over a width. */
const row = (count: number, w: number, make: (x: number, w: number, i: number) => Part): Part[] => {
  const each = w / count;
  return Array.from({ length: count }, (_, i) => make(-w / 2 + each * (i + 0.5), each, i));
};

const seat = (w: number, d: number, h: number): Part[] => {
  const arm = Math.min(0.18, w * 0.16);
  const back = Math.min(0.22, d * 0.28);
  const inner = w - 2 * arm;
  const seatHeight = h * 0.52;
  const count = Math.max(1, Math.round(inner / 0.75));
  return [
    box(0, 0, h * 0.08, w, d, h * 0.3, "main", 0.08),
    box(0, -d / 2 + back / 2, 0.1, w, back, h - 0.1, "main", 0.08),
    box(-w / 2 + arm / 2, 0, 0.1, arm, d, h * 0.66, "main", 0.07),
    box(w / 2 - arm / 2, 0, 0.1, arm, d, h * 0.66, "main", 0.07),
    ...row(count, inner, (x, each) =>
      box(x, back / 2, h * 0.38, each - 0.02, d - back - 0.02, seatHeight - h * 0.38, "soft", 0.06),
    ),
  ];
};

const table = (w: number, d: number, h: number): Part[] => [
  ...legs(w, d, h - 0.04, 0.06),
  box(0, 0, h - 0.04, w, d, 0.04, "wood", 0.03),
];

const bed = (w: number, d: number, h: number): Part[] => {
  const mattress = Math.max(0.2, h * 0.55);
  const pillows = w > 1.2 ? 2 : 1;
  return [
    box(0, 0, 0.05, w, d, mattress * 0.55, "wood", 0.03),
    box(0, -d / 2 + 0.04, 0, w, 0.08, h, "wood", 0.02),
    box(0, 0.04, mattress * 0.6, w - 0.06, d - 0.12, mattress * 0.5, "white", 0.06),
    ...row(pillows, w - 0.16, (x, each) =>
      box(x, -d / 2 + 0.34, mattress * 1.1, each - 0.1, 0.36, 0.1, "white", 0.08),
    ),
    box(0, d * 0.14, mattress * 1.08, w - 0.02, d * 0.68, 0.06, "main", 0.06),
  ];
};

const cabinet = (
  w: number,
  d: number,
  h: number,
  doorWidth: number,
  tone: Tone = "main",
): Part[] => [
  box(0, 0, 0, w, d, h, tone, 0.01),
  ...row(Math.max(1, Math.round(w / doorWidth)), w, (x, each) =>
    box(x, d / 2 - 0.01, 0.06, each - 0.02, 0.03, h - 0.1, "soft", 0),
  ),
];

const counter = (w: number, d: number, h: number): Part[] => [
  box(0, -0.01, 0, w, d - 0.04, h - 0.04, "main", 0),
  box(0, 0, h - 0.04, w, d, 0.04, "wood", 0.01),
];

export const FURNITURE: readonly FurnitureType[] = [
  { type: "sofa", group: "living", w: 2.1, d: 0.9, h: 0.8, againstWall: true, parts: seat },
  {
    type: "corner_sofa",
    group: "living",
    w: 2.6,
    d: 1.7,
    h: 0.8,
    againstWall: true,
    parts: (w, d, h) => {
      const depth = Math.min(0.9, d * 0.6);
      const back = 0.2;
      return [
        box(0, -d / 2 + depth / 2, h * 0.08, w, depth, h * 0.3, "main", 0.08),
        box(w / 2 - depth / 2, 0, h * 0.08, depth, d, h * 0.3, "main", 0.08),
        box(0, -d / 2 + back / 2, 0.1, w, back, h - 0.1, "main", 0.08),
        box(w / 2 - back / 2, 0, 0.1, back, d, h - 0.1, "main", 0.08),
        box(-w / 2 + 0.08, -d / 2 + depth / 2, 0.1, 0.16, depth, h * 0.6, "main", 0.06),
        ...row(2, w - depth - 0.18, (x, each) =>
          box(
            x - depth / 2 + 0.09,
            -d / 2 + (depth + back) / 2,
            h * 0.38,
            each - 0.02,
            depth - back - 0.02,
            h * 0.14,
            "soft",
            0.06,
          ),
        ),
        box(
          w / 2 - (depth + back) / 2,
          back / 2,
          h * 0.38,
          depth - back - 0.02,
          d - back - 0.02,
          h * 0.14,
          "soft",
          0.06,
        ),
      ];
    },
  },
  { type: "armchair", group: "living", w: 0.85, d: 0.85, h: 0.8, againstWall: false, parts: seat },
  {
    type: "coffee_table",
    group: "living",
    w: 1.1,
    d: 0.6,
    h: 0.4,
    againstWall: false,
    parts: (w, d, h) => [
      ...legs(w, d, h - 0.03, 0.04),
      box(0, 0, h * 0.35, w - 0.1, d - 0.1, 0.02, "wood", 0.02),
      box(0, 0, h - 0.03, w, d, 0.03, "wood", 0.06),
    ],
  },
  {
    type: "tv",
    group: "living",
    w: 1.4,
    d: 0.4,
    h: 1.25,
    againstWall: true,
    parts: (w, d, h) => [
      box(0, 0, 0, w, d, Math.min(0.45, h * 0.4), "main", 0.02),
      box(0, -d * 0.12, h * 0.4, w * 0.86, 0.05, h * 0.6, "screen", 0.01),
    ],
  },
  {
    type: "bookshelf",
    group: "living",
    w: 1,
    d: 0.32,
    h: 2,
    againstWall: true,
    parts: (w, d, h) => [
      box(0, -d / 2 + 0.01, 0, w, 0.02, h, "wood", 0),
      box(-w / 2 + 0.015, 0, 0, 0.03, d, h, "wood", 0),
      box(w / 2 - 0.015, 0, 0, 0.03, d, h, "wood", 0),
      ...Array.from({ length: 6 }, (_, i) =>
        box(0, 0, (i * (h - 0.03)) / 5, w, d, 0.03, "wood", 0),
      ),
      ...Array.from({ length: 5 }, (_, i) =>
        box(
          (i % 2 ? 1 : -1) * w * 0.1,
          -0.02,
          (i * (h - 0.03)) / 5 + 0.03,
          w * 0.7,
          d * 0.7,
          (h / 5) * 0.65,
          i % 2 ? "main" : "soft",
          0,
        ),
      ),
    ],
  },
  {
    type: "sideboard",
    group: "living",
    w: 1.6,
    d: 0.45,
    h: 0.75,
    againstWall: true,
    parts: (w, d, h) => cabinet(w, d, h, 0.5, "wood"),
  },
  {
    type: "rug",
    group: "living",
    w: 2.4,
    d: 1.7,
    h: 0.01,
    againstWall: false,
    parts: (w, d, h) => [
      box(0, 0, 0, w, d, h * 0.6, "main", 0.03),
      box(0, 0, h * 0.6, w - 0.24, d - 0.24, h * 0.4, "soft", 0.02),
    ],
  },
  {
    type: "dining_table",
    group: "dining",
    w: 1.8,
    d: 0.9,
    h: 0.75,
    againstWall: false,
    parts: table,
  },
  {
    type: "round_table",
    group: "dining",
    w: 1.1,
    d: 1.1,
    h: 0.75,
    againstWall: false,
    parts: (w, d, h) => [
      round(0, 0, 0, w * 0.5, d * 0.5, 0.03, "wood"),
      round(0, 0, 0.03, 0.1, 0.1, h - 0.07, "wood"),
      round(0, 0, h - 0.04, w, d, 0.04, "wood"),
    ],
  },
  {
    type: "chair",
    group: "dining",
    w: 0.45,
    d: 0.5,
    h: 0.85,
    againstWall: false,
    parts: (w, d, h) => [
      ...legs(w, d, h * 0.5, 0.035),
      box(0, 0, h * 0.5, w, d, 0.04, "main", 0.05),
      box(0, -d / 2 + 0.03, h * 0.5, w, 0.05, h * 0.5, "main", 0.02),
    ],
  },
  {
    type: "desk",
    group: "dining",
    w: 1.4,
    d: 0.7,
    h: 0.74,
    againstWall: true,
    parts: (w, d, h) => [
      ...table(w, d, h),
      box(w / 2 - 0.25, 0, h * 0.25, 0.4, d - 0.1, h * 0.65, "main", 0.01),
      box(-w * 0.08, -d * 0.18, h + 0.08, Math.min(0.6, w * 0.45), 0.04, 0.34, "screen", 0.01),
    ],
  },
  {
    type: "office_chair",
    group: "dining",
    w: 0.6,
    d: 0.6,
    h: 1,
    againstWall: false,
    parts: (w, d, h) => [
      round(0, 0, 0, w, d, 0.06, "dark"),
      round(0, 0, 0.06, 0.06, 0.06, h * 0.4, "metal"),
      box(0, 0.02, h * 0.44, w * 0.8, d * 0.78, 0.08, "main", 0.1),
      box(0, -d / 2 + 0.08, h * 0.5, w * 0.72, 0.08, h * 0.5, "main", 0.04),
    ],
  },
  { type: "double_bed", group: "sleeping", w: 1.7, d: 2.1, h: 0.9, againstWall: true, parts: bed },
  { type: "single_bed", group: "sleeping", w: 1, d: 2.1, h: 0.8, againstWall: true, parts: bed },
  {
    type: "wardrobe",
    group: "sleeping",
    w: 1.8,
    d: 0.6,
    h: 2.1,
    againstWall: true,
    parts: (w, d, h) => cabinet(w, d, h, 0.6),
  },
  {
    type: "nightstand",
    group: "sleeping",
    w: 0.45,
    d: 0.4,
    h: 0.5,
    againstWall: true,
    parts: (w, d, h) => cabinet(w, d, h, 0.5, "wood"),
  },
  {
    type: "kitchen_counter",
    group: "kitchen",
    w: 1.8,
    d: 0.62,
    h: 0.9,
    againstWall: true,
    parts: counter,
  },
  {
    type: "kitchen_sink",
    group: "kitchen",
    w: 1,
    d: 0.62,
    h: 0.9,
    againstWall: true,
    parts: (w, d, h) => [
      ...counter(w, d, h),
      box(0, 0.02, h, Math.min(0.55, w * 0.6), d * 0.62, 0.005, "metal", 0.05),
      box(0, 0.02, h + 0.001, Math.min(0.45, w * 0.5), d * 0.48, 0.005, "water", 0.05),
      box(0, -d * 0.32, h, 0.04, 0.12, 0.25, "metal", 0.02),
    ],
  },
  {
    type: "stove",
    group: "kitchen",
    w: 0.6,
    d: 0.62,
    h: 0.9,
    againstWall: true,
    parts: (w, d, h) => [
      box(0, 0, 0, w, d, h - 0.01, "metal", 0.01),
      box(0, 0, h - 0.01, w - 0.02, d - 0.04, 0.012, "dark", 0.02),
      ...[
        [-1, -1, 0.17],
        [1, -1, 0.21],
        [1, 1, 0.17],
        [-1, 1, 0.21],
      ].map(([i, j, s]) =>
        round((i! * w) / 4.4, (j! * d) / 4.6, h + 0.002, s!, s!, 0.004, "metal"),
      ),
    ],
  },
  {
    type: "fridge",
    group: "kitchen",
    w: 0.6,
    d: 0.65,
    h: 1.85,
    againstWall: true,
    parts: (w, d, h) => [
      box(0, -0.02, 0, w, d - 0.04, h, "white", 0.02),
      box(0, d / 2 - 0.02, h * 0.36, w - 0.01, 0.04, h * 0.63, "white", 0.01),
      box(0, d / 2 - 0.02, 0.03, w - 0.01, 0.04, h * 0.31, "white", 0.01),
      box(-w / 2 + 0.06, d / 2 + 0.01, h * 0.42, 0.02, 0.03, h * 0.3, "metal", 0.01),
    ],
  },
  {
    type: "washing_machine",
    group: "bath",
    w: 0.6,
    d: 0.6,
    h: 0.85,
    againstWall: true,
    parts: (w, d, h) => [
      box(0, 0, 0, w, d, h, "white", 0.02),
      box(0, d / 2 - 0.05, h, w - 0.06, 0.06, 0.006, "metal", 0.01),
      round(0, -0.03, h, w * 0.55, d * 0.55, 0.006, "glass"),
    ],
  },
  {
    type: "toilet",
    group: "bath",
    w: 0.38,
    d: 0.68,
    h: 0.8,
    againstWall: true,
    parts: (w, d, h) => [
      box(0, -d / 2 + 0.09, 0, w, 0.18, h, "white", 0.03),
      box(0, 0.06, 0, w * 0.6, d * 0.55, h * 0.45, "white", 0.1),
      round(0, 0.1, h * 0.45, w, d * 0.68, 0.05, "white"),
      round(0, 0.1, h * 0.5 + 0.02, w * 0.62, d * 0.44, 0.005, "water"),
    ],
  },
  {
    type: "washbasin",
    group: "bath",
    w: 0.7,
    d: 0.48,
    h: 0.88,
    againstWall: true,
    parts: (w, d, h) => [
      box(0, 0, h * 0.45, w, d, h * 0.45, "main", 0.02),
      box(0, 0, h - 0.09, w, d, 0.09, "white", 0.06),
      box(0, 0.03, h, w * 0.7, d * 0.6, 0.004, "water", 0.1),
      box(0, -d / 2 + 0.06, h, 0.04, 0.1, 0.12, "metal", 0.02),
    ],
  },
  {
    type: "bathtub",
    group: "bath",
    w: 1.7,
    d: 0.75,
    h: 0.58,
    againstWall: true,
    parts: (w, d, h) => [
      box(0, 0, 0, w, d, h, "white", 0.06),
      box(0, 0, h, w - 0.14, d - 0.14, 0.004, "water", 0.22),
      box(-w / 2 + 0.05, 0, h, 0.06, 0.14, 0.1, "metal", 0.02),
    ],
  },
  {
    type: "shower",
    group: "bath",
    w: 0.9,
    d: 0.9,
    h: 2,
    againstWall: true,
    parts: (w, d, h) => [
      box(0, 0, 0, w, d, 0.05, "white", 0.02),
      round(0, 0, 0.05, 0.12, 0.12, 0.004, "metal"),
      box(0, d / 2 - 0.01, 0.05, w, 0.02, h - 0.05, "glass", 0),
      box(w / 2 - 0.01, 0, 0.05, 0.02, d, h - 0.05, "glass", 0),
      round(0, -d / 2 + 0.2, h - 0.06, 0.24, 0.24, 0.03, "metal"),
    ],
  },
  {
    type: "stairs",
    group: "other",
    w: 1,
    d: 3,
    h: 2.8,
    againstWall: false,
    // Goes up from the front (+y) to the back.
    parts: (w, d, h) => {
      const steps = Math.max(3, Math.round(h / 0.19));
      const depth = d / steps;
      const rise = h / steps;
      return Array.from({ length: steps }, (_, i) =>
        box(
          0,
          d / 2 - depth * (i + 0.5),
          Math.max(0, i * rise - 0.12),
          w,
          depth,
          Math.min(rise + 0.12, (i + 1) * rise),
          "wood",
          0,
        ),
      );
    },
  },
  {
    type: "plant",
    group: "other",
    w: 0.5,
    d: 0.5,
    h: 1.2,
    againstWall: false,
    parts: (w, d, h) => [
      round(0, 0, 0, w * 0.6, d * 0.6, h * 0.28, "main"),
      round(0, 0, h * 0.28, 0.04, 0.04, h * 0.3, "wood"),
      round(0, 0, h * 0.42, w, d, h * 0.34, "green"),
      round(w * 0.06, -d * 0.05, h * 0.7, w * 0.66, d * 0.66, h * 0.3, "green"),
    ],
  },
  {
    type: "car",
    group: "other",
    w: 1.8,
    d: 4.3,
    h: 1.45,
    againstWall: false,
    parts: (w, d, h) => [
      ...[
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([i, j]) => box(i! * (w / 2 - 0.1), j! * d * 0.31, 0, 0.2, 0.62, 0.6, "dark", 0.05)),
      box(0, 0, 0.22, w, d, h * 0.42, "main", 0.35),
      box(0, d * 0.05, h * 0.55, w * 0.86, d * 0.52, h * 0.36, "glass", 0.25),
      box(0, d * 0.07, h * 0.91, w * 0.8, d * 0.34, h * 0.09, "main", 0.2),
    ],
  },
];

const byType = new Map(FURNITURE.map((f) => [f.type, f]));

export const furnitureType = (type: string): FurnitureType | undefined => byType.get(type);

/** The parts of a piece. An unknown type from a newer version becomes a plain box. */
export function furnitureParts(f: Pick<Furniture, "type" | "w" | "d" | "h">): Part[] {
  const known = byType.get(f.type);
  return known ? known.parts(f.w, f.d, f.h) : [box(0, 0, 0, f.w, f.d, f.h, "main", 0.02)];
}
