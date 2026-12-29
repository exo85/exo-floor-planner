/** Furniture for living, eating, working and sleeping. */
import {
  CHAIR_DEPTH,
  ball,
  bed,
  box,
  cabinet,
  chair,
  chairAt,
  drawers,
  four,
  group,
  leaves,
  legs,
  mirror,
  opens,
  place,
  pot,
  round,
  roundTable,
  row,
  seat,
  shelves,
  table,
  times,
  type FurnitureType,
  type MakeParts,
} from "./parts.ts";

const living = group("living");
const dining = group("dining");
const work = group("work");
const sleeping = group("sleeping");
const kids = group("kids");

// ---------------------------------------------------------------------------------------
// Living

const cornerSofa: MakeParts = (w, d, h) => {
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
};

const uSofa: MakeParts = (w, d, h) => {
  const depth = Math.min(0.85, d * 0.5, w * 0.3);
  const back = 0.2;
  const side = (i: number): ReturnType<MakeParts> => [
    box(i * (w / 2 - depth / 2), 0, h * 0.08, depth, d, h * 0.3, "main", 0.08),
    box(i * (w / 2 - back / 2), 0, 0.1, back, d, h - 0.1, "main", 0.08),
    box(
      i * (w / 2 - (depth + back) / 2),
      back / 2,
      h * 0.38,
      depth - back - 0.02,
      d - back - 0.02,
      h * 0.14,
      "soft",
      0.06,
    ),
  ];
  return [
    box(0, -d / 2 + depth / 2, h * 0.08, w, depth, h * 0.3, "main", 0.08),
    box(0, -d / 2 + back / 2, 0.1, w, back, h - 0.1, "main", 0.08),
    ...side(-1),
    ...side(1),
    ...row(2, w - 2 * depth, (x, each) =>
      box(
        x,
        -d / 2 + (depth + back) / 2,
        h * 0.38,
        each - 0.02,
        depth - back - 0.02,
        h * 0.14,
        "soft",
        0.06,
      ),
    ),
  ];
};

const chaise: MakeParts = (w, d, h) => {
  const depth = Math.min(0.92, d * 0.62);
  const lounge = Math.min(0.95, w * 0.4);
  return [
    ...place(seat(w, depth, h), 0, -d / 2 + depth / 2),
    box(w / 2 - lounge / 2, depth / 2, h * 0.08, lounge, d - depth, h * 0.3, "main", 0.08),
    box(w / 2 - lounge / 2, 0.1, h * 0.38, lounge - 0.04, d - 0.24, h * 0.14, "soft", 0.06),
  ];
};

const lamp: MakeParts = (w, d, h) => [
  round(0, 0, 0, w * 0.7, d * 0.7, 0.025, "dark"),
  round(0, 0, 0.02, 0.03, 0.03, h - 0.26, "dark"),
  round(0, 0, h - 0.28, w, d, 0.28, "shade", 0.62),
];

