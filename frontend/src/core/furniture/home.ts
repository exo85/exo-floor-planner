/** Kitchen, bath, utility room, hobbies, garden, vehicles, and parts of the building. */
import {
  ball,
  box,
  cabinet,
  chairAt,
  counter,
  drawers,
  four,
  group,
  leaves,
  legs,
  machine,
  opens,
  place,
  pot,
  round,
  row,
  shelves,
  table,
  times,
  type FurnitureType,
  type MakeParts,
  type Part,
} from "./parts.ts";

const kitchen = group("kitchen");
const bath = group("bath");
const utility = group("utility");
const hobby = group("hobby");
const outdoor = group("outdoor");
const vehicles = group("vehicles");
const building = group("building");

// ---------------------------------------------------------------------------------------
// Kitchen

const hob = (x: number, y: number, z: number, w: number, d: number): Part[] => [
  box(x, y, z, w, d, 0.012, "dark", 0.02),
  ...four((i, j) => {
    const s = i * j > 0 ? 0.17 : 0.21;
    return round(x + (i * w) / 4.4, y + (j * d) / 4.4, z + 0.012, s, s, 0.004, "metal");
  }),
];

const sink = (x: number, y: number, z: number, w: number, d: number): Part[] => [
  box(x, y, z, w, d, 0.005, "metal", 0.05),
  box(x, y, z + 0.001, w * 0.84, d * 0.78, 0.005, "water", 0.05),
  round(x, y - d * 0.62, z, 0.035, 0.035, 0.24, "metal"),
  box(x, y - d * 0.42, z + 0.22, 0.025, d * 0.42, 0.025, "metal", 0),
];

/** The light goes on when one opens it. */
const fridge = (w: number, d: number, h: number): Part[] => [
  box(0, -0.02, 0, w, d - 0.04, h, "white", 0.02),
  ...opens(
    "right",
    [
      box(0, d / 2 - 0.02, h * 0.36, w - 0.01, 0.04, h * 0.63, "white", 0.01),
      box(-w / 2 + 0.06, d / 2 + 0.01, h * 0.42, 0.02, 0.03, h * 0.3, "metal", 0.01),
    ],
    "shade",
  ),
  ...opens(
    "right",
    [
      box(0, d / 2 - 0.02, 0.03, w - 0.01, 0.04, h * 0.31, "white", 0.01),
      box(-w / 2 + 0.06, d / 2 + 0.01, h * 0.22, 0.02, 0.03, h * 0.1, "metal", 0.01),
    ],
    "white",
  ),
];

export const KITCHEN: readonly FurnitureType[] = [
  kitchen.wall("kitchen_counter", [1.8, 0.62, 0.9], counter),
  kitchen.wall("kitchen_corner", [1.5, 1.5, 0.9], (w, d, h) => {
    const depth = Math.min(0.62, d * 0.6, w * 0.6);
    return [
      box(0, -d / 2 + depth / 2 - 0.01, 0, w, depth - 0.04, h - 0.04, "main", 0),
      box(w / 2 - depth / 2 + 0.01, depth / 2, 0, depth - 0.04, d - depth, h - 0.04, "main", 0),
      box(0, -d / 2 + depth / 2, h - 0.04, w, depth, 0.04, "wood", 0.01),
      box(w / 2 - depth / 2, depth / 2, h - 0.04, depth, d - depth, 0.04, "wood", 0.01),
    ];
  }),
  kitchen.wall("kitchen_sink", [1, 0.62, 0.9], (w, d, h) => [
    ...counter(w, d, h),
    ...sink(0, 0.05, h, Math.min(0.55, w * 0.6), d * 0.6),
  ]),
  kitchen.wall("stove", [0.6, 0.62, 0.9], (w, d, h) => [
    box(0, 0, 0, w, d, h - 0.012, "metal", 0.01),
    ...opens("flap", [
      box(0, d / 2 - 0.005, h * 0.2, w * 0.8, 0.02, h * 0.5, "dark", 0),
      box(0, d / 2 + 0.01, h * 0.66, w * 0.6, 0.02, 0.025, "white", 0),
    ]),
    box(0, d / 2 - 0.005, h * 0.78, w * 0.9, 0.02, h * 0.12, "dark", 0),
    ...hob(0, 0, h - 0.012, w - 0.02, d - 0.04),
  ]),
  kitchen.wall("hob_counter", [0.9, 0.62, 0.9], (w, d, h) => [
    ...counter(w, d, h),
    ...hob(0, 0, h, Math.min(0.78, w * 0.86), d * 0.8),
  ]),
  kitchen.wall("oven_tower", [0.6, 0.62, 2.1], (w, d, h) => [
    box(0, -0.01, 0, w, d - 0.04, h, "main", 0),
    ...[0.36, 0.6].flatMap((z) =>
      opens(
        "flap",
        [
          box(0, d / 2 - 0.02, h * z, w - 0.03, 0.03, h * 0.2, "dark", 0),
          box(0, d / 2, h * (z + 0.16), w * 0.7, 0.03, 0.02, "metal", 0),
        ],
        "shade",
      ),
    ),
    ...opens("left", [box(0, d / 2 - 0.02, 0.05, w - 0.02, 0.03, h * 0.29, "soft", 0)]),
    ...opens("left", [box(0, d / 2 - 0.02, h * 0.82, w - 0.02, 0.03, h * 0.17, "soft", 0)]),
  ]),
  kitchen.free("kitchen_island", [2, 1, 0.92], (w, d, h) => [
    ...place(cabinet(w - 0.08, d * 0.76, h - 0.05, 0.6), 0, -d * 0.08),
    box(0, 0, h - 0.05, w, d, 0.05, "wood", 0.02),
  ]),
  kitchen.free("island_with_stools", [2, 1.45, 0.92], (w, d, h) => {
    const depth = d - 0.45;
    return [
      box(0, -d / 2 + depth * 0.42, 0, w - 0.08, depth * 0.76, h - 0.05, "main", 0.01),
      box(0, -d / 2 + depth / 2, h - 0.05, w, depth, 0.05, "wood", 0.02),
      ...hob(0, -d / 2 + depth * 0.4, h, 0.7, depth * 0.5),
      ...row(3, w * 0.9, (x) => [
        round(x, d / 2 - 0.19, 0, 0.32, 0.32, 0.02, "metal"),
        round(x, d / 2 - 0.19, 0.02, 0.04, 0.04, 0.6, "metal"),
        round(x, d / 2 - 0.19, 0.62, 0.36, 0.36, 0.06, "soft"),
      ]),
    ];
  }),
  kitchen.wall("wall_cabinet", [1.2, 0.36, 0.7], (w, d, h) => cabinet(w, d, h, 0.6), 1.45),
  kitchen.wall(
    "hood",
    [0.9, 0.5, 0.6],
    (w, d, h) => [
      box(0, 0, 0, w, d, 0.07, "metal", 0.01),
      box(0, -d * 0.16, 0.07, w * 0.34, d * 0.56, h - 0.07, "metal", 0),
    ],
    1.55,
  ),
  kitchen.wall("tall_cabinet", [0.6, 0.62, 2.1], (w, d, h) => cabinet(w, d, h, 0.6)),
  kitchen.wall("fridge", [0.6, 0.65, 1.85], fridge),
  kitchen.wall("fridge_double", [0.92, 0.72, 1.8], (w, d, h) => [
    box(0, -0.02, 0, w, d - 0.04, h, "metal", 0.02),
    ...[-1, 1].flatMap((i) =>
      opens(
        i < 0 ? "left" : "right",
        [
          box((i * w) / 4, d / 2 - 0.02, 0.04, w / 2 - 0.01, 0.04, h - 0.06, "metal", 0.01),
          box(i * 0.05, d / 2 + 0.01, h * 0.3, 0.02, 0.03, h * 0.45, "dark", 0),
          ...(i < 0 ? [box(-w / 4, d / 2, h * 0.5, w * 0.2, 0.02, h * 0.2, "dark", 0)] : []),
        ],
        "shade",
      ),
    ),
  ]),
  kitchen.wall("freezer", [1.1, 0.65, 0.85], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.9, "white", 0.03),
    ...opens("lid", [
      box(0, 0, h * 0.9, w, d, h * 0.1, "white", 0.03),
      box(0, d / 2 + 0.005, h * 0.92, w * 0.2, 0.02, 0.03, "metal", 0),
    ]),
  ]),
  kitchen.wall("dishwasher", [0.6, 0.6, 0.85], (w, d, h) => [
    box(0, -0.02, 0, w, d - 0.04, h, "white", 0.01),
    ...opens("flap", [
      box(0, d / 2 - 0.02, 0.08, w - 0.02, 0.04, h - 0.1, "metal", 0),
      box(0, d / 2 + 0.005, h * 0.84, w * 0.66, 0.02, 0.025, "dark", 0),
    ]),
  ]),
  kitchen.wall("coffee_counter", [0.7, 0.62, 1.28], (w, d, h) => [
    ...counter(w, d, h * 0.7),
    box(-w * 0.12, -d * 0.05, h * 0.7, 0.3, 0.38, 0.34, "dark", 0.03),
    box(-w * 0.12, d * 0.2, h * 0.7, 0.24, 0.16, 0.02, "metal", 0.01),
    pot(w * 0.28, d * 0.1, h * 0.7, 0.09, 0.09, 0.09, "white"),
  ]),
  kitchen.wall(
    "microwave",
    [0.5, 0.4, 0.3],
    (w, d, h) => [
      box(0, -d * 0.02, 0, w, d * 0.94, h, "metal", 0.01),
      ...opens(
        "left",
        [box(-w * 0.1, d / 2 - 0.02, 0.03, w * 0.66, 0.02, h - 0.06, "dark", 0)],
        "shade",
      ),
    ],
    0.9,
  ),
  kitchen.free("bin", [0.32, 0.32, 0.6], (w, d, h) => [
    pot(0, 0, 0, w, d, h * 0.9, "metal"),
    ...opens("lid", [round(0, 0, h * 0.9, w, d, h * 0.1, "dark")]),
  ]),
];

