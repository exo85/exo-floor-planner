/** More for kitchen, bath, utility room, work, hobbies, vehicles, and parts of the building. */
import {
  ball,
  box,
  cabinet,
  counter,
  drawers,
  four,
  group,
  legs,
  opens,
  place,
  pot,
  round,
  row,
  shelves,
  table,
  times,
  type FurnitureType,
  type Part,
  type Tone,
} from "./parts.ts";

const kitchen = group("kitchen");
const bath = group("bath");
const utility = group("utility");
const work = group("work");
const hobby = group("hobby");
const vehicles = group("vehicles");
const building = group("building");

const noise = (i: number, k = 0.7549): number => (i * k) % 1;

const rod = (x: number, y: number, z: number, h: number, size = 0.03, tone: Tone = "metal"): Part =>
  round(x, y, z, size, size, h, tone);

/** Lying on its side: a wheel, or a roll. Seen from the side it is round. */
const wheel = (x: number, y: number, size: number, thick = 0.1, tone: Tone = "dark"): Part =>
  ball(x, y, 0, thick, size, size, tone);

const rings = (x: number, y: number, z: number, w: number, d: number): Part[] => [
  box(x, y, z, w, d, 0.012, "dark", 0.02),
  ...four((i, j) =>
    round(x + (i * w) / 4.4, y + (j * d) / 4.4, z + 0.012, 0.18, 0.18, 0.004, "metal"),
  ),
];

const tap = (x: number, y: number, z: number): Part[] => [
  rod(x, y, z, 0.24, 0.035),
  box(x, y + 0.08, z + 0.22, 0.025, 0.18, 0.025, "metal", 0),
];

export const MORE_KITCHEN: readonly FurnitureType[] = [
  kitchen.wall("drawer_counter", [0.9, 0.62, 0.9], (w, d, h) => [
    ...drawers(3, w, d - 0.03, h - 0.05),
    box(0, 0, h - 0.04, w, d, 0.04, "wood", 0.01),
  ]),
  kitchen.wall("double_sink", [1.2, 0.62, 0.9], (w, d, h) => [
    ...counter(w, d, h),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.19, 0.04, h, w * 0.34, d * 0.62, 0.005, "metal", 0.05),
      box(i * w * 0.19, 0.04, h + 0.001, w * 0.3, d * 0.5, 0.006, "water", 0.05),
    ]),
    ...tap(0, -d * 0.34, h),
  ]),
  kitchen.wall("range_cooker", [0.9, 0.65, 0.92], (w, d, h) => [
    box(0, 0, 0.06, w, d - 0.03, h - 0.08, "main", 0.01),
    ...opens("flap", [
      box(-w * 0.17, d / 2 - 0.02, h * 0.16, w * 0.6, 0.03, h * 0.54, "dark", 0),
      box(-w * 0.17, d / 2 + 0.01, h * 0.66, w * 0.54, 0.03, 0.025, "metal", 0),
    ]),
    ...opens("right", [box(w * 0.32, d / 2 - 0.02, h * 0.16, w * 0.3, 0.03, h * 0.54, "dark", 0)]),
    ...row(7, w * 0.9, (x) => ball(x, d / 2, h * 0.79, 0.05, 0.04, 0.05, "metal")),
    ...rings(-w * 0.16, 0, h - 0.02, w * 0.6, d * 0.8),
    round(w * 0.32, 0, h - 0.008, 0.24, 0.24, 0.008, "dark"),
    box(0, -d / 2 + 0.02, h - 0.02, w, 0.04, 0.1, "metal", 0),
  ]),
  kitchen.wall("breakfast_bar", [1.6, 1, 1.05], (w, d, h) => [
    box(0, -d * 0.2, h - 0.05, w, d * 0.42, 0.05, "wood", 0.03),
    rod(-w * 0.42, -d * 0.08, 0, h - 0.05, 0.06),
    rod(w * 0.42, -d * 0.08, 0, h - 0.05, 0.06),
    ...row(Math.max(2, Math.round(w / 0.7)), w * 0.9, (x) => [
      round(x, d * 0.24, 0, 0.36, 0.36, 0.02, "metal"),
      rod(x, d * 0.24, 0.02, h * 0.68, 0.05),
      round(x, d * 0.24, h * 0.7, 0.36, 0.36, 0.06, "main"),
      box(x, d * 0.4, h * 0.72, 0.32, 0.04, h * 0.2, "main", 0.02),
    ]),
  ]),
  kitchen.wall("pantry", [0.9, 0.6, 2.2], (w, d, h) => [
    ...shelves(w, d - 0.04, h, 5),
    ...row(2, w, (x, each, i) =>
      opens(
        i ? "right" : "left",
        [
          box(x, d / 2 - 0.02, 0.04, each - 0.015, 0.03, h - 0.08, "main", 0),
          box(x + (i ? -1 : 1) * each * 0.38, d / 2 + 0.01, h * 0.42, 0.02, 0.03, 0.24, "metal", 0),
        ],
        null,
      ),
    ),
  ]),
  kitchen.wall("wine_fridge", [0.6, 0.58, 0.85], (w, d, h) => [
    box(0, -0.02, 0, w, d - 0.04, h, "dark", 0.01),
    ...times(5, (j) =>
      row(5, w * 0.8, (x) =>
        ball(x, d / 2 - 0.05, h * (0.14 + j * 0.16), 0.08, 0.06, 0.08, j % 2 ? "green" : "brick"),
      ),
    ),
    ...opens(
      "right",
      [
        box(0, d / 2 - 0.01, 0.04, w - 0.02, 0.025, h - 0.06, "glass", 0),
        box(-w * 0.42, d / 2 + 0.015, h * 0.3, 0.02, 0.03, h * 0.4, "metal", 0),
      ],
      "dark",
    ),
  ]),
  kitchen.free(
    "coffee_machine",
    [0.3, 0.4, 0.38],
    (w, d, h) => [
      box(0, -d * 0.18, 0, w, d * 0.62, h, "main", 0.03),
      box(0, d * 0.18, 0, w * 0.94, d * 0.6, h * 0.14, "metal", 0.02),
      box(0, d * 0.16, h * 0.66, w, d * 0.42, h * 0.34, "main", 0.03),
      box(0, d * 0.2, h * 0.54, 0.07, 0.07, h * 0.14, "metal", 0.01),
      round(0, d * 0.2, h * 0.15, 0.09, 0.09, 0.08, "white"),
      box(0, d * 0.375, h * 0.74, w * 0.6, 0.01, h * 0.16, "screen", 0),
    ],
    0.9,
  ),
  kitchen.free(
    "kettle",
    [0.24, 0.18, 0.26],
    (w, d, h) => [
      round(-w * 0.1, 0, 0, d, d, h * 0.08, "dark"),
      round(-w * 0.1, 0, h * 0.08, d * 0.94, d * 0.94, h * 0.76, "main", 0.8),
      ball(-w * 0.1, 0, h * 0.8, d * 0.7, d * 0.7, h * 0.16, "dark"),
      box(w * 0.32, 0, h * 0.24, 0.025, 0.03, h * 0.54, "dark", 0.01),
      box(w * 0.24, 0, h * 0.72, w * 0.2, 0.03, 0.025, "dark", 0),
    ],
    0.9,
  ),
  kitchen.free(
    "toaster",
    [0.32, 0.18, 0.2],
    (w, d, h) => [
      box(0, 0, 0.01, w, d, h * 0.9, "main", 0.05),
      ...[-1, 1].flatMap((j) => [
        box(0, j * d * 0.17, h * 0.9, w * 0.66, 0.03, 0.012, "dark", 0),
        box(0, j * d * 0.17, h * 0.86, w * 0.5, 0.02, h * 0.3, "wood", 0.01),
      ]),
      box(w * 0.5, 0, h * 0.5, 0.03, 0.04, 0.02, "dark", 0),
    ],
    0.9,
  ),
  kitchen.free(
    "mixer",
    [0.22, 0.38, 0.36],
    (w, d, h) => [
      box(0, 0, 0, w, d, h * 0.12, "main", 0.05),
      box(0, -d * 0.34, h * 0.1, w * 0.5, d * 0.26, h * 0.6, "main", 0.04),
      box(0, -d * 0.02, h * 0.64, w * 0.6, d * 0.94, h * 0.34, "main", 0.06),
      rod(0, d * 0.2, h * 0.4, h * 0.26, 0.03),
      round(0, d * 0.2, h * 0.12, w * 0.7, w * 0.7, h * 0.38, "metal", 1.35),
    ],
    0.9,
  ),
  kitchen.free(
    "fruit_bowl",
    [0.34, 0.34, 0.2],
    (w, d, h) => [
      round(0, 0, 0, w * 0.44, d * 0.44, h * 0.5, "wood", 2.2),
      ...times(7, (i) => {
        const a = i * 1.05;
        const r = i === 6 ? 0 : 0.24;
        return ball(
          Math.cos(a) * w * r,
          Math.sin(a) * d * r,
          h * (i === 6 ? 0.56 : 0.36),
          0.1,
          0.1,
          0.1,
          (["fire", "green", "brick", "sand"] as const)[i % 4]!,
        );
      }),
    ],
    0.76,
  ),
  kitchen.wall(
    "open_shelf",
    [1.2, 0.26, 0.6],
    (w, d, h) =>
      times(2, (j) => [
        box(0, 0, j * h * 0.56, w, d, 0.035, "wood", 0),
        ...row(6, w * 0.9, (x, _each, i) =>
          (i + j) % 3 === 0
            ? [
                pot(x, 0, j * h * 0.56 + 0.035, 0.1, 0.1, 0.08),
                ball(x, 0, j * h * 0.56 + 0.1, 0.16, 0.16, 0.13, "green"),
              ]
            : [
                round(
                  x,
                  0,
                  j * h * 0.56 + 0.035,
                  0.1,
                  0.1,
                  0.1 + noise(i + j) * 0.08,
                  (["white", "main", "glass"] as const)[i % 3]!,
                ),
              ],
        ),
        ...[-1, 1].map((k) =>
          box(k * w * 0.4, -d / 2 + 0.015, j * h * 0.56 - 0.0, 0.03, 0.03, 0.035, "metal", 0),
        ),
      ]),
    1.45,
  ),
  kitchen.free(
    "island_hood",
    [0.9, 0.5, 1],
    (w, d, h) => [
      box(0, 0, h * 0.24, w * 0.3, d * 0.5, h * 0.76, "metal", 0.01),
      box(0, 0, 0.02, w, d, h * 0.1, "metal", 0.02),
      ...times(4, (i) =>
        box(
          0,
          0,
          h * (0.1 + i * 0.04),
          w * (0.9 - i * 0.16),
          d * (0.94 - i * 0.12),
          h * 0.042,
          "metal",
          0.01,
        ),
      ),
      ...[-1, 1].map((i) => box(i * w * 0.28, 0, 0, 0.12, 0.12, 0.02, "shade", 0.02)),
    ],
    1.6,
  ),
  kitchen.free("water_dispenser", [0.32, 0.34, 1.3], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.7, "white", 0.03),
    box(0, d / 2 - 0.02, h * 0.42, w * 0.76, 0.05, h * 0.16, "dark", 0.01),
    ...[-1, 1].map((i) =>
      box(i * 0.06, d / 2, h * 0.54, 0.04, 0.05, 0.03, i > 0 ? "fire" : "main", 0),
    ),
    round(0, 0, h * 0.7, w * 0.5, d * 0.46, h * 0.04, "main"),
    round(0, 0, h * 0.74, w * 0.84, d * 0.8, h * 0.26, "water"),
  ]),
  kitchen.wall("waste_sorter", [0.9, 0.36, 0.7], (w, d, h) =>
    row(3, w, (x, each, i) => [
      box(x, 0, 0, each - 0.02, d, h * 0.86, (["main", "green", "dark"] as const)[i]!, 0.03),
      ...opens("lid", [
        box(
          x,
          0,
          h * 0.87,
          each - 0.02,
          d + 0.02,
          h * 0.13,
          (["soft", "green", "dark"] as const)[i]!,
          0.03,
        ),
      ]),
    ]),
  ),
  kitchen.wall(
    "pot_rack",
    [0.9, 0.35, 0.6],
    (w, d, h) => [
      ...four((i, j) => rod(i * w * 0.46, j * d * 0.42, h * 0.5, h * 0.5, 0.012, "dark")),
      ...[-1, 1].map((j) => box(0, j * d * 0.42, h * 0.5, w, 0.025, 0.025, "dark", 0)),
      ...row(4, w * 0.9, (x, _each, i) => [
        box(x, 0, h * 0.5, 0.015, d * 0.84, 0.02, "dark", 0),
        rod(x, 0, h * 0.3, h * 0.2, 0.012, "dark"),
        i % 2
          ? round(x, 0, h * 0.04, 0.2, 0.2, h * 0.24, "main")
          : ball(x, 0, 0, 0.24, 0.05, h * 0.34, "metal"),
      ]),
    ],
    1.65,
  ),
];