export const LIVING: readonly FurnitureType[] = [
  living.wall("sofa", [2.1, 0.9, 0.8], seat),
  living.wall("two_seater", [1.55, 0.88, 0.8], seat),
  living.wall("corner_sofa", [2.6, 1.7, 0.8], cornerSofa),
  living.wall("corner_sofa_left", [2.6, 1.7, 0.8], (w, d, h) => mirror(cornerSofa(w, d, h))),
  living.wall("chaise_sofa", [2.5, 1.55, 0.8], chaise),
  living.wall("chaise_sofa_left", [2.5, 1.55, 0.8], (w, d, h) => mirror(chaise(w, d, h))),
  living.wall("u_sofa", [3.2, 1.9, 0.8], uSofa),
  living.free("armchair", [0.85, 0.85, 0.8], seat),
  living.free("lounge_chair", [0.8, 1.5, 0.95], (w, d, h) => [
    round(0, -d * 0.18, 0, w * 0.7, w * 0.7, 0.04, "metal"),
    round(0, -d * 0.18, 0.04, 0.06, 0.06, h * 0.3, "metal"),
    box(0, -d * 0.17, h * 0.36, w, d * 0.44, 0.14, "main", 0.12),
    box(0, -d / 2 + 0.12, h * 0.42, w * 0.92, 0.16, h * 0.58, "main", 0.07),
    round(0, d * 0.34, 0, w * 0.5, w * 0.5, 0.04, "metal"),
    round(0, d * 0.34, 0.04, 0.05, 0.05, h * 0.26, "metal"),
    box(0, d * 0.34, h * 0.32, w * 0.74, d * 0.27, 0.12, "main", 0.1),
  ]),
  living.free("rocking_chair", [0.65, 0.9, 1.05], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.05), 0, 0, 0.04, d, 0.05, "wood", 0.02)),
    ...legs(w - 0.06, d * 0.6, h * 0.42, 0.04),
    box(0, 0.02, h * 0.4, w - 0.04, d * 0.58, 0.07, "main", 0.05),
    box(0, -d * 0.27, h * 0.42, w - 0.06, 0.06, h * 0.58, "wood", 0.02),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.05), 0, h * 0.62, 0.06, d * 0.55, 0.04, "wood", 0.02)),
  ]),
  living.free("pouf", [0.55, 0.55, 0.42], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.86, "main"),
    round(0, 0, h * 0.86, w * 0.92, d * 0.92, h * 0.14, "soft"),
  ]),
  living.free("bean_bag", [0.9, 0.95, 0.8], (w, d, h) => [
    ball(0, d * 0.05, 0, w, d * 0.9, h * 0.62, "main"),
    ball(0, -d * 0.16, h * 0.18, w * 0.78, d * 0.62, h * 0.82, "main"),
  ]),
  living.free("coffee_table", [1.1, 0.6, 0.4], (w, d, h) => [
    ...legs(w, d, h - 0.03, 0.04),
    box(0, 0, h * 0.35, w - 0.1, d - 0.1, 0.02, "wood", 0.02),
    box(0, 0, h - 0.03, w, d, 0.03, "wood", 0.06),
  ]),
  living.free("round_coffee_table", [0.85, 0.85, 0.4], (w, d, h) => [
    ...times(3, (i) => {
      const a = (i * 2 * Math.PI) / 3 + 0.5;
      return round(Math.cos(a) * w * 0.3, Math.sin(a) * d * 0.3, 0, 0.05, 0.05, h - 0.04, "wood");
    }),
    round(0, 0, h - 0.04, w, d, 0.04, "wood"),
    pot(w * 0.08, 0, h, 0.14, 0.14, 0.08, "main"),
  ]),
  living.free("glass_table", [1.2, 0.7, 0.42], (w, d, h) => [
    ...legs(w, d, h - 0.02, 0.04, "metal"),
    box(0, 0, h - 0.02, w, d, 0.02, "glass", 0.04),
  ]),
  living.free("side_table", [0.45, 0.45, 0.52], roundTable),
  living.free("side_table_lamp", [0.45, 0.45, 0.98], (w, d, h) => [
    ...roundTable(w, d, h * 0.53),
    round(0, 0, h * 0.53, 0.12, 0.12, h * 0.2, "main"),
    round(0, 0, h * 0.72, w * 0.7, d * 0.7, h * 0.28, "shade", 0.65),
  ]),
  living.free("floor_lamp", [0.4, 0.4, 1.6], lamp),
  living.free("arc_lamp", [0.4, 1.5, 1.95], (w, d, h) => [
    round(0, -d / 2 + 0.17, 0, 0.34, 0.34, 0.05, "dark"),
    round(0, -d / 2 + 0.17, 0.05, 0.035, 0.035, h - 0.1, "metal"),
    box(0, -0.02, h - 0.06, 0.03, d - 0.3, 0.03, "metal", 0),
    round(0, d / 2 - w / 2, h - 0.3, w, w, 0.24, "shade", 0.4),
  ]),
  living.wall("tv", [1.4, 0.4, 1.25], (w, d, h) => [
    box(0, 0, 0, w, d, Math.min(0.45, h * 0.4), "main", 0.02),
    box(0, -d * 0.12, h * 0.36, 0.3, 0.12, h * 0.06, "dark", 0.01),
    box(0, -d * 0.12, h * 0.4, w * 0.86, 0.05, h * 0.6, "screen", 0.01),
  ]),
  living.wall(
    "wall_tv",
    [1.45, 0.08, 0.83],
    (w, d, h) => [box(0, 0, 0, w, d, h, "screen", 0.01)],
    0.92,
  ),
  living.wall(
    "projector_screen",
    [2.4, 0.1, 1.44],
    (w, d, h) => [
      box(0, 0, h - 0.09, w, d, 0.09, "metal", 0),
      box(0, 0, 0, w - 0.1, 0.02, h - 0.096, "white", 0),
    ],
    0.81,
  ),
  living.wall("bookshelf", [1, 0.32, 2], (w, d, h) => shelves(w, d, h, 5)),
  living.wall("low_bookshelf", [1.4, 0.32, 0.85], (w, d, h) => shelves(w, d, h, 2)),
  living.wall(
    "wall_shelf",
    [0.9, 0.24, 0.25],
    (w, d, h) => [
      box(0, 0, 0, w, d, 0.03, "wood", 0),
      ...row(5, w * 0.7, (x, each, i) => {
        const book = (h - 0.03) * (0.64 + (i % 3) * 0.16);
        return box(
          x - w * 0.1,
          -0.02,
          0.03,
          each - 0.02,
          d * 0.6,
          book,
          i % 2 ? "main" : "soft",
          0,
        );
      }),
    ],
    1.4,
  ),
  living.wall("display_cabinet", [0.9, 0.4, 1.9], (w, d, h) => [
    ...shelves(w, d, h, 4, false),
    ...times(4, (i) =>
      pot((i % 2 ? 1 : -1) * w * 0.2, 0, (i * (h - 0.03)) / 4 + 0.03, 0.14, 0.14, 0.18, "main"),
    ),
    ...opens("left", [box(0, d / 2 - 0.01, 0.03, w - 0.04, 0.02, h - 0.06, "glass", 0)], null),
  ]),
  living.wall("sideboard", [1.6, 0.45, 0.75], (w, d, h) => cabinet(w, d, h, 0.5, "wood")),
  living.wall("fireplace", [1.4, 0.45, 1.2], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * w * 0.36, 0, 0, w * 0.24, d * 0.86, h - 0.07, "brick", 0)),
    box(0, 0, h * 0.66, w * 0.5, d * 0.86, h * 0.28, "brick", 0),
    box(0, -d * 0.36, 0, w * 0.5, d * 0.14, h * 0.66, "dark", 0),
    box(0, 0, 0, w * 0.5, d * 0.7, 0.05, "dark", 0),
    ...[-1, 0, 1].map((i) => ball(i * 0.11, 0, 0.05, 0.16, 0.14, h * (i ? 0.2 : 0.32), "fire")),
    box(0, 0, h - 0.07, w, d, 0.07, "main", 0.01),
  ]),
  living.wall("wood_stove", [0.55, 0.5, 1.15], (w, d, h) => [
    ...legs(w * 0.9, d * 0.9, 0.12, 0.04, "dark"),
    box(0, 0, 0.12, w, d, h * 0.66, "dark", 0.03),
    ...opens("left", [box(0, d / 2 - 0.01, h * 0.28, w * 0.66, 0.03, h * 0.32, "fire", 0)]),
    round(0, -d * 0.12, h * 0.76, 0.16, 0.16, h * 0.24, "metal"),
  ]),
  living.free("rug", [2.4, 1.7, 0.01], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.6, "main", 0.03),
    box(0, 0, h * 0.6, w - 0.24, d - 0.24, h * 0.4, "soft", 0.02),
  ]),
  living.free("round_rug", [2, 2, 0.01], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.6, "main"),
    round(0, 0, h * 0.6, w - 0.26, d - 0.26, h * 0.4, "soft"),
  ]),
  living.free("runner", [0.8, 2.6, 0.01], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.6, "main", 0.02),
    box(0, 0, h * 0.6, w - 0.16, d - 0.16, h * 0.4, "soft", 0.01),
  ]),
  living.free("plant", [0.5, 0.5, 1.2], (w, d, h) => [
    pot(0, 0, 0, w * 0.62, d * 0.62, h * 0.28),
    round(0, 0, h * 0.28, 0.04, 0.04, h * 0.2, "wood"),
    ...leaves(w, d, h * 0.38, h * 0.62),
  ]),
  living.free("small_plant", [0.28, 0.28, 0.42], (w, d, h) => [
    pot(0, 0, 0, w * 0.66, d * 0.66, h * 0.4),
    ...leaves(w, d, h * 0.34, h * 0.66),
  ]),
  living.free("palm", [1.1, 1.1, 2], (w, d, h) => [
    pot(0, 0, 0, w * 0.36, d * 0.36, h * 0.2),
    round(0, 0, h * 0.2, 0.07, 0.07, h * 0.58, "wood"),
    ...times(8, (i) => {
      const leaf = box(
        0,
        Math.min(w, d) * 0.25,
        h * (i % 2 ? 0.78 : 0.86),
        0.13,
        Math.min(w, d) * 0.44,
        0.03,
        "green",
        0.06,
      );
      return place([leaf], 0, 0, i * 45);
    }),
    ball(0, 0, h * 0.78, 0.2, 0.2, h * 0.2, "green"),
  ]),
  living.free("cactus", [0.35, 0.3, 0.9], (w, d, h) => [
    pot(0, 0, 0, w * 0.8, d * 0.9, h * 0.24),
    round(0, 0, h * 0.24, 0.13, 0.13, h * 0.7, "green"),
    ball(0, 0, h * 0.87, 0.13, 0.13, h * 0.13, "green"),
    round(w * 0.34, 0, h * 0.5, 0.08, 0.08, h * 0.26, "green"),
    box(w * 0.2, 0, h * 0.5, w * 0.28, 0.07, 0.07, "green", 0),
  ]),
  living.wall("aquarium", [1.2, 0.45, 1.25], (w, d, h) => [
    ...cabinet(w, d, h * 0.56, 0.6, "wood"),
    box(0, 0, h * 0.56, w - 0.02, d - 0.02, h * 0.4, "glass", 0),
    box(0, 0, h * 0.56, w - 0.06, d - 0.06, h * 0.34, "water", 0),
    box(0, 0, h * 0.96, w, d, h * 0.04, "dark", 0),
  ]),
  living.wall("cat_tree", [0.6, 0.5, 1.5], (w, d, h) => [
    box(0, 0, 0, w, d, 0.05, "main", 0.03),
    round(-w * 0.25, 0, 0.05, 0.1, 0.1, h * 0.6, "sand"),
    round(w * 0.25, 0, 0.05, 0.1, 0.1, h * 0.9, "sand"),
    box(-w * 0.18, 0, h * 0.38, w * 0.6, d * 0.8, h * 0.2, "main", 0.05),
    round(w * 0.22, 0, h * 0.93, w * 0.55, d * 0.66, h * 0.07, "soft"),
  ]),
  living.free("pet_bed", [0.8, 0.6, 0.2], (w, d, h) => [
    round(0, 0, 0, w, d, h, "main"),
    round(0, 0, h, w * 0.7, d * 0.66, 0.004, "soft"),
  ]),
];