// ---------------------------------------------------------------------------------------
// Bath

const basin = (x: number, w: number, d: number, h: number): Part[] => [
  box(x, 0.03, h, w * 0.7, d * 0.6, 0.004, "water", 0.1),
  box(x, -d / 2 + 0.06, h, 0.04, 0.1, 0.12, "metal", 0.02),
];

export const BATH: readonly FurnitureType[] = [
  bath.wall("toilet", [0.38, 0.68, 0.8], (w, d, h) => [
    box(0, -d / 2 + 0.09, 0, w, 0.18, h, "white", 0.03),
    box(0, 0.06, 0, w * 0.6, d * 0.55, h * 0.45, "white", 0.1),
    round(0, 0.1, h * 0.45, w, d * 0.68, 0.05, "white"),
    round(0, 0.1, h * 0.5 + 0.02, w * 0.62, d * 0.44, 0.005, "water"),
  ]),
  bath.wall("wall_toilet", [0.37, 0.55, 0.42], (w, d, h) => [
    box(0, -d * 0.24, h * 0.24, w * 0.9, d * 0.52, h * 0.64, "white", 0.03),
    round(0, 0, h * 0.4, w, d, h * 0.5, "white"),
    round(0, d * 0.04, h * 0.9, w * 0.94, d * 0.88, h * 0.1, "white"),
  ]),
  bath.wall("bidet", [0.37, 0.56, 0.42], (w, d, h) => [
    round(0, 0, 0, w * 0.7, d * 0.8, h * 0.6, "white", 1.2),
    round(0, 0, h * 0.6, w, d, h * 0.4, "white"),
    round(0, d * 0.05, h, w * 0.66, d * 0.6, 0.004, "water"),
    box(0, -d * 0.36, h, 0.04, 0.08, 0.1, "metal", 0.02),
  ]),
  bath.wall("washbasin", [0.7, 0.48, 0.88], (w, d, h) => [
    box(0, 0, h * 0.45, w, d, h * 0.45, "main", 0.02),
    ...opens("drawer", [box(0, d / 2 - 0.005, h * 0.48, w - 0.04, 0.02, h * 0.38, "soft", 0)]),
    box(0, 0, h - 0.09, w, d, 0.09, "white", 0.06),
    ...basin(0, w, d, h),
  ]),
  bath.wall("double_washbasin", [1.3, 0.5, 0.88], (w, d, h) => [
    box(0, 0, h * 0.42, w, d, h * 0.48, "main", 0.02),
    ...row(2, w, (x, each) =>
      opens("drawer", [box(x, d / 2 - 0.005, h * 0.46, each - 0.03, 0.02, h * 0.4, "soft", 0)]),
    ),
    box(0, 0, h - 0.09, w, d, 0.09, "white", 0.04),
    ...row(2, w, (x, each) => basin(x, each, d, h)),
  ]),
  bath.wall("small_washbasin", [0.42, 0.3, 0.88], (w, d, h) => [
    round(0, 0, 0, 0.14, 0.14, h - 0.14, "white"),
    box(0, 0, h - 0.14, w, d, 0.14, "white", 0.08),
    box(0, 0.02, h, w * 0.7, d * 0.56, 0.004, "water", 0.07),
    box(0, -d / 2 + 0.04, h, 0.03, 0.06, 0.1, "metal", 0),
  ]),
  bath.wall("bathtub", [1.7, 0.75, 0.58], (w, d, h) => [
    box(0, 0, 0, w, d, h, "white", 0.06),
    box(0, 0, h, w - 0.14, d - 0.14, 0.004, "water", 0.22),
    box(-w / 2 + 0.05, 0, h, 0.06, 0.14, 0.1, "metal", 0.02),
  ]),
  bath.free("freestanding_tub", [1.7, 0.8, 0.6], (w, d, h) => [
    round(0, 0, 0, w * 0.82, d * 0.78, h, "white", 1.22),
    round(0, 0, h, w * 0.9, d * 0.84, 0.004, "water"),
    round(w * 0.32, -d / 2 + 0.03, 0, 0.05, 0.05, h + 0.35, "metal"),
  ]),
  bath.wall("corner_tub", [1.4, 1.4, 0.55], (w, d, h) => [
    box(0, 0, 0, w, d, h, "white", Math.min(w, d) * 0.3),
    round(0, 0, h, w * 0.76, d * 0.76, 0.004, "water"),
    box(-w * 0.3, -d * 0.3, h, 0.14, 0.06, 0.1, "metal", 0.02),
  ]),
  bath.wall("shower", [0.9, 0.9, 2], (w, d, h) => [
    box(0, 0, 0, w, d, 0.05, "white", 0.02),
    round(0, 0, 0.05, 0.12, 0.12, 0.004, "metal"),
    ...opens("left", [box(0, d / 2 - 0.01, 0.05, w, 0.02, h - 0.05, "glass", 0)], null),
    box(w / 2 - 0.01, 0, 0.05, 0.02, d, h - 0.05, "glass", 0),
    round(0, -d / 2 + 0.2, h - 0.06, 0.24, 0.24, 0.03, "metal"),
    round(0, -d / 2 + 0.04, h * 0.4, 0.03, 0.03, h * 0.6, "metal"),
  ]),
  bath.wall("walk_in_shower", [1.4, 0.9, 2.05], (w, d, h) => [
    box(0, 0, 0, w, d, 0.02, "metal", 0.01),
    box(0, -d * 0.34, 0.02, w * 0.7, 0.05, 0.004, "dark", 0),
    box(-w * 0.14, d / 2 - 0.01, 0.02, w * 0.72, 0.02, h - 0.04, "glass", 0),
    round(-w * 0.2, -d / 2 + 0.24, h - 0.06, 0.28, 0.28, 0.025, "metal"),
    round(-w * 0.2, -d / 2 + 0.04, h * 0.4, 0.03, 0.03, h * 0.6, "metal"),
  ]),
  bath.wall("bathroom_cabinet", [0.4, 0.34, 1.7], (w, d, h) => cabinet(w, d, h, 0.4)),
  bath.wall(
    "bath_mirror",
    [0.8, 0.14, 0.7],
    (w, d, h) => [
      box(0, 0, 0, w, d * 0.8, h, "metal", 0),
      ...opens("left", [box(0, d * 0.3, 0.02, w - 0.04, d * 0.3, h - 0.04, "water", 0)]),
    ],
    1.2,
  ),
  bath.wall(
    "towel_radiator",
    [0.55, 0.1, 1.55],
    (w, d, h) => [
      ...[-1, 1].map((i) => box(i * (w / 2 - 0.02), 0, 0, 0.04, d * 0.5, h, "white", 0)),
      ...times(9, (i) => box(0, 0, 0.05 + (i * (h - 0.15)) / 8, w, d * 0.5, 0.05, "white", 0)),
      box(0, d * 0.2, h * 0.561, w * 0.8, d * 0.5, h * 0.263, "main", 0.01),
    ],
    0.15,
  ),
  bath.free("bath_mat", [0.8, 0.5, 0.015], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.7, "main", 0.04),
    box(0, 0, h * 0.7, w - 0.1, d - 0.1, h * 0.3, "soft", 0.03),
  ]),
  bath.wall("sauna", [2, 1.8, 2.1], (w, d, h) => [
    box(0, -d / 2 + 0.04, 0, w, 0.08, h, "wood", 0),
    box(-w / 2 + 0.04, 0, 0, 0.08, d, h, "wood", 0),
    box(w / 2 - 0.04, 0, 0, 0.08, d, h, "wood", 0),
    box(0, -d * 0.22, 0, w - 0.16, d * 0.4, h * 0.42, "sand", 0),
    box(0, -d * 0.34, h * 0.42, w - 0.16, d * 0.2, h * 0.1, "sand", 0),
    box(w * 0.32, d * 0.26, 0, 0.42, 0.38, h * 0.36, "dark", 0.02),
    ball(w * 0.32, d * 0.26, h * 0.34, 0.36, 0.32, 0.14, "metal"),
    ...opens("left", [box(-w * 0.1, d / 2 - 0.015, 0, w * 0.72, 0.02, h, "glass", 0)], null),
  ]),
];