export const MORE_BATH: readonly FurnitureType[] = [
  bath.wall("vanity_unit", [1, 0.5, 0.88], (w, d, h) => [
    ...drawers(2, w, d - 0.02, h * 0.7).map((p) => ({ ...p, z: p.z + h * 0.2 })),
    box(0, 0, h * 0.9, w, d, h * 0.05, "wood", 0.01),
    ball(0, 0.02, h * 0.86, w * 0.5, d * 0.74, h * 0.14, "white"),
    round(0, 0.02, h * 0.985, w * 0.4, d * 0.58, 0.008, "water"),
    ...tap(0, -d * 0.4, h * 0.95),
  ]),
  bath.wall("corner_shower", [0.95, 0.95, 2], (w, d, h) => [
    box(-w * 0.12, -d * 0.12, 0, w * 0.76, d * 0.76, 0.06, "white", 0),
    round(-w * 0.08, -d * 0.08, 0, w * 0.84, d * 0.84, 0.06, "white"),
    round(-w * 0.1, -d * 0.1, 0.06, 0.09, 0.09, 0.005, "metal"),
    ...times(7, (i) => {
      const a = ((i + 0.5) * 90) / 7;
      const t = (a * Math.PI) / 180;
      return {
        ...box(
          -w * 0.42 + Math.cos(t) * w * 0.88,
          -d * 0.42 + Math.sin(t) * d * 0.88,
          0.06,
          0.02,
          w * 0.21,
          h - 0.08,
          "glass",
          0,
        ),
        turn: a,
      };
    }),
    rod(-w * 0.44, -d * 0.2, h * 0.5, h * 0.48, 0.025),
    round(-w * 0.26, -d * 0.2, h * 0.94, 0.22, 0.22, 0.02, "metal"),
    box(-w * 0.35, -d * 0.2, h * 0.96, 0.2, 0.02, 0.02, "metal", 0),
  ]),
  bath.wall("shower_bath", [1.7, 0.8, 2], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.28, "white", 0.03),
    box(0, 0, h * 0.28, w * 0.88, d * 0.78, 0.006, "water", 0.2),
    box(-w * 0.26, d / 2 - 0.02, h * 0.28, w * 0.48, 0.02, h * 0.7, "glass", 0),
    rod(-w * 0.46, 0, h * 0.36, h * 0.62, 0.025),
    box(-w * 0.4, 0, h * 0.97, w * 0.12, 0.02, 0.02, "metal", 0),
    round(-w * 0.34, 0, h * 0.94, 0.22, 0.22, 0.02, "metal"),
  ]),
  bath.wall("whirlpool", [1.8, 1.2, 0.65], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.94, "wood", 0.06),
    box(0, 0, h * 0.94, w, d, h * 0.06, "white", 0.08),
    box(0, 0, h, w * 0.82, d * 0.76, 0.006, "water", 0.28),
    ...times(9, (i) =>
      ball(
        (noise(i) - 0.5) * w * 0.6,
        (noise(i, 0.57) - 0.5) * d * 0.5,
        h - 0.03,
        0.1,
        0.1,
        0.06,
        "white",
      ),
    ),
    ...tap(w * 0.42, 0, h),
  ]),
  bath.wall(
    "mirror_cabinet",
    [0.9, 0.16, 0.7],
    (w, d, h) => [
      box(0, -0.01, 0, w, d - 0.03, h * 0.92, "white", 0),
      ...row(2, w, (x, each, i) =>
        opens(
          i ? "right" : "left",
          [box(x, d / 2 - 0.015, 0.01, each - 0.01, 0.02, h * 0.9, "glass", 0)],
          "white",
        ),
      ),
      box(0, d * 0.1, h * 0.94, w * 0.9, d * 0.6, h * 0.06, "shade", 0),
    ],
    1.25,
  ),
  bath.wall(
    "urinal",
    [0.36, 0.34, 0.62],
    (w, d, h) => [
      box(0, -d * 0.3, 0.06, w, d * 0.36, h - 0.06, "white", 0.1),
      ball(0, d * 0.06, 0, w * 0.96, d * 0.9, h * 0.5, "white"),
      ball(0, d * 0.1, h * 0.2, w * 0.66, d * 0.6, h * 0.3, "water"),
      round(0, -d * 0.36, h * 0.96, 0.05, 0.05, 0.08, "metal"),
    ],
    0.55,
  ),
  bath.wall("towel_ladder", [0.55, 0.25, 1.8], (w, d, h) => [
    ...[-1, 1].flatMap((i) =>
      times(6, (k) =>
        box(
          i * (w / 2 - 0.02),
          d * (0.4 - k * 0.15),
          (k * h) / 6,
          0.035,
          0.05,
          h / 6 + 0.01,
          "wood",
          0,
        ),
      ),
    ),
    ...times(5, (k) =>
      box(0, d * (0.34 - k * 0.15), h * (0.16 + k * 0.18), w, 0.03, 0.03, "wood", 0),
    ),
    box(0, d * 0.09, h * 0.3, w * 0.7, 0.05, h * 0.24, "main", 0.01),
    box(0, -d * 0.2, h * 0.68, w * 0.7, 0.05, h * 0.22, "soft", 0.01),
  ]),
  bath.wall("linen_cabinet", [0.6, 0.35, 1.8], (w, d, h) => [
    ...drawers(2, w, d, h * 0.34),
    ...shelves(w, d - 0.02, h * 0.36, 2).map((p) => ({ ...p, z: p.z + h * 0.34 })),
    box(0, -0.01, h * 0.7, w, d - 0.03, h * 0.3, "main", 0),
    ...opens("left", [box(0, d / 2 - 0.015, h * 0.71, w - 0.02, 0.02, h * 0.28, "soft", 0)]),
  ]),
  bath.free("bath_stool", [0.4, 0.3, 0.45], (w, d, h) => [
    ...legs(w, d, h - 0.03, 0.04),
    ...times(4, (i) =>
      box(-w / 2 + ((i + 0.5) * w) / 4, 0, h - 0.03, w / 4 - 0.012, d, 0.03, "wood", 0),
    ),
  ]),
  bath.free("bathroom_scale", [0.32, 0.32, 0.03], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.8, "main", 0.05),
    box(0, -d * 0.3, h * 0.8, w * 0.36, d * 0.16, 0.003, "screen", 0.01),
  ]),
  bath.wall("infrared_cabin", [1.3, 1.1, 1.95], (w, d, h) => [
    box(0, 0, 0, w, d, 0.08, "wood", 0),
    box(0, -d / 2 + 0.03, 0.08, w, 0.06, h - 0.14, "wood", 0),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.03), 0, 0.08, 0.06, d, h - 0.14, "wood", 0)),
    box(0, 0, h - 0.06, w, d, 0.06, "wood", 0),
    box(0, -d * 0.24, 0.08, w - 0.12, d * 0.4, h * 0.2, "wood", 0),
    ...row(3, w * 0.8, (x) => box(x, -d / 2 + 0.08, h * 0.32, 0.12, 0.03, h * 0.4, "fire", 0.01)),
    ...opens(
      "left",
      [box(-w * 0.14, d / 2 - 0.02, 0.08, w * 0.54, 0.02, h - 0.16, "glass", 0)],
      null,
    ),
    box(w * 0.3, d / 2 - 0.02, 0.08, w * 0.3, 0.02, h - 0.16, "glass", 0),
  ]),
  bath.wall("shower_toilet", [0.4, 0.6, 0.55], (w, d, h) => [
    box(0, -d * 0.36, 0, w, d * 0.28, h * 0.94, "white", 0.03),
    ball(0, d * 0.08, 0.02, w * 0.9, d * 0.86, h * 0.72, "white"),
    ...opens("lid", [round(0, d * 0.08, h * 0.7, w * 0.94, d * 0.82, 0.035, "white")]),
    box(w * 0.44, d * 0.02, h * 0.62, 0.05, d * 0.34, 0.05, "main", 0.01),
  ]),
];

const wallBox = (w: number, d: number, h: number): Part[] => [box(0, 0, 0, w, d, h, "white", 0.02)];
const meter = (w: number, d: number, h: number, dial: Tone): Part[] => [
  box(0, -d * 0.1, h * 0.1, w, d * 0.7, h * 0.8, "main", 0.02),
  box(0, d * 0.28, h * 0.52, w * 0.7, 0.02, h * 0.24, "screen", 0),
  box(0, d * 0.3, h * 0.58, w * 0.5, 0.01, h * 0.1, dial, 0),
  ...[-1, 1].map((i) => rod(i * w * 0.3, 0, h * (i > 0 ? 0.88 : 0), h * 0.12, 0.035, "metal")),
];