// ---------------------------------------------------------------------------------------
// Table and chairs

/** Chairs on both long sides, and one at each end when `ends` is set. */
const tableSet =
  (perSide: number, ends: boolean): MakeParts =>
  (w, d, h) => {
    const out = 0.24;
    const [tw, td] = [
      w - (ends ? 2 * (CHAIR_DEPTH - out + 0.12) : 0),
      d - 2 * (CHAIR_DEPTH - out + 0.12),
    ];
    const far = d / 2 - CHAIR_DEPTH / 2;
    return [
      ...table(tw, td, h * 0.88),
      ...row(perSide, tw, (x) => [...chairAt(x, -far, 0), ...chairAt(x, far, 180)]),
      ...(ends
        ? [...chairAt(-w / 2 + CHAIR_DEPTH / 2, 0, -90), ...chairAt(w / 2 - CHAIR_DEPTH / 2, 0, 90)]
        : []),
    ];
  };

export const DINING: readonly FurnitureType[] = [
  dining.free("dining_table", [1.8, 0.9, 0.75], table),
  dining.free("dining_set_4", [1.4, 1.65, 0.85], tableSet(2, false)),
  dining.free("dining_set_6", [2, 1.65, 0.85], tableSet(3, false)),
  dining.free("dining_set_8", [2.7, 1.7, 0.85], tableSet(3, true)),
  dining.free("round_table", [1.1, 1.1, 0.75], roundTable),
  dining.free("round_set_4", [1.85, 1.85, 0.85], (w, d, h) => [
    ...roundTable(w - 0.68, d - 0.68, h * 0.88),
    ...times(4, (i) => {
      const [sx, sy] = [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ][i]!;
      return chairAt(sx! * (w / 2 - CHAIR_DEPTH / 2), sy! * (d / 2 - CHAIR_DEPTH / 2), i * 90);
    }),
  ]),
  dining.free("chair", [0.45, 0.5, 0.85], chair),
  dining.free("armchair_dining", [0.58, 0.56, 0.85], (w, d, h) => [
    ...legs(w, d, h * 0.5, 0.035),
    box(0, 0, h * 0.5, w, d, 0.06, "main", 0.08),
    box(0, -d / 2 + 0.04, h * 0.5, w, 0.07, h * 0.5, "main", 0.03),
    ...[-1, 1].map((i) =>
      box(i * (w / 2 - 0.03), 0, h * 0.5, 0.05, d * 0.8, h * 0.28, "main", 0.02),
    ),
  ]),
  dining.free("high_chair", [0.55, 0.6, 1], (w, d, h) => [
    ...legs(w, d, h * 0.55, 0.035),
    box(0, -0.04, h * 0.55, w * 0.66, d * 0.6, 0.05, "main", 0.04),
    box(0, -d * 0.36, h * 0.55, w * 0.66, 0.05, h * 0.45, "main", 0.02),
    box(0, d * 0.28, h * 0.72, w * 0.9, d * 0.36, 0.03, "white", 0.06),
  ]),
  dining.free("bar_stool", [0.4, 0.4, 0.78], (w, d, h) => [
    round(0, 0, 0, w * 0.95, d * 0.95, 0.03, "metal"),
    round(0, 0, 0.03, 0.05, 0.05, h - 0.1, "metal"),
    round(0, 0, h - 0.08, w, d, 0.08, "main"),
  ]),
  dining.free("bar_table", [0.7, 0.7, 1.08], roundTable),
  dining.free("bench", [1.4, 0.38, 0.46], (w, d, h) => [
    ...legs(w, d, h - 0.05, 0.05),
    box(0, 0, h - 0.05, w, d, 0.05, "wood", 0.02),
  ]),
  dining.wall("corner_bench", [1.9, 1.5, 0.88], (w, d, h) => {
    const depth = Math.min(0.5, d * 0.4);
    return [
      box(0, -d / 2 + depth / 2, 0, w, depth, h * 0.48, "wood", 0.01),
      box(w / 2 - depth / 2, 0, 0, depth, d, h * 0.48, "wood", 0.01),
      box(0, -d / 2 + 0.04, 0, w, 0.08, h, "wood", 0.01),
      box(w / 2 - 0.04, 0, 0, 0.08, d, h, "wood", 0.01),
      box(-0.02, -d / 2 + depth / 2 + 0.03, h * 0.48, w - 0.1, depth - 0.08, 0.06, "main", 0.03),
      box(w / 2 - depth / 2 - 0.03, 0.02, h * 0.48, depth - 0.08, d - 0.1, 0.06, "main", 0.03),
    ];
  }),
  dining.wall("wine_rack", [0.6, 0.3, 1], (w, d, h) => [
    ...shelves(w, d, h, 4, false),
    ...times(4, (i) =>
      row(4, w - 0.1, (x) =>
        box(
          x,
          0,
          (i * (h - 0.03)) / 4 + 0.04,
          0.08,
          d * 0.86,
          0.08,
          i % 2 ? "main" : "green",
          0.03,
        ),
      ),
    ),
  ]),
];

