/** More for the garden and the terrace. */
import {
  ball,
  box,
  four,
  group,
  leaves,
  legs,
  opens,
  place,
  pot,
  round,
  row,
  times,
  type FurnitureType,
  type MakeParts,
  type Part,
  type Tone,
} from "./parts.ts";

const outdoor = group("outdoor");

/** Always the same, but without a pattern that one sees. */
const noise = (i: number, k = 0.7549): number => (i * k) % 1;

const slats = (
  count: number,
  w: number,
  d: number,
  z: number,
  h = 0.03,
  tone: Tone = "wood",
): Part[] =>
  times(count, (i) =>
    box(0, -d / 2 + ((i + 0.5) * d) / count, z, w, d / count - 0.012, h, tone, 0),
  );

const slatTable: MakeParts = (w, d, h) => [
  ...legs(w - 0.06, d - 0.06, h - 0.04, 0.07),
  box(0, 0, h - 0.1, w - 0.14, d - 0.14, 0.06, "wood", 0),
  ...slats(Math.max(4, Math.round(d / 0.13)), w, d, h - 0.04, 0.04),
];

const bench = (w: number, d: number, h: number): Part[] => [
  ...[-1, 1].map((i) => box(i * w * 0.4, 0, 0, 0.05, d * 0.8, h - 0.04, "metal", 0)),
  ...slats(2, w, d, h - 0.04, 0.04),
];

const slatChair: MakeParts = (w, d, h) => [
  ...legs(w, d, h * 0.48, 0.05),
  ...slats(5, w - 0.06, d - 0.06, h * 0.48),
  ...times(3, (i) => box(0, -d / 2 + 0.03, h * (0.6 + i * 0.14), w, 0.035, h * 0.1, "wood", 0)),
  ...[-1, 1].flatMap((i) => [
    box(i * (w / 2 - 0.025), -d / 2 + 0.025, h * 0.48, 0.05, 0.05, h * 0.52, "wood", 0),
    box(i * (w / 2 - 0.025), 0, h * 0.7, 0.06, d, 0.035, "wood", 0),
    box(i * (w / 2 - 0.025), d / 2 - 0.025, h * 0.48, 0.05, 0.05, h * 0.23, "wood", 0),
  ]),
];

const rattan: MakeParts = (w, d, h) => [
  box(0, 0, 0.04, w, d, h * 0.42, "sand", 0.06),
  box(0, -d / 2 + 0.05, 0.04, w, 0.1, h - 0.04, "sand", 0.05),
  ...[-1, 1].map((i) => box(i * (w / 2 - 0.05), 0, 0.04, 0.1, d, h * 0.72, "sand", 0.05)),
  ...row(Math.max(1, Math.round(w / 0.8)), w - 0.22, (x, each) => [
    box(x, 0.06, h * 0.46, each - 0.02, d - 0.2, h * 0.16, "main", 0.05),
    box(x, -d / 2 + 0.16, h * 0.6, each - 0.06, 0.12, h * 0.38, "main", 0.05),
  ]),
];

/** Many small blossoms on something green. */
const blossoms = (
  count: number,
  w: number,
  d: number,
  z: number,
  h: number,
  size: number,
): Part[] =>
  times(count, (i) => {
    const angle = i * 2.4;
    const far = Math.sqrt(noise(i, 0.5698)) * 0.46;
    const up = 1 - far * 1.4;
    return ball(
      Math.cos(angle) * w * far,
      Math.sin(angle) * d * far,
      z + h * up * (0.7 + noise(i) * 0.3) - size / 2,
      size,
      size,
      size,
      i % 4 === 0 ? "white" : "bloom",
    );
  });

const trunk = (w: number, h: number, tone: Tone = "wood"): Part =>
  round(0, 0, 0, w, w, h, tone, 0.75);

const postsAt = (w: number, d: number, h: number, size: number, tone: Tone = "wood"): Part[] =>
  four((i, j) => box((i * (w - size)) / 2, (j * (d - size)) / 2, 0, size, size, h, tone, 0));