export const MORE_UTILITY: readonly FurnitureType[] = [
  utility.free(
    "router",
    [0.24, 0.16, 0.22],
    (w, d, h) => [
      box(0, 0, 0, w, d, 0.04, "main", 0.02),
      ...[-1, 0, 1].map((i) => rod(i * w * 0.38, -d * 0.4, 0.02, h - 0.02, 0.018, "dark")),
      ...row(4, w * 0.6, (x) => box(x, d * 0.3, 0.04, 0.012, 0.012, 0.003, "green", 0)),
    ],
    0.8,
  ),
  utility.free(
    "access_point",
    [0.2, 0.2, 0.05],
    (w, d, h) => [
      round(0, 0, h * 0.4, w * 0.9, d * 0.9, h * 0.6, "white"),
      ball(0, 0, 0, w, d, h * 1.1, "white"),
      round(0, 0, 0, 0.04, 0.04, 0.006, "green"),
    ],
    2.45,
  ),
  utility.wall(
    "wall_tablet",
    [0.28, 0.03, 0.2],
    (w, d, h) => [
      box(0, 0, 0, w, d, h, "main", 0.01),
      box(0, d / 2, h * 0.06, w * 0.92, 0.004, h * 0.88, "screen", 0),
      ...row(3, w * 0.7, (x, each, i) =>
        box(
          x,
          d / 2 + 0.003,
          h * 0.3,
          each * 0.8,
          0.003,
          h * 0.4,
          (["fire", "green", "water"] as const)[i]!,
          0,
        ),
      ),
    ],
    1.35,
  ),
  utility.free(
    "smart_speaker",
    [0.14, 0.14, 0.18],
    (w, d, h) => [
      round(0, 0, 0, w, d, h * 0.86, "main"),
      ball(0, 0, h * 0.74, w, d, h * 0.26, "main"),
      round(0, 0, h * 0.97, w * 0.5, d * 0.5, 0.005, "water"),
    ],
    0.8,
  ),
  utility.wall("electricity_meter", [0.3, 0.16, 0.42], (w, d, h) => meter(w, d, h, "fire"), 1.4),
  utility.wall("gas_meter", [0.34, 0.24, 0.42], (w, d, h) => meter(w, d, h, "sand"), 1.1),
  utility.wall(
    "water_meter",
    [0.36, 0.2, 0.24],
    (w, _d, h) => [
      box(0, 0, h * 0.3, w, 0.04, 0.04, "metal", 0),
      round(0, 0, h * 0.14, w * 0.44, w * 0.44, h * 0.6, "main"),
      round(0, 0, h * 0.74, w * 0.38, w * 0.38, h * 0.06, "white"),
      ...[-1, 1].map((i) => ball(i * w * 0.36, 0, h * 0.24, 0.07, 0.1, 0.1, "metal")),
    ],
    0.4,
  ),
  utility.wall(
    "ventilation_unit",
    [0.75, 0.6, 1.1],
    (w, d, h) => [
      ...wallBox(w, d, h * 0.74),
      ...opens("left", [box(0, d / 2, h * 0.06, w * 0.9, 0.02, h * 0.62, "soft", 0)]),
      box(w * 0.24, d / 2 + 0.015, h * 0.54, 0.14, 0.01, 0.06, "screen", 0),
      ...four((i, j) => round(i * w * 0.24, j * d * 0.22, h * 0.74, 0.18, 0.18, h * 0.26, "metal")),
    ],
    0.9,
  ),
  utility.free("dehumidifier", [0.4, 0.26, 0.6], (w, d, h) => [
    box(0, 0, 0.03, w, d, h - 0.03, "white", 0.05),
    ...times(5, (i) => box(0, d / 2, h * (0.46 + i * 0.07), w * 0.7, 0.01, 0.018, "dark", 0)),
    box(0, d / 2, h * 0.08, w * 0.7, 0.015, h * 0.28, "water", 0.01),
    box(0, 0, h, w * 0.5, d * 0.3, 0.006, "screen", 0.02),
  ]),
  utility.free("humidifier", [0.26, 0.26, 0.34], (w, d, h) => [
    round(0, 0, 0, w * 0.86, d * 0.86, h * 0.3, "white"),
    round(0, 0, h * 0.3, w * 0.86, d * 0.86, h * 0.4, "water", 0.8),
    round(0, 0, h * 0.66, w * 0.6, d * 0.6, h * 0.08, "white"),
    ball(0, 0, h * 0.72, 0.09, 0.09, h * 0.28, "glass"),
  ]),
  utility.free("robot_vacuum", [0.36, 0.36, 0.1], (w, d, h) => [
    round(0, 0, 0.01, w, d, h * 0.78, "main"),
    round(0, d * 0.06, h * 0.86, w * 0.3, d * 0.3, h * 0.14, "dark"),
    round(0, -d * 0.24, h * 0.87, 0.04, 0.04, 0.005, "green"),
  ]),
  utility.free("vacuum_cleaner", [0.32, 0.9, 1], (w, d, h) => [
    box(0, -d * 0.24, 0.05, w * 0.9, d * 0.42, h * 0.24, "main", 0.1),
    ...[-1, 1].map((i) => wheel(i * w * 0.44, -d * 0.32, 0.18, 0.06)),
    box(0, d * 0.42, 0, w * 0.9, d * 0.14, 0.06, "dark", 0.03),
    ...times(10, (i) => rod(0, d * 0.4 - i * 0.03, 0.05 + i * h * 0.09, h * 0.1, 0.035)),
    ...times(8, (i) =>
      ball(
        0,
        -d * 0.1 + i * 0.035,
        h * (0.3 + Math.sin((i / 7) * Math.PI * 0.7) * 0.62),
        0.05,
        0.07,
        0.08,
        "dark",
      ),
    ),
  ]),
  utility.wall("broom_closet", [0.6, 0.5, 2.1], (w, d, h) => [
    ...cabinet(w, d, h, 0.6),
    box(w * 0.38, d / 2 + 0.01, h * 0.45, 0.02, 0.03, 0.2, "metal", 0),
  ]),
  utility.free("step_stool", [0.45, 0.5, 0.5], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.02), -d * 0.24, 0, 0.04, d * 0.46, h - 0.03, "wood", 0),
      box(i * (w / 2 - 0.02), d * 0.24, 0, 0.04, d * 0.5, h * 0.5 - 0.03, "wood", 0),
    ]),
    box(0, -d * 0.24, h - 0.03, w, d * 0.5, 0.03, "main", 0.01),
    box(0, d * 0.24, h * 0.5 - 0.03, w, d * 0.5, 0.03, "main", 0.01),
  ]),
  utility.free("umbrella_stand", [0.26, 0.26, 0.85], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.58, "main"),
    round(0, 0, h * 0.575, w * 0.86, d * 0.86, 0.006, "dark"),
    ...times(3, (i) => {
      const [x, y] = [Math.cos(i * 2.1) * w * 0.22, Math.sin(i * 2.1) * d * 0.22];
      return [
        round(x, y, h * 0.4, 0.07, 0.07, h * 0.38, (["fire", "green", "brick"] as const)[i]!, 0.4),
        rod(x, y, h * 0.76, h * 0.18, 0.018, "wood"),
        box(x + 0.02, y, h * 0.93, 0.06, 0.018, 0.02, "wood", 0),
      ];
    }),
  ]),
  utility.wall(
    "key_rack",
    [0.4, 0.08, 0.2],
    (w, d, h) => [
      box(0, -d * 0.2, h * 0.5, w, d * 0.5, h * 0.5, "wood", 0.01),
      ...row(4, w * 0.9, (x, _each, i) => [
        box(x, d * 0.2, h * 0.56, 0.015, d * 0.5, 0.015, "metal", 0),
        box(x, d * 0.36, h * (0.1 + (i % 2) * 0.1), 0.02, 0.008, h * 0.42, "metal", 0),
        ball(x, d * 0.36, h * (0.42 + (i % 2) * 0.08), 0.04, 0.01, 0.04, i % 2 ? "fire" : "main"),
      ]),
    ],
    1.5,
  ),
  utility.free("safe", [0.45, 0.42, 0.5], (w, d, h) => [
    box(0, 0, 0, w, d - 0.03, h, "dark", 0.01),
    ...opens("left", [
      box(0, d / 2 - 0.02, h * 0.06, w * 0.88, 0.03, h * 0.88, "main", 0),
      ball(w * 0.16, d / 2, h * 0.42, 0.11, 0.04, 0.11, "metal"),
      box(-w * 0.16, d / 2, h * 0.44, 0.1, 0.01, 0.12, "screen", 0),
    ]),
  ]),
  utility.wall(
    "network_rack",
    [0.6, 0.5, 0.65],
    (w, d, h) => [
      box(0, -0.02, 0, w, d - 0.04, h, "dark", 0),
      ...times(5, (j) => [
        box(
          0,
          d / 2 - 0.045,
          h * (0.08 + j * 0.17),
          w * 0.84,
          0.01,
          h * 0.13,
          j % 2 ? "metal" : "main",
          0,
        ),
        ...row(8, w * 0.7, (x, _each, i) =>
          box(
            x,
            d / 2 - 0.038,
            h * (0.12 + j * 0.17),
            0.02,
            0.004,
            0.02,
            (i + j) % 3 ? "green" : "fire",
            0,
          ),
        ),
      ]),
      ...opens("left", [box(0, d / 2 - 0.01, 0.02, w - 0.03, 0.015, h - 0.04, "glass", 0)], null),
    ],
    1.3,
  ),
  utility.wall("water_softener", [0.5, 0.32, 1.1], (w, d, h) => [
    box(-w * 0.14, 0, 0, w * 0.7, d, h * 0.62, "white", 0.03),
    round(w * 0.34, 0, 0, w * 0.3, w * 0.3, h * 0.86, "main"),
    ball(w * 0.34, 0, h * 0.78, w * 0.3, w * 0.3, h * 0.14, "main"),
    box(w * 0.34, 0.02, h * 0.88, w * 0.32, d * 0.6, h * 0.12, "dark", 0.02),
    ...opens("lid", [box(-w * 0.14, 0, h * 0.62, w * 0.7, d, 0.03, "main", 0.02)]),
  ]),
  utility.wall("pellet_boiler", [1.4, 0.8, 1.6], (w, d, h) => [
    box(-w * 0.2, 0, 0, w * 0.58, d, h * 0.88, "main", 0.02),
    ...opens("left", [box(-w * 0.2, d / 2, h * 0.1, w * 0.48, 0.02, h * 0.44, "dark", 0)], "fire"),
    box(-w * 0.2, d / 2 + 0.005, h * 0.66, w * 0.24, 0.01, h * 0.1, "screen", 0),
    round(-w * 0.2, -d * 0.24, h * 0.88, 0.18, 0.18, h * 0.12, "metal"),
    box(w * 0.32, 0, h * 0.3, w * 0.36, d * 0.9, h * 0.6, "soft", 0.02),
    round(w * 0.32, 0, 0.02, w * 0.12, w * 0.12, h * 0.3, "metal", 2.4),
    box(w * 0.1, 0, h * 0.18, w * 0.4, 0.09, 0.09, "metal", 0),
  ]),
  utility.wall("oil_tank", [1.6, 0.75, 1.5], (w, d, h) => [
    ...row(2, w, (x, each) => [
      box(x, 0, 0.08, each - 0.05, d, h * 0.86, "main", 0.12),
      ...times(3, (j) => box(x, d / 2, h * (0.2 + j * 0.24), each * 0.8, 0.02, 0.05, "soft", 0.01)),
      round(x, 0, h * 0.93, 0.14, 0.14, h * 0.07, "dark"),
    ]),
    box(0, 0, 0, w, d, 0.06, "metal", 0),
  ]),
  utility.wall(
    "tool_wall",
    [1.4, 0.1, 0.9],
    (w, d, h) => [
      box(0, -d * 0.3, 0, w, 0.03, h, "main", 0),
      ...times(4, (i) => [
        rod(w * (-0.42 + i * 0.09), d * 0.1, h * 0.5, h * 0.34, 0.025, i % 2 ? "fire" : "wood"),
        box(w * (-0.42 + i * 0.09), d * 0.1, h * 0.82, 0.07, 0.03, 0.04, "metal", 0),
      ]),
      ...times(5, (i) =>
        box(
          w * (0.02 + i * 0.06),
          d * 0.08,
          h * 0.5,
          0.025,
          0.015,
          h * (0.36 - i * 0.045),
          "metal",
          0,
        ),
      ),
      ball(w * 0.4, d * 0.1, h * 0.52, 0.22, 0.05, 0.22, "dark"),
      box(-w * 0.14, d * 0.2, h * 0.14, w * 0.6, d * 0.6, 0.02, "wood", 0),
      ...row(6, w * 0.54, (x, _each, i) =>
        box(
          x - w * 0.14,
          d * 0.2,
          h * 0.16,
          0.08,
          0.05,
          h * 0.14,
          (["fire", "soft", "dark"] as const)[i % 3]!,
          0,
        ),
      ),
    ],
    1,
  ),
  utility.wall("upright_freezer", [0.6, 0.65, 1.75], (w, d, h) => [
    box(0, -0.02, 0, w, d - 0.04, h, "white", 0.02),
    ...opens(
      "right",
      [
        box(0, d / 2 - 0.02, 0.03, w - 0.01, 0.04, h - 0.05, "white", 0.01),
        box(-w / 2 + 0.06, d / 2 + 0.01, h * 0.44, 0.02, 0.03, h * 0.26, "metal", 0.01),
        box(w * 0.24, d / 2 + 0.005, h * 0.92, 0.1, 0.01, 0.04, "water", 0),
      ],
      "white",
    ),
  ]),
  utility.wall(
    "floor_heating_manifold",
    [0.8, 0.13, 0.7],
    (w, d, h) => [
      box(0, -d * 0.3, 0, w, 0.03, h, "white", 0),
      ...[0.62, 0.36].map((z, j) =>
        box(0, d * 0.1, h * z, w * 0.84, 0.045, 0.045, j ? "water" : "brick", 0),
      ),
      ...row(7, w * 0.76, (x) => [
        rod(x, d * 0.1, h * 0.04, h * 0.34, 0.018, "white"),
        round(x, d * 0.1, h * 0.68, 0.04, 0.04, 0.05, "main"),
      ]),
    ],
    0.4,
  ),
];