// ---------------------------------------------------------------------------------------
// Laundry, heating, storage

export const UTILITY: readonly FurnitureType[] = [
  utility.wall("washing_machine", [0.6, 0.6, 0.85], (w, d, h) => [
    ...machine(w, d, h),
    round(0, -0.03, h, w * 0.4, d * 0.4, 0.006, "metal"),
  ]),
  utility.wall("tumble_dryer", [0.6, 0.6, 0.85], (w, d, h) => [
    ...machine(w, d, h),
    box(w * 0.22, d / 2 - 0.02, 0.04, w * 0.34, 0.03, 0.1, "metal", 0),
  ]),
  utility.wall("washer_dryer", [0.6, 0.62, 1.72], (w, d, h) => [
    ...machine(w, d, h * 0.495),
    ...machine(w, d, h, h * 0.505),
  ]),
  utility.free("laundry_basket", [0.45, 0.36, 0.55], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.92, "main", 0.06),
    box(0, 0, h * 0.92, w * 0.86, d * 0.82, h * 0.08, "white", 0.08),
  ]),
  utility.free("drying_rack", [1.5, 0.55, 0.95], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * w * 0.32, 0, 0, 0.03, d, h * 0.94, "metal", 0)),
    ...times(7, (i) =>
      box(0, -d / 2 + 0.03 + (i * (d - 0.06)) / 6, h - 0.05, w, 0.015, 0.015, "metal", 0),
    ),
    ...[-0.3, 0.05, 0.34].map((x, i) =>
      box(x * w, (i - 1) * d * 0.3, h * 0.5, w * 0.24, 0.025, h * 0.46, i % 2 ? "main" : "soft", 0),
    ),
  ]),
  utility.free("ironing_board", [1.3, 0.38, 0.92], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * w * 0.2, 0, 0, 0.04, d * 0.9, h - 0.05, "metal", 0)),
    box(0, 0, h - 0.05, w, d, 0.05, "main", 0.17),
    box(w * 0.3, 0, h, 0.24, 0.12, 0.1, "dark", 0.05),
  ]),
  utility.wall("storage_rack", [1, 0.45, 1.9], (w, d, h) => [
    ...four((i, j) => box(i * (w / 2 - 0.02), j * (d / 2 - 0.02), 0, 0.04, 0.04, h, "metal", 0)),
    ...times(4, (i) => box(0, 0, 0.1 + (i * (h - 0.16)) / 3, w, d, 0.03, "metal", 0)),
    ...times(3, (i) =>
      row(2, w - 0.1, (x, each, j) =>
        box(
          x,
          0,
          0.13 + (i * (h - 0.16)) / 3,
          each - 0.08,
          d * 0.8,
          h * 0.18,
          (i + j) % 2 ? "main" : "sand",
          0.01,
        ),
      ),
    ),
  ]),
  utility.wall("workbench", [1.6, 0.65, 1.5], (w, d, h) => [
    ...legs(w, d, h * 0.58, 0.08),
    box(0, 0, h * 0.58, w, d, 0.06, "wood", 0),
    box(0, 0, h * 0.18, w - 0.1, d - 0.1, 0.03, "wood", 0),
    box(0, -d / 2 + 0.02, h * 0.62, w, 0.04, h * 0.38, "main", 0),
    ...row(6, w * 0.8, (x, _each, i) =>
      box(x, -d / 2 + 0.05, h * (0.7 + (i % 2) * 0.06), 0.05, 0.03, h * 0.16, "metal", 0),
    ),
    box(w * 0.36, d * 0.3, h * 0.58 + 0.06, 0.16, 0.2, 0.12, "dark", 0.01),
  ]),
  utility.wall("tool_cabinet", [0.75, 0.48, 0.95], (w, d, h) => drawers(5, w, d, h)),
  utility.wall("boiler", [0.45, 0.4, 1.9], (w, d, h) => [
    box(0, 0, h - 0.75, w, d, 0.75, "white", 0.03),
    box(0, d / 2, h - 0.7, w * 0.5, 0.02, 0.08, "dark", 0),
    ...[-1, 0, 1].map((i) => box(i * 0.1, -d * 0.2, 0, 0.025, 0.025, h - 0.75, "brick", 0)),
  ]),
  utility.wall("water_heater", [0.6, 0.6, 1.7], (w, d, h) => [
    round(0, 0, 0.08, w, d, h - 0.14, "white"),
    ball(0, 0, h - 0.18, w, d, 0.18, "white"),
    ...four((i, j) => box(i * w * 0.24, j * d * 0.24, 0, 0.05, 0.05, 0.1, "dark", 0)),
    box(0, d / 2 - 0.02, h * 0.3, 0.16, 0.03, 0.1, "dark", 0),
  ]),
  utility.wall("heat_pump_indoor", [0.6, 0.66, 1.9], (w, d, h) => [
    box(0, 0, 0, w, d, h, "white", 0.03),
    box(0, d / 2, h * 0.62, w * 0.44, 0.02, h * 0.1, "screen", 0),
    box(0, d / 2 - 0.005, h * 0.48, w, 0.02, 0.015, "metal", 0),
  ]),
  utility.wall("battery", [0.7, 0.25, 1.15], (w, d, h) => [
    box(0, 0, 0, w, d, h, "white", 0.05),
    box(0, d / 2, h * 0.8, w * 0.1, 0.02, h * 0.1, "green", 0),
  ]),
  utility.wall(
    "inverter",
    [0.5, 0.2, 0.6],
    (w, d, h) => [
      box(0, 0, 0, w, d, h, "white", 0.03),
      box(0, d / 2, h * 0.6, w * 0.5, 0.02, h * 0.2, "screen", 0),
    ],
    1.1,
  ),
  utility.wall(
    "fuse_box",
    [0.45, 0.14, 0.65],
    (w, d, h) => [
      box(0, 0, 0, w, d, h, "white", 0.01),
      ...opens("left", [box(0, d / 2, 0.03, w - 0.05, 0.01, h - 0.06, "metal", 0)]),
    ],
    1.1,
  ),
  utility.wall(
    "radiator",
    [1, 0.12, 0.58],
    (w, d, h) => [
      box(0, 0, 0, w, d * 0.7, h, "white", 0.01),
      ...row(Math.max(3, Math.round(w / 0.08)), w - 0.04, (x, each) =>
        box(x, 0.01, 0.03, each * 0.5, d * 0.9, h - 0.06, "white", 0),
      ),
    ],
    0.12,
  ),
  utility.wall(
    "air_conditioner",
    [0.9, 0.22, 0.3],
    (w, d, h) => [
      box(0, 0, 0, w, d, h, "white", 0.05),
      box(0, d / 2 - 0.02, 0.01, w * 0.9, 0.05, 0.05, "metal", 0),
    ],
    2,
  ),
  utility.free("fan", [0.42, 0.36, 1.25], (w, d, h) => [
    round(0, 0, 0, w * 0.8, d * 0.9, 0.03, "dark"),
    round(0, 0, 0.03, 0.035, 0.035, h - w - 0.03, "metal"),
    ball(0, 0.02, h - w, w, d * 0.42, w, "metal"),
    ball(0, 0.03, h - w * 0.6, w * 0.24, d * 0.46, w * 0.22, "main"),
  ]),
  utility.free("air_purifier", [0.32, 0.32, 0.65], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.94, "white"),
    round(0, 0, h * 0.94, w * 0.84, d * 0.84, h * 0.06, "dark"),
  ]),
  utility.wall("vacuum_dock", [0.38, 0.5, 0.48], (w, d, h) => [
    box(0, -d * 0.22, 0, w, d * 0.52, h, "dark", 0.05),
    round(0, d * 0.16, 0, w * 0.92, w * 0.92, 0.09, "white"),
    round(0, d * 0.12, 0.09, 0.1, 0.1, 0.02, "dark"),
  ]),
  utility.wall(
    "coat_rack",
    [1, 0.3, 1.04],
    (w, d, h) => [
      box(0, -d / 2 + 0.015, h * 0.138, w, 0.03, h * 0.862, "wood", 0),
      box(0, 0, h - 0.04, w, d, 0.04, "wood", 0),
      ...row(4, w * 0.86, (x, _each, i) =>
        box(x, 0, 0, 0.14, d * 0.62, h * 0.793, i % 2 ? "main" : "soft", 0.05),
      ),
    ],
    0.76,
  ),
  utility.free("coat_stand", [0.5, 0.5, 1.75], (w, d, h) => [
    round(0, 0, 0, w * 0.7, d * 0.7, 0.04, "wood"),
    round(0, 0, 0.04, 0.045, 0.045, h - 0.04, "wood"),
    ...times(4, (i) =>
      place([box(0, w * 0.2, h * 0.9, 0.03, w * 0.4, 0.03, "wood", 0)], 0, 0, i * 90),
    ),
    box(w * 0.2, 0, h * 0.42, 0.16, d * 0.5, h * 0.48, "main", 0.06),
  ]),
  utility.wall("shoe_cabinet", [0.9, 0.3, 1.05], (w, d, h) => [
    box(0, 0, 0, w, d, h, "main", 0.01),
    ...times(3, (i) =>
      opens("flap", [
        box(
          0,
          d / 2 - 0.01,
          0.05 + (i * (h - 0.08)) / 3,
          w - 0.04,
          0.03,
          (h - 0.08) / 3 - 0.02,
          "soft",
          0,
        ),
      ]),
    ),
  ]),
  utility.wall("hall_bench", [1, 0.4, 0.5], (w, d, h) => [
    ...shelves(w, d, h * 0.84, 1, false),
    ...row(3, w - 0.1, (x, each, i) =>
      box(x, 0, 0.04, each - 0.05, d * 0.8, 0.12, i % 2 ? "main" : "dark", 0.04),
    ),
    box(0, 0, h * 0.84, w, d, h * 0.16, "main", 0.03),
  ]),
  utility.free("ladder", [0.5, 0.7, 1.4], (w, d, h) => [
    ...times(5, (i) =>
      box(
        0,
        d / 2 - 0.06 - (i * (d - 0.2)) / 6,
        h * (0.16 + i * 0.18),
        w * 0.86,
        0.09,
        0.03,
        "metal",
        0,
      ),
    ),
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.02), d * 0.2, 0, 0.04, 0.05, h * 0.96, "metal", 0),
      box(i * (w / 2 - 0.02), -d * 0.36, 0, 0.03, 0.04, h * 0.9, "metal", 0),
    ]),
    box(0, -d * 0.12, h - 0.05, w * 0.9, d * 0.3, 0.05, "main", 0.01),
  ]),
];