export const GARDEN: readonly FurnitureType[] = [
  // Sitting and eating
  outdoor.free("garden_table", [1.8, 0.95, 0.74], slatTable),
  outdoor.free("round_garden_table", [1.2, 1.2, 0.74], (w, d, h) => [
    ...four((i, j) => round(i * w * 0.26, j * d * 0.26, 0, 0.045, 0.045, h - 0.04, "metal")),
    round(0, 0, h * 0.4, w * 0.6, d * 0.6, 0.02, "metal"),
    round(0, 0, h - 0.04, w, d, 0.04, "main"),
    round(0, 0, h, 0.06, 0.06, 0.003, "dark"),
  ]),
  outdoor.free("garden_chair", [0.58, 0.58, 0.88], slatChair),
  outdoor.free("folding_chair", [0.46, 0.5, 0.82], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.015), -d * 0.3, 0, 0.025, 0.03, h, "metal", 0),
      box(i * (w / 2 - 0.045), d * 0.3, 0, 0.025, 0.03, h * 0.54, "metal", 0),
    ]),
    ...slats(5, w - 0.04, d * 0.8, h * 0.54, 0.02, "main"),
    ...times(2, (i) => box(0, -d * 0.3, h * (0.74 + i * 0.14), w, 0.025, h * 0.1, "main", 0)),
  ]),
  outdoor.free("adirondack_chair", [0.78, 0.9, 0.96], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.08), d / 2 - 0.05, 0, 0.09, 0.05, h * 0.56, "main", 0),
      box(i * (w / 2 - 0.08), -d * 0.3, 0, 0.05, 0.08, h * 0.5, "main", 0),
      box(i * (w / 2 - 0.08), 0.06, h * 0.56, 0.15, d * 0.84, 0.03, "main", 0.02),
    ]),
    ...times(5, (i) =>
      box(0, d / 2 - 0.09 - i * 0.12, h * (0.36 - i * 0.03), w - 0.24, 0.11, 0.03, "main", 0),
    ),
    ...row(5, w - 0.24, (x, each, i) =>
      box(
        x,
        -d * 0.24,
        h * 0.2,
        each - 0.012,
        0.035,
        h * (0.8 - Math.abs(i - 2) * 0.06),
        "main",
        0,
      ),
    ),
  ]),
  outdoor.free("rattan_armchair", [0.8, 0.76, 0.78], rattan),
  outdoor.free("rattan_sofa", [1.9, 0.8, 0.78], rattan),
  outdoor.free("garden_stool", [0.42, 0.42, 0.45], (w, d, h) => [
    round(0, 0, 0, w * 0.8, d * 0.8, h * 0.5, "main", 1.24),
    round(0, 0, h * 0.5, w * 0.99, d * 0.99, h * 0.42, "main", 0.8),
    round(0, 0, h * 0.92, w * 0.8, d * 0.8, h * 0.08, "soft"),
  ]),
  outdoor.free("picnic_table", [1.8, 1.5, 0.76], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.34, 0, h * 0.5, 0.06, d * 0.94, 0.09, "wood", 0),
      ...[-1, 1].map((j) => box(i * w * 0.34, j * d * 0.27, 0, 0.06, 0.1, h - 0.04, "wood", 0)),
    ]),
    ...slats(5, w, d * 0.5, h - 0.04, 0.04),
    ...[-1, 1].flatMap((j) => place(slats(2, w, d * 0.17, h * 0.58, 0.04), 0, j * d * 0.41)),
  ]),
  outdoor.free("bistro_set", [1.7, 0.7, 0.85], (w, d, h) => [
    round(0, 0, 0, d * 0.5, d * 0.5, 0.02, "metal"),
    round(0, 0, 0.02, 0.05, 0.05, h * 0.82, "metal"),
    round(0, 0, h * 0.85, d * 0.94, d * 0.94, 0.025, "main"),
    ...[-1, 1].flatMap((i) =>
      place(
        [
          ...legs(0.42, 0.42, h * 0.52, 0.025, "metal"),
          round(0, 0, h * 0.52, 0.44, 0.44, 0.03, "main"),
          box(0, -0.2, h * 0.52, 0.4, 0.02, h * 0.48, "main", 0),
        ],
        i * (w / 2 - 0.23),
        0,
        i > 0 ? 90 : -90,
      ),
    ),
  ]),
  outdoor.free("beer_table_set", [2.2, 1.6, 0.78], (w, d, h) => [
    ...place(bench(w, d * 0.32, h), 0, 0),
    ...[-1, 1].flatMap((j) => place(bench(w, d * 0.16, h * 0.62), 0, j * d * 0.41)),
  ]),
  outdoor.free("garden_bar", [2, 1.6, 2.3], (w, d, h) => [
    box(0, d * 0.02, 0, w * 0.86, d * 0.26, h * 0.46, "wood", 0),
    box(0, d * 0.05, h * 0.46, w * 0.94, d * 0.36, 0.05, "main", 0.02),
    ...[-1, 1].map((i) => box(i * w * 0.44, -d * 0.02, 0, 0.08, 0.08, h * 0.88, "wood", 0)),
    box(0, 0, h * 0.86, w, d * 0.7, 0.05, "sand", 0),
    box(0, 0, h * 0.88, w * 0.8, d * 0.5, h * 0.06, "sand", 0),
    box(0, 0, h * 0.94, w * 0.5, d * 0.26, h * 0.06, "sand", 0),
    ...row(3, w * 0.86, (x) => [
      round(x, d * 0.38, 0, 0.05, 0.05, h * 0.31, "metal"),
      round(x, d * 0.38, h * 0.31, 0.32, 0.32, 0.05, "main"),
    ]),
  ]),
  outdoor.free("round_day_bed", [1.8, 1.8, 1.5], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.2, "sand"),
    round(0, 0, h * 0.2, w * 0.94, d * 0.94, h * 0.1, "main"),
    ...times(7, (i) => {
      const a = Math.PI * (1.08 + i * 0.14);
      return box(
        Math.cos(a) * w * 0.44,
        Math.sin(a) * d * 0.44,
        h * 0.2,
        0.09,
        0.09,
        h * (0.5 + Math.sin(Math.PI * (0.08 + i * 0.14)) * 0.3),
        "sand",
        0.02,
      );
    }),
    ...times(3, (i) =>
      ball((i - 1) * w * 0.24, -d * 0.24, h * 0.28, w * 0.24, d * 0.13, h * 0.2, "soft"),
    ),
  ]),
  outdoor.free("deck_chair", [0.6, 1.15, 0.92], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.02), 0, h * 0.26, 0.035, d, 0.04, "wood", 0),
      box(i * (w / 2 - 0.02), d * 0.36, 0, 0.035, 0.04, h * 0.28, "wood", 0),
      box(i * (w / 2 - 0.02), -d * 0.2, 0, 0.035, 0.04, h * 0.62, "wood", 0),
    ]),
    ...times(9, (i) =>
      box(
        0,
        d * 0.42 - i * d * 0.105,
        h * (0.22 + (i / 8) ** 2 * 0.74),
        w - 0.08,
        d * 0.12,
        0.02,
        i % 2 ? "soft" : "main",
        0,
      ),
    ),
  ]),
  outdoor.free("hammock", [3.2, 1.1, 1.2], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.44, 0, 0.04, 0.08, 0.08, h - 0.04, "wood", 0),
      box(i * w * 0.36, 0, 0, 0.1, d, 0.07, "wood", 0),
      box(i * w * 0.4, 0, h * 0.8, w * 0.1, 0.02, 0.02, "sand", 0),
    ]),
    box(0, 0, 0.02, w * 0.8, 0.1, 0.07, "wood", 0),
    ...times(11, (i) => {
      const t = (i - 5) / 5;
      return box(
        t * w * 0.32,
        0,
        h * (0.34 + t * t * 0.42),
        w * 0.066,
        d * (0.86 - Math.abs(t) * 0.5),
        0.03,
        i % 2 ? "soft" : "main",
        0.02,
      );
    }),
  ]),
  outdoor.free("hanging_chair", [1.05, 1.05, 1.95], (w, d, h) => [
    round(0, 0, 0, w, d, 0.04, "dark"),
    round(0, -d * 0.44, 0.04, 0.06, 0.06, h - 0.06, "dark"),
    box(0, -d * 0.24, h - 0.06, 0.05, d * 0.46, 0.05, "dark", 0),
    box(0, 0, h * 0.86, 0.015, 0.015, h * 0.12, "metal", 0),
    ball(0, -0.05, h * 0.2, w * 0.86, d * 0.72, h * 0.68, "sand"),
    ball(0, d * 0.16, h * 0.3, w * 0.62, d * 0.46, h * 0.48, "dark"),
    ball(0, d * 0.22, h * 0.24, w * 0.64, d * 0.5, h * 0.14, "main"),
  ]),
  outdoor.free("tree_bench", [1.8, 1.8, 0.48], (w, d, h) =>
    times(8, (i) => {
      const at = [0, -d * 0.4] as const;
      return place(
        [
          ...place(slats(3, w * 0.36, d * 0.2, h - 0.04, 0.04), at[0], at[1]),
          box(-w * 0.17, at[1], 0, 0.06, d * 0.16, h - 0.04, "wood", 0),
        ],
        0,
        0,
        0,
      ).map((p) => place([p], 0, 0, i * 45)[0]!);
    }).flat(),
  ),

  // Shade and warmth
  outdoor.free("cantilever_parasol", [3, 3, 2.6], (w, d, h) => [
    box(-w / 2 + 0.35, 0, 0, 0.7, 0.7, 0.08, "dark", 0.02),
    box(-w * 0.46, 0, 0.08, 0.08, 0.08, h * 0.92, "metal", 0),
    box(-w * 0.2, 0, h * 0.95, w * 0.54, 0.06, 0.06, "metal", 0),
    ...times(5, (i) =>
      box(
        0,
        0,
        h * (0.8 + i * 0.03),
        w * (1 - i * 0.19),
        d * (1 - i * 0.19),
        h * 0.032,
        "main",
        0.02,
      ),
    ),
  ]),
  outdoor.free("pergola", [3.6, 3, 2.4], (w, d, h) => [
    ...postsAt(w, d, h - 0.3, 0.14),
    ...[-1, 1].map((j) => box(0, j * (d / 2 - 0.07), h - 0.3, w, 0.1, 0.16, "wood", 0)),
    ...row(Math.max(5, Math.round(w / 0.45)), w, (x) =>
      box(x, 0, h - 0.14, 0.06, d, 0.14, "wood", 0),
    ),
  ]),
  outdoor.free("gazebo", [3, 3, 2.8], (w, d, h) => [
    ...postsAt(w * 0.94, d * 0.94, h * 0.76, 0.08, "metal"),
    ...times(7, (i) =>
      box(
        0,
        0,
        h * (0.74 + i * 0.036),
        w * (1 - i * 0.14),
        d * (1 - i * 0.14),
        h * 0.04,
        "main",
        0.02,
      ),
    ),
    ...four((i, j) =>
      box(i * w * 0.42, j * d * 0.42, h * 0.08, 0.16, 0.16, h * 0.64, "soft", 0.05),
    ),
  ]),
  outdoor.wall(
    "awning",
    [3.2, 1.8, 0.45],
    (w, d, h) => [
      box(0, -d / 2 + 0.08, h - 0.16, w, 0.16, 0.16, "white", 0.03),
      ...times(8, (i) => {
        const each = (d - 0.1) / 8;
        return box(
          0,
          -d / 2 + 0.1 + (i + 0.5) * each,
          h * (0.72 - i * 0.088),
          w - 0.06,
          each + 0.01,
          0.02,
          i % 2 ? "soft" : "main",
          0,
        );
      }),
      box(0, d / 2 - 0.02, 0, w, 0.04, 0.12, "main", 0),
    ],
    2.15,
  ),
  outdoor.free("patio_heater", [0.8, 0.8, 2.2], (w, d, h) => [
    round(0, 0, 0, w * 0.6, d * 0.6, h * 0.3, "metal"),
    round(0, 0, h * 0.3, 0.07, 0.07, h * 0.5, "metal"),
    round(0, 0, h * 0.8, 0.2, 0.2, h * 0.12, "fire"),
    round(0, 0, h * 0.92, w, d, h * 0.08, "metal", 0.25),
  ]),
  outdoor.free("kettle_bbq", [0.6, 0.6, 1.02], (w, d, h) => [
    ...times(3, (i) =>
      round(
        Math.cos(i * 2.094) * w * 0.3,
        Math.sin(i * 2.094) * d * 0.3,
        0,
        0.03,
        0.03,
        h * 0.6,
        "metal",
      ),
    ),
    ball(0, 0, h * 0.48, w * 0.98, d * 0.98, h * 0.4, "dark"),
    ...opens("lid", [
      ball(0, 0, h * 0.62, w, d, h * 0.34, "main"),
      box(0, 0, h * 0.95, 0.14, 0.04, h * 0.05, "wood", 0),
    ]),
  ]),
  outdoor.free("pizza_oven", [1, 0.95, 1.9], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.46, "brick", 0),
    box(0, d / 2 - 0.005, 0.12, w * 0.6, 0.02, h * 0.3, "dark", 0),
    box(0, 0, h * 0.46, w, d, 0.06, "main", 0),
    ball(0, -d * 0.04, h * 0.3, w * 0.94, d * 0.9, h * 0.52, "soft"),
    box(0, d * 0.36, h * 0.5, w * 0.5, d * 0.16, h * 0.2, "brick", 0),
    box(0, d * 0.445, h * 0.5, w * 0.34, 0.02, h * 0.13, "fire", 0),
    round(0, d * 0.2, h * 0.74, 0.16, 0.16, h * 0.26, "brick"),
  ]),
  outdoor.wall("outdoor_kitchen", [2.6, 0.72, 1.15], (w, d, h) => [
    box(0, 0, 0, w, d - 0.04, h * 0.74, "brick", 0),
    ...row(4, w, (x, each, i) =>
      opens(i % 2 ? "right" : "left", [
        box(x, d / 2 - 0.02, 0.08, each - 0.06, 0.03, h * 0.6, "wood", 0),
      ]),
    ),
    box(0, 0, h * 0.74, w, d, 0.05, "main", 0.01),
    box(-w * 0.22, 0, h * 0.79, 0.76, d * 0.78, 0.03, "metal", 0),
    ...opens("lid", [box(-w * 0.22, 0, h * 0.81, 0.74, d * 0.74, h * 0.19, "dark", 0.1)]),
    box(w * 0.26, 0, h * 0.788, 0.42, d * 0.56, 0.006, "water", 0.05),
    round(w * 0.26, -d * 0.34, h * 0.78, 0.035, 0.035, h * 0.22, "metal"),
  ]),
  outdoor.free("firewood_rack", [1.4, 0.45, 1.4], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.02), 0, 0, 0.04, d, h, "metal", 0)),
    box(0, 0, 0.06, w, d, 0.03, "metal", 0),
    box(0, 0, h - 0.03, w, d + 0.04, 0.03, "metal", 0),
    ...times(Math.max(4, Math.round((h - 0.2) / 0.14)), (j) =>
      row(Math.max(4, Math.round((w - 0.1) / 0.14)), w - 0.1, (x, each, i) =>
        box(
          x + (j % 2 ? 0.02 : -0.02),
          noise(i + j * 7) * 0.04 - 0.02,
          0.1 + j * 0.135,
          each - 0.02,
          d * 0.92,
          0.12,
          (i + j) % 3 ? "wood" : "sand",
          0.05,
        ),
      ),
    ),
  ]),

  // Work in the garden
  outdoor.free("rain_barrel", [0.65, 0.65, 1], (w, d, h) => [
    round(0, 0, 0, w * 0.84, d * 0.84, h * 0.5, "main", 1.19),
    round(0, 0, h * 0.5, w, d, h * 0.46, "main", 0.86),
    round(0, 0, h * 0.96, w * 0.78, d * 0.78, h * 0.04, "water"),
    box(0, d * 0.46, h * 0.2, 0.05, 0.1, 0.05, "metal", 0),
  ]),
  outdoor.free("compost_bin", [1, 1, 0.95], (w, d, h) => [
    ...postsAt(w, d, h, 0.08),
    ...times(6, (i) => [
      ...[-1, 1].map((j) =>
        box(0, j * (d / 2 - 0.02), 0.03 + (i * h) / 6, w, 0.03, h / 6 - 0.04, "wood", 0),
      ),
      ...[-1, 1].map((j) =>
        box(j * (w / 2 - 0.02), 0, 0.03 + (i * h) / 6, 0.03, d, h / 6 - 0.04, "wood", 0),
      ),
    ]),
    ball(0, 0, h * 0.3, w * 0.86, d * 0.86, h * 0.56, "dark"),
    ...times(5, (i) =>
      ball(
        (noise(i) - 0.5) * w * 0.5,
        (noise(i, 0.57) - 0.5) * d * 0.5,
        h * 0.74,
        0.18,
        0.16,
        0.08,
        "green",
      ),
    ),
  ]),
  outdoor.free("wheelbarrow", [0.62, 1.4, 0.65], (w, d, h) => [
    box(0, d * 0.02, h * 0.44, w * 0.8, d * 0.42, 0.04, "main", 0.04),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.42, d * 0.02, h * 0.46, 0.03, d * 0.5, h * 0.36, "main", 0),
      box(i * w * 0.3, -d * 0.1, h * 0.36, 0.035, d * 0.8, 0.035, "wood", 0),
      box(i * w * 0.3, -d * 0.18, 0, 0.03, 0.03, h * 0.4, "metal", 0),
    ]),
    ...[-1, 1].map((j) =>
      box(0, d * 0.02 + j * d * 0.25, h * 0.46, w * 0.84, 0.03, h * 0.36, "main", 0),
    ),
    ball(0, d * 0.4, 0, 0.09, h * 0.56, h * 0.56, "dark"),
    ball(0, d * 0.02, h * 0.5, w * 0.7, d * 0.4, h * 0.34, "wood"),
  ]),
  outdoor.free("hose_reel", [0.5, 0.4, 0.75], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.42, 0, 0, 0.04, d, 0.04, "dark", 0),
      box(i * w * 0.42, -d * 0.3, 0, 0.04, 0.04, h, "dark", 0),
      ball(i * w * 0.36, 0, h * 0.12, 0.05, d * 0.92, h * 0.62, "dark"),
    ]),
    ball(0, 0, h * 0.18, w * 0.6, d * 0.76, h * 0.5, "main"),
    box(0, -d * 0.3, h - 0.04, w * 0.88, 0.04, 0.04, "dark", 0),
  ]),
  outdoor.free("vegetable_patch", [2.4, 1.2, 0.4], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.24, "dark", 0.04),
    ...times(3, (j) =>
      row(Math.max(4, Math.round(w / 0.3)), w - 0.16, (x, each, i) => {
        const y = (j - 1) * d * 0.3;
        return j === 0
          ? ball(x, y, h * 0.16, each * 0.86, 0.26, h * 0.42, "green")
          : j === 1
            ? [
                round(x, y, h * 0.2, 0.03, 0.03, h * 0.76, "wood"),
                ball(x, y, h * 0.4, 0.2, 0.2, h * 0.5, "green"),
                ball(x + 0.06, y + 0.06, h * (0.5 + (i % 2) * 0.16), 0.07, 0.07, 0.07, "fire"),
              ]
            : [
                ball(x, y, h * 0.2, 0.2, 0.18, h * 0.3, "green"),
                ball(x, y, h * 0.2, 0.12, 0.12, h * 0.26, "main"),
              ];
      }),
    ),
  ]),
  outdoor.free("cold_frame", [1.2, 0.8, 0.45], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.66, "wood", 0),
    box(0, 0, h * 0.66, w - 0.08, d - 0.08, 0.005, "dark", 0),
    ...row(4, w - 0.16, (x) =>
      [-1, 1].map((j) => ball(x, j * d * 0.2, h * 0.6, 0.2, 0.2, h * 0.3, "green")),
    ),
    ...opens("lid", [
      box(0, 0, h * 0.92, w, d, 0.03, "glass", 0),
      box(0, d / 2 - 0.02, h * 0.92, w, 0.04, 0.035, "wood", 0),
    ]),
  ]),
  outdoor.free("washing_line", [2, 2, 1.8], (w, d, h) => [
    round(0, 0, 0, 0.05, 0.05, h, "metal"),
    ...[45, 135].flatMap((a) =>
      place([box(0, 0, h * 0.94, w * 1.1, 0.03, 0.03, "metal", 0)], 0, 0, a),
    ),
    ...times(3, (i) => {
      const s = 0.96 - i * 0.26;
      return [
        ...[-1, 1].map((j) => box(0, (j * d * s) / 2, h * 0.95, w * s, 0.008, 0.008, "white", 0)),
        ...[-1, 1].map((j) => box((j * w * s) / 2, 0, h * 0.95, 0.008, d * s, 0.008, "white", 0)),
      ];
    }),
    box(-w * 0.16, d * 0.48, h * 0.5, w * 0.4, 0.015, h * 0.45, "main", 0),
    box(w * 0.28, d * 0.48, h * 0.62, w * 0.24, 0.015, h * 0.33, "soft", 0),
    box(w * 0.35, 0, h * 0.56, 0.015, d * 0.36, h * 0.39, "soft", 0),
  ]),
  outdoor.free("storage_box", [1.4, 0.6, 0.65], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.84, "main", 0.02),
    ...row(3, w, (x, each) => box(x, d / 2, 0.06, each - 0.04, 0.012, h * 0.7, "soft", 0)),
    ...opens("lid", [box(0, 0, h * 0.85, w + 0.02, d + 0.03, h * 0.15, "main", 0.02)]),
  ]),
  outdoor.wall("bike_shed", [2, 0.95, 1.4], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.86, "wood", 0),
    ...row(2, w, (x, each, i) =>
      opens(i ? "right" : "left", [
        box(x, d / 2, 0.05, each - 0.03, 0.03, h * 0.78, "main", 0),
        box(x + (i ? -1 : 1) * each * 0.36, d / 2 + 0.02, h * 0.4, 0.03, 0.03, 0.14, "metal", 0),
      ]),
    ),
    ...opens("lid", [box(0, 0, h * 0.87, w + 0.04, d + 0.06, h * 0.08, "dark", 0)]),
  ]),
  outdoor.free("mower_station", [0.6, 0.95, 0.36], (w, d, h) => [
    box(0, 0, 0, w, d, 0.03, "dark", 0.03),
    box(0, -d * 0.42, 0.03, w * 0.5, d * 0.14, h * 0.7, "dark", 0.03),
    ...[-1, 1].map((i) => ball(i * w * 0.36, d * -0.06, 0.03, 0.08, h * 0.6, h * 0.6, "dark")),
    box(0, d * 0.06, h * 0.22, w * 0.74, d * 0.62, h * 0.4, "main", 0.12),
    box(0, 0, h * 0.62, w * 0.5, d * 0.36, h * 0.2, "soft", 0.1),
    round(0, d * 0.02, h * 0.82, 0.1, 0.1, 0.02, "fire"),
  ]),

  // Animals
  outdoor.free("bird_bath", [0.55, 0.55, 0.85], (w, d, h) => [
    round(0, 0, 0, w * 0.7, d * 0.7, h * 0.08, "main"),
    round(0, 0, h * 0.08, w * 0.3, d * 0.3, h * 0.74, "main", 0.7),
    round(0, 0, h * 0.82, w * 0.6, d * 0.6, h * 0.16, "main", 1.66),
    round(0, 0, h * 0.98, w * 0.86, d * 0.86, h * 0.01, "water"),
  ]),
  outdoor.free("bird_house", [0.4, 0.34, 1.8], (w, d, h) => [
    box(0, 0, 0, 0.06, 0.06, h * 0.8, "wood", 0),
    box(0, 0, h * 0.8, w * 0.96, d * 0.96, 0.02, "wood", 0),
    ...four((i, j) => box(i * w * 0.36, j * d * 0.34, h * 0.8, 0.025, 0.025, h * 0.1, "wood", 0)),
    ...times(3, (i) =>
      box(0, 0, h * (0.9 + i * 0.033), w * (1 - i * 0.3), d + 0.04, h * 0.034, "main", 0),
    ),
  ]),
  outdoor.wall("insect_hotel", [0.6, 0.22, 1.3], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.02), 0, 0, 0.04, d, h * 0.86, "wood", 0)),
    box(0, -d * 0.4, h * 0.2, w, 0.02, h * 0.66, "wood", 0),
    ...times(4, (i) => box(0, 0, h * (0.2 + i * 0.22), w, d, 0.02, "wood", 0)),
    ...times(3, (j) =>
      row(5, w - 0.1, (x, each, i) =>
        box(
          x,
          0,
          h * (0.22 + j * 0.22),
          each - 0.01,
          d * 0.8,
          h * 0.17,
          (["sand", "brick", "wood"] as const)[(i + j) % 3]!,
          0.02,
        ),
      ),
    ),
    ...times(3, (i) =>
      box(0, 0, h * (0.87 + i * 0.04), w * (1.1 - i * 0.36), d + 0.06, h * 0.042, "main", 0),
    ),
  ]),
  outdoor.free("bee_hive", [0.5, 0.5, 1], (w, d, h) => [
    ...legs(w * 0.9, d * 0.9, h * 0.2, 0.05),
    ...times(3, (i) =>
      box(0, 0, h * (0.2 + i * 0.23), w * 0.94, d * 0.94, h * 0.22, i % 2 ? "soft" : "main", 0),
    ),
    box(0, d * 0.47, h * 0.22, w * 0.5, 0.02, 0.03, "dark", 0),
    ...opens("lid", [box(0, 0, h * 0.9, w, d, h * 0.1, "metal", 0)]),
  ]),
  outdoor.free("chicken_coop", [2, 1, 1.35], (w, d, h) => [
    ...postsAt(w, d, h * 0.74, 0.05),
    box(-w * 0.29, 0, h * 0.28, w * 0.4, d * 0.96, h * 0.46, "main", 0),
    ...[-1, 1].flatMap((j) =>
      row(9, w * 0.58, (x) =>
        box(x + w * 0.2, j * (d / 2 - 0.02), 0, 0.01, 0.01, h * 0.72, "metal", 0),
      ),
    ),
    ...row(6, d, (y) => box(w / 2 - 0.02, y, 0, 0.01, 0.01, h * 0.72, "metal", 0)),
    ...opens("left", [box(-w * 0.29, d * 0.49, h * 0.34, w * 0.2, 0.02, h * 0.3, "wood", 0)]),
    ...times(4, (i) =>
      box(0, 0, h * (0.74 + i * 0.065), w + 0.06, (d + 0.1) * (1 - i * 0.24), h * 0.066, "dark", 0),
    ),
    ball(w * 0.24, d * 0.1, 0.04, 0.2, 0.26, 0.24, "white"),
    ball(w * 0.24, d * 0.22, 0.2, 0.1, 0.1, 0.12, "white"),
    ball(w * 0.24, d * 0.22, 0.3, 0.03, 0.07, 0.05, "fire"),
  ]),
  outdoor.free("rabbit_hutch", [1.4, 0.6, 1], (w, d, h) => [
    ...legs(w, d, h * 0.36, 0.05),
    box(0, -0.02, h * 0.34, w, d - 0.04, h * 0.54, "wood", 0),
    box(w * 0.18, d / 2 - 0.03, h * 0.4, w * 0.56, 0.02, h * 0.42, "dark", 0),
    ...row(12, w * 0.56, (x) =>
      box(x + w * 0.18, d / 2 - 0.015, h * 0.4, 0.008, 0.01, h * 0.42, "metal", 0),
    ),
    ...opens("left", [box(-w * 0.3, d / 2 - 0.02, h * 0.4, w * 0.34, 0.03, h * 0.42, "main", 0)]),
    box(0, 0, h * 0.88, w + 0.08, d + 0.1, h * 0.07, "dark", 0),
    ball(w * 0.2, d * 0.1, h * 0.4, 0.26, 0.16, 0.16, "white"),
  ]),

  // To look at
  outdoor.free("fountain", [1.7, 1.7, 1.5], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.24, "main"),
    round(0, 0, h * 0.24, w * 0.88, d * 0.88, 0.005, "water"),
    round(0, 0, h * 0.2, w * 0.14, d * 0.14, h * 0.4, "main"),
    round(0, 0, h * 0.54, w * 0.26, d * 0.26, h * 0.1, "main", 2.1),
    round(0, 0, h * 0.64, w * 0.48, d * 0.48, 0.005, "water"),
    round(0, 0, h * 0.64, w * 0.08, d * 0.08, h * 0.22, "main"),
    ball(0, 0, h * 0.82, w * 0.1, d * 0.1, h * 0.18, "water"),
    ...times(8, (i) =>
      ball(
        Math.cos(i * 0.785) * w * 0.27,
        Math.sin(i * 0.785) * d * 0.27,
        h * 0.26,
        0.04,
        0.04,
        h * 0.4,
        "water",
      ),
    ),
  ]),
  outdoor.free("garden_statue", [0.42, 0.42, 1.35], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.32, "main", 0),
    box(0, 0, h * 0.32, w * 0.86, d * 0.86, h * 0.04, "main", 0),
    round(0, 0, h * 0.36, w * 0.66, d * 0.6, h * 0.34, "soft", 0.6),
    ball(0, 0, h * 0.6, w * 0.62, d * 0.44, h * 0.26, "soft"),
    ball(0, 0, h * 0.84, w * 0.34, d * 0.36, h * 0.16, "soft"),
  ]),
  outdoor.free("stepping_stones", [2.4, 0.6, 0.05], (w, d, h) =>
    row(Math.max(2, Math.round(w / 0.6)), w, (x, each, i) =>
      round(x, (i % 2 ? 1 : -1) * d * 0.1, 0, each * 0.8, d * 0.76, h, i % 3 ? "main" : "soft"),
    ),
  ),
  outdoor.free("rocks", [1.3, 1, 0.55], (w, d, h) => [
    ball(-w * 0.16, -d * 0.08, 0, w * 0.66, d * 0.74, h, "main"),
    ball(w * 0.26, d * 0.06, 0, w * 0.46, d * 0.54, h * 0.66, "soft"),
    ball(-w * 0.2, d * 0.34, 0, w * 0.34, d * 0.3, h * 0.36, "soft"),
    ball(w * 0.12, d * 0.4, 0, w * 0.2, d * 0.18, h * 0.22, "main"),
  ]),
  outdoor.free("garden_bridge", [2.2, 1, 0.85], (w, d, h) => [
    ...row(Math.max(8, Math.round(w / 0.16)), w, (x, each) => {
      const t = (x / w) * 2;
      const z = h * 0.34 * (1 - t * t);
      return [
        box(x, 0, z, each - 0.012, d, 0.05, "wood", 0),
        ...[-1, 1].map((j) =>
          box(x, j * (d / 2 - 0.03), z + h * 0.56, each + 0.004, 0.05, 0.05, "wood", 0),
        ),
      ];
    }),
    ...row(4, w * 0.9, (x) => {
      const t = (x / w) * 2;
      return [-1, 1].map((j) =>
        box(x, j * (d / 2 - 0.03), h * 0.34 * (1 - t * t), 0.06, 0.06, h * 0.58, "wood", 0),
      );
    }),
  ]),
  outdoor.free("well", [1.2, 1.2, 2.1], (w, d, h) => [
    round(0, 0, 0, w * 0.92, d * 0.92, h * 0.34, "brick"),
    round(0, 0, h * 0.34, w, d, h * 0.04, "main"),
    round(0, 0, h * 0.38, w * 0.72, d * 0.72, 0.004, "water"),
    ...[-1, 1].map((i) => box(i * w * 0.42, 0, h * 0.38, 0.09, 0.09, h * 0.44, "wood", 0)),
    box(0, 0, h * 0.68, w * 0.84, 0.07, 0.07, "wood", 0),
    pot(0, 0, h * 0.44, 0.24, 0.24, 0.24, "metal"),
    ...times(4, (i) =>
      box(0, 0, h * (0.81 + i * 0.046), w * 1.04, d * (0.98 - i * 0.26), h * 0.048, "main", 0),
    ),
  ]),
  outdoor.free("garden_arch", [1.5, 0.55, 2.3], (w, d, h) => [
    ...four((i, j) =>
      box(i * (w / 2 - 0.03), j * (d / 2 - 0.03), 0, 0.05, 0.05, h * 0.78, "dark", 0),
    ),
    ...times(9, (i) => {
      const a = (Math.PI * (i + 0.5)) / 9;
      return [-1, 1].map((j) =>
        ball(
          Math.cos(a) * (w / 2 - 0.03),
          j * (d / 2 - 0.03),
          h * 0.76 + Math.sin(a) * h * 0.2,
          0.16,
          0.06,
          0.12,
          "dark",
        ),
      );
    }),
    ...times(26, (i) => {
      const t = (i + 0.5) / 26;
      const up = t < 0.3 ? t / 0.3 : t > 0.7 ? (1 - t) / 0.3 : 1;
      const a = Math.PI * (1 - (t - 0.3) / 0.4);
      const top = t >= 0.3 && t <= 0.7;
      return ball(
        top ? Math.cos(a) * (w / 2 - 0.08) : (t < 0.5 ? -1 : 1) * (w / 2 - 0.08),
        (noise(i) - 0.5) * d * 0.6,
        (top ? h * 0.74 + Math.sin(a) * h * 0.18 : up * h * 0.72) - 0.02,
        0.26,
        0.28,
        0.24,
        i % 3 === 1 ? "bloom" : "green",
      );
    }),
  ]),
  outdoor.free("flagpole", [1.6, 0.2, 6], (w, _d, h) => [
    round(-w / 2 + 0.06, 0, 0, 0.1, 0.1, h, "white", 0.6),
    ball(-w / 2 + 0.06, 0, h - 0.06, 0.12, 0.12, 0.12, "metal"),
    ...times(3, (i) =>
      box(
        0.06,
        0,
        h * 0.78 + i * h * 0.06,
        w - 0.12,
        0.02,
        h * 0.06,
        (["main", "soft", "main"] as const)[i]!,
        0,
      ),
    ),
  ]),

  // Plants
  outdoor.free("flower_pot", [0.55, 0.55, 1.05], (w, d, h) => [
    pot(0, 0, 0, w * 0.94, d * 0.94, h * 0.46),
    ball(0, 0, h * 0.4, w * 0.96, d * 0.96, h * 0.42, "green"),
    ...blossoms(12, w * 0.92, d * 0.92, h * 0.5, h * 0.44, 0.11).map((p) => ({
      ...p,
      tone: "fire" as const,
    })),
  ]),
  outdoor.free("olive_tree", [0.95, 0.95, 2], (w, d, h) => [
    pot(0, 0, 0, w * 0.56, d * 0.56, h * 0.22, "brick"),
    round(0, 0, h * 0.2, 0.08, 0.08, h * 0.36, "wood"),
    ...leaves(w, d, h * 0.46, h * 0.54),
  ]),
  outdoor.free("fruit_tree", [2.6, 2.6, 3.2], (w, d, h) => [
    trunk(0.2, h * 0.44),
    ...leaves(w, d, h * 0.32, h * 0.68),
    ...times(18, (i) => {
      const a = i * 2.4;
      const up = noise(i, 0.5698);
      const r = 0.35 * Math.sin(Math.PI * (0.22 + up * 0.56));
      return ball(
        Math.cos(a) * w * r,
        Math.sin(a) * d * r,
        h * (0.38 + up * 0.44),
        0.13,
        0.13,
        0.13,
        "fire",
      );
    }),
  ]),
  outdoor.free("blossom_tree", [2.8, 2.8, 3.6], (w, d, h) => [
    trunk(0.2, h * 0.46),
    ...leaves(w, d, h * 0.34, h * 0.66).map((p) => ({ ...p, tone: "bloom" as const })),
  ]),
  outdoor.free("birch", [2.2, 2.2, 5.8], (w, d, h) => [
    trunk(0.18, h * 0.7, "white"),
    ...times(5, (i) => box(0.02, 0.07, h * (0.08 + i * 0.07), 0.1, 0.05, 0.04, "dark", 0)),
    ...leaves(w, d, h * 0.32, h * 0.44),
    ...leaves(w * 0.76, d * 0.76, h * 0.58, h * 0.42),
  ]),
  outdoor.free("cypress", [0.85, 0.85, 3.8], (w, d, h) => [
    trunk(0.12, h * 0.1),
    round(0, 0, h * 0.06, w * 0.7, d * 0.7, h * 0.24, "green", 1.4),
    round(0, 0, h * 0.3, w * 0.98, d * 0.98, h * 0.4, "green", 0.66),
    round(0, 0, h * 0.7, w * 0.64, d * 0.64, h * 0.3, "green", 0.05),
  ]),
  outdoor.free("flower_bush", [1.1, 1, 0.95], (w, d, h) => [
    ball(0, 0, 0, w * 0.9, d * 0.9, h * 0.92, "green"),
    ball(-w * 0.2, d * 0.14, 0, w * 0.56, d * 0.6, h * 0.76, "green"),
    ...blossoms(22, w * 0.86, d * 0.86, h * 0.14, h * 0.82, 0.14),
  ]),
  outdoor.free("lavender", [1.2, 0.45, 0.55], (w, d, h) =>
    row(Math.max(2, Math.round(w / 0.4)), w, (x, each) => [
      ball(x, 0, 0, each * 0.96, d * 0.92, h * 0.6, "green"),
      ...times(9, (i) => {
        const a = i * 2.4;
        const r = Math.sqrt(i / 9) * 0.38;
        return ball(
          x + Math.cos(a) * each * r,
          Math.sin(a) * d * r,
          h * (0.5 + noise(i) * 0.12),
          0.06,
          0.06,
          h * 0.38,
          "bloom",
        );
      }),
    ]),
  ),
  outdoor.free("ornamental_grass", [0.9, 0.9, 1.3], (w, d, h) => [
    round(0, 0, 0, w * 0.3, d * 0.3, h * 0.5, "green", 2.4),
    ...times(16, (i) => {
      const a = i * 2.4;
      const r = 0.12 + noise(i) * 0.3;
      return [
        box(
          Math.cos(a) * w * r * 0.8,
          Math.sin(a) * d * r * 0.8,
          0,
          0.02,
          0.02,
          h * (0.6 + noise(i, 0.57) * 0.2),
          "green",
          0,
        ),
        ball(
          Math.cos(a) * w * r,
          Math.sin(a) * d * r,
          h * (0.6 + noise(i, 0.57) * 0.18),
          0.07,
          0.07,
          h * 0.24,
          "sand",
        ),
      ];
    }),
  ]),
  outdoor.free("sunflowers", [1, 0.45, 1.9], (w, d, h) =>
    row(Math.max(2, Math.round(w / 0.3)), w, (x, _each, i) => {
      const y = (i % 2 ? 1 : -1) * d * 0.14;
      const top = h * (0.82 + noise(i) * 0.1);
      return [
        round(x, y, 0, 0.035, 0.035, top, "green"),
        ball(x - 0.1, y, top * 0.4, 0.22, 0.12, 0.05, "green"),
        ball(x + 0.1, y, top * 0.6, 0.22, 0.12, 0.05, "green"),
        ball(x, y + 0.03, top - 0.04, 0.28, 0.08, 0.28, "fire"),
        ball(x, y + 0.07, top + 0.03, 0.14, 0.05, 0.14, "dark"),
      ];
    }),
  ),

  // Children
  outdoor.free("seesaw", [2.4, 0.5, 0.85], (w, d, h) => [
    round(0, 0, 0, d * 0.7, d * 0.7, h * 0.5, "main", 0.3),
    box(0, 0, h * 0.5, w, d * 0.44, 0.06, "wood", 0),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.42, 0, h * 0.57, 0.3, d * 0.7, 0.05, "main", 0.02),
      box(i * w * 0.31, 0, h * 0.57, 0.03, 0.03, h * 0.38, "metal", 0),
      box(i * w * 0.31, 0, h * 0.93, 0.03, d * 0.7, 0.03, "metal", 0),
    ]),
  ]),
  outdoor.free("climbing_tower", [2.8, 3.6, 2.9], (w, d, h) => {
    const [x, y] = [-w * 0.2, -d * 0.28];
    const s = Math.min(w * 0.5, d * 0.4);
    return [
      ...place(postsAt(s, s, h * 0.76, 0.09), x, y),
      box(x, y, h * 0.42, s, s, 0.05, "wood", 0),
      ...times(4, (i) =>
        box(x, y, h * (0.74 + i * 0.06), s * (1.16 - i * 0.28), s * 1.16, h * 0.062, "main", 0),
      ),
      box(x, y - s / 2, h * 0.46, s, 0.04, h * 0.14, "wood", 0),
      box(x - s / 2, y, h * 0.46, 0.04, s, h * 0.14, "wood", 0),
      // The slide goes down to the front.
      ...times(10, (i) =>
        box(
          x,
          y + s / 2 + (i + 0.5) * d * 0.052,
          h * 0.42 * (1 - (i + 0.6) / 10.5),
          0.46,
          d * 0.056,
          0.06,
          "main",
          0,
        ),
      ),
      // A swing beside it.
      box(w * 0.22, y, h * 0.68, w * 0.56, 0.09, 0.09, "wood", 0),
      ...[-1, 1].map((j) => box(w * 0.46, y + j * d * 0.14, 0, 0.08, 0.08, h * 0.68, "wood", 0)),
      box(w * 0.46, y, h * 0.62, 0.08, d * 0.3, 0.08, "wood", 0),
      box(w * 0.24, y, h * 0.16, 0.42, 0.18, 0.04, "soft", 0.02),
      ...[-1, 1].map((i) =>
        box(w * 0.24 + i * 0.19, y, h * 0.17, 0.012, 0.012, h * 0.52, "metal", 0),
      ),
    ];
  }),
  outdoor.free("playhouse", [1.7, 1.5, 1.9], (w, d, h) => [
    box(0, -d * 0.04, 0, w * 0.92, d * 0.84, h * 0.62, "main", 0),
    ...opens("left", [box(-w * 0.18, d * 0.385, 0.03, w * 0.32, 0.03, h * 0.5, "wood", 0)]),
    box(w * 0.22, d * 0.385, h * 0.26, w * 0.26, 0.02, h * 0.2, "glass", 0),
    box(w * 0.22, d * 0.42, h * 0.2, w * 0.32, 0.1, 0.06, "wood", 0),
    ...times(3, (i) =>
      ball(w * (0.13 + i * 0.09), d * 0.42, h * 0.23, 0.12, 0.1, 0.12, i % 2 ? "fire" : "green"),
    ),
    ...times(5, (i) =>
      box(0, 0, h * (0.62 + i * 0.076), w * (1.02 - i * 0.2), d, h * 0.078, "brick", 0),
    ),
  ]),
  outdoor.free("basketball_hoop", [1.2, 1.2, 3.4], (w, d, h) => [
    box(0, -d * 0.3, 0, w * 0.8, d * 0.4, 0.16, "dark", 0.04),
    round(0, -d * 0.3, 0.16, 0.1, 0.1, h * 0.84, "metal"),
    box(0, -d * 0.12, h * 0.86, 0.06, d * 0.3, 0.06, "metal", 0),
    box(0, d * 0.02, h * 0.7, w, 0.04, h * 0.27, "white", 0),
    box(0, d * 0.045, h * 0.76, w * 0.36, 0.02, h * 0.1, "main", 0),
    ...times(12, (i) =>
      ball(
        Math.cos(i * 0.524) * 0.22,
        d * 0.26 + Math.sin(i * 0.524) * 0.22,
        h * 0.745,
        0.12,
        0.12,
        0.03,
        "fire",
      ),
    ),
    round(0, d * 0.26, h * 0.63, 0.24, 0.24, h * 0.11, "glass", 1.6),
  ]),
  outdoor.free("football_goal", [3, 1, 2], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      round(i * (w / 2 - 0.05), d / 2 - 0.05, 0, 0.1, 0.1, h, "white"),
      box(i * (w / 2 - 0.05), 0, 0, 0.05, d, 0.05, "white", 0),
      box(i * (w / 2 - 0.05), -d / 2 + 0.03, 0, 0.04, 0.04, h * 0.6, "white", 0),
    ]),
    box(0, d / 2 - 0.05, h - 0.1, w, 0.1, 0.1, "white", 0),
    ...row(Math.round(w / 0.25), w - 0.1, (x) =>
      box(x, -d / 2 + 0.03, 0, 0.008, 0.008, h * 0.6, "metal", 0),
    ),
    ...times(5, (i) => box(0, -d / 2 + 0.03, i * h * 0.14, w - 0.1, 0.008, 0.008, "metal", 0)),
    ...times(4, (i) =>
      box(0, -d / 2 + 0.06 + i * d * 0.24, h * (0.62 + i * 0.1), w - 0.1, 0.01, 0.01, "metal", 0),
    ),
  ]),

  // Technology, and what else stands there
  outdoor.wall("outdoor_shower", [0.8, 0.8, 2.25], (w, d, h) => [
    ...slats(6, w, d, 0, 0.05),
    box(0, -d / 2 + 0.05, 0.05, 0.12, 0.08, h - 0.05, "wood", 0),
    box(0, -d * 0.24, h - 0.06, 0.03, d * 0.44, 0.03, "metal", 0),
    round(0, -d * 0.02, h - 0.1, 0.24, 0.24, 0.03, "metal"),
    round(0, -d / 2 + 0.11, h * 0.48, 0.07, 0.07, 0.05, "metal"),
  ]),
  outdoor.free("bollard_lamp", [0.18, 0.18, 0.65], (w, d, h) => [
    box(0, 0, 0, w * 0.8, d * 0.8, h * 0.74, "dark", 0.02),
    box(0, 0, h * 0.74, w * 0.72, d * 0.72, h * 0.18, "shade", 0.02),
    box(0, 0, h * 0.92, w, d, h * 0.08, "dark", 0.02),
  ]),
  outdoor.free("string_lights", [4, 0.14, 2.4], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.04), 0, 0, 0.07, 0.07, h, "wood", 0)),
    ...row(Math.max(6, Math.round(w / 0.3)), w - 0.1, (x, each) => {
      const t = (x / w) * 2;
      const z = h * (0.8 + t * t * 0.17);
      return [
        box(x, 0, z, each + 0.01, 0.012, 0.012, "dark", 0),
        ball(x, 0, z - 0.12, d * 0.7, d * 0.7, 0.12, "shade"),
      ];
    }),
  ]),
  outdoor.free("weather_station", [0.6, 0.6, 2.2], (w, d, h) => [
    round(0, 0, 0, 0.05, 0.05, h * 0.92, "metal"),
    ...times(4, (i) => round(0, 0, h * (0.62 + i * 0.03), w * 0.3, d * 0.3, h * 0.02, "white")),
    box(0, 0, h * 0.86, w * 0.9, 0.03, 0.03, "metal", 0),
    round(-w * 0.4, 0, h * 0.87, 0.16, 0.16, 0.12, "main"),
    ...times(3, (i) =>
      ball(
        w * 0.38 + Math.cos(i * 2.094) * 0.08,
        Math.sin(i * 2.094) * 0.08,
        h * 0.92,
        0.07,
        0.07,
        0.07,
        "dark",
      ),
    ),
    round(w * 0.38, 0, h * 0.87, 0.02, 0.02, h * 0.08, "metal"),
  ]),
  outdoor.free("parcel_box", [0.5, 0.42, 1.15], (w, d, h) => [
    box(0, 0, 0, w, d, h, "main", 0.02),
    ...opens("flap", [box(0, d / 2, h * 0.76, w * 0.84, 0.02, h * 0.16, "soft", 0)]),
    ...opens("left", [
      box(0, d / 2, h * 0.08, w * 0.88, 0.02, h * 0.62, "soft", 0),
      box(w * 0.34, d / 2 + 0.015, h * 0.4, 0.03, 0.02, 0.1, "metal", 0),
    ]),
  ]),
  outdoor.free("carport", [3.2, 5.4, 2.4], (w, d, h) => [
    ...four((i, j) => box(i * (w / 2 - 0.08), j * d * 0.38, 0, 0.14, 0.14, h - 0.18, "wood", 0)),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.08), 0, h - 0.24, 0.12, d, 0.12, "wood", 0)),
    ...times(6, (i) => box(0, -d / 2 + ((i + 0.5) * d) / 6, h - 0.12, w, 0.08, 0.06, "wood", 0)),
    box(0, 0, h - 0.05, w, d, 0.05, "glass", 0),
  ]),
  outdoor.free("garden_sauna", [2.2, 2.4, 2.2], (w, d, h) => [
    ...[-1, 1].map((j) => box(0, j * d * 0.34, 0, w * 0.7, 0.16, h * 0.16, "wood", 0)),
    ...times(9, (i) => {
      const t = (i + 0.5) / 9;
      const half = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
      return box(
        0,
        0,
        h * (0.1 + t * 0.86) - (h * 0.86) / 18,
        w * Math.max(0.36, half),
        d * 0.94,
        (h * 0.86) / 9 + 0.005,
        "wood",
        0,
      );
    }),
    ...opens("left", [box(0, d * 0.48, h * 0.16, w * 0.36, 0.03, h * 0.7, "glass", 0)], "shade"),
    round(-w * 0.2, -d * 0.24, h * 0.86, 0.12, 0.12, h * 0.14, "metal"),
  ]),
];