const screenOn = (x: number, y: number, z: number, w: number): Part[] => [
  box(x, y, z, w * 0.4, 0.16, 0.015, "metal", 0.02),
  box(x, y - 0.03, z, 0.04, 0.03, 0.16, "metal", 0),
  box(x, y, z + 0.12, w, 0.03, w * 0.58, "screen", 0.01),
];

const swivel = (h: number): Part[] => [
  ...times(5, (i) => ({
    ...box(
      Math.cos(i * 1.257) * 0.13,
      Math.sin(i * 1.257) * 0.13,
      0.03,
      0.26,
      0.04,
      0.03,
      "metal",
      0,
    ),
    turn: i * 72,
  })),
  ...times(5, (i) =>
    ball(Math.cos(i * 1.257) * 0.25, Math.sin(i * 1.257) * 0.25, 0, 0.05, 0.05, 0.05, "dark"),
  ),
  rod(0, 0, 0.05, h - 0.05, 0.05),
];

export const MORE_WORK: readonly FurnitureType[] = [
  work.free("conference_table", [3, 1.2, 0.75], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * w * 0.3, 0, 0, 0.1, d * 0.6, h - 0.05, "metal", 0)),
    box(0, 0, h - 0.05, w * 0.8, d, 0.05, "wood", 0.02),
    ...[-1, 1].map((i) => round(i * w * 0.4, 0, h - 0.05, w * 0.2, d, 0.05, "wood")),
    box(0, 0, h, w * 0.3, 0.12, 0.006, "dark", 0.01),
  ]),
  work.free("conference_set", [3.2, 2.4, 0.9], (w, d, h) => [
    box(0, 0, h * 0.78, w * 0.8, d * 0.46, 0.05, "wood", 0.1),
    ...[-1, 1].map((i) => box(i * w * 0.24, 0, 0, 0.1, d * 0.3, h * 0.78, "metal", 0)),
    ...row(4, w * 0.78, (x) =>
      [-1, 1].flatMap((j) =>
        place(
          [
            ...swivel(h * 0.5).map((p) => ({ ...p, w: p.w * 0.8, d: p.d * 0.8 })),
            box(0, 0, h * 0.5, 0.46, 0.44, 0.07, "main", 0.08),
            box(0, -0.2, h * 0.56, 0.42, 0.05, h * 0.42, "main", 0.04),
          ],
          x,
          j * d * 0.38,
          j > 0 ? 180 : 0,
        ),
      ),
    ),
  ]),
  work.free("reception_desk", [2, 0.8, 1.1], (w, d, h) => [
    box(0, d * 0.3, 0, w, d * 0.36, h - 0.04, "main", 0.04),
    ...row(Math.round(w / 0.16), w * 0.96, (x, each) =>
      box(x, d * 0.49, 0.08, each * 0.6, 0.015, h * 0.8, "wood", 0),
    ),
    box(0, d * 0.3, h - 0.04, w + 0.04, d * 0.42, 0.04, "white", 0.03),
    box(0, -d * 0.14, h * 0.62, w, d * 0.6, 0.04, "wood", 0),
    ...[-1, 1].map((i) =>
      box(i * (w / 2 - 0.02), -d * 0.14, 0, 0.04, d * 0.6, h * 0.62, "main", 0),
    ),
    ...screenOn(w * 0.16, -d * 0.02, h * 0.66, 0.5),
  ]),
  work.free("gaming_chair", [0.7, 0.7, 1.3], (w, d, h) => [
    ...swivel(h * 0.32),
    box(0, 0.02, h * 0.32, w * 0.76, d * 0.76, h * 0.09, "main", 0.08),
    box(0, -d * 0.36, h * 0.4, w * 0.74, 0.12, h * 0.58, "main", 0.06),
    box(0, -d * 0.27, h * 0.42, w * 0.3, 0.05, h * 0.54, "soft", 0.03),
    box(0, -d * 0.26, h * 0.84, w * 0.36, 0.08, h * 0.11, "dark", 0.04),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.42, 0, h * 0.54, 0.08, d * 0.42, 0.04, "dark", 0.02),
      box(i * w * 0.42, 0, h * 0.36, 0.04, 0.05, h * 0.19, "metal", 0),
      box(i * w * 0.32, 0.02, h * 0.39, w * 0.13, d * 0.7, 0.05, "soft", 0.03),
    ]),
  ]),
  work.free("saddle_stool", [0.5, 0.5, 0.6], (w, d, h) => [
    ...swivel(h * 0.8).map((p) => ({ ...p, x: p.x * 0.86, y: p.y * 0.86 })),
    ...[-1, 1].map((i) => ball(i * w * 0.17, 0, h * 0.78, w * 0.44, d * 0.76, h * 0.22, "main")),
  ]),
  work.free("visitor_chair", [0.55, 0.58, 0.85], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.015), 0, 0, 0.03, d, 0.03, "metal", 0),
      box(i * (w / 2 - 0.015), d / 2 - 0.02, 0, 0.03, 0.03, h * 0.72, "metal", 0),
      box(i * (w / 2 - 0.015), 0, h * 0.7, 0.03, d, 0.03, "metal", 0),
    ]),
    box(0, 0.02, h * 0.48, w - 0.06, d * 0.8, 0.07, "main", 0.05),
    box(0, -d * 0.4, h * 0.52, w - 0.06, 0.06, h * 0.48, "main", 0.04),
  ]),
  work.free("whiteboard_stand", [1.5, 0.6, 1.85], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.46, 0, 0.06, 0.05, d, 0.05, "metal", 0),
      box(i * w * 0.46, 0, 0.1, 0.05, 0.05, h - 0.1, "metal", 0),
      ...[-1, 1].map((j) => ball(i * w * 0.46, j * d * 0.44, 0, 0.06, 0.06, 0.06, "dark")),
    ]),
    box(0, 0, h * 0.44, w * 0.92, 0.04, h * 0.54, "white", 0),
    box(0, 0.05, h * 0.42, w * 0.6, 0.08, 0.02, "metal", 0),
    ...times(3, (i) =>
      box(
        -w * 0.2 + i * w * 0.16,
        0.022,
        h * (0.8 - i * 0.07),
        w * 0.24,
        0.004,
        0.015,
        (["main", "fire", "green"] as const)[i]!,
        0,
      ),
    ),
  ]),
  work.free(
    "printer_3d",
    [0.45, 0.45, 0.5],
    (w, d, h) => [
      box(0, 0, 0, w, d, h * 0.14, "dark", 0.01),
      ...four((i, j) =>
        box(i * (w / 2 - 0.015), j * (d / 2 - 0.015), h * 0.14, 0.03, 0.03, h * 0.8, "metal", 0),
      ),
      ...[-1, 1].map((j) => box(0, j * (d / 2 - 0.015), h * 0.94, w, 0.03, h * 0.06, "metal", 0)),
      box(0, 0, h * 0.18, w * 0.7, d * 0.7, 0.015, "main", 0.01),
      box(0, 0, h * 0.6, w - 0.06, 0.025, 0.025, "metal", 0),
      box(0.04, 0, h * 0.5, 0.05, 0.05, 0.07, "dark", 0),
      round(0.02, 0, h * 0.21, 0.12, 0.12, h * 0.24, "fire", 0.5),
    ],
    0.74,
  ),
  work.free(
    "laptop",
    [0.34, 0.28, 0.24],
    (w, d, h) => [
      box(0, d * 0.06, 0, w, d * 0.86, 0.015, "metal", 0.01),
      box(0, d * 0.02, 0.015, w * 0.86, d * 0.4, 0.002, "dark", 0),
      box(0, -d * 0.4, 0.015, w, 0.012, h - 0.02, "metal", 0.01),
      box(0, -d * 0.375, 0.025, w * 0.94, 0.004, h * 0.82, "screen", 0),
    ],
    0.75,
  ),
  work.free(
    "desk_lamp",
    [0.18, 0.42, 0.5],
    (w, d, h) => [
      round(0, -d * 0.3, 0, w, w, 0.02, "main"),
      ...times(6, (i) =>
        box(
          0,
          -d * (0.3 + 0.03 * Math.sin((i / 5) * Math.PI)),
          0.02 + i * h * 0.15,
          0.018,
          0.018,
          h * 0.16,
          "metal",
          0,
        ),
      ),
      ...times(6, (i) =>
        box(0, -d * 0.26 + i * d * 0.1, h * (0.92 - i * 0.02), 0.018, d * 0.11, 0.018, "metal", 0),
      ),
      round(0, d * 0.3, h * 0.68, w * 0.8, w * 0.8, h * 0.16, "main", 0.4),
      round(0, d * 0.3, h * 0.67, w * 0.66, w * 0.66, 0.008, "shade"),
    ],
    0.75,
  ),
  work.free("shredder", [0.36, 0.26, 0.55], (w, d, h) => [
    box(0, 0, 0, w * 0.92, d * 0.92, h * 0.76, "metal", 0.02),
    box(0, 0, h * 0.76, w, d, h * 0.24, "main", 0.03),
    box(0, 0, h, w * 0.66, 0.02, 0.003, "screen", 0),
    box(0, d / 2 - 0.01, h * 0.2, w * 0.4, 0.01, h * 0.4, "glass", 0),
  ]),
  work.wall(
    "pegboard",
    [1.2, 0.12, 0.8],
    (w, d, h) => [
      box(0, -d * 0.4, 0, w, 0.025, h, "wood", 0),
      ...times(3, (i) => [
        box(w * (-0.3 + i * 0.3), 0, h * (0.2 + (i % 2) * 0.3), w * 0.24, d * 0.7, 0.02, "main", 0),
        pot(w * (-0.36 + i * 0.3), 0, h * (0.22 + (i % 2) * 0.3), 0.07, 0.07, 0.09, "soft"),
        ball(w * (-0.36 + i * 0.3), 0, h * (0.32 + (i % 2) * 0.3), 0.12, 0.1, 0.1, "green"),
        box(
          w * (-0.24 + i * 0.3),
          0,
          h * (0.22 + (i % 2) * 0.3),
          0.05,
          0.05,
          0.12,
          (["fire", "main", "brick"] as const)[i]!,
          0,
        ),
      ]),
    ],
    1.1,
  ),
  work.free("phone_booth", [1.1, 1, 2.25], (w, d, h) => [
    box(0, 0, 0, w, d, 0.08, "dark", 0),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.05), 0, 0.08, 0.1, d, h - 0.18, "main", 0)),
    box(0, -d / 2 + 0.04, 0.08, w, 0.08, h - 0.18, "main", 0),
    box(0, 0, h - 0.1, w, d, 0.1, "main", 0),
    ...opens(
      "left",
      [
        box(0, d / 2 - 0.02, 0.08, w - 0.2, 0.02, h - 0.2, "glass", 0),
        box(w * 0.34, d / 2, h * 0.4, 0.02, 0.04, 0.3, "metal", 0),
      ],
      null,
    ),
    box(0, -d * 0.24, h * 0.44, w - 0.2, d * 0.34, 0.04, "wood", 0),
    round(0, d * 0.12, h * 0.2, 0.32, 0.32, 0.06, "soft"),
    rod(0, d * 0.12, 0.08, h * 0.18, 0.05),
  ]),
  work.free("standing_mat", [0.9, 0.55, 0.03], (w, d, h) => [
    box(0, 0, 0, w, d, h, "dark", 0.05),
    box(0, 0, h, w * 0.86, d * 0.8, 0.003, "main", 0.04),
  ]),
];