// ---------------------------------------------------------------------------------------
// Sport, music, games

export const HOBBY: readonly FurnitureType[] = [
  hobby.wall("piano", [1.5, 0.62, 1.2], (w, d, h) => [
    box(0, -d * 0.2, 0, w, d * 0.58, h, "main", 0.01),
    box(0, d * 0.2, h * 0.5, w, d * 0.5, h * 0.1, "main", 0.01),
    box(0, d * 0.26, h * 0.6, w * 0.9, d * 0.3, 0.015, "white", 0),
    ...row(12, w * 0.86, (x) =>
      box(x, d * 0.21, h * 0.6 + 0.015, 0.02, d * 0.18, 0.012, "dark", 0),
    ),
  ]),
  hobby.free("grand_piano", [1.5, 1.9, 1], (w, d, h) => [
    ...[
      [-0.36, 0.3],
      [0.36, 0.3],
      [0.1, -0.36],
    ].map(([x, y]) => round(x! * w, y! * d, 0, 0.1, 0.1, h * 0.62, "main")),
    box(0, d * 0.16, h * 0.62, w, d * 0.5, h * 0.3, "main", 0.05),
    round(-w * 0.12, -d * 0.14, h * 0.62, w * 0.76, d * 0.72, h * 0.3, "main"),
    box(0, d * 0.43, h * 0.62, w, d * 0.14, h * 0.12, "main", 0.02),
    box(0, d * 0.42, h * 0.74, w * 0.88, d * 0.1, 0.02, "white", 0),
  ]),
  hobby.free("guitar", [0.4, 0.35, 1.05], (w, d, h) => [
    ...legs(w, d, 0.1, 0.03, "dark"),
    ball(0, 0, 0.08, w, 0.12, h * 0.4, "main"),
    ball(0, 0, h * 0.34, w * 0.76, 0.11, h * 0.28, "main"),
    box(0, 0, h * 0.5, 0.05, 0.04, h * 0.5, "dark", 0),
  ]),
  hobby.free("drum_kit", [1.7, 1.4, 1.15], (w, d, h) => [
    round(0, d * 0.16, 0.05, 0.55, 0.45, h * 0.5, "main"),
    round(w * 0.32, -d * 0.06, h * 0.3, 0.42, 0.42, h * 0.3, "main"),
    round(-w * 0.3, -d * 0.18, h * 0.42, 0.36, 0.36, h * 0.14, "white"),
    ...[-1, 1].flatMap((i) => [
      round(i * w * 0.36, d * 0.24, 0, 0.03, 0.03, h * 0.94, "metal"),
      round(i * w * 0.36, d * 0.24, h * 0.94, 0.42, 0.42, 0.02, "sand"),
    ]),
    round(0, -d * 0.36, 0, 0.32, 0.32, h * 0.42, "dark"),
  ]),
  hobby.wall("speaker", [0.28, 0.32, 1.05], (w, d, h) => [
    box(0, 0, 0, w, d, h, "main", 0.02),
    ...[0.2, 0.46, 0.72].map((z) =>
      box(0, d / 2 - 0.005, h * z, w * 0.66, 0.02, w * 0.6, "dark", 0),
    ),
  ]),
  hobby.free("treadmill", [0.85, 1.8, 1.4], (w, d, h) => [
    box(0, d * 0.05, 0, w, d * 0.9, 0.14, "dark", 0.04),
    box(0, d * 0.08, 0.14, w * 0.62, d * 0.78, 0.02, "metal", 0.02),
    ...[-1, 1].map((i) =>
      box(i * (w / 2 - 0.05), -d * 0.38, 0.14, 0.06, 0.08, h * 0.8, "metal", 0),
    ),
    box(0, -d * 0.4, h * 0.86, w * 0.92, 0.2, h * 0.14, "main", 0.04),
  ]),
  hobby.free("exercise_bike", [0.55, 1.1, 1.3], (w, d, h) => [
    ...[-1, 1].map((i) => box(0, i * (d / 2 - 0.06), 0, w, 0.08, 0.06, "dark", 0.02)),
    box(0, 0, 0.05, 0.1, d * 0.8, 0.08, "metal", 0),
    ball(0, -d * 0.24, 0.08, 0.14, d * 0.44, d * 0.44, "main"),
    box(0, d * 0.18, 0.1, 0.06, 0.06, h * 0.6, "metal", 0),
    box(0, d * 0.2, h * 0.66, 0.2, 0.26, 0.07, "dark", 0.07),
    box(0, -d * 0.22, 0.4, 0.06, 0.06, h * 0.56, "metal", 0),
    box(0, -d * 0.2, h * 0.9, w * 0.9, 0.08, 0.05, "dark", 0.02),
  ]),
  hobby.free("rowing_machine", [0.55, 2.2, 0.55], (w, d, h) => [
    box(0, d * 0.12, 0.2, 0.1, d * 0.74, 0.08, "metal", 0),
    ...[-0.2, 0.46].map((y) => box(0, y * d, 0, w, 0.07, 0.2, "dark", 0.02)),
    ball(0, -d * 0.36, 0, 0.18, h, h, "main"),
    box(0, d * 0.14, 0.28, 0.34, 0.26, 0.07, "dark", 0.08),
  ]),
  hobby.free("weight_bench", [1.3, 1.4, 1.15], (w, d, h) => [
    box(0, d * 0.08, h * 0.32, 0.32, d * 0.82, 0.1, "main", 0.04),
    ...[-0.24, 0.4].map((y) => box(0, y * d, 0, 0.4, 0.07, h * 0.32, "metal", 0)),
    ...[-1, 1].map((i) => box(i * 0.3, -d * 0.36, 0, 0.06, 0.06, h * 0.86, "metal", 0)),
    box(0, -d * 0.36, h * 0.86, w, 0.035, 0.035, "metal", 0),
    ...[-1, 1].flatMap((i) =>
      [0, 0.06].map((s) =>
        ball(i * (w / 2 - 0.05 - s), -d * 0.36, h * 0.66, 0.05, 0.4, 0.44, "dark"),
      ),
    ),
  ]),
  hobby.free("yoga_mat", [0.65, 1.8, 0.01], (w, d, h) => [box(0, 0, 0, w, d, h, "main", 0.02)]),
  hobby.free("pool_table", [1.5, 2.6, 0.85], (w, d, h) => [
    ...legs(w * 0.92, d * 0.92, h * 0.8, 0.12),
    box(0, 0, h * 0.72, w, d, h * 0.28, "wood", 0.04),
    box(0, 0, h, w - 0.22, d - 0.22, 0.004, "green", 0.02),
    ...[-1, 0, 1].flatMap((j) =>
      [-1, 1].map((i) => round(i * (w / 2 - 0.09), j * (d / 2 - 0.09), h, 0.1, 0.1, 0.006, "dark")),
    ),
    ...times(6, (i) =>
      ball(
        ((i * 7) % 5) * 0.12 - 0.24,
        ((i * 5) % 7) * 0.14 - 0.5,
        h,
        0.06,
        0.06,
        0.06,
        i % 2 ? "main" : "white",
      ),
    ),
  ]),
  hobby.free("table_tennis", [1.53, 2.74, 0.91], (w, d, h) => [
    ...legs(w * 0.8, d * 0.8, h * 0.8, 0.05, "metal"),
    box(0, 0, h * 0.8, w, d, 0.03, "main", 0),
    box(0, 0, h * 0.8 + 0.03, 0.02, d - 0.02, 0.003, "white", 0),
    box(0, 0, h * 0.8 + 0.03, w, 0.02, h * 0.16, "white", 0),
  ]),
  hobby.free("foosball", [0.75, 1.4, 0.9], (w, d, h) => [
    ...legs(w, d, h * 0.72, 0.09),
    box(0, 0, h * 0.68, w, d, h * 0.32, "wood", 0.02),
    box(0, 0, h, w - 0.12, d - 0.14, 0.004, "green", 0.01),
    ...times(6, (i) =>
      box(
        0,
        -d * 0.36 + (i * d * 0.72) / 5,
        h + 0.02,
        w * 1.02,
        0.02,
        0.02,
        i % 2 ? "main" : "metal",
        0,
      ),
    ),
  ]),
  hobby.wall("arcade", [0.7, 0.8, 1.75], (w, d, h) => [
    box(0, -d * 0.1, 0, w, d * 0.8, h * 0.52, "main", 0.01),
    box(0, d * 0.22, h * 0.52, w, d * 0.5, 0.06, "dark", 0.01),
    box(0, -d * 0.24, h * 0.52, w, d * 0.5, h * 0.48, "main", 0.01),
    box(0, d * 0.015, h * 0.6, w * 0.8, 0.02, h * 0.26, "screen", 0),
    box(0, d * 0.02, h * 0.9, w * 0.96, 0.03, h * 0.08, "fire", 0),
    ball(-w * 0.2, d * 0.24, h * 0.55, 0.06, 0.06, 0.09, "fire"),
  ]),
  hobby.free("easel", [0.7, 0.7, 1.7], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * w * 0.36, d * 0.2, 0, 0.04, 0.05, h * 0.9, "wood", 0)),
    box(0, -d * 0.4, 0, 0.04, 0.05, h * 0.8, "wood", 0),
    box(0, d * 0.14, h * 0.4, w, 0.06, 0.04, "wood", 0),
    box(0, d * 0.12, h * 0.43, w * 0.9, 0.03, h * 0.44, "white", 0),
    box(0, d * 0.145, h * 0.52, w * 0.5, 0.02, h * 0.22, "main", 0),
  ]),
  hobby.free("sewing_table", [1.1, 0.55, 1.05], (w, d, h) => [
    ...table(w, d, h * 0.7),
    box(0, 0, h * 0.7, 0.4, 0.17, 0.06, "white", 0.03),
    box(0.15, 0, h * 0.76, 0.1, 0.14, h * 0.18, "white", 0.03),
    box(0, 0, h * 0.9, 0.38, 0.12, h * 0.1, "main", 0.03),
  ]),
  hobby.free("christmas_tree", [1.2, 1.2, 2.1], (w, d, h) => [
    round(0, 0, 0, 0.12, 0.12, h * 0.16, "wood"),
    round(0, 0, h * 0.1, w, d, h * 0.38, "green", 0.45),
    round(0, 0, h * 0.36, w * 0.76, d * 0.76, h * 0.34, "green", 0.4),
    round(0, 0, h * 0.6, w * 0.52, d * 0.52, h * 0.34, "green", 0.05),
    ...times(12, (i) => {
      const a = i * 2.4;
      const r = 0.43 - i * 0.026;
      return ball(
        Math.cos(a) * w * r,
        Math.sin(a) * d * r,
        h * (0.17 + i * 0.055),
        0.08,
        0.08,
        0.08,
        i % 3 ? "main" : "fire",
      );
    }),
    ball(0, 0, h * 0.94, 0.12, 0.12, h * 0.06, "fire"),
  ]),
];

