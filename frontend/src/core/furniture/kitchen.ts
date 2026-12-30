/** Whole kitchens, islands, and more to choose from for each thing in a kitchen. */
import { hob, sink } from "./home.ts";
import {
  as,
  ball,
  box,
  cabinet,
  chairAt,
  counter,
  drawers,
  group,
  legs,
  mirror,
  noise,
  opens,
  peak,
  place,
  pot,
  rod,
  round,
  row,
  shelves,
  slope,
  times,
  type FurnitureType,
  type MakeParts,
  type Part,
  type Tone,
} from "./parts.ts";

const kitchen = group("kitchen");

/** How deep cabinets on the floor and on the wall are. */
const DEEP = 0.62;
const WALL_DEEP = 0.36;

/** One tone instead of another, for example a top of stone. */
const inTone = (parts: readonly Part[], from: Tone, to: Tone): Part[] =>
  parts.map((p) => (p.tone === from ? { ...p, tone: to } : p));

const stool = (x: number, y: number, h = 0.66): Part[] => [
  round(x, y, 0, 0.34, 0.34, 0.02, "metal"),
  rod(x, y, 0.02, h - 0.08, 0.04),
  round(x, y, h - 0.06, 0.36, 0.36, 0.06, "soft"),
];

const oven = (x: number, y: number, z: number, w: number, h: number): Part[] =>
  opens("flap", [
    box(x, y, z, w, 0.03, h, "dark", 0),
    box(x, y + 0.025, z + h * 0.86, w * 0.8, 0.03, 0.025, "metal", 0),
  ]);

/** A door from `x - w / 2` to `x + w / 2`, with a long handle. */
const tallDoor = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  side: "left" | "right",
  tone: Tone = "main",
  inside: Tone = "dark",
): Part[] =>
  opens(
    side,
    [
      box(x, y, z, w - 0.012, 0.035, h, tone, 0.01),
      box(
        x + (side === "left" ? 1 : -1) * (w / 2 - 0.05),
        y + 0.03,
        z + h * 0.3,
        0.02,
        0.03,
        h * 0.4,
        "metal",
        0.01,
      ),
    ],
    inside,
  );

const burner = (x: number, y: number, z: number, size: number): Part[] => [
  round(x, y, z, size * 0.5, size * 0.5, 0.02, "dark"),
  box(x, y, z + 0.02, size, 0.02, 0.018, "dark", 0),
  box(x, y, z + 0.02, 0.02, size, 0.018, "dark", 0),
];

const saucepan = (x: number, y: number, z: number, size: number, tone: Tone = "metal"): Part[] => [
  round(x, y, z, size, size, size * 0.55, tone),
  round(x, y, z + size * 0.55, size * 0.96, size * 0.96, 0.012, "glass"),
  ball(x, y, z + size * 0.56, 0.035, 0.035, 0.035, "dark"),
];

const chimney = (w: number, d: number, h: number, tone: Tone): Part[] => [
  box(0, 0, 0, w, d, 0.06, tone, 0.01),
  peak(0, 0, 0.06, w, d, h * 0.34, tone, 0.36),
  box(0, 0, 0.06 + h * 0.3, w * 0.32, d * 0.34, h * 0.7 - 0.06, tone, 0),
];

/** A round-edged fridge as in the fifties. */
const retro: MakeParts = (w, d, h) => [
  box(0, -0.02, 0.06, w, d - 0.06, h - 0.06, "main", 0.09),
  ...[-1, 1].map((i) => round(i * w * 0.36, d * 0.2, 0, 0.05, 0.05, 0.06, "metal")),
  ...opens(
    "right",
    [
      box(0, d / 2 - 0.04, 0.1, w - 0.03, 0.07, h * 0.62, "main", 0.05),
      box(-w * 0.36, d / 2, h * 0.5, 0.035, 0.05, 0.2, "metal", 0.02),
    ],
    "shade",
  ),
  ...opens(
    "right",
    [
      box(0, d / 2 - 0.04, h * 0.71, w - 0.03, 0.07, h * 0.26, "main", 0.05),
      box(-w * 0.36, d / 2, h * 0.76, 0.035, 0.05, 0.12, "metal", 0.02),
    ],
    "white",
  ),
];

/** Counters along the back wall and one side. `both` adds the other side. */
const corner = (w: number, d: number, h: number, both: boolean): Part[] => {
  const depth = Math.min(DEEP, d * 0.42, w * 0.3);
  const side = d - depth;
  const top = h - 0.04;
  const sides = both ? [-1, 1] : [1];
  return [
    box(0, -d / 2 + depth / 2 - 0.01, 0, w, depth - 0.04, top, "main", 0),
    ...as("top", [box(0, -d / 2 + depth / 2, top, w, depth, 0.04, "wood", 0.01)]),
    ...row(Math.max(2, Math.round((w - depth * 2) / 0.6)), w - depth * 2, (x, each, i) =>
      opens(i % 2 ? "right" : "left", [
        box(x, -d / 2 + depth - 0.025, 0.1, each - 0.02, 0.02, h - 0.2, "soft", 0),
      ]),
    ),
    ...sides.flatMap((i) => [
      box(i * (w / 2 - depth / 2 + 0.01), depth / 2, 0, depth - 0.04, side, top, "main", 0),
      ...as("top", [box(i * (w / 2 - depth / 2), depth / 2, top, depth, side, 0.04, "wood", 0.01)]),
      ...times(Math.max(1, Math.round(side / 0.6)), (k) => {
        const each = side / Math.max(1, Math.round(side / 0.6));
        const y = -d / 2 + depth + each * (k + 0.5);
        return as("front", [
          box(i * (w / 2 - depth + 0.02), y, 0.1, 0.02, each - 0.02, h - 0.2, "soft", 0),
        ]);
      }),
    ]),
  ];
};

const WALL_FROM = 1.45;

/** Cabinets on the wall, from one place to another. */
const above = (from: number, to: number, back: number, h: number, deep = WALL_DEEP): Part[] => {
  const w = to - from;
  return place(
    cabinet(w, deep, h - WALL_FROM, 0.6),
    (from + to) / 2,
    back + deep / 2,
    0,
    WALL_FROM,
  );
};