const barbell = (x: number, y: number, z: number, w: number): Part[] => [
  box(x, y, z, w, 0.03, 0.03, "metal", 0),
  ...[-1, 1].flatMap((i) => [
    ball(x + i * w * 0.42, y, z - 0.16, 0.05, 0.35, 0.35, "dark"),
    ball(x + i * w * 0.46, y, z - 0.11, 0.05, 0.25, 0.25, "main"),
  ]),
];

export const MORE_HOBBY: readonly FurnitureType[] = [
  hobby.free("cross_trainer", [0.65, 1.7, 1.65], (w, d, h) => [
    box(0, 0, 0, w * 0.5, d * 0.9, 0.08, "metal", 0.02),
    ...[-1, 1].map((j) => box(0, j * d * 0.42, 0, w, 0.08, 0.06, "dark", 0.01)),
    ball(0, -d * 0.3, 0.06, w * 0.24, 0.6, 0.6, "main"),
    box(0, -d * 0.2, 0.08, 0.07, 0.07, h * 0.76, "metal", 0),
    box(0, -d * 0.18, h * 0.82, 0.26, 0.05, 0.18, "screen", 0.02),
    ...[-1, 1].flatMap((i) => [
      box(
        i * w * 0.26,
        d * 0.14 + i * 0.12,
        h * (0.16 + i * 0.03),
        w * 0.22,
        0.4,
        0.05,
        "dark",
        0.03,
      ),
      box(i * w * 0.4, -d * 0.12 + i * 0.12, h * 0.14, 0.04, 0.05, h * 0.78, "metal", 0),
      box(i * w * 0.4, d * 0.04 + i * 0.1, h * 0.17, 0.04, d * 0.42, 0.04, "metal", 0),
    ]),
  ]),
  hobby.free("multi_gym", [1.8, 1.6, 2.1], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * w * 0.4, -d * 0.36, 0, 0.08, 0.08, h, "main", 0)),
    box(0, -d * 0.36, h - 0.08, w * 0.88, 0.08, 0.08, "main", 0),
    box(0, 0, 0, 0.1, d * 0.9, 0.07, "main", 0),
    box(0, -d * 0.36, 0, w * 0.88, 0.1, 0.07, "main", 0),
    ...times(9, (i) => box(-w * 0.24, -d * 0.36, 0.1 + i * 0.08, w * 0.24, 0.2, 0.07, "dark", 0)),
    box(0.1, d * 0.08, h * 0.24, 0.34, d * 0.4, 0.09, "soft", 0.05),
    box(0.1, -d * 0.18, h * 0.3, 0.34, 0.1, h * 0.36, "soft", 0.05),
    ...[-1, 1].map((i) => box(0.1 + i * 0.32, -d * 0.04, h * 0.5, 0.04, 0.3, 0.04, "metal", 0)),
    box(0.1, -d * 0.1, h * 0.88, w * 0.5, 0.03, 0.03, "metal", 0),
    rod(0.1, -d * 0.1, h * 0.88, h * 0.09, 0.015, "dark"),
  ]),
  hobby.free("power_rack", [1.5, 1.4, 2.2], (w, d, h) => [
    ...four((i, j) => box(i * w * 0.36, j * (d / 2 - 0.22), 0, 0.08, 0.08, h, "main", 0)),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.36, 0, h - 0.08, 0.08, d - 0.36, 0.08, "main", 0),
      box(i * w * 0.36, 0, 0, 0.08, d - 0.36, 0.08, "main", 0),
      box(i * w * 0.36, 0, h * 0.36, 0.04, d - 0.4, 0.04, "metal", 0),
    ]),
    box(0, d / 2 - 0.22, h - 0.06, w * 0.74, 0.04, 0.04, "metal", 0),
    ...barbell(0, d / 2 - 0.14, h * 0.6, w),
    box(0, d * 0.02, 0.38, 0.28, d * 0.8, 0.07, "soft", 0.04),
    ...[-1, 1].map((j) => box(0, d * 0.02 + j * d * 0.3, 0, 0.36, 0.05, 0.38, "dark", 0)),
  ]),
  hobby.free("punching_bag", [0.9, 0.9, 2.1], (w, d, h) => [
    box(0, -d * 0.3, 0, w, 0.1, 0.06, "metal", 0),
    ...[-1, 1].map((i) => box(i * w * 0.4, 0, 0, 0.08, d, 0.06, "metal", 0)),
    box(0, -d * 0.3, 0.06, 0.08, 0.08, h - 0.06, "metal", 0),
    box(0, -d * 0.08, h - 0.08, 0.06, d * 0.5, 0.06, "metal", 0),
    rod(0, d * 0.1, h * 0.84, h * 0.12, 0.03, "dark"),
    round(0, d * 0.1, h * 0.26, 0.36, 0.36, h * 0.58, "main"),
    ...[0.38, 0.68].map((z) => round(0, d * 0.1, h * z, 0.365, 0.365, 0.04, "white")),
  ]),
  hobby.wall(
    "dart_board",
    [0.6, 0.1, 0.6],
    (w, d, h) => [
      ball(0, -d * 0.2, 0, w, d * 0.6, h, "dark"),
      ball(0, d * 0.02, h * 0.1, w * 0.8, d * 0.5, h * 0.8, "sand"),
      ball(0, d * 0.14, h * 0.24, w * 0.52, d * 0.4, h * 0.52, "green"),
      ball(0, d * 0.24, h * 0.32, w * 0.36, d * 0.3, h * 0.36, "sand"),
      ball(0, d * 0.34, h * 0.44, w * 0.12, d * 0.2, h * 0.12, "fire"),
    ],
    1.45,
  ),
  hobby.free("pinball", [0.75, 1.4, 1.9], (w, d, h) => [
    ...legs(w * 0.94, d * 0.92, h * 0.36, 0.05, "metal"),
    ...times(8, (i) =>
      box(
        0,
        -d * 0.44 + (i + 0.5) * d * 0.115,
        h * 0.36,
        w,
        d * 0.12,
        h * (0.18 - i * 0.008),
        "main",
        0,
      ),
    ),
    ...times(8, (i) =>
      box(
        0,
        -d * 0.44 + (i + 0.5) * d * 0.115,
        h * (0.54 - i * 0.008),
        w * 0.88,
        d * 0.116,
        0.012,
        i % 2 ? "green" : "water",
        0,
      ),
    ),
    ...times(5, (i) =>
      round(
        (noise(i + 1) - 0.5) * w * 0.6,
        -d * 0.3 + i * d * 0.09,
        h * 0.53,
        0.08,
        0.08,
        0.05,
        (["fire", "white", "brick"] as const)[i % 3]!,
      ),
    ),
    box(0, -d * 0.44, h * 0.54, w * 1.0, d * 0.1, h * 0.46, "main", 0.01),
    box(0, -d * 0.385, h * 0.6, w * 0.86, 0.02, h * 0.34, "shade", 0),
  ]),
  hobby.free("poker_table", [2.1, 1.1, 0.78], (w, d, h) => [
    ...[-1, 1].map((i) => round(i * w * 0.22, 0, 0, 0.36, 0.36, h * 0.86, "wood", 0.5)),
    round(0, 0, h * 0.86, w, d, h * 0.14, "dark"),
    round(0, 0, h, w * 0.86, d * 0.74, 0.004, "green"),
    ...times(8, (i) =>
      round(
        Math.cos(i * 0.785) * w * 0.3,
        Math.sin(i * 0.785) * d * 0.25,
        h,
        0.05,
        0.05,
        0.02 + (i % 3) * 0.015,
        (["main", "fire", "white"] as const)[i % 3]!,
      ),
    ),
  ]),
  hobby.free("air_hockey", [2.1, 1.1, 0.8], (w, d, h) => [
    ...legs(w * 0.9, d * 0.86, h * 0.7, 0.12, "dark"),
    box(0, 0, h * 0.68, w, d, h * 0.28, "main", 0.04),
    box(0, 0, h * 0.96, w * 0.92, d * 0.86, 0.006, "white", 0.04),
    box(0, 0, h * 0.965, 0.015, d * 0.86, 0.004, "fire", 0),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.47, 0, h * 0.965, 0.03, d * 0.34, 0.005, "dark", 0),
      round(i * w * 0.24, i * 0.1, h * 0.965, 0.1, 0.1, 0.06, "fire"),
    ]),
    round(0.1, -0.08, h * 0.965, 0.07, 0.07, 0.01, "dark"),
  ]),
  hobby.free("chess_table", [0.8, 0.8, 0.76], (w, d, h) => [
    ...table(w, d, h - 0.05),
    box(0, 0, h - 0.05, w * 0.6, d * 0.6, 0.015, "dark", 0),
    ...times(32, (i) => {
      const [c, r] = [(i % 4) * 2 + (Math.floor(i / 4) % 2), Math.floor(i / 4)];
      return box(
        (c - 3.5) * w * 0.069,
        (r - 3.5) * d * 0.069,
        h - 0.036,
        w * 0.069,
        d * 0.069,
        0.003,
        "sand",
        0,
      );
    }),
    ...times(10, (i) =>
      round(
        ((i % 5) - 2) * w * 0.11,
        (i < 5 ? -1 : 1) * d * 0.24,
        h - 0.034,
        0.025,
        0.025,
        0.05,
        i < 5 ? "dark" : "white",
        0.6,
      ),
    ),
  ]),
  hobby.free("telescope", [0.9, 1.1, 1.6], (w, d, h) => [
    ...times(3, (i) =>
      times(9, (k) =>
        box(
          Math.cos(i * 2.094 + 0.5) * 0.4 * (1 - k / 9.9),
          Math.sin(i * 2.094 + 0.5) * 0.4 * (1 - k / 9.9),
          (k * h * 0.6) / 9,
          0.045,
          0.045,
          h * 0.09,
          "wood",
          0,
        ),
      ),
    ).flat(),
    round(0, 0, h * 0.58, 0.12, 0.12, 0.08, "metal"),
    ...times(9, (i) =>
      ball(
        0,
        d * (-0.3 + i * 0.085),
        h * (0.62 + i * 0.03),
        0.15 + (i > 5 ? 0.03 : 0),
        0.17,
        0.15 + (i > 5 ? 0.03 : 0),
        i === 8 ? "dark" : "main",
      ),
    ),
    ball(0, -d * 0.4, h * 0.6, 0.06, 0.16, 0.06, "dark"),
    box(w * 0.06, 0, h * 0.72, 0.03, 0.2, 0.03, "dark", 0),
  ]),
  hobby.free("terrarium", [1, 0.45, 1.25], (w, d, h) => [
    ...cabinet(w, d, h * 0.52, 0.5, "wood"),
    box(0, 0, h * 0.52, w - 0.02, d - 0.02, h * 0.07, "sand", 0),
    ...times(3, (i) =>
      ball((i - 1) * w * 0.28, -0.05, h * 0.58, 0.2, 0.18, h * (0.14 + (i % 2) * 0.1), "green"),
    ),
    box(w * 0.1, 0.06, h * 0.6, w * 0.4, 0.05, 0.05, "wood", 0.02),
    ball(-w * 0.1, 0.08, h * 0.59, 0.16, 0.07, 0.05, "fire"),
    box(0, 0, h * 0.52, w, d, h * 0.42, "glass", 0),
    box(0, 0, h * 0.94, w, d, h * 0.06, "dark", 0),
  ]),
  hobby.free("keyboard_piano", [1.35, 0.42, 0.95], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.3, 0, 0, 0.05, d, 0.04, "metal", 0),
      box(i * w * 0.3, 0, 0.04, 0.05, 0.05, h * 0.82, "metal", 0),
    ]),
    box(0, 0, h * 0.84, w, d * 0.84, h * 0.12, "dark", 0.02),
    box(0, d * 0.16, h * 0.96, w * 0.94, d * 0.44, 0.012, "white", 0),
    ...row(Math.round(w / 0.06), w * 0.92, (x, _each, i) =>
      i % 7 === 2 || i % 7 === 6
        ? []
        : [box(x, d * 0.08, h * 0.972, 0.018, d * 0.26, 0.01, "dark", 0)],
    ),
    ...times(4, (i) => round((i - 1.5) * 0.12, -d * 0.24, h * 0.96, 0.035, 0.035, 0.015, "main")),
  ]),
  hobby.free("amplifier", [0.6, 0.3, 0.55], (w, d, h) => [
    box(0, 0, 0.03, w, d, h - 0.03, "dark", 0.03),
    box(0, d / 2, 0.06, w * 0.88, 0.012, h * 0.64, "main", 0.01),
    box(0, d / 2, h * 0.78, w * 0.88, 0.012, h * 0.14, "metal", 0),
    ...row(6, w * 0.7, (x) => ball(x, d / 2 + 0.015, h * 0.81, 0.035, 0.03, 0.035, "white")),
    box(0, 0, h, w * 0.3, 0.04, 0.025, "dark", 0.01),
  ]),
  hobby.free("microphone", [0.5, 0.5, 1.5], (w, d, h) => [
    round(0, 0, 0, w * 0.6, d * 0.6, 0.03, "dark"),
    rod(0, 0, 0.03, h * 0.88, 0.025),
    ball(0, 0.03, h * 0.88, 0.07, 0.1, 0.07, "dark"),
    ball(0, 0.08, h * 0.9, 0.08, 0.08, 0.1, "metal"),
  ]),
  hobby.free("dj_desk", [1.6, 0.6, 1], (w, d, h) => [
    box(0, d * 0.4, 0, w, 0.04, h * 0.9, "main", 0),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.02), 0, 0, 0.04, d, h * 0.9, "main", 0)),
    box(0, 0, h * 0.88, w, d, 0.05, "dark", 0.01),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.3, 0, h * 0.93, 0.44, 0.42, 0.06, "metal", 0.02),
      round(i * w * 0.3, 0, h * 0.93 + 0.06, 0.32, 0.32, 0.012, "dark"),
      round(i * w * 0.3, 0, h * 0.93 + 0.072, 0.1, 0.1, 0.004, "fire"),
    ]),
    box(0, 0, h * 0.93, 0.28, 0.4, 0.06, "dark", 0.01),
    ...times(9, (i) =>
      round(
        ((i % 3) - 1) * 0.07,
        (Math.floor(i / 3) - 1) * 0.09,
        h * 0.93 + 0.06,
        0.025,
        0.025,
        0.015,
        (["fire", "green", "white"] as const)[i % 3]!,
      ),
    ),
  ]),
  hobby.wall("surfboard", [0.55, 0.2, 2.1], (w, d, h) => [
    box(0, 0, 0, w * 0.8, d, 0.05, "wood", 0.02),
    ...times(15, (i) => {
      const t = (i + 0.5) / 15;
      return box(
        0,
        -d * 0.1,
        0.04 + t * (h - 0.05) - h / 34,
        w * Math.sin(Math.PI * Math.min(0.97, 0.12 + t * 0.85)) ** 0.7,
        0.06,
        h / 15.4,
        i > 9 && i < 12 ? "white" : i === 8 ? "fire" : "main",
        0,
      );
    }),
  ]),
  hobby.wall("ski_rack", [0.9, 0.25, 1.9], (w, d, h) => [
    ...[0.3, 0.78].map((z) => box(0, -d * 0.4, h * z, w, 0.04, 0.08, "wood", 0)),
    ...row(3, w * 0.9, (x, _each, i) => [
      ...[-1, 1].map((k) =>
        box(
          x + k * 0.05,
          -d * 0.1,
          0.03,
          0.07,
          0.03,
          h * (0.9 + (i % 2) * 0.06),
          (["main", "fire", "green"] as const)[i]!,
          0,
        ),
      ),
      ...[-1, 1].flatMap((k) => [
        rod(x + k * 0.12, d * 0.1, 0.03, h * 0.62, 0.015, "metal"),
        round(x + k * 0.12, d * 0.1, h * 0.6, 0.03, 0.03, h * 0.07, "dark"),
      ]),
    ]),
  ]),
  hobby.free("gym_ball", [0.65, 0.65, 0.65], (w, d, h) => [ball(0, 0, 0, w, d, h, "main")]),
  hobby.wall("climbing_wall", [2, 0.35, 2.5], (w, d, h) => [
    box(0, -d * 0.36, 0, w, d * 0.28, h, "wood", 0),
    ...times(34, (i) =>
      ball(
        (noise(i) - 0.5) * w * 0.9,
        -d * 0.18,
        h * (0.04 + noise(i, 0.5698) * 0.9),
        0.1 + noise(i, 0.31) * 0.05,
        0.1,
        0.08,
        (["main", "fire", "green", "brick", "water"] as const)[i % 5]!,
      ),
    ),
    box(0, d * 0.2, 0, w, d * 0.6, 0.08, "soft", 0.02),
  ]),
  hobby.wall("wall_bars", [0.9, 0.2, 2.2], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.03), 0, 0, 0.05, d * 0.8, h, "wood", 0)),
    ...times(12, (i) =>
      box(0, d * 0.1, h * (0.08 + i * 0.077), w - 0.06, 0.04, 0.04, "wood", 0.01),
    ),
  ]),
  hobby.free("massage_table", [0.7, 1.95, 0.8], (w, d, h) => [
    ...legs(w * 0.9, d * 0.86, h * 0.82, 0.05),
    box(0, 0, h * 0.78, w * 0.96, d * 0.9, 0.05, "wood", 0),
    box(0, d * 0.05, h * 0.84, w, d * 0.86, h * 0.13, "main", 0.05),
    round(0, -d * 0.44, h * 0.85, 0.3, 0.26, h * 0.11, "main"),
    round(0, -d * 0.44, h * 0.96, 0.12, 0.14, 0.006, "dark"),
    box(0, d * 0.26, h * 0.97, w * 0.8, d * 0.24, 0.03, "white", 0.02),
  ]),
  hobby.free(
    "model_ship",
    [0.7, 0.2, 0.6],
    (w, d, h) => [
      box(0, 0, 0, w * 0.6, d * 0.8, 0.03, "wood", 0),
      ...times(5, (i) =>
        box(
          0,
          0,
          0.04 + i * h * 0.045,
          w * (0.66 + i * 0.08),
          d * (0.4 + i * 0.14),
          h * 0.046,
          i < 3 ? "main" : "white",
          0.03,
        ),
      ),
      box(-w * 0.16, 0, h * 0.3, w * 0.2, d * 0.5, h * 0.16, "wood", 0),
      rod(w * 0.08, 0, h * 0.28, h * 0.72, 0.012, "wood"),
      ...times(6, (i) =>
        box(
          w * (0.09 + (6 - i) * 0.02),
          0,
          h * (0.36 + i * 0.09),
          w * (6 - i) * 0.045,
          0.005,
          h * 0.09,
          "white",
          0,
        ),
      ),
    ],
    0.9,
  ),
];