// ---------------------------------------------------------------------------------------
// Garden and terrace

const loungerParts: MakeParts = (w, d, h) => [
  ...legs(w, d, h * 0.34, 0.05),
  box(0, d * 0.13, h * 0.34, w, d * 0.72, 0.05, "wood", 0.02),
  box(0, d * 0.13, h * 0.34 + 0.05, w - 0.06, d * 0.7, 0.07, "main", 0.04),
  ...times(4, (i) =>
    box(
      0,
      -d * 0.24 - (i * d) / 16,
      h * (0.4 + i * 0.13),
      w - 0.06,
      d / 13,
      h * 0.18,
      "main",
      0.02,
    ),
  ),
];

const bushParts: MakeParts = (w, d, h) => [
  ball(0, 0, 0, w * 0.82, d * 0.82, h * 0.9, "green"),
  ball(-w * 0.2, d * 0.14, 0, w * 0.58, d * 0.6, h * 0.72, "green"),
  ball(w * 0.2, -d * 0.12, h * 0.1, w * 0.56, d * 0.62, h * 0.74, "green"),
  ball(w * 0.12, d * 0.2, 0, w * 0.52, d * 0.54, h * 0.62, "green"),
];

/** A gate of upright bars. The first part is all of it, for the way it moves. */
const gateParts = (x: number, w: number, d: number, h: number): Part[] => [
  box(x, 0, 0.06, w, d * 0.5, 0.08, "main", 0),
  box(x, 0, h - 0.12, w, d * 0.5, 0.08, "main", 0),
  ...row(Math.max(4, Math.round(w / 0.14)), w, (at, each) =>
    box(x + at, 0, 0.06, each * 0.5, d * 0.36, h - 0.06, "main", 0),
  ),
];