export const WHOLE_KITCHEN: readonly FurnitureType[] = [
  // Whole kitchens
  kitchen.wall("kitchen_row", [3.6, DEEP, 2.15], (w, d, h) => {
    const tall = Math.min(0.62, w * 0.2);
    const rest = w - tall;
    const x = tall / 2;
    const back = -d / 2;
    return [
      box(-w / 2 + tall / 2, -0.01, 0, tall, d - 0.04, h, "main", 0),
      ...tallDoor(-w / 2 + tall / 2, d / 2 - 0.02, 0.06, tall, h * 0.36, "left", "soft", "white"),
      ...tallDoor(-w / 2 + tall / 2, d / 2 - 0.02, h * 0.42, tall, h * 0.56, "left", "soft"),
      ...place(counter(rest, d, 0.9), x, 0),
      ...sink(x - rest * 0.24, 0.05, 0.9, 0.5, d * 0.6),
      ...hob(x + rest * 0.24, 0, 0.9, 0.58, d * 0.8),
      box(x, back + 0.01, 0.9, rest, 0.02, WALL_FROM - 0.9, "white", 0),
      ...above(-w / 2 + tall, x + rest * 0.24 - 0.32, back, h),
      ...above(x + rest * 0.24 + 0.32, w / 2, back, h),
      box(x + rest * 0.24, back + 0.22, 1.5, 0.6, 0.44, 0.06, "metal", 0.01),
      box(x + rest * 0.24, back + 0.14, 1.56, 0.24, 0.24, h - 1.56, "metal", 0),
    ];
  }),
  kitchen.wall("kitchen_l", [3, 2.4, 2.15], (w, d, h) => {
    const depth = Math.min(DEEP, d * 0.42, w * 0.3);
    const back = -d / 2;
    return [
      ...corner(w, d, 0.9, false),
      ...sink(-w * 0.24, back + depth * 0.56, 0.9, 0.5, depth * 0.58),
      ...place(hob(0, 0, 0.9, 0.58, depth * 0.8), w / 2 - depth / 2, d * 0.16, 90),
      ...above(-w / 2, w / 2, back, h),
    ];
  }),
  kitchen.wall("kitchen_u", [3.2, 2.4, 0.9], (w, d, h) => {
    const depth = Math.min(DEEP, d * 0.42, w * 0.3);
    return [
      ...corner(w, d, h, true),
      ...sink(0, -d / 2 + depth * 0.56, h, 0.6, depth * 0.58),
      ...place(hob(0, 0, h, 0.7, depth * 0.8), w / 2 - depth / 2, d * 0.14, 90),
    ];
  }),
  kitchen.wall("kitchenette", [1.2, 0.6, 2], (w, d, h) => [
    ...place(counter(w, d, 0.9), 0, 0),
    ...sink(-w * 0.24, 0.04, 0.9, w * 0.4, d * 0.6),
    box(w * 0.26, 0, 0.9, w * 0.36, d * 0.76, 0.012, "dark", 0.02),
    ...[-1, 1].map((j) => round(w * 0.26, j * d * 0.19, 0.912, 0.18, 0.18, 0.004, "metal")),
    ...above(-w / 2, w / 2, -d / 2, h, Math.min(WALL_DEEP, d * 0.6)),
  ]),
  kitchen.wall("tall_unit_wall", [2.4, DEEP, 2.2], (w, d, h) => {
    const front = d / 2 - 0.02;
    return [
      box(0, -0.01, 0, w, d - 0.04, h, "main", 0),
      ...row(4, w, (x, each, i) =>
        i === 1
          ? [
              ...oven(x, front, h * 0.36, each - 0.02, h * 0.23),
              ...oven(x, front, h * 0.6, each - 0.02, h * 0.17),
              box(x, front, 0.05, each - 0.012, 0.03, h * 0.29, "soft", 0),
              box(x, front, h * 0.79, each - 0.012, 0.03, h * 0.19, "soft", 0),
            ]
          : tallDoor(x, front, 0.05, each, h - 0.09, i % 2 ? "right" : "left", "soft"),
      ),
    ];
  }),

  // Counters
  kitchen.wall("handleless_counter", [1.8, DEEP, 0.9], (w, d, h) => [
    box(0, -0.03, 0, w - 0.04, d - 0.1, 0.1, "dark", 0),
    box(0, -0.02, 0.1, w, d - 0.05, h - 0.12, "main", 0),
    box(0, d / 2 - 0.05, h * 0.86, w, 0.03, 0.045, "dark", 0),
    ...row(Math.max(1, Math.round(w / 0.9)), w, (x, each) =>
      [0, 1].flatMap((j) =>
        opens("drawer", [
          box(
            x,
            d / 2 - 0.025,
            0.11 + j * h * 0.4,
            each - 0.008,
            0.03,
            h * (j ? 0.32 : 0.39),
            "main",
            0,
          ),
        ]),
      ),
    ),
    box(0, 0, h - 0.02, w, d, 0.02, "dark", 0),
  ]),
  kitchen.wall("country_counter", [1.8, DEEP, 0.92], (w, d, h) => [
    box(0, -0.01, 0.06, w, d - 0.05, h - 0.1, "main", 0),
    ...[-1, 1].flatMap((i) => [box(i * (w / 2 - 0.03), d / 2 - 0.05, 0, 0.06, 0.06, h, "main", 0)]),
    ...row(Math.max(1, Math.round(w / 0.6)), w - 0.08, (x, each, i) => [
      ...opens(i % 2 ? "right" : "left", [
        box(x, d / 2 - 0.03, 0.1, each - 0.02, 0.025, h * 0.56, "main", 0),
        box(x, d / 2 - 0.015, 0.16, each - 0.13, 0.012, h * 0.56 - 0.12, "soft", 0),
        ball(
          x + (i % 2 ? -1 : 1) * each * 0.4,
          d / 2 + 0.005,
          h * 0.4,
          0.035,
          0.03,
          0.035,
          "metal",
        ),
      ]),
      ...opens("drawer", [
        box(x, d / 2 - 0.03, h * 0.74, each - 0.02, 0.025, h * 0.18, "main", 0),
        ball(x, d / 2 + 0.005, h * 0.81, 0.035, 0.03, 0.035, "metal"),
      ]),
    ]),
    box(0, 0, h - 0.05, w, d, 0.05, "wood", 0.02),
  ]),
  kitchen.wall("stone_counter", [2.4, DEEP, 0.92], (w, d, h) => [
    ...inTone(counter(w - 0.08, d, h), "wood", "white"),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.02), 0, 0, 0.04, d, h, "white", 0)),
    box(0, -d / 2 + 0.01, h, w, 0.02, 0.1, "white", 0),
  ]),
  kitchen.wall("peninsula", [2, 1, 0.92], (w, d, h) => [
    box(0, -d * 0.16, 0, w - 0.04, d * 0.62, h - 0.05, "main", 0),
    box(0, 0, h - 0.05, w, d, 0.05, "wood", 0.02),
    box(w / 2 - 0.03, 0, 0, 0.06, d * 0.98, h - 0.05, "wood", 0),
    ...row(Math.max(2, Math.floor(w / 0.65)), w - 0.2, (x) => stool(x, d / 2 - 0.2)),
  ]),
  kitchen.wall("open_corner_shelf", [0.35, DEEP, 0.9], (w, d, h) =>
    times(4, (i) => [
      box(0, 0, i * (h - 0.04) * 0.333, w, d, 0.04, "wood", 0.14),
      ...(i < 3
        ? [pot(0, d * (i % 2 ? 0.16 : -0.1), i * h * 0.32 + 0.04, 0.16, 0.16, h * 0.17, "main")]
        : []),
    ]).concat(rod(-w / 2 + 0.03, -d / 2 + 0.03, 0, h - 0.04, 0.05, "wood")),
  ),

  // Islands
  kitchen.free("stone_island", [2.4, 1.1, 0.92], (w, d, h) => [
    box(0, 0, h - 0.06, w, d, 0.06, "white", 0),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.03), 0, 0, 0.06, d, h - 0.06, "white", 0)),
    ...place(drawers(3, (w - 0.14) / 2, d * 0.62, h - 0.06), -(w - 0.14) / 4, -d * 0.12, 180),
    ...place(drawers(3, (w - 0.14) / 2, d * 0.62, h - 0.06), (w - 0.14) / 4, -d * 0.12, 180),
  ]),
  kitchen.free("island_with_sink", [2.2, 1, 0.92], (w, d, h) => [
    ...cabinet(w - 0.08, d - 0.1, h - 0.05, 0.6),
    box(0, 0, h - 0.05, w, d, 0.05, "wood", 0.02),
    ...sink(-w * 0.2, d * 0.04, h, 0.62, d * 0.44),
    box(w * 0.24, 0, h, 0.44, 0.3, 0.025, "sand", 0.02),
    ball(w * 0.2, 0, h + 0.025, 0.08, 0.08, 0.07, "red"),
    ball(w * 0.27, 0.04, h + 0.025, 0.12, 0.05, 0.045, "green"),
  ]),
  kitchen.free("island_with_hob", [2.2, 1, 0.92], (w, d, h) => [
    ...cabinet(w - 0.08, d - 0.1, h - 0.05, 0.6),
    box(0, 0, h - 0.05, w, d, 0.05, "wood", 0.02),
    ...hob(0, 0, h, 0.8, d * 0.52),
    box(0, 0, h + 0.012, 0.1, d * 0.46, 0.006, "metal", 0),
    ...saucepan(-0.2, d * 0.12, h + 0.016, 0.22),
  ]),
  kitchen.free("island_with_table", [2.6, 1.9, 0.92], (w, d, h) => {
    const long = w * 0.46;
    const top = 0.75;
    return [
      ...place(cabinet(long - 0.06, 0.9, h - 0.05, 0.6), -w / 2 + long / 2, 0),
      ...as("top", [box(-w / 2 + long / 2, 0, h - 0.05, long, 0.96, 0.05, "white", 0.02)]),
      ...hob(-w / 2 + long / 2, 0, h, 0.6, 0.52),
      box(w / 2 - (w - long) / 2, 0, top - 0.05, w - long, 0.92, 0.05, "wood", 0.02),
      box(w / 2 - 0.1, 0, 0, 0.08, 0.8, top - 0.05, "wood", 0),
      ...[-1, 1].flatMap((j) =>
        row(2, w - long, (x) =>
          chairAt(-w / 2 + long + (w - long) / 2 + x, j * (d / 2 - 0.24), j < 0 ? 0 : 180),
        ),
      ),
    ];
  }),
  kitchen.free("round_island", [2.2, 1.1, 0.92], (w, d, h) => {
    const side = w - d;
    return [
      ...[-1, 1].flatMap((i) => [
        round((i * side) / 2, 0, 0, d * 0.86, d * 0.86, h - 0.05, "main"),
        ...as("top", [round((i * side) / 2, 0, h - 0.05, d, d, 0.05, "white")]),
      ]),
      box(0, 0, 0, side, d * 0.86, h - 0.05, "main", 0),
      ...as("top", [box(0, 0, h - 0.05, side, d, 0.05, "white", 0)]),
      ...times(9, (k) =>
        box(((k - 4) * side) / 9, d * 0.43, 0.04, 0.02, 0.02, h - 0.12, "soft", 0),
      ),
    ];
  }),
  kitchen.free("butcher_block", [0.8, 0.6, 0.9], (w, d, h) => [
    ...legs(w - 0.06, d - 0.06, h - 0.12, 0.07),
    box(0, 0, h * 0.2, w - 0.1, d - 0.1, 0.03, "wood", 0),
    ...row(5, w, (x, each, i) =>
      box(x, 0, h - 0.12, each - 0.004, d, 0.12, i % 2 ? "sand" : "wood", 0),
    ),
    pot(-w * 0.16, 0, h * 0.2 + 0.03, 0.26, 0.26, 0.18, "metal"),
    box(w * 0.2, 0, h * 0.2 + 0.03, 0.24, 0.3, 0.2, "sand", 0.02),
  ]),
  kitchen.free("kitchen_trolley", [0.8, 0.45, 0.88], (w, d, h) => [
    ...legs(w - 0.02, d - 0.02, h - 0.04, 0.035, "metal").map((p) => ({
      ...p,
      z: 0.07,
      h: p.h - 0.07,
    })),
    ...[-1, 1].flatMap((i) =>
      [-1, 1].map((j) => ball(i * (w / 2 - 0.05), j * (d / 2 - 0.05), 0, 0.04, 0.07, 0.07, "dark")),
    ),
    ...[0.16, 0.48].map((z) => box(0, 0, h * z, w - 0.04, d - 0.04, 0.025, "main", 0)),
    box(0, 0, h - 0.04, w, d, 0.04, "wood", 0.02),
    ...row(3, w * 0.8, (x, _each, i) =>
      round(x, 0, h * 0.16 + 0.025, 0.08, 0.08, 0.26, (["green", "brick", "dark"] as const)[i]!),
    ),
    ...row(2, w * 0.8, (x) => pot(x, 0, h * 0.48 + 0.025, 0.24, 0.24, 0.14, "soft")),
  ]),

  // Sinks
  kitchen.wall("farmhouse_sink", [0.8, 0.64, 0.92], (w, d, h) => [
    box(0, -0.01, 0, w, d - 0.06, h * 0.72, "main", 0),
    ...row(2, w, (x, each, i) =>
      opens(i ? "right" : "left", [
        box(x, d / 2 - 0.04, 0.08, each - 0.015, 0.025, h * 0.6, "soft", 0),
      ]),
    ),
    ...as("top", [box(0, -d * 0.06, h * 0.72, w, d * 0.88, h * 0.25, "wood", 0)]),
    box(0, d * 0.05, h * 0.7, w * 0.86, d * 0.9, h * 0.3, "white", 0.03),
    box(0, d * 0.05, h, w * 0.76, d * 0.76, 0.004, "water", 0.03),
    rod(0, -d * 0.42, h * 0.97, 0.28, 0.035),
    box(0, -d * 0.3, h * 0.97 + 0.25, 0.028, d * 0.28, 0.028, "metal", 0),
    ...[-1, 1].map((i) => round(i * 0.09, -d * 0.42, h * 0.97, 0.05, 0.05, 0.07, "metal")),
  ]),
  kitchen.wall("round_sink", [1, DEEP, 0.9], (w, d, h) => [
    ...counter(w, d, h),
    round(-w * 0.2, 0.03, h, 0.44, 0.44, 0.006, "metal"),
    round(-w * 0.2, 0.03, h + 0.002, 0.37, 0.37, 0.006, "water"),
    round(w * 0.22, 0.03, h, 0.36, 0.36, 0.006, "metal"),
    rod(0, -d * 0.36, h, 0.3, 0.035),
    box(-w * 0.09, -d * 0.24, h + 0.28, 0.2, 0.028, 0.028, "metal", 0),
  ]),
  kitchen.wall("corner_sink", [1, 1, 0.9], (w, d, h) =>
    mirror([
      box(0, -d * 0.19, 0, w, d * 0.58, h - 0.04, "main", 0),
      box(w * 0.19, 0, 0, w * 0.58, d, h - 0.04, "main", 0),
      ...as("top", [
        box(0, -d * 0.19, h - 0.04, w, d * 0.62, 0.04, "wood", 0),
        box(w * 0.19, 0, h - 0.04, w * 0.62, d, 0.04, "wood", 0),
      ]),
      ...place(sink(0, 0, h, 0.5, 0.36), w * 0.16, -d * 0.16, 45),
    ]),
  ),

  // Cooking
  kitchen.wall("oven_counter", [0.6, DEEP, 0.9], (w, d, h) => [
    box(0, -0.01, 0, w, d - 0.04, h - 0.04, "main", 0),
    ...oven(0, d / 2 - 0.02, h * 0.14, w - 0.02, h * 0.56),
    box(0, d / 2 - 0.02, h * 0.72, w - 0.02, 0.03, h * 0.18, "metal", 0),
    ...row(4, w * 0.8, (x) => ball(x, d / 2, h * 0.78, 0.04, 0.035, 0.04, "dark")),
    box(0, 0, h - 0.04, w, d, 0.04, "wood", 0),
    ...hob(0, 0, h, w * 0.94, d * 0.82),
  ]),
  kitchen.wall("gas_hob_counter", [0.9, DEEP, 0.9], (w, d, h) => [
    ...counter(w, d, h),
    box(0, 0, h, w * 0.86, d * 0.8, 0.012, "metal", 0.02),
    ...[-1, 1].flatMap((i) =>
      [-1, 1].flatMap((j) => burner(i * w * 0.28, j * d * 0.19, h + 0.012, 0.2)),
    ),
    ...burner(0, 0, h + 0.012, 0.25),
    ...row(5, w * 0.5, (x) => round(x, d * 0.35, h + 0.012, 0.035, 0.035, 0.03, "dark")),
  ]),
  kitchen.wall("downdraft_hob", [0.9, DEEP, 0.9], (w, d, h) => [
    ...counter(w, d, h),
    box(0, 0, h, w * 0.92, d * 0.84, 0.01, "dark", 0.02),
    ...[-1, 1].flatMap((i) =>
      [-1, 1].map((j) => round(i * w * 0.29, j * d * 0.2, h + 0.01, 0.21, 0.21, 0.003, "metal")),
    ),
    round(0, 0, h + 0.01, 0.16, 0.16, 0.01, "metal"),
    round(0, 0, h + 0.02, 0.1, 0.1, 0.004, "dark"),
  ]),
  kitchen.wall("cast_iron_cooker", [1, 0.68, 0.94], (w, d, h) => [
    box(0, -0.01, 0, w, d - 0.06, 0.08, "dark", 0),
    box(0, -0.01, 0.08, w, d - 0.05, h - 0.11, "main", 0.03),
    ...[0, 1].flatMap((i) =>
      [0, 1].flatMap((j) =>
        opens(i ? "right" : "left", [
          box(
            (i - 0.5) * w * 0.47,
            d / 2 - 0.03,
            0.13 + j * h * 0.38,
            w * 0.42,
            0.035,
            h * 0.32,
            "main",
            0.03,
          ),
          ball((i - 0.5) * w * 0.12, d / 2, 0.26 + j * h * 0.38, 0.05, 0.05, 0.05, "metal"),
        ]),
      ),
    ),
    box(0, 0, h - 0.03, w, d - 0.02, 0.03, "dark", 0.02),
    box(0, d / 2 - 0.0, h - 0.1, w * 0.92, 0.03, 0.03, "metal", 0.01),
    ...[-1, 1].flatMap((i) => [
      round(i * w * 0.24, -0.02, h, 0.36, 0.36, 0.05, "metal", 0.9),
      box(i * w * 0.24, d * 0.2, h + 0.04, 0.03, 0.12, 0.03, "metal", 0.01),
    ]),
  ]),
  kitchen.wall(
    "built_in_oven",
    [0.6, 0.56, 0.6],
    (w, d, h) => [
      box(0, -0.02, 0, w, d - 0.04, h, "metal", 0),
      ...oven(0, d / 2 - 0.02, 0.02, w - 0.02, h * 0.76),
      box(0, d / 2 - 0.02, h * 0.82, w - 0.02, 0.03, h * 0.16, "dark", 0),
      box(0, d / 2, h * 0.86, w * 0.3, 0.012, h * 0.08, "screen", 0),
    ],
    0.7,
  ),

  // Hoods
  kitchen.wall("chimney_hood", [0.9, 0.5, 0.85], (w, d, h) => chimney(w, d, h, "metal"), 1.55),
  kitchen.wall(
    "country_hood",
    [1.2, 0.56, 1],
    (w, d, h) => [
      box(0, 0, 0, w, d, 0.1, "wood", 0),
      peak(0, 0, 0.1, w * 0.96, d * 0.96, h * 0.6, "main", 0.45),
      box(0, 0, 0.1 + h * 0.58, w * 0.44, d * 0.44, h * 0.42 - 0.1, "main", 0),
      ...row(3, w * 0.7, (x, _each, i) =>
        round(x, d * 0.42, 0.1, 0.08, 0.08, 0.1, (["white", "brick", "metal"] as const)[i]!),
      ),
    ],
    1.5,
  ),
  kitchen.wall(
    "slanted_hood",
    [0.8, 0.42, 0.85],
    (w, d, h) => [
      slope(0, 0, h * 0.02, w, d * 0.8, 0.05, h * 0.5, "dark"),
      box(0, -d * 0.3, h * 0.34, w * 0.4, d * 0.36, h * 0.66, "metal", 0),
      box(0, d * 0.36, 0, w * 0.5, 0.03, 0.03, "screen", 0),
    ],
    1.4,
  ),
  kitchen.free(
    "ceiling_hood",
    [1.2, 0.7, 0.12],
    (w, d, h) => [
      box(0, 0, 0.02, w, d, h - 0.02, "white", 0.01),
      box(0, 0, 0, w * 0.76, d * 0.6, 0.02, "metal", 0.01),
      ...[-1, 1].map((i) => box(i * w * 0.44, 0, 0, 0.05, d * 0.6, 0.02, "yellow", 0)),
    ],
    2.38,
  ),

  // Cooling
  kitchen.wall("retro_fridge", [0.6, 0.68, 1.6], retro),
  kitchen.wall("french_door_fridge", [0.92, 0.74, 1.8], (w, d, h) => [
    box(0, -0.02, 0, w, d - 0.04, h, "metal", 0.02),
    ...tallDoor(-w / 4, d / 2 - 0.02, h * 0.42, w / 2, h * 0.56, "left", "metal", "shade"),
    ...tallDoor(w / 4, d / 2 - 0.02, h * 0.42, w / 2, h * 0.56, "right", "metal", "shade"),
    ...[0, 1].flatMap((j) =>
      opens(
        "drawer",
        [
          box(0, d / 2 - 0.02, 0.05 + j * h * 0.19, w - 0.01, 0.04, h * 0.18, "metal", 0.01),
          box(0, d / 2 + 0.02, 0.05 + h * (0.14 + j * 0.19), w * 0.8, 0.03, 0.02, "dark", 0),
        ],
        "white",
      ),
    ),
  ]),
  kitchen.wall("glass_door_fridge", [0.6, 0.65, 1.85], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.02), -0.02, 0, 0.04, d - 0.04, h, "dark", 0)),
    box(0, -d / 2 + 0.015, 0, w, 0.03, h, "white", 0),
    box(0, -0.02, 0, w, d - 0.04, 0.1, "dark", 0),
    box(0, -0.02, h - 0.08, w, d - 0.04, 0.08, "dark", 0),
    ...times(4, (j) => [
      box(0, -0.03, 0.1 + j * h * 0.22, w - 0.08, d - 0.12, 0.012, "metal", 0),
      ...row(5, w * 0.8, (x, _each, i) =>
        round(
          x,
          d * 0.2,
          0.112 + j * h * 0.22,
          0.07,
          0.07,
          h * (0.1 + noise(i + j * 3) * 0.05),
          (["green", "red", "yellow", "white", "main"] as const)[(i + j) % 5]!,
        ),
      ),
    ]),
    ...opens(
      "right",
      [
        box(0, d / 2 - 0.02, 0.03, w - 0.01, 0.03, h - 0.06, "glass", 0),
        box(-w * 0.44, d / 2 + 0.01, h * 0.36, 0.02, 0.03, h * 0.3, "metal", 0),
      ],
      null,
    ),
  ]),
  kitchen.wall("small_fridge", [0.55, 0.58, 0.85], (w, d, h) => [
    box(0, -0.02, 0, w, d - 0.04, h - 0.03, "white", 0.01),
    ...tallDoor(0, d / 2 - 0.02, 0.04, w, h - 0.1, "right", "white", "shade"),
    box(0, 0, h - 0.03, w, d, 0.03, "white", 0.01),
  ]),
  kitchen.wall("built_in_fridge", [0.6, DEEP, 2.1], (w, d, h) => [
    box(0, -0.01, 0, w, d - 0.04, h, "main", 0),
    ...tallDoor(0, d / 2 - 0.02, 0.08, w, h * 0.32, "right", "soft", "white"),
    ...tallDoor(0, d / 2 - 0.02, h * 0.37, w, h * 0.61, "right", "soft", "shade"),
  ]),
  kitchen.wall("ice_maker", [0.45, 0.55, 0.85], (w, d, h) => [
    box(0, -0.02, 0, w, d - 0.04, h, "metal", 0.01),
    box(0, d / 2 - 0.02, 0.03, w - 0.04, 0.03, h * 0.3, "dark", 0),
    ...times(3, (i) => box(0, d / 2, 0.06 + i * h * 0.08, w * 0.7, 0.012, 0.02, "metal", 0)),
    ...opens(
      "lid",
      [
        slope(0, d / 2 - 0.05, h * 0.4, w - 0.04, 0.08, h * 0.34, 0.1, "metal"),
        box(0, d / 2 + 0.01, h * 0.42, w * 0.5, 0.02, 0.025, "dark", 0),
      ],
      "glass",
    ),
  ]),

  // Tall cabinets
  kitchen.wall("coffee_tower", [0.6, DEEP, 2.1], (w, d, h) => {
    const front = d / 2 - 0.02;
    return [
      box(0, -0.01, 0, w, d - 0.04, h, "main", 0),
      box(0, front, h * 0.42, w - 0.02, 0.03, h * 0.22, "dark", 0),
      box(0, front + 0.02, h * 0.58, w * 0.7, 0.012, h * 0.045, "screen", 0),
      box(0, front + 0.02, h * 0.5, 0.12, 0.05, 0.05, "metal", 0.01),
      round(0, front + 0.02, h * 0.43, 0.08, 0.08, 0.08, "white"),
      ...oven(0, front, h * 0.65, w - 0.02, h * 0.17),
      ...opens("drawer", [box(0, front, h * 0.33, w - 0.02, 0.03, h * 0.08, "soft", 0)]),
      ...tallDoor(0, front, 0.05, w, h * 0.27, "left", "soft"),
      ...tallDoor(0, front, h * 0.83, w, h * 0.15, "left", "soft"),
    ];
  }),
  kitchen.wall("pull_out_pantry", [0.3, DEEP, 2.1], (w, d, h) => [
    box(0, -0.01, 0, w, d - 0.04, h, "main", 0),
    ...opens("drawer", [
      box(0, d / 2 - 0.02, 0.05, w - 0.012, 0.035, h - 0.09, "soft", 0),
      box(0, d / 2 + 0.01, h * 0.38, 0.02, 0.03, h * 0.24, "metal", 0.01),
    ]),
  ]),
  kitchen.wall("corner_pantry", [1, 1, 2.1], (w, d, h) =>
    mirror([
      box(0, -d * 0.24, 0, w, d * 0.52, h, "main", 0),
      box(w * 0.24, 0, 0, w * 0.52, d, h, "main", 0),
      {
        ...box(-w * 0.12, d * 0.12, 0, Math.min(w, d) * 0.66, 0.24, h, "main", 0),
        turn: 45,
      },
      {
        ...box(-w * 0.21, d * 0.21, 0.06, Math.min(w, d) * 0.56, 0.02, h - 0.12, "soft", 0),
        turn: 45,
      },
      ball(-w * 0.1, d * 0.35, h * 0.46, 0.05, 0.05, 0.05, "metal"),
    ]),
  ),
  kitchen.wall("kitchen_dresser", [1.2, 0.5, 2], (w, d, h) => [
    ...place(cabinet(w, d, h * 0.44, 0.6, "main"), 0, 0),
    box(0, 0, h * 0.44, w, d, 0.04, "wood", 0.01),
    ...place(shelves(w * 0.94, d * 0.56, h * 0.54, 3, false), 0, -d * 0.2, 0, h * 0.44 + 0.04),
    ...times(3, (j) =>
      row(6, w * 0.84, (x, _each, i) =>
        (i + j) % 2
          ? round(x, -d * 0.18, h * (0.5 + j * 0.178), 0.09, 0.09, 0.1, "white")
          : ball(x, -d * 0.3, h * (0.5 + j * 0.178), 0.17, 0.04, 0.17, j % 2 ? "main" : "white"),
      ),
    ),
  ]),

  // On the wall
  kitchen.wall(
    "glass_wall_cabinet",
    [0.8, WALL_DEEP, 0.7],
    (w, d, h) => [
      ...shelves(w, d - 0.04, h, 2, false),
      ...times(2, (j) =>
        row(5, w * 0.84, (x, _each, i) =>
          round(x, 0, j * h * 0.48 + 0.03, 0.08, 0.08, 0.13, (i + j) % 2 ? "white" : "main"),
        ),
      ),
      ...row(2, w, (x, each, i) =>
        opens(
          i ? "right" : "left",
          [
            box(x, d / 2 - 0.015, 0, each - 0.01, 0.02, h, "glass", 0),
            box(x + (i ? -1 : 1) * each * 0.44, d / 2, h * 0.06, 0.018, 0.025, 0.14, "metal", 0),
          ],
          null,
        ),
      ),
    ],
    WALL_FROM,
  ),
  kitchen.wall(
    "lift_wall_cabinet",
    [0.9, WALL_DEEP, 0.4],
    (w, d, h) => [
      box(0, -0.01, 0, w, d - 0.03, h, "main", 0),
      ...opens("lid", [
        box(0, d / 2 - 0.015, 0.01, w - 0.012, 0.025, h - 0.02, "soft", 0),
        box(0, d / 2 + 0.005, 0.03, w * 0.4, 0.02, 0.02, "metal", 0),
      ]),
    ],
    1.75,
  ),
  kitchen.wall(
    "corner_wall_cabinet",
    [0.65, 0.65, 0.7],
    (w, d, h) =>
      mirror([
        box(0, -d * 0.23, 0, w, d * 0.54, h, "main", 0),
        box(w * 0.23, 0, 0, w * 0.54, d, h, "main", 0),
        {
          ...box(-w * 0.13, d * 0.13, 0.01, Math.min(w, d) * 0.56, 0.02, h - 0.02, "soft", 0),
          turn: 45,
        },
        {
          ...box(-w * 0.08, d * 0.08, 0, Math.min(w, d) * 0.62, 0.12, h, "main", 0),
          turn: 45,
        },
      ]),
    WALL_FROM,
  ),
  kitchen.wall(
    "plate_rack",
    [0.8, 0.3, 0.5],
    (w, d, h) => [
      ...[-1, 1].map((i) => box(i * (w / 2 - 0.015), 0, 0, 0.03, d, h, "wood", 0)),
      ...[0, 0.55].map((z) => box(0, 0, h * z, w, d, 0.025, "wood", 0)),
      box(0, 0, h - 0.025, w, d, 0.025, "wood", 0),
      ...row(9, w * 0.88, (x, _each, i) =>
        ball(x, 0, 0.025, 0.025, d * 0.84, h * 0.44, i % 3 ? "white" : "main"),
      ),
      ...row(5, w * 0.8, (x) => round(x, 0, h * 0.55 + 0.025, 0.09, 0.09, h * 0.2, "white")),
    ],
    1.5,
  ),
  kitchen.wall(
    "utensil_rail",
    [0.8, 0.14, 0.4],
    (w, d, h) => [
      box(0, 0, h - 0.03, w, 0.02, 0.02, "metal", 0),
      ...[-1, 1].map((i) =>
        box(i * w * 0.46, -d * 0.24, h - 0.04, 0.03, d * 0.5, 0.04, "metal", 0),
      ),
      ...row(6, w * 0.84, (x, _each, i) => [
        rod(x, 0.012, h * 0.3, h * 0.64, 0.012, i % 2 ? "wood" : "metal"),
        ball(
          x,
          0.012,
          h * (0.04 + noise(i) * 0.1),
          0.075,
          0.03,
          h * 0.3,
          i % 2 ? "wood" : i % 3 ? "metal" : "dark",
        ),
      ]),
    ],
    1.2,
  ),
  kitchen.wall(
    "spice_rack",
    [0.5, 0.1, 0.4],
    (w, d, h) => [
      box(0, -d / 2 + 0.008, 0, w, 0.016, h, "wood", 0),
      ...times(3, (j) => [
        box(0, 0, j * h * 0.33, w, d, 0.015, "wood", 0),
        ...row(7, w * 0.92, (x, _each, i) => [
          round(
            x,
            0,
            j * h * 0.33 + 0.015,
            0.045,
            0.045,
            h * 0.16,
            (["brick", "yellow", "green", "red", "sand"] as const)[(i + j * 2) % 5]!,
          ),
          round(x, 0, j * h * 0.33 + 0.015 + h * 0.16, 0.047, 0.047, h * 0.04, "dark"),
        ]),
      ]),
    ],
    1.3,
  ),
];