const body = (w: number, d: number, z: number, h: number, r = 0.2): Part =>
  box(0, 0, z, w, d, h, "main", r);
const lights = (w: number, d: number, z: number): Part[] =>
  [-1, 1].flatMap((i) => [
    box(i * w * 0.36, d / 2 - 0.02, z, w * 0.18, 0.05, 0.1, "shade", 0.02),
    box(i * w * 0.38, -d / 2 + 0.02, z, w * 0.16, 0.05, 0.12, "fire", 0.02),
  ]);
const four4 = (w: number, d: number, size: number, at = 0.31): Part[] =>
  four((i, j) => ball(i * (w / 2 - 0.1), j * d * at, 0, 0.24, size, size, "dark"));

export const MORE_VEHICLES: readonly FurnitureType[] = [
  vehicles.free("pickup", [1.95, 5.3, 1.8], (w, d, h) => [
    ...four4(w, d, 0.78),
    body(w * 0.96, d, h * 0.22, h * 0.24, 0.12),
    box(0, d * 0.34, h * 0.44, w * 0.94, d * 0.3, h * 0.14, "main", 0.1),
    box(0, d * 0.02, h * 0.44, w * 0.92, d * 0.36, h * 0.2, "main", 0.06),
    box(0, d * 0.01, h * 0.62, w * 0.84, d * 0.3, h * 0.32, "dark", 0.08),
    box(0, d * 0.0, h * 0.92, w * 0.78, d * 0.24, h * 0.06, "main", 0.08),
    ...[-1, 1].map((i) =>
      box(i * w * 0.44, -d * 0.32, h * 0.44, 0.08, d * 0.34, h * 0.16, "main", 0),
    ),
    ...opens("flap", [box(0, -d * 0.485, h * 0.44, w * 0.88, 0.07, h * 0.16, "main", 0)], null),
    box(0, -d * 0.32, h * 0.44, w * 0.8, d * 0.32, 0.02, "dark", 0),
    ...lights(w, d, h * 0.34),
  ]),
  vehicles.free("sports_car", [1.9, 4.4, 1.2], (w, d, h) => [
    ...four4(w, d, 0.66),
    body(w, d, h * 0.16, h * 0.34, 0.4),
    box(0, d * 0.02, h * 0.48, w * 0.96, d * 0.84, h * 0.12, "main", 0.4),
    box(0, -d * 0.08, h * 0.58, w * 0.76, d * 0.44, h * 0.3, "dark", 0.3),
    box(0, -d * 0.1, h * 0.86, w * 0.66, d * 0.26, h * 0.1, "main", 0.24),
    box(0, -d * 0.46, h * 0.68, w * 0.92, 0.2, 0.04, "main", 0.02),
    ...[-1, 1].map((i) => box(i * w * 0.34, -d * 0.46, h * 0.56, 0.05, 0.12, h * 0.13, "dark", 0)),
    ...lights(w, d, h * 0.4),
  ]),
  vehicles.free("convertible", [1.8, 4.2, 1.25], (w, d, h) => [
    ...four4(w, d, 0.62),
    body(w, d, h * 0.18, h * 0.4, 0.3),
    box(0, d * 0.29, h * 0.56, w * 0.92, d * 0.38, h * 0.1, "main", 0.2),
    box(0, -d * 0.38, h * 0.56, w * 0.92, d * 0.22, h * 0.12, "main", 0.2),
    box(0, -d * 0.07, h * 0.57, w * 0.82, d * 0.38, 0.02, "dark", 0.08),
    ...four(
      (i, j) =>
        [
          box(i * w * 0.2, -d * 0.09 + j * d * 0.09, h * 0.58, w * 0.3, 0.3, 0.06, "wood", 0.05),
          box(
            i * w * 0.2,
            -d * 0.135 + j * d * 0.09,
            h * 0.58,
            w * 0.3,
            0.1,
            h * 0.26,
            "wood",
            0.04,
          ),
        ] as unknown as Part,
    ).flat(),
    box(0, d * 0.115, h * 0.64, w * 0.86, 0.05, h * 0.34, "glass", 0.04),
    ball(w * 0.2, d * 0.06, h * 0.62, 0.3, 0.08, 0.28, "dark"),
    ...lights(w, d, h * 0.42),
  ]),
  vehicles.free("camper_van", [2.1, 5.9, 2.7], (w, d, h) => [
    ...four4(w, d, 0.7),
    body(w, d, h * 0.14, h * 0.4, 0.16),
    box(0, -d * 0.06, h * 0.52, w, d * 0.86, h * 0.42, "main", 0.14),
    box(0, d * 0.32, h * 0.52, w * 0.92, d * 0.14, h * 0.24, "dark", 0.1),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.495, -d * 0.2, h * 0.58, 0.03, d * 0.2, h * 0.16, "dark", 0.02),
      box(i * w * 0.49, -d * 0.02, h * 0.34, 0.03, d * 0.8, 0.12, "fire", 0),
    ]),
    ...opens("slide_left", [box(w * 0.0, 0, h * 0.94, 0.7, 0.7, 0.05, "white", 0.04)], null),
    box(0, -d * 0.24, h * 0.94, w * 0.7, d * 0.2, 0.04, "screen", 0),
    ...lights(w, d, h * 0.3),
  ]),
  vehicles.free("caravan", [2.3, 5.6, 2.6], (w, d, h) => [
    ...[-1, 1].map((i) => ball(i * w * 0.44, -d * 0.02, 0, 0.24, 0.66, 0.66, "dark")),
    box(0, -d * 0.08, h * 0.16, w, d * 0.82, h * 0.78, "main", 0.24),
    box(0, -d * 0.08, h * 0.92, w * 0.9, d * 0.76, h * 0.08, "white", 0.2),
    ...[-1, 1].map((i) => box(i * w * 0.49, -d * 0.08, h * 0.44, 0.04, d * 0.82, 0.14, "soft", 0)),
    ...opens("left", [box(w * 0.18, d * 0.332, h * 0.2, w * 0.3, 0.03, h * 0.64, "soft", 0)]),
    box(-w * 0.2, d * 0.335, h * 0.5, w * 0.4, 0.02, h * 0.24, "dark", 0.03),
    box(0, d * 0.4, h * 0.16, 0.12, d * 0.18, 0.08, "metal", 0),
    ball(0, d * 0.48, h * 0.05, 0.12, 0.22, 0.22, "dark"),
    box(0, d * 0.375, h * 0.18, 0.5, 0.3, 0.42, "metal", 0.08),
  ]),
  vehicles.free("car_trailer", [1.5, 2.8, 0.95], (w, d, h) => [
    ...[-1, 1].map((i) => ball(i * w * 0.45, -d * 0.16, 0, 0.16, 0.56, 0.56, "dark")),
    box(0, -d * 0.16, h * 0.42, w * 0.84, d * 0.66, 0.05, "metal", 0),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.41, -d * 0.16, h * 0.42, 0.04, d * 0.66, h * 0.4, "main", 0),
      box(0, -d * 0.16 + i * d * 0.33, h * 0.42, w * 0.84, 0.04, h * 0.4, "main", 0),
    ]),
    box(0, d * 0.32, h * 0.42, 0.08, d * 0.34, 0.07, "metal", 0),
    ball(0, d * 0.36, 0, 0.07, 0.2, 0.2, "dark"),
    ball(0, d * 0.48, h * 0.42, 0.12, 0.14, 0.12, "metal"),
  ]),
  vehicles.free("boat", [2, 5, 1.7], (w, d, h) => [
    ...times(6, (i) =>
      box(
        0,
        -d * 0.12,
        h * (0.04 + i * 0.09),
        w * (0.42 + i * 0.11),
        d * (0.68 + i * 0.012),
        h * 0.092,
        i < 3 ? "dark" : "main",
        0.1,
      ),
    ),
    ...times(7, (i) =>
      box(
        0,
        d * (0.24 + i * 0.036),
        h * (0.24 + i * 0.02),
        w * Math.sqrt(Math.max(0.02, 1 - ((i + 0.6) / 7.4) ** 2)),
        d * 0.04,
        h * (0.34 - i * 0.012),
        "main",
        0,
      ),
    ),
    box(0, -d * 0.14, h * 0.55, w * 0.82, d * 0.56, 0.03, "wood", 0.04),
    box(0, d * 0.1, h * 0.58, w * 0.74, 0.05, h * 0.26, "glass", 0.02),
    box(0, d * 0.06, h * 0.56, w * 0.6, 0.2, h * 0.14, "main", 0.03),
    ...[-1, 1].map((i) =>
      box(i * w * 0.2, -d * 0.08, h * 0.56, 0.44, 0.46, h * 0.16, "white", 0.06),
    ),
    box(0, -d * 0.38, h * 0.56, w * 0.76, 0.4, h * 0.14, "white", 0.06),
    box(0, -d * 0.48, h * 0.1, 0.34, 0.3, h * 0.66, "dark", 0.06),
  ]),
  vehicles.free("tractor", [1.8, 3.4, 2.4], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      ball(i * w * 0.4, -d * 0.22, 0, 0.36, h * 0.6, h * 0.6, "dark"),
      ball(i * w * 0.42, -d * 0.22, h * 0.17, 0.34, h * 0.26, h * 0.26, "fire"),
      ball(i * w * 0.36, d * 0.32, 0, 0.24, h * 0.34, h * 0.34, "dark"),
    ]),
    box(0, d * 0.22, h * 0.24, w * 0.4, d * 0.5, h * 0.3, "main", 0.06),
    box(0, d * 0.47, h * 0.28, w * 0.36, 0.05, h * 0.2, "dark", 0),
    box(0, -d * 0.2, h * 0.3, w * 0.62, d * 0.34, h * 0.24, "main", 0.05),
    box(0, -d * 0.2, h * 0.54, w * 0.64, d * 0.32, h * 0.38, "glass", 0.03),
    box(0, -d * 0.2, h * 0.92, w * 0.72, d * 0.38, h * 0.07, "main", 0.05),
    rod(w * 0.14, d * 0.2, h * 0.54, h * 0.28, 0.07, "dark"),
    box(0, -d * 0.24, h * 0.44, w * 0.3, 0.4, h * 0.14, "dark", 0.04),
  ]),
  vehicles.free("ride_on_mower", [1, 1.75, 1.1], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      ball(i * w * 0.36, -d * 0.24, 0, 0.2, 0.46, 0.46, "dark"),
      ball(i * w * 0.32, d * 0.34, 0, 0.15, 0.34, 0.34, "dark"),
    ]),
    box(0, 0.02, h * 0.08, w, d * 0.36, h * 0.12, "main", 0.1),
    box(0, d * 0.3, h * 0.26, w * 0.46, d * 0.36, h * 0.3, "main", 0.08),
    box(0, -d * 0.2, h * 0.28, w * 0.56, d * 0.44, h * 0.18, "main", 0.06),
    box(0, -d * 0.2, h * 0.46, w * 0.44, d * 0.24, 0.08, "dark", 0.05),
    box(0, -d * 0.31, h * 0.5, w * 0.42, 0.08, h * 0.34, "dark", 0.04),
    rod(0, d * 0.12, h * 0.5, h * 0.2, 0.04, "dark"),
    ball(0, d * 0.08, h * 0.68, 0.34, 0.16, 0.12, "dark"),
    ...[-1, 1].map((i) => box(i * w * 0.14, d * 0.485, h * 0.38, 0.1, 0.03, 0.07, "shade", 0.01)),
  ]),
  vehicles.free("quad", [1.15, 1.95, 1.15], (w, d, h) => [
    ...four((i, j) => ball(i * w * 0.38, j * d * 0.32, 0, 0.26, 0.6, 0.6, "dark")),
    box(0, 0, h * 0.26, w * 0.34, d * 0.8, h * 0.3, "dark", 0.06),
    ...[-1, 1].map((j) => box(0, j * d * 0.33, h * 0.52, w * 0.92, d * 0.24, 0.07, "main", 0.08)),
    box(0, d * 0.2, h * 0.52, w * 0.32, d * 0.32, h * 0.2, "main", 0.06),
    box(0, -d * 0.14, h * 0.56, w * 0.3, d * 0.42, h * 0.12, "dark", 0.06),
    box(0, d * 0.16, h * 0.78, w * 0.7, 0.05, 0.05, "metal", 0.02),
    ...[-1, 1].map((i) => box(i * w * 0.32, d * 0.15, h * 0.775, 0.14, 0.06, 0.06, "dark", 0.02)),
  ]),
  vehicles.free("moped", [0.68, 1.75, 1.1], (w, d, h) => [
    ...[-1, 1].map((j) => ball(0, j * d * 0.36, 0, 0.12, 0.46, 0.46, "dark")),
    box(0, 0.02, h * 0.18, w * 0.4, d * 0.36, 0.07, "main", 0.05),
    box(0, d * 0.22, h * 0.2, w * 0.52, 0.12, h * 0.56, "main", 0.05),
    box(0, d * 0.34, h * 0.36, 0.2, d * 0.2, 0.08, "main", 0.05),
    box(0, -d * 0.26, h * 0.24, w * 0.42, d * 0.36, h * 0.36, "main", 0.1),
    box(0, -d * 0.2, h * 0.6, w * 0.38, d * 0.42, h * 0.1, "dark", 0.08),
    box(0, d * 0.2, h * 0.84, w, 0.05, 0.05, "metal", 0.02),
    ball(0, d * 0.27, h * 0.74, 0.16, 0.12, 0.16, "shade"),
    ...[-1, 1].flatMap((i) => [
      rod(i * w * 0.34, d * 0.2, h * 0.86, h * 0.1, 0.015),
      ball(i * w * 0.36, d * 0.2, h * 0.92, 0.1, 0.03, 0.09, "dark"),
    ]),
  ]),
  vehicles.free("kids_bike", [0.45, 1.05, 0.7], (w, d, h) => [
    ...[-1, 1].flatMap((j) => [
      ball(0, j * d * 0.33, 0, 0.06, 0.34, 0.34, "dark"),
      ball(0, j * d * 0.33, 0.08, 0.07, 0.18, 0.18, "main"),
    ]),
    ...[-1, 1].map((i) => ball(i * 0.16, -d * 0.36, 0, 0.04, 0.14, 0.14, "white")),
    box(0, 0, h * 0.36, 0.05, d * 0.5, 0.05, "main", 0.02),
    rod(0, d * 0.28, h * 0.24, h * 0.64, 0.04, "main"),
    rod(0, -d * 0.18, h * 0.24, h * 0.46, 0.04, "main"),
    box(0, -d * 0.2, h * 0.7, 0.14, 0.22, 0.05, "dark", 0.04),
    box(0, d * 0.25, h * 0.9, w, 0.035, 0.035, "metal", 0),
    ...[-1, 1].map((i) => box(i * w * 0.44, d * 0.25, h * 0.89, 0.08, 0.045, 0.045, "fire", 0.01)),
    box(0, d * 0.38, h * 0.74, 0.22, 0.14, 0.13, "sand", 0.02),
  ]),
  vehicles.free("stroller", [0.6, 1, 1.05], (w, d, h) => [
    ...four((i, j) => ball(i * w * 0.42, j * d * 0.3, 0, 0.06, 0.26, 0.26, "dark")),
    ...[-1, 1].map((i) => box(i * w * 0.36, 0, h * 0.14, 0.03, d * 0.66, 0.03, "metal", 0)),
    ...[-1, 1].flatMap((i) =>
      times(5, (k) =>
        box(
          i * w * 0.36,
          d * (0.1 - k * 0.12),
          h * (0.2 + k * 0.17),
          0.025,
          0.05,
          h * 0.18,
          "metal",
          0,
        ),
      ),
    ),
    box(0, d * 0.02, h * 0.42, w * 0.66, d * 0.62, h * 0.24, "main", 0.1),
    box(0, d * 0.06, h * 0.66, w * 0.54, d * 0.44, 0.03, "white", 0.08),
    ball(0, -d * 0.16, h * 0.44, w * 0.72, d * 0.42, h * 0.46, "main"),
    box(0, -d * 0.42, h * 0.96, w * 0.78, 0.04, 0.04, "dark", 0.01),
    box(0, 0, h * 0.17, w * 0.6, d * 0.44, h * 0.09, "dark", 0.04),
  ]),
  vehicles.free("wheelchair", [0.65, 1, 0.95], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      ball(i * w * 0.45, -d * 0.12, 0, 0.05, 0.6, 0.6, "dark"),
      ball(i * w * 0.47, -d * 0.12, 0.05, 0.03, 0.5, 0.5, "metal"),
      ball(i * w * 0.34, d * 0.26, 0, 0.05, 0.16, 0.16, "dark"),
      box(i * w * 0.36, 0, h * 0.7, 0.06, d * 0.36, 0.04, "dark", 0.01),
      box(i * w * 0.36, -d * 0.2, h * 0.5, 0.03, 0.03, h * 0.5, "metal", 0),
      box(i * w * 0.36, -d * 0.26, h * 0.94, 0.04, 0.14, 0.04, "dark", 0.01),
      box(i * w * 0.2, d * 0.42, h * 0.12, 0.16, 0.16, 0.02, "metal", 0.01),
      box(i * w * 0.26, d * 0.34, h * 0.13, 0.025, 0.04, h * 0.38, "metal", 0),
    ]),
    box(0, 0.02, h * 0.5, w * 0.68, d * 0.44, 0.06, "main", 0.02),
    box(0, -d * 0.2, h * 0.52, w * 0.68, 0.05, h * 0.42, "main", 0.02),
  ]),
];