export const OUTDOOR: readonly FurnitureType[] = [
  outdoor.free("garden_set", [1.8, 1.9, 0.85], (w, d, h) => [
    ...table(w * 0.86, d - 0.75, h * 0.88),
    ...row(2, w * 0.84, (x) => [...chairAt(x, -d / 2 + 0.23, 0), ...chairAt(x, d / 2 - 0.23, 180)]),
  ]),
  outdoor.free("garden_lounge", [2.4, 1.9, 0.75], (w, d, h) => [
    box(0, -d / 2 + 0.38, 0.05, w, 0.76, h * 0.36, "wood", 0.02),
    box(w / 2 - 0.38, 0, 0.05, 0.76, d, h * 0.36, "wood", 0.02),
    box(-0.02, -d / 2 + 0.42, h * 0.42, w - 0.1, 0.62, h * 0.16, "main", 0.05),
    box(w / 2 - 0.42, 0.02, h * 0.42, 0.62, d - 0.1, h * 0.16, "main", 0.05),
    box(0, -d / 2 + 0.08, h * 0.42, w, 0.15, h * 0.58, "main", 0.05),
    box(w / 2 - 0.08, 0, h * 0.42, 0.15, d, h * 0.58, "main", 0.05),
    ...place(table(0.7, 0.6, h * 0.45), -w * 0.12, d * 0.24),
  ]),
  outdoor.free("sun_lounger", [0.7, 2, 0.8], loungerParts),
  outdoor.free("parasol", [2.6, 2.6, 2.4], (w, d, h) => [
    round(0, 0, 0, 0.5, 0.5, 0.08, "dark"),
    round(0, 0, 0.08, 0.05, 0.05, h - 0.1, "wood"),
    round(0, 0, h * 0.82, w, d, h * 0.18, "main", 0.06),
  ]),
  outdoor.free("garden_bench", [1.5, 0.6, 0.85], (w, d, h) => [
    ...legs(w, d, h * 0.5, 0.06),
    ...times(4, (i) => box(0, -d * 0.24 + i * d * 0.2, h * 0.5, w, d * 0.16, 0.035, "wood", 0)),
    ...times(3, (i) => box(0, -d / 2 + 0.03, h * (0.6 + i * 0.14), w, 0.04, h * 0.1, "wood", 0)),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.03), 0, h * 0.7, 0.06, d, 0.04, "wood", 0)),
  ]),
  outdoor.free("swing_seat", [1.9, 1.2, 1.7], (w, d, h) => [
    ...four((i, j) => box(i * (w / 2 - 0.04), j * (d / 2 - 0.04), 0, 0.06, 0.06, h, "metal", 0)),
    ...place(shelves(w * 0.84, d * 0.5, 0.04, 1, false).slice(3, 4), 0, 0, 0, h * 0.26),
    box(0, 0.02, h * 0.28, w * 0.82, d * 0.48, 0.1, "main", 0.04),
    box(0, -d * 0.22, h * 0.3, w * 0.82, 0.1, h * 0.3, "main", 0.04),
    box(0, 0, h - 0.04, w, d, 0.04, "soft", 0.03),
  ]),
  outdoor.free("bbq", [1.25, 0.6, 1.15], (w, d, h) => [
    box(0, 0, 0.08, w * 0.56, d * 0.8, h * 0.56, "dark", 0.01),
    ...four((i, j) => ball(i * w * 0.22, j * d * 0.28, 0, 0.09, 0.09, 0.09, "dark")),
    box(0, 0, h * 0.64, w, d * 0.8, 0.04, "metal", 0.01),
    ...opens("lid", [
      box(0, 0, h * 0.68, w * 0.58, d * 0.86, h * 0.32, "main", 0.1),
      box(0, d * 0.44, h * 0.82, w * 0.4, 0.03, 0.03, "metal", 0),
    ]),
  ]),
  outdoor.free("fire_pit", [0.9, 0.9, 0.45], (w, d, h) => [
    round(0, 0, 0, w * 0.6, d * 0.6, h * 0.7, "dark", 1.6),
    round(0, 0, h * 0.7, w * 0.8, d * 0.8, 0.01, "dark"),
    ...times(4, (i) =>
      ball(
        Math.cos(i * 1.57) * w * 0.12,
        Math.sin(i * 1.57) * d * 0.12,
        h * 0.68,
        w * 0.24,
        d * 0.24,
        h * (i % 2 ? 0.32 : 0.24),
        "fire",
      ),
    ),
  ]),
  outdoor.free("pool", [6, 3, 0.12], (w, d, h) => [
    box(0, 0, 0, w, d, h, "sand", 0.2),
    box(0, 0, h, w - 0.6, d - 0.6, 0.004, "water", 0.12),
    ...[-1, 1].map((i) => box(w / 2 - 0.34, i * 0.2, h, 0.3, 0.04, 0.04, "metal", 0)),
  ]),
  outdoor.free("round_pool", [3.6, 3.6, 0.9], (w, d, h) => [
    round(0, 0, 0, w, d, h, "main"),
    round(0, 0, h, w - 0.24, d - 0.24, 0.004, "water"),
  ]),
  outdoor.free("hot_tub", [2, 2, 0.9], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.86, "wood", 0.18),
    box(0, 0, h * 0.86, w, d, h * 0.14, "white", 0.2),
    box(0, 0, h, w - 0.4, d - 0.4, 0.004, "water", 0.3),
  ]),
  outdoor.free("tree", [3, 3, 4.5], (w, d, h) => [
    round(0, 0, 0, w * 0.1, d * 0.1, h * 0.46, "wood", 0.8),
    ...leaves(w, d, h * 0.34, h * 0.66),
  ]),
  outdoor.free("conifer", [1.8, 1.8, 4.2], (w, d, h) => [
    round(0, 0, 0, 0.18, 0.18, h * 0.14, "wood"),
    round(0, 0, h * 0.1, w, d, h * 0.42, "green", 0.42),
    round(0, 0, h * 0.38, w * 0.74, d * 0.74, h * 0.36, "green", 0.36),
    round(0, 0, h * 0.64, w * 0.48, d * 0.48, h * 0.36, "green", 0.04),
  ]),
  outdoor.free("bush", [1, 0.9, 0.85], bushParts),
  outdoor.free("hedge", [2, 0.5, 1.4], (w, d, h) => [
    box(0, 0, 0, w, d, h, "green", 0.1),
    ...row(Math.max(2, Math.round(w / 0.4)), w, (x, each) =>
      ball(x, 0, h * 0.86, each * 0.98, d * 0.92, h * 0.14, "green"),
    ),
  ]),
  outdoor.free("flower_bed", [1.6, 0.7, 0.45], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.3, "wood", 0.02),
    box(0, 0, h * 0.3, w - 0.08, d - 0.08, 0.01, "dark", 0),
    ...times(Math.max(6, Math.round(w * 9)), (i) => {
      const x = (((i * 0.7549) % 1) - 0.5) * (w - 0.28);
      const y = (((i * 0.5698) % 1) - 0.5) * (d - 0.26);
      return ball(
        x,
        y,
        h * 0.3,
        0.17,
        0.17,
        h * (0.4 + (i % 3) * 0.14),
        i % 3 === 0 ? "main" : i % 3 === 1 ? "green" : "soft",
      );
    }),
  ]),
  outdoor.free("raised_bed", [1.5, 0.8, 0.8], (w, d, h) => [
    ...times(4, (i) => box(0, 0, (i * h * 0.8) / 4, w, d, (h * 0.8) / 4 - 0.01, "wood", 0)),
    box(0, 0, h * 0.8, w - 0.1, d - 0.1, 0.01, "dark", 0),
    ...times(8, (i) =>
      ball(
        ((i % 4) - 1.5) * w * 0.22,
        (i < 4 ? -1 : 1) * d * 0.2,
        h * 0.8,
        0.22,
        0.2,
        h * 0.2,
        "green",
      ),
    ),
  ]),
  outdoor.free("planter", [0.9, 0.36, 0.85], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.48, "main", 0.02),
    ...row(3, w * 0.94, (x, each) => ball(x, 0, h * 0.42, each, d * 0.94, h * 0.58, "green")),
  ]),
  outdoor.free("shed", [2.4, 1.8, 2.2], (w, d, h) => [
    box(0, 0, 0, w - 0.16, d - 0.16, h * 0.86, "wood", 0),
    box(0, 0, h * 0.86, w, d, h * 0.08, "dark", 0),
    box(0, 0, h * 0.94, w * 0.6, d, h * 0.06, "dark", 0),
    ...opens("left", [box(-w * 0.12, d / 2 - 0.08, 0.05, 0.85, 0.03, h * 0.74, "main", 0)]),
  ]),
  outdoor.free("greenhouse", [2.4, 1.9, 2], (w, d, h) => [
    box(0, 0, 0, w, d, 0.12, "metal", 0),
    ...four((i, j) =>
      box(i * (w / 2 - 0.03), j * (d / 2 - 0.03), 0.12, 0.05, 0.05, h - 0.2, "metal", 0),
    ),
    ...[-1, 1].flatMap((i) => [
      box(0, i * (d / 2 - 0.02), 0.12, w - 0.1, 0.02, h - 0.2, "glass", 0),
      box(i * (w / 2 - 0.02), 0, 0.12, 0.02, d - 0.1, h - 0.2, "glass", 0),
      box(0, i * d * 0.3, 0.12, w - 0.3, d * 0.24, 0.2, "wood", 0),
      ...row(4, w - 0.4, (x) => ball(x, i * d * 0.3, 0.3, 0.32, 0.32, 0.5, "green")),
    ]),
    box(0, 0, h - 0.08, w, d, 0.03, "glass", 0),
  ]),
  outdoor.free("swing_set", [2.4, 1.6, 2.1], (w, d, h) => [
    ...four((i, j) => box(i * (w / 2 - 0.05), j * d * 0.42, 0, 0.09, 0.09, h * 0.98, "wood", 0)),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.05), 0, h - 0.1, 0.09, d * 0.92, 0.08, "wood", 0)),
    box(0, 0, h - 0.1, w, 0.1, 0.1, "wood", 0),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.2, 0, h * 0.22, 0.45, 0.2, 0.04, "main", 0.02),
      ...[-1, 1].map((k) =>
        box(i * w * 0.2 + k * 0.2, 0, h * 0.24, 0.012, 0.012, h * 0.7, "metal", 0),
      ),
    ]),
  ]),
  outdoor.free("trampoline", [3, 3, 0.85], (w, d, h) => [
    ...times(6, (i) =>
      round(
        Math.cos(i * 1.047) * w * 0.44,
        Math.sin(i * 1.047) * d * 0.44,
        0,
        0.06,
        0.06,
        h * 0.9,
        "metal",
      ),
    ),
    round(0, 0, h * 0.9, w, d, h * 0.08, "main"),
    round(0, 0, h * 0.98, w * 0.86, d * 0.86, 0.01, "dark"),
  ]),
  outdoor.free("sandpit", [1.5, 1.5, 0.25], (w, d, h) => [
    box(0, 0, 0, w, d, h, "wood", 0.02),
    box(0, 0, h, w - 0.24, d - 0.24, 0.004, "sand", 0.01),
    pot(w * 0.16, d * 0.1, h, 0.18, 0.18, 0.16),
  ]),
  outdoor.free("dog_house", [0.9, 1.1, 0.95], (w, d, h) => [
    box(0, 0, 0, w * 0.86, d * 0.9, h * 0.68, "wood", 0),
    box(0, d * 0.45, 0, w * 0.4, 0.03, h * 0.46, "dark", 0),
    box(0, 0, h * 0.68, w, d, h * 0.12, "main", 0),
    box(0, 0, h * 0.8, w * 0.6, d, h * 0.2, "main", 0),
  ]),
  outdoor.wall("waste_bins", [1.9, 0.75, 1.1], (w, d, h) =>
    row(3, w, (x, each, i) => [
      box(
        x,
        0,
        0.06,
        each - 0.08,
        d * 0.86,
        h * 0.84,
        (["dark", "main", "green"] as const)[i % 3]!,
        0.04,
      ),
      ...opens("lid", [
        box(
          x,
          0.02,
          h * 0.88,
          each - 0.04,
          d * 0.94,
          h * 0.12,
          (["dark", "main", "green"] as const)[i % 3]!,
          0.04,
        ),
      ]),
    ]),
  ),
  outdoor.free("mailbox", [0.4, 0.3, 1.2], (w, d, h) => [
    box(0, 0, 0, 0.07, 0.07, h * 0.68, "wood", 0),
    box(0, 0, h * 0.68, w, d, h * 0.32, "main", 0.02),
    ...opens("flap", [
      box(0, d / 2, h * 0.7, w * 0.88, 0.02, h * 0.18, "main", 0),
      box(0, d / 2 + 0.01, h * 0.84, w * 0.2, 0.02, 0.02, "metal", 0),
    ]),
    box(0, d / 2, h * 0.92, w * 0.7, 0.02, 0.03, "dark", 0),
  ]),
  outdoor.free("garden_lamp", [0.2, 0.2, 0.9], (w, d, h) => [
    round(0, 0, 0, w * 0.4, d * 0.4, h * 0.78, "dark"),
    round(0, 0, h * 0.78, w * 0.8, d * 0.8, h * 0.16, "shade"),
    round(0, 0, h * 0.94, w, d, h * 0.06, "dark"),
  ]),
  outdoor.wall("heat_pump", [1.1, 0.45, 1], (w, d, h) => [
    box(0, 0, 0.08, w, d, h - 0.08, "white", 0.03),
    ...[-1, 1].map((i) => box(i * w * 0.36, 0, 0, 0.08, d, 0.08, "dark", 0)),
    box(-w * 0.12, d / 2 - 0.005, h * 0.2, w * 0.62, 0.02, h * 0.66, "dark", 0),
  ]),
  outdoor.free("fence", [2, 0.08, 1.1], (w, d, h) => [
    ...[0.24, 0.72].map((z) => box(0, -d * 0.2, h * z, w, d * 0.4, 0.07, "wood", 0)),
    ...row(Math.max(4, Math.round(w / 0.16)), w, (x, each) =>
      box(x, d * 0.16, 0.04, each * 0.68, d * 0.4, h - 0.04, "main", 0),
    ),
  ]),
  outdoor.free("garden_gate", [1.1, 0.1, 1.15], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.05), 0, 0, 0.1, d, h, "wood", 0)),
    ...opens("left", gateParts(0, w - 0.22, d, h - 0.05), null),
  ]),
  outdoor.free("driveway_gate", [3.6, 0.12, 1.4], (w, d, h) =>
    [-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.09), 0, 0, 0.18, 0.18, h, "brick", 0),
      ...opens(
        i < 0 ? "left" : "right",
        gateParts((i * (w - 0.38)) / 4, (w - 0.4) / 2 - 0.01, d * 0.6, h - 0.1),
        null,
      ),
    ]),
  ),
  outdoor.free("sliding_gate", [4, 0.12, 1.4], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.09), 0, 0, 0.18, 0.18, h, "brick", 0)),
    box(0, 0, 0, w - 0.36, d * 0.4, 0.012, "metal", 0),
    ...opens("slide_left", gateParts(0, w - 0.38, d * 0.5, h - 0.1), null),
  ]),
  outdoor.free("solar_panels", [3.4, 1.8, 0.35], (w, d, h) => [
    ...row(3, w, (x, each) => [
      box(x, 0, h * 0.7, each - 0.04, d, 0.04, "metal", 0),
      box(x, 0, h * 0.7 + 0.04, each - 0.1, d - 0.06, 0.01, "screen", 0),
    ]),
    ...legs(w * 0.9, d * 0.8, h * 0.7, 0.05, "metal"),
  ]),
];