// ---------------------------------------------------------------------------------------
// Work

const screen = (x: number, y: number, z: number, w: number) => [
  box(x, y, z, 0.2, 0.14, 0.015, "dark", 0.03),
  box(x, y - 0.02, z, 0.04, 0.03, 0.12, "dark", 0),
  box(x, y, z + 0.09, w, 0.035, w * 0.58, "screen", 0.01),
];

export const WORK: readonly FurnitureType[] = [
  work.wall("desk", [1.4, 0.7, 0.74], (w, d, h) => [
    ...table(w, d, h),
    box(w / 2 - 0.25, 0, h * 0.25, 0.4, d - 0.1, h * 0.65, "main", 0.01),
    ...screen(-w * 0.08, -d * 0.18, h, Math.min(0.6, w * 0.45)),
    box(-w * 0.08, d * 0.2, h, 0.42, 0.14, 0.02, "dark", 0.02),
  ]),
  work.wall("desk_two_screens", [1.8, 0.8, 0.74], (w, d, h) => [
    ...table(w, d, h),
    ...screen(-w * 0.17, -d * 0.16, h, Math.min(0.58, w * 0.32)),
    ...screen(w * 0.17, -d * 0.16, h, Math.min(0.58, w * 0.32)),
    box(0, d * 0.2, h, 0.44, 0.14, 0.02, "dark", 0.02),
    box(0.34, d * 0.2, h, 0.07, 0.11, 0.03, "dark", 0.03),
  ]),
  work.wall("corner_desk", [1.8, 1.6, 0.74], (w, d, h) => {
    const depth = Math.min(0.7, d * 0.5);
    return [
      ...legs(w, d, h - 0.04, 0.05, "metal").filter((p) => p.x > 0 || p.y < 0),
      box(0, -d / 2 + depth / 2, h - 0.04, w, depth, 0.04, "wood", 0.02),
      box(w / 2 - depth / 2, depth / 2, h - 0.04, depth, d - depth, 0.04, "wood", 0.02),
      ...screen(w * 0.12, -d / 2 + 0.26, h, 0.6),
    ];
  }),
  work.free("standing_desk", [1.6, 0.8, 1.1], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * w * 0.36, 0, 0, 0.08, d * 0.86, 0.04, "metal", 0.01)),
    ...[-1, 1].map((i) => box(i * w * 0.36, 0, 0.04, 0.07, 0.09, h - 0.08, "metal", 0.01)),
    box(0, 0, h - 0.04, w, d, 0.04, "wood", 0.03),
    ...screen(0, -d * 0.18, h, Math.min(0.62, w * 0.45)),
  ]),
  work.free("office_chair", [0.6, 0.6, 1], (w, d, h) => [
    ...times(5, (i) =>
      place([box(0, w * 0.2, 0.02, 0.05, w * 0.4, 0.04, "dark", 0.02)], 0, 0, i * 72),
    ),
    round(0, 0, 0.06, 0.06, 0.06, h * 0.4, "metal"),
    box(0, 0.02, h * 0.44, w * 0.8, d * 0.78, 0.08, "main", 0.1),
    box(0, -d / 2 + 0.08, h * 0.5, w * 0.72, 0.08, h * 0.5, "main", 0.04),
  ]),
  work.wall("filing_cabinet", [0.45, 0.6, 1.3], (w, d, h) => drawers(4, w, d, h)),
  work.wall("drawer_unit", [0.42, 0.55, 0.6], (w, d, h) => drawers(3, w, d, h)),
  work.free("computer", [0.22, 0.48, 0.48], (w, d, h) => [
    box(0, 0, 0, w, d, h, "dark", 0.01),
    box(0, d / 2 - 0.005, h * 0.16, w * 0.6, 0.02, h * 0.7, "main", 0),
  ]),
  work.wall("printer", [0.5, 0.45, 1], (w, d, h) => [
    ...cabinet(w, d, h * 0.68, 0.5, "wood"),
    box(0, 0, h * 0.68, w * 0.92, d * 0.86, h * 0.24, "white", 0.03),
    box(0, d * 0.12, h * 0.92, w * 0.6, d * 0.5, 0.01, "dark", 0.01),
  ]),
  work.wall(
    "whiteboard",
    [1.6, 0.06, 1.1],
    (w, d, h) => [
      box(0, 0, 0, w, d * 0.6, h, "metal", 0),
      box(0, 0.01, h * 0.034, w - 0.06, d * 0.7, h * 0.932, "white", 0),
    ],
    0.8,
  ),
  work.wall("server_rack", [0.6, 0.8, 1.6], (w, d, h) => [
    box(0, 0, 0, w, d, h, "dark", 0.01),
    ...times(7, (i) =>
      box(
        0,
        d / 2 - 0.005,
        0.12 + (i * (h - 0.2)) / 7,
        w * 0.8,
        0.02,
        (h / 7) * 0.6,
        i % 3 ? "metal" : "main",
        0,
      ),
    ),
  ]),
  work.wall("shelf_binders", [0.8, 0.34, 1.8], (w, d, h) => [
    ...shelves(w, d, h, 5, false),
    ...times(5, (i) =>
      row(7, w - 0.1, (x, each, j) =>
        box(
          x,
          0,
          (i * (h - 0.03)) / 5 + 0.03,
          each - 0.012,
          d * 0.78,
          (h / 5) * 0.72,
          (i + j) % 3 ? "main" : "dark",
          0,
        ),
      ),
    ),
  ]),
];