export const MORE_BUILDING: readonly FurnitureType[] = [
  building.free("ramp", [1, 2.4, 0.4], (w, d, h) => {
    const count = Math.max(8, Math.round(d / 0.12));
    return times(count, (i) =>
      box(
        0,
        d / 2 - ((i + 0.5) * d) / count,
        0,
        w,
        d / count + 0.002,
        Math.max(0.01, ((i + 1) * h) / count),
        "main",
        0,
      ),
    );
  }),
  building.free("entrance_steps", [1.8, 1.1, 0.5], (w, d, h) => {
    const count = Math.max(2, Math.round(h / 0.17));
    const deep = Math.min(0.32, (d * 0.6) / count);
    return times(count, (i) =>
      box(
        0,
        -(i * deep) / 2,
        (i * h) / count,
        w - i * deep,
        d - i * deep,
        h / count,
        i % 2 ? "soft" : "main",
        0.01,
      ),
    );
  }),
  building.free("attic_ladder", [0.75, 1.9, 2.6], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.03), -d * 0.26, h - 0.08, 0.05, d * 0.48, 0.08, "wood", 0),
      ...times(10, (k) =>
        box(
          i * w * 0.28,
          d * (0.42 - k * 0.075),
          (k * h * 0.95) / 10,
          0.04,
          0.09,
          h * 0.1,
          "wood",
          0,
        ),
      ),
    ]),
    ...times(9, (k) =>
      box(0, d * (0.38 - k * 0.075), h * (0.08 + k * 0.097), w * 0.54, 0.11, 0.025, "wood", 0),
    ),
  ]),
  building.free(
    "skylight",
    [0.9, 1.2, 0.14],
    (w, d, h) => [
      ...[-1, 1].flatMap((i) => [
        box(i * (w / 2 - 0.04), 0, 0, 0.08, d, h, "wood", 0),
        box(0, i * (d / 2 - 0.04), 0, w, 0.08, h, "wood", 0),
      ]),
      box(0, 0, h * 0.5, w - 0.16, d - 0.16, 0.02, "glass", 0),
    ],
    2.36,
  ),
  building.free(
    "ceiling_beam",
    [3, 0.18, 0.22],
    (w, d, h) => [box(0, 0, 0, w, d, h, "wood", 0)],
    2.28,
  ),
  building.free("partition_wall", [1.6, 0.12, 1.3], (w, d, h) => [
    box(0, 0, 0, w, d, h - 0.04, "main", 0),
    box(0, 0, h - 0.04, w + 0.02, d + 0.02, 0.04, "wood", 0),
  ]),
  building.free("glass_wall", [2, 0.08, 2.5], (w, d, h) => [
    box(0, 0, 0, w, d, 0.05, "dark", 0),
    box(0, 0, h - 0.05, w, d, 0.05, "dark", 0),
    ...times(Math.max(1, Math.round(w)) + 1, (i) =>
      box(
        -w / 2 + Math.min(w - 0.02, Math.max(0.02, (i * w) / Math.max(1, Math.round(w)))),
        0,
        0.05,
        0.04,
        d,
        h - 0.1,
        "dark",
        0,
      ),
    ),
    box(0, 0, 0.05, w, 0.015, h - 0.1, "glass", 0),
  ]),
  building.wall("acoustic_panel", [1.2, 0.06, 2.4], (w, d, h) => [
    box(0, -d * 0.3, 0, w, d * 0.4, h, "dark", 0),
    ...row(Math.max(6, Math.round(w / 0.05)), w, (x, each) =>
      box(x, d * 0.1, 0, each * 0.6, d * 0.7, h, "wood", 0),
    ),
  ]),
  building.wall("niche_shelf", [1, 0.25, 2.2], (w, d, h) => [
    ...shelves(w, d, h, 5),
    ...[-1, 1].map((i) => box(i * (w / 2 + 0.0), 0, 0, 0.05, d, h, "main", 0)),
  ]),
  building.free("arch", [1.4, 0.2, 2.4], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.09), 0, 0, 0.18, d, h * 0.7, "main", 0)),
    ...times(12, (i) => {
      const a = (Math.PI * (i + 0.5)) / 12;
      const top = h * 0.7 + Math.sin(a) * h * 0.24;
      return box(
        -Math.cos(a) * (w / 2 - 0.09),
        0,
        top - h * 0.03,
        w * 0.13,
        d,
        h - top + h * 0.03,
        "main",
        0,
      );
    }),
  ]),
];