// ---------------------------------------------------------------------------------------
// Vehicles

const wheels = (w: number, d: number, size: number): Part[] =>
  four((i, j) => ball(i * (w / 2 - 0.1), j * d * 0.31, 0, 0.22, size, size, "dark"));

const twoWheels = (d: number, size: number): Part[] =>
  [-1, 1].map((j) => ball(0, j * (d / 2 - size / 2), 0, 0.09, size, size, "dark"));

export const VEHICLES: readonly FurnitureType[] = [
  vehicles.free("car", [1.8, 4.3, 1.45], (w, d, h) => [
    ...wheels(w, d, 0.62),
    box(0, 0, 0.22, w, d, h * 0.42, "main", 0.35),
    box(0, d * 0.05, h * 0.55, w * 0.86, d * 0.52, h * 0.36, "glass", 0.25),
    box(0, d * 0.05, h * 0.55, w * 0.7, d * 0.42, h * 0.34, "dark", 0.2),
    box(0, d * 0.07, h * 0.91, w * 0.8, d * 0.34, h * 0.09, "main", 0.2),
    ...[-1, 1].map((i) =>
      box(i * w * 0.34, -d / 2 + 0.03, h * 0.36, w * 0.2, 0.06, 0.1, "shade", 0.02),
    ),
  ]),
  vehicles.free("suv", [1.95, 4.6, 1.75], (w, d, h) => [
    ...wheels(w, d, 0.72),
    box(0, 0, 0.28, w, d, h * 0.4, "main", 0.25),
    box(0, d * 0.1, h * 0.55, w * 0.9, d * 0.68, h * 0.35, "glass", 0.18),
    box(0, d * 0.1, h * 0.55, w * 0.74, d * 0.58, h * 0.33, "dark", 0.15),
    box(0, d * 0.12, h * 0.9, w * 0.86, d * 0.58, h * 0.08, "main", 0.16),
    ...[-1, 1].map((i) =>
      box(i * w * 0.36, d * 0.12, h * 0.98, 0.05, d * 0.5, h * 0.02, "metal", 0),
    ),
  ]),
  vehicles.free("van", [2, 5.4, 2.3], (w, d, h) => [
    ...wheels(w, d, 0.72),
    box(0, d * 0.09, 0.3, w, d * 0.82, h - 0.3, "main", 0.12),
    box(0, -d * 0.36, 0.3, w * 0.96, d * 0.28, h * 0.36, "main", 0.2),
    box(0, -d * 0.31, h * 0.5, w * 0.9, d * 0.05, h * 0.34, "glass", 0.05),
  ]),
  vehicles.free("motorcycle", [0.8, 2.1, 1.15], (w, d, h) => [
    ...twoWheels(d, 0.62),
    box(0, 0, h * 0.32, 0.28, d * 0.4, h * 0.3, "metal", 0.06),
    box(0, -d * 0.08, h * 0.6, 0.3, d * 0.26, h * 0.2, "main", 0.1),
    box(0, d * 0.16, h * 0.58, 0.28, d * 0.3, h * 0.12, "dark", 0.08),
    box(0, -d * 0.26, h * 0.88, w, 0.05, 0.05, "dark", 0),
    ball(0, -d * 0.34, h * 0.66, 0.2, 0.16, 0.2, "shade"),
  ]),
  vehicles.free("bicycle", [0.6, 1.8, 1.05], (w, d, h) => [
    ...twoWheels(d, 0.68).map((p) => ({ ...p, w: 0.05 })),
    box(0, 0, h * 0.56, 0.05, d * 0.42, 0.05, "main", 0),
    box(0, d * 0.12, h * 0.3, 0.05, 0.05, h * 0.56, "main", 0),
    box(0, -d * 0.22, h * 0.32, 0.05, 0.05, h * 0.62, "main", 0),
    box(0, d * 0.13, h * 0.86, 0.16, 0.26, 0.06, "dark", 0.05),
    box(0, -d * 0.2, h * 0.94, w, 0.05, 0.04, "dark", 0),
  ]),
  vehicles.free("cargo_bike", [0.7, 2.5, 1.1], (w, d, h) => [
    ...twoWheels(d, 0.55).map((p) => ({ ...p, w: 0.06 })),
    box(0, -d * 0.16, h * 0.26, w * 0.9, d * 0.32, h * 0.44, "wood", 0.04),
    box(0, d * 0.14, h * 0.3, 0.06, d * 0.4, 0.06, "main", 0),
    box(0, d * 0.2, h * 0.3, 0.05, 0.05, h * 0.54, "main", 0),
    box(0, d * 0.21, h * 0.84, 0.17, 0.26, 0.06, "dark", 0.05),
    box(0, d * 0.03, h * 0.92, w, 0.05, 0.04, "dark", 0),
  ]),
  vehicles.free("e_scooter", [0.5, 1.15, 1.15], (w, d, h) => [
    ...twoWheels(d, 0.24),
    box(0, d * 0.04, 0.12, 0.17, d * 0.62, 0.05, "main", 0.03),
    box(0, -d * 0.36, 0.14, 0.05, 0.05, h * 0.84, "metal", 0),
    box(0, -d * 0.35, h * 0.94, w, 0.05, 0.05, "dark", 0),
  ]),
  vehicles.free("lawn_mower", [0.6, 1.4, 1], (w, d, h) => [
    ...four((i, j) => ball(i * (w / 2 - 0.05), -d * 0.2 + j * 0.24, 0, 0.09, 0.2, 0.2, "dark")),
    box(0, -d * 0.2, 0.1, w * 0.86, d * 0.44, 0.2, "main", 0.08),
    box(0, -d * 0.2, 0.3, w * 0.4, d * 0.2, 0.12, "dark", 0.04),
    ...times(5, (i) =>
      [-1, 1].map((k) =>
        box(
          k * w * 0.32,
          d * (0.06 + i * 0.09),
          h * (0.26 + i * 0.15),
          0.03,
          d * 0.1,
          h * 0.16,
          "metal",
          0,
        ),
      ),
    ),
    box(0, d * 0.45, h * 0.96, w * 0.68, 0.04, 0.04, "dark", 0),
  ]),
  vehicles.wall(
    "wallbox",
    [0.3, 0.18, 0.9],
    (w, d, h) => {
      // Its cable hangs below it.
      const own = Math.min(0.45, h * 0.75);
      return [
        box(0, 0, h - own, w, d, own, "white", 0.05),
        box(0, d / 2, h - own * 0.445, w * 0.5, 0.02, own * 0.222, "green", 0),
        box(w * 0.2, 0.02, 0, 0.035, 0.035, h * 0.533, "dark", 0),
      ];
    },
    0.6,
  ),
];