// ---------------------------------------------------------------------------------------
// Sleeping

const cot: MakeParts = (w, d, h) => [
  ...legs(w, d, h, 0.05),
  box(0, 0, h * 0.34, w - 0.06, d - 0.06, 0.12, "white", 0.03),
  box(0, d * 0.14, h * 0.34 + 0.12, w - 0.1, d * 0.6, 0.04, "main", 0.04),
  ...[-1, 1].flatMap((i) => [
    box(i * (w / 2 - 0.025), 0, h - 0.05, 0.05, d, 0.05, "wood", 0),
    box(0, i * (d / 2 - 0.025), h - 0.05, w, 0.05, 0.05, "wood", 0),
    ...times(9, (k) =>
      box(
        i * (w / 2 - 0.025),
        -d / 2 + ((k + 1) * d) / 10,
        h * 0.3,
        0.018,
        0.018,
        h * 0.66,
        "wood",
        0,
      ),
    ),
  ]),
];

export const SLEEPING: readonly FurnitureType[] = [
  sleeping.wall("double_bed", [1.7, 2.1, 0.9], bed),
  sleeping.wall("king_bed", [2.1, 2.2, 1.05], (w, d, h) => [
    ...bed(w, d, h * 0.86),
    box(0, -d / 2 + 0.06, 0, w, 0.12, h, "main", 0.04),
    box(0, d * 0.33, h * 0.55, w * 0.98, d * 0.2, 0.04, "soft", 0.03),
  ]),
  sleeping.wall("single_bed", [1, 2.1, 0.8], bed),
  sleeping.wall("bunk_bed", [1, 2.1, 1.75], (w, d, h) => [
    ...four((i, j) => box(i * (w / 2 - 0.04), j * (d / 2 - 0.04), 0, 0.07, 0.07, h, "wood", 0)),
    ...[0.16, 0.66].flatMap((z) => [
      box(0, 0, h * z, w - 0.02, d - 0.02, 0.1, "wood", 0),
      box(0, 0, h * z + 0.1, w - 0.1, d - 0.12, 0.13, "white", 0.04),
      box(0, d * 0.13, h * z + 0.23, w - 0.09, d * 0.64, 0.04, "main", 0.04),
      box(0, -d / 2 + 0.3, h * z + 0.23, w - 0.3, 0.3, 0.08, "white", 0.07),
    ]),
    box(w / 2 - 0.03, 0, h * 0.86, 0.04, d - 0.1, 0.1, "wood", 0),
    ...times(4, (i) =>
      box(w / 2 - 0.02, d * 0.3, h * (0.14 + i * 0.16), 0.04, 0.4, 0.03, "wood", 0),
    ),
  ]),
  sleeping.wall("day_bed", [2.05, 0.95, 0.75], (w, d, h) => [
    box(0, 0, 0.06, w, d, h * 0.36, "wood", 0.03),
    box(0, 0.03, h * 0.42, w - 0.12, d - 0.14, h * 0.24, "main", 0.05),
    box(0, -d / 2 + 0.04, 0, w, 0.08, h, "wood", 0.02),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.04), 0, 0, 0.08, d, h * 0.86, "wood", 0.02)),
    ...row(3, w - 0.24, (x, each) =>
      box(x, -d / 2 + 0.2, h * 0.66, each - 0.06, 0.16, h * 0.34, "soft", 0.06),
    ),
  ]),
  sleeping.wall("wardrobe", [1.8, 0.6, 2.1], (w, d, h) => cabinet(w, d, h, 0.6)),
  sleeping.wall("sliding_wardrobe", [2.4, 0.65, 2.3], (w, d, h) => [
    box(0, -0.02, 0, w, d - 0.04, h, "main", 0),
    ...opens("slide_right", [box(-w / 4, d / 2 - 0.03, 0.04, w / 2, 0.03, h - 0.08, "soft", 0)]),
    ...opens("slide_left", [
      box(w / 4, d / 2 - 0.01, 0.04, w / 2, 0.02, h - 0.08, "glass", 0),
      box(w / 4, d / 2 - 0.025, 0.04, w / 2 - 0.04, 0.02, h - 0.08, "water", 0),
    ]),
  ]),
  sleeping.wall("open_wardrobe", [1.6, 0.55, 2], (w, d, h) => [
    ...shelves(w * 0.4, d, h, 5).map((p) => ({ ...p, x: p.x - w * 0.3 })),
    box(w / 2 - 0.015, 0, 0, 0.03, d, h, "wood", 0),
    box(w * 0.2, 0, h - 0.03, w * 0.6, d, 0.03, "wood", 0),
    box(w * 0.2, 0, h * 0.86, w * 0.58, 0.03, 0.03, "metal", 0),
    ...row(6, w * 0.5, (x, _each, i) =>
      box(x + w * 0.2, 0, h * 0.34, 0.05, d * 0.74, h * 0.52, i % 2 ? "main" : "soft", 0.02),
    ),
  ]),
  sleeping.wall("dresser", [1.2, 0.5, 0.85], (w, d, h) => [
    box(0, 0, 0, w, d, h, "wood", 0.01),
    ...times(3, (i) =>
      row(2, w - 0.02, (x, each) =>
        opens("drawer", [
          box(
            x,
            d / 2 - 0.01,
            0.05 + (i * (h - 0.08)) / 3,
            each - 0.03,
            0.03,
            (h - 0.08) / 3 - 0.02,
            "main",
            0,
          ),
          box(
            x,
            d / 2 + 0.01,
            0.04 + ((i + 0.5) * (h - 0.08)) / 3,
            each * 0.3,
            0.02,
            0.02,
            "metal",
            0,
          ),
        ]),
      ),
    ),
  ]),
  sleeping.wall("nightstand", [0.45, 0.4, 0.5], (w, d, h) => drawers(2, w, d, h, "wood")),
  sleeping.wall("vanity", [1.1, 0.45, 1.4], (w, d, h) => [
    ...legs(w, d, h * 0.44, 0.045),
    box(0, 0, h * 0.44, w, d, h * 0.1, "main", 0.02),
    round(0, -d / 2 + 0.05, h * 0.56, 0.12, 0.06, 0.04, "metal"),
    box(0, -d / 2 + 0.03, h * 0.58, w * 0.56, 0.03, h * 0.42, "metal", 0),
    box(0, -d / 2 + 0.045, h * 0.6, w * 0.52, 0.02, h * 0.38, "water", 0),
  ]),
  sleeping.wall("mirror", [0.6, 0.08, 1.8], (w, d, h) => [
    box(0, 0, 0, w, d * 0.6, h, "wood", 0),
    box(0, 0.01, 0.04, w - 0.08, d * 0.7, h - 0.08, "water", 0),
  ]),
  sleeping.free("clothes_rack", [1.2, 0.45, 1.6], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.03), 0, 0, 0.04, d, 0.04, "metal", 0),
      box(i * (w / 2 - 0.03), 0, 0.04, 0.035, 0.035, h - 0.04, "metal", 0),
    ]),
    box(0, 0, h - 0.04, w, 0.035, 0.035, "metal", 0),
    ...row(7, w * 0.76, (x, _each, i) =>
      box(x, 0, h * 0.4, 0.05, d * 0.86, h * 0.54, i % 3 ? "main" : "soft", 0.02),
    ),
  ]),
  sleeping.free("bed_bench", [1.4, 0.42, 0.46], (w, d, h) => [
    ...legs(w, d, h * 0.6, 0.045),
    box(0, 0, h * 0.6, w, d, h * 0.4, "main", 0.05),
  ]),
];