const ON_TOP = 0.9;

/** Things that stand on a counter. */
const small = (
  type: string,
  size: readonly [w: number, d: number, h: number],
  parts: MakeParts,
): FurnitureType => kitchen.free(type, size, parts, ON_TOP);

export const KITCHEN_THINGS: readonly FurnitureType[] = [
  small("air_fryer", [0.28, 0.34, 0.32], (w, d, h) => [
    box(0, -d * 0.04, 0, w, d * 0.86, h, "dark", 0.08),
    ...opens("drawer", [
      box(0, d * 0.36, h * 0.08, w * 0.84, d * 0.14, h * 0.5, "metal", 0.03),
      box(0, d * 0.45, h * 0.3, 0.04, d * 0.12, 0.05, "metal", 0.01),
    ]),
    box(0, d * 0.38, h * 0.7, w * 0.6, 0.02, h * 0.16, "screen", 0),
  ]),
  small("blender", [0.2, 0.2, 0.42], (w, d, h) => [
    round(0, 0, 0, w * 0.9, d * 0.9, h * 0.3, "main", 0.8),
    round(0, 0, h * 0.3, w * 0.56, d * 0.56, h * 0.6, "glass", 1.35),
    round(0, 0, h * 0.32, w * 0.5, d * 0.5, h * 0.3, "bloom", 1.15),
    round(0, 0, h * 0.9, w * 0.76, d * 0.76, h * 0.1, "dark"),
    box(0, d * 0.42, h * 0.1, 0.04, 0.02, 0.04, "metal", 0),
  ]),
  small("rice_cooker", [0.28, 0.3, 0.26], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.7, "white"),
    ball(0, 0, h * 0.42, w, d, h * 0.56, "white"),
    box(0, d * 0.46, h * 0.2, w * 0.4, 0.03, h * 0.3, "dark", 0.01),
  ]),
  small("food_processor", [0.28, 0.24, 0.42], (w, d, h) => [
    box(0, 0, 0, w * 0.9, d * 0.96, h * 0.3, "white", 0.05),
    round(0, 0, h * 0.3, w * 0.74, d * 0.86, h * 0.42, "glass", 1.1),
    round(0, 0, h * 0.72, w * 0.82, d * 0.94, h * 0.05, "white"),
    round(w * 0.12, 0, h * 0.77, 0.08, 0.08, h * 0.23, "glass"),
    rod(0, 0, h * 0.3, h * 0.3, 0.03),
  ]),
  small("juicer", [0.24, 0.26, 0.4], (w, d, h) => [
    box(0, -d * 0.12, 0, w * 0.7, d * 0.7, h * 0.5, "metal", 0.04),
    round(0, 0, h * 0.5, w * 0.84, d * 0.84, h * 0.22, "glass"),
    round(0, 0, h * 0.72, w * 0.4, d * 0.4, h * 0.28, "dark"),
    round(0, d * 0.36, 0, 0.08, 0.08, h * 0.26, "fire"),
  ]),
  small("sandwich_maker", [0.32, 0.3, 0.12], (w, d, h) => [
    box(0, 0, 0, w, d * 0.9, h * 0.46, "dark", 0.04),
    ...opens("lid", [
      box(0, 0, h * 0.5, w, d * 0.9, h * 0.46, "metal", 0.04),
      box(0, d * 0.46, h * 0.5, w * 0.4, 0.04, h * 0.2, "dark", 0.01),
    ]),
  ]),
  small("soda_maker", [0.16, 0.24, 0.42], (w, d, h) => [
    box(0, -d * 0.22, 0, w * 0.9, d * 0.5, h, "main", 0.05),
    box(0, d * 0.1, 0, w * 0.9, d * 0.7, 0.03, "main", 0.05),
    box(0, d * 0.1, h * 0.84, w * 0.84, d * 0.6, h * 0.16, "main", 0.05),
    round(0, d * 0.16, 0.03, 0.09, 0.09, h * 0.56, "water"),
    round(0, d * 0.16, 0.03 + h * 0.56, 0.04, 0.04, h * 0.2, "dark"),
  ]),
  small("filter_coffee_machine", [0.24, 0.26, 0.36], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.12, "dark", 0.03),
    box(0, -d * 0.32, h * 0.1, w * 0.9, d * 0.34, h * 0.86, "dark", 0.03),
    box(0, 0, h * 0.72, w * 0.9, d * 0.9, h * 0.28, "main", 0.03),
    round(0, d * 0.12, h * 0.13, w * 0.62, w * 0.62, h * 0.36, "glass"),
    round(0, d * 0.12, h * 0.14, w * 0.56, w * 0.56, h * 0.2, "brick"),
    box(0, d * 0.44, h * 0.2, 0.025, 0.03, h * 0.24, "dark", 0.01),
  ]),
  small("espresso_maker", [0.36, 0.42, 0.42], (w, d, h) => [
    box(0, -d * 0.16, 0, w, d * 0.66, h * 0.9, "metal", 0.02),
    box(0, d * 0.22, 0, w * 0.96, d * 0.52, h * 0.16, "metal", 0.01),
    box(0, d * 0.18, h * 0.62, w, d * 0.4, h * 0.28, "metal", 0.02),
    round(0, d * 0.24, h * 0.5, 0.09, 0.09, h * 0.13, "dark"),
    box(0, d * 0.4, h * 0.52, 0.035, d * 0.2, 0.03, "wood", 0.01),
    rod(w * 0.38, d * 0.3, h * 0.24, h * 0.4, 0.015),
    ...row(4, w * 0.8, (x, _each, i) =>
      round(x, -d * 0.14, h * 0.9, 0.07, 0.07, h * 0.1, i % 2 ? "white" : "main"),
    ),
  ]),
  small("coffee_grinder", [0.14, 0.18, 0.36], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.62, "main", 0.03),
    round(0, 0, h * 0.62, w * 0.6, w * 0.6, h * 0.34, "glass", 1.5),
    round(0, 0, h * 0.64, w * 0.54, w * 0.54, h * 0.16, "brick", 1.3),
    round(0, 0, h * 0.96, w * 0.92, w * 0.92, h * 0.04, "dark"),
  ]),
  small("knife_block", [0.12, 0.2, 0.34], (w, d, h) => [
    slope(0, 0, 0.0, w, d * 0.94, h * 0.44, h * 0.24, "wood"),
    ...[-1, 0, 1].flatMap((i) =>
      [0, 1].map((j) =>
        box(
          i * w * 0.27,
          -d * (0.32 - j * 0.26),
          h * (0.6 - j * 0.06),
          0.02,
          0.035,
          h * 0.3,
          "dark",
          0,
        ),
      ),
    ),
  ]),
  small("bread_box", [0.4, 0.26, 0.2], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.6, "main", 0.02),
    ...opens("lid", [
      box(0, 0, h * 0.6, w, d * 0.96, h * 0.24, "wood", 0.02),
      box(0, 0, h * 0.84, w * 0.98, d * 0.7, h * 0.16, "wood", 0.02),
    ]),
  ]),
  small("cutting_board", [0.44, 0.3, 0.1], (w, d, h) => [
    box(0, 0, 0, w, d, 0.025, "wood", 0.02),
    ball(-w * 0.22, 0, 0.025, w * 0.3, d * 0.34, h * 0.74, "sand"),
    ...row(3, w * 0.3, (x) => ball(x + w * 0.1, d * 0.12, 0.025, 0.05, 0.05, 0.045, "red")),
    { ...box(w * 0.2, -d * 0.18, 0.025, w * 0.42, 0.03, 0.008, "metal", 0), turn: 12 },
  ]),
  small("dish_rack", [0.46, 0.32, 0.26], (w, d, h) => [
    box(0, 0, 0, w, d, 0.02, "dark", 0.02),
    ...[-1, 1].flatMap((j) => [
      box(0, j * d * 0.46, h * 0.44, w * 0.96, 0.012, 0.012, "metal", 0),
      box(j * w * 0.47, 0, h * 0.44, 0.012, d * 0.92, 0.012, "metal", 0),
    ]),
    ...[-1, 1].flatMap((i) =>
      [-1, 1].map((j) => rod(i * w * 0.47, j * d * 0.46, 0, h * 0.46, 0.014)),
    ),
    ...row(6, w * 0.7, (x) => ball(x - w * 0.08, 0, 0.02, 0.025, d * 0.74, h * 0.9, "white")),
    round(w * 0.38, 0, 0.02, 0.08, 0.08, h * 0.5, "metal"),
  ]),
  small("cooking_pots", [0.6, 0.36, 0.24], (w, d, h) => [
    ...saucepan(-w * 0.24, 0, 0, Math.min(w * 0.44, d * 0.8), "main"),
    round(
      w * 0.18,
      d * 0.02,
      0,
      Math.min(w * 0.4, d * 0.72),
      Math.min(w * 0.4, d * 0.72),
      h * 0.24,
      "dark",
      1.1,
    ),
    box(w * 0.4, d * 0.02, h * 0.16, w * 0.18, 0.03, 0.02, "dark", 0.01),
  ]),
  small("stock_pot", [0.36, 0.3, 0.3], (_w, d, h) => [
    round(0, 0, 0, d, d, h * 0.8, "metal"),
    round(0, 0, h * 0.8, d * 1.02, d * 1.02, h * 0.06, "metal"),
    ball(0, 0, h * 0.86, 0.05, 0.05, h * 0.14, "dark"),
    ...[-1, 1].map((i) => box(i * (d / 2 + 0.01), 0, h * 0.6, 0.04, 0.1, 0.02, "dark", 0.01)),
  ]),
  small("cake_stand", [0.32, 0.32, 0.28], (w, d, h) => [
    round(0, 0, 0, w * 0.5, d * 0.5, h * 0.3, "white", 0.3),
    round(0, 0, h * 0.3, w, d, h * 0.05, "white"),
    round(0, 0, h * 0.35, w * 0.72, d * 0.72, h * 0.32, "bloom"),
    round(0, 0, h * 0.67, w * 0.74, d * 0.74, h * 0.06, "white"),
    ...times(6, (i) => {
      const a = (i * Math.PI) / 3;
      return ball(
        Math.cos(a) * w * 0.26,
        Math.sin(a) * d * 0.26,
        h * 0.72,
        0.035,
        0.035,
        0.035,
        "red",
      );
    }),
  ]),
  small("storage_jars", [0.5, 0.14, 0.26], (w, d, h) =>
    row(4, w, (x, each, i) => {
      const tall = h * (1 - i * 0.16);
      const size = Math.min(each * 0.88, d);
      return [
        round(x, 0, 0, size, size, tall * 0.86, "glass"),
        round(
          x,
          0,
          0.005,
          size * 0.88,
          size * 0.88,
          tall * 0.6,
          (["sand", "brick", "yellow", "white"] as const)[i]!,
        ),
        round(x, 0, tall * 0.86, size * 0.96, size * 0.96, tall * 0.14, "wood"),
      ];
    }),
  ),
  small("utensil_pot", [0.18, 0.18, 0.36], (w, d, h) => [
    pot(0, 0, 0, w * 0.8, d * 0.8, h * 0.46, "main"),
    ...times(5, (i) => {
      const a = i * 1.26;
      const [x, y] = [Math.cos(a) * w * 0.22, Math.sin(a) * d * 0.22];
      return [
        rod(x, y, h * 0.2, h * 0.6, 0.012, i % 2 ? "wood" : "metal"),
        ball(x, y, h * (0.7 + (i % 3) * 0.04), 0.05, 0.03, h * 0.2, i % 2 ? "wood" : "metal"),
      ];
    }),
  ]),
  small("kitchen_roll", [0.16, 0.16, 0.3], (w, d, h) => [
    round(0, 0, 0, w, d, 0.015, "wood"),
    round(0, 0, 0.015, w * 0.8, d * 0.8, h * 0.8, "white"),
    round(0, 0, h * 0.8, 0.02, 0.02, h * 0.2, "wood"),
  ]),
  small("kitchen_scales", [0.22, 0.24, 0.12], (w, d, h) => [
    box(0, 0, 0, w, d, 0.02, "dark", 0.02),
    box(0, d * 0.38, 0.02, w * 0.4, d * 0.14, 0.004, "screen", 0),
    pot(0, -d * 0.08, 0.02, w * 0.8, w * 0.8, h - 0.02, "white"),
    ball(0, -d * 0.08, h * 0.5, w * 0.62, w * 0.62, h * 0.4, "sand"),
  ]),
  small("cookbooks", [0.3, 0.2, 0.28], (w, d, h) =>
    row(6, w, (x, each, i) =>
      box(
        x,
        0,
        0,
        each * 0.92,
        d * (0.8 + noise(i) * 0.2),
        h * (0.74 + noise(i, 0.5698) * 0.26),
        (["main", "brick", "sand", "green", "yellow", "dark"] as const)[i]!,
        0,
      ),
    ),
  ),
  small("herb_pots", [0.5, 0.16, 0.26], (w, d, h) => [
    box(0, 0, 0, w, d, 0.02, "wood", 0.01),
    ...row(3, w * 0.96, (x, _each, i) => [
      pot(x, 0, 0.02, d * 0.8, d * 0.8, h * 0.4, "brick"),
      ball(
        x,
        0,
        h * 0.38,
        d * 0.9,
        d * 0.9,
        h * 0.44,
        (["leaf_light", "leaf_dark", "leaf"] as const)[i]!,
      ),
      ball(x + 0.02, 0.01, h * 0.62, d * 0.56, d * 0.56, h * 0.36, "leaf"),
    ]),
  ]),
  small("wine_bottles", [0.36, 0.14, 0.32], (w, _d, h) =>
    row(3, w, (x, _each, i) => [
      round(x, 0, 0, 0.08, 0.08, h * 0.62, i % 2 ? "sand" : "green"),
      round(x, 0, h * 0.62, 0.08, 0.08, h * 0.12, i % 2 ? "sand" : "green", 0.4),
      round(x, 0, h * 0.74, 0.03, 0.03, h * 0.26, i % 2 ? "sand" : "brick"),
    ]),
  ),
  kitchen.free("drinks_crates", [0.4, 0.3, 0.6], (w, d, h) =>
    [0, 1].flatMap((j) => [
      box(0, 0, j * h * 0.5, w, d, h * 0.38, j ? "main" : "soft", 0.02),
      ...times(12, (k) =>
        round(
          ((k % 4) - 1.5) * w * 0.23,
          (Math.floor(k / 4) - 1) * d * 0.3,
          j * h * 0.5 + h * 0.36,
          0.05,
          0.05,
          h * 0.1,
          k % 3 ? "brick" : "green",
        ),
      ),
    ]),
  ),
];