// ---------------------------------------------------------------------------------------
// Parts of the building

/** Steps that go up from the front (+y) to the back. */
const steps = (count: number, w: number, d: number, from: number, rise: number): Part[] =>
  times(count, (i) =>
    box(
      0,
      d / 2 - (d / count) * (i + 0.5),
      Math.max(0, from + i * rise - 0.12),
      w,
      d / count,
      Math.min(rise + 0.12, from + (i + 1) * rise),
      "wood",
      0,
    ),
  );

export const BUILDING: readonly FurnitureType[] = [
  building.free("stairs", [1, 3, 2.8], (w, d, h) => {
    const count = Math.max(3, Math.round(h / 0.19));
    return steps(count, w, d, 0, h / count);
  }),
  building.free("stairs_corner", [2.2, 2.4, 2.8], (w, d, h) => {
    const count = Math.max(6, Math.round(h / 0.19));
    const wide = Math.min(1, w * 0.45, d * 0.45);
    const first = Math.round(count * 0.5);
    const rise = h / count;
    return [
      ...place(steps(first, wide, d - wide, 0, rise), -w / 2 + wide / 2, wide / 2),
      box(
        -w / 2 + wide / 2,
        -d / 2 + wide / 2,
        Math.max(0, first * rise - 0.12),
        wide,
        wide,
        rise + 0.12,
        "wood",
        0,
      ),
      ...place(
        steps(count - first - 1, wide, w - wide, (first + 1) * rise, rise),
        wide / 2,
        -d / 2 + wide / 2,
        90,
      ),
    ];
  }),
  building.free("stairs_u", [2.1, 2.4, 2.8], (w, d, h) => {
    const count = Math.max(6, Math.round(h / 0.19));
    const wide = w / 2 - 0.04;
    const landing = Math.min(wide, d * 0.4);
    const first = Math.floor((count - 1) / 2);
    const rise = h / count;
    return [
      ...place(steps(first, wide, d - landing, 0, rise), -w / 2 + wide / 2, landing / 2),
      box(
        0,
        -d / 2 + landing / 2,
        Math.max(0, first * rise - 0.12),
        w,
        landing,
        rise + 0.12,
        "wood",
        0,
      ),
      ...place(
        steps(count - first - 1, wide, d - landing, (first + 1) * rise, rise),
        w / 2 - wide / 2,
        landing / 2,
        180,
      ),
    ];
  }),
  building.free("spiral_stairs", [1.7, 1.7, 2.8], (w, d, h) => {
    const count = Math.max(8, Math.round(h / 0.2));
    const r = Math.min(w, d) / 2;
    return [
      round(0, 0, 0, 0.14, 0.14, h, "metal"),
      ...times(count, (i) =>
        place(
          [box(0, r * 0.5, ((i + 0.6) * h) / count, r * 0.42, r * 0.86, 0.05, "wood", 0.04)],
          0,
          0,
          (i * 330) / count,
        ),
      ),
    ];
  }),
  building.free("railing", [2, 0.08, 1], (w, d, h) => [
    box(0, 0, h - 0.05, w, d, 0.05, "wood", 0),
    ...row(Math.max(3, Math.round(w / 0.14)), w, (x) =>
      box(x, 0, 0, 0.025, 0.025, h - 0.05, "metal", 0),
    ),
  ]),
  building.free("glass_railing", [2, 0.06, 1], (w, d, h) => [
    box(0, 0, h - 0.04, w, d, 0.04, "metal", 0),
    box(0, 0, 0, w, d, 0.05, "metal", 0),
    box(0, 0, 0.05, w, 0.02, h - 0.09, "glass", 0),
  ]),
  building.free("column", [0.35, 0.35, 2.5], (w, d, h) => [
    box(0, 0, 0, w, d, 0.08, "main", 0),
    round(0, 0, 0.08, w * 0.8, d * 0.8, h - 0.16, "main"),
    box(0, 0, h - 0.08, w, d, 0.08, "main", 0),
  ]),
  building.free("pillar", [0.3, 0.3, 2.5], (w, d, h) => [box(0, 0, 0, w, d, h, "main", 0)]),
  building.wall("chimney", [0.6, 0.5, 2.5], (w, d, h) =>
    times(8, (i) => box(0, 0, (i * h) / 8, w, d, h / 8 - 0.012, "brick", 0)),
  ),
  building.free("elevator", [1.5, 1.6, 2.4], (w, d, h) => [
    box(0, 0, 0, w, d, 0.06, "metal", 0),
    box(0, -d / 2 + 0.03, 0.06, w, 0.06, h - 0.06, "metal", 0),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.03), 0, 0.06, 0.06, d, h - 0.06, "metal", 0)),
    ...[-1, 1].flatMap((i) =>
      opens(
        i < 0 ? "slide_left" : "slide_right",
        [box((i * w) / 4, d / 2 - 0.02, 0.06, w / 2 - 0.02, 0.03, h - 0.1, "main", 0)],
        null,
      ),
    ),
  ]),
  building.wall("curtain", [1.8, 0.16, 2.4], (w, d, h) => [
    box(0, 0, h - 0.03, w, 0.03, 0.03, "metal", 0),
    ...[-1, 1].flatMap((i) =>
      row(5, w * 0.24, (x, each, k) =>
        round(i * w * 0.37 + x, 0, 0.02, each * 1.05, d * (k % 2 ? 0.9 : 0.6), h - 0.06, "main"),
      ),
    ),
  ]),
  building.free("room_divider", [1.6, 0.4, 1.75], (w, _d, h) =>
    row(3, w, (x, each, i) =>
      place(
        [
          box(0, 0, 0.03, each * 0.98, 0.03, h - 0.03, "main", 0),
          box(0, 0, h - 0.05, each, 0.045, 0.05, "wood", 0),
          box(0, 0, 0, each, 0.045, 0.05, "wood", 0),
        ],
        x,
        0,
        i % 2 ? 22 : -22,
      ),
    ),
  ),
  building.wall(
    "picture",
    [0.8, 0.05, 0.56],
    (w, d, h) => [
      box(0, 0, 0, w, d * 0.7, h, "wood", 0),
      box(0, 0.01, 0.05, w - 0.1, d * 0.7, h - 0.1, "main", 0),
    ],
    1.29,
  ),
];