// ---------------------------------------------------------------------------------------
// Children

export const KIDS: readonly FurnitureType[] = [
  kids.wall("baby_cot", [0.7, 1.3, 0.95], cot),
  kids.wall("changing_table", [0.9, 0.72, 1], (w, d, h) => [
    ...drawers(3, w, d, h * 0.86),
    box(0, 0, h * 0.86, w, d, 0.03, "white", 0.02),
    box(0, 0.02, h * 0.89, w * 0.8, d * 0.86, 0.07, "soft", 0.08),
  ]),
  kids.free("kids_table", [1.1, 1.1, 0.55], (w, d, h) => [
    ...table(w * 0.62, d * 0.55, h * 0.9),
    ...place(chair(0.3, 0.3, h), 0, -d / 2 + 0.15),
    ...place(chair(0.3, 0.3, h), 0, d / 2 - 0.15, 180),
  ]),
  kids.free("play_tent", [1.2, 1.2, 1.5], (w, d, h) => [
    round(0, 0, 0, w, d, 0.02, "soft"),
    round(0, 0, 0.02, w * 0.96, d * 0.96, h * 0.86, "main", 0.06),
    ...times(4, (i) =>
      box(
        Math.cos(i * 1.57 + 0.78) * 0.05,
        Math.sin(i * 1.57 + 0.78) * 0.05,
        h * 0.84,
        0.03,
        0.03,
        h * 0.16,
        "wood",
        0,
      ),
    ),
  ]),
  kids.free("toy_box", [0.8, 0.45, 0.48], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.86, "main", 0.02),
    ...opens("lid", [box(0, 0, h * 0.86, w, d, h * 0.14, "wood", 0.02)]),
  ]),
  kids.wall("toy_shelf", [1.05, 0.35, 0.9], (w, d, h) => [
    ...shelves(w, d, h, 3, false),
    ...times(3, (i) =>
      row(3, w - 0.06, (x, each, j) =>
        box(
          x,
          0.02,
          (i * (h - 0.03)) / 3 + 0.03,
          each - 0.05,
          d * 0.84,
          (h / 3) * 0.7,
          (["main", "fire", "green", "water"] as const)[(i * 2 + j) % 4],
          0.02,
        ),
      ),
    ),
  ]),
  kids.free("slide", [0.6, 1.8, 1.1], (w, d, h) => [
    ...times(6, (i) =>
      box(0, -d * 0.1 + (i * d) / 10, h * (0.86 - i * 0.15), w * 0.8, d / 9, 0.05, "main", 0),
    ),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.03), -d * 0.32, 0, 0.05, 0.05, h, "wood", 0)),
    ...times(4, (i) =>
      box(0, -d * 0.4 + i * 0.05, h * (0.18 + i * 0.2), w * 0.9, 0.08, 0.03, "wood", 0),
    ),
    box(0, -d * 0.2, h * 0.86, w, d * 0.2, 0.04, "wood", 0),
  ]),
  kids.free("playpen", [1.2, 1.2, 0.7], (w, d, h) => [
    box(0, 0, 0, w, d, 0.05, "soft", 0.04),
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.03), 0, h - 0.06, 0.06, d, 0.06, "main", 0.02),
      box(0, i * (d / 2 - 0.03), h - 0.06, w, 0.06, 0.06, "main", 0.02),
      ...times(7, (k) =>
        box(i * (w / 2 - 0.03), -d / 2 + ((k + 1) * d) / 8, 0.05, 0.02, 0.02, h - 0.1, "wood", 0),
      ),
      ...times(7, (k) =>
        box(-w / 2 + ((k + 1) * w) / 8, i * (d / 2 - 0.03), 0.05, 0.02, 0.02, h - 0.1, "wood", 0),
      ),
    ]),
  ]),
];
