/** Things that stand around in a garden: lights, decoration, tools, animals and games. */
import {
  ball,
  box,
  four,
  group,
  leaves,
  noise,
  opens,
  place,
  pot,
  rod,
  round,
  row,
  slide,
  times,
  type FurnitureType,
  type Part,
} from "./parts.ts";

const outdoor = group("outdoor");

const hen = (x: number, y: number, turn: number, white: boolean): Part[] =>
  place(
    [
      ...[-1, 1].map((i) => rod(i * 0.05, 0, 0, 0.12, 0.02, "yellow")),
      ball(0, -0.02, 0.09, 0.2, 0.32, 0.2, white ? "white" : "wood"),
      ball(0, -0.15, 0.16, 0.1, 0.16, 0.18, white ? "white" : "dark"),
      ball(0, 0.12, 0.2, 0.11, 0.12, 0.17, white ? "white" : "wood"),
      box(0, 0.12, 0.35, 0.025, 0.09, 0.05, "red", 0.01),
      ball(0, 0.19, 0.27, 0.035, 0.07, 0.035, "yellow"),
    ],
    x,
    y,
    turn,
  );

export const DECOR: readonly FurnitureType[] = [
  // Light
  outdoor.free("stone_lantern", [0.5, 0.5, 1.1], (w, d, h) => [
    round(0, 0, 0, w * 0.8, d * 0.8, h * 0.1, "main"),
    round(0, 0, h * 0.1, w * 0.3, d * 0.3, h * 0.36, "main"),
    round(0, 0, h * 0.46, w * 0.36, d * 0.36, h * 0.1, "main", 1.9),
    box(0, 0, h * 0.56, w * 0.34, d * 0.34, h * 0.18, "yellow", 0),
    ...four((i, j) =>
      box(i * w * 0.18, j * d * 0.18, h * 0.56, w * 0.1, d * 0.1, h * 0.18, "main", 0),
    ),
    round(0, 0, h * 0.74, w, d, h * 0.14, "main", 0.35),
    ball(0, 0, h * 0.86, w * 0.18, d * 0.18, h * 0.14, "main"),
  ]),
  outdoor.free("garden_torches", [1.2, 0.3, 1.5], (w, d, h) =>
    row(3, w, (x) => [
      rod(x, 0, 0, h * 0.76, 0.04, "wood"),
      round(x, 0, h * 0.72, d * 0.3, d * 0.3, h * 0.14, "dark", 1.4),
      ball(x, 0, h * 0.84, d * 0.28, d * 0.28, h * 0.16, "fire"),
    ]),
  ),
  outdoor.free("lantern_group", [0.7, 0.5, 0.6], (w, d, h) =>
    (
      [
        [-0.26, -0.1, 1],
        [0.14, -0.16, 0.74],
        [0.06, 0.24, 0.5],
      ] as const
    ).flatMap(([x, y, k]) => {
      const size = 0.26 * (0.6 + k * 0.4);
      const tall = h * k;
      return [
        box(x * w, y * d, 0, size, size, tall * 0.08, "main", 0.01),
        box(x * w, y * d, tall * 0.08, size * 0.84, size * 0.84, tall * 0.64, "glass", 0),
        round(x * w, y * d, tall * 0.08, size * 0.4, size * 0.4, tall * 0.34, "white"),
        ball(x * w, y * d, tall * 0.42, size * 0.16, size * 0.16, tall * 0.14, "fire"),
        box(x * w, y * d, tall * 0.72, size, size, tall * 0.06, "main", 0.01),
        round(x * w, y * d, tall * 0.78, size * 0.76, size * 0.76, tall * 0.22, "main", 0.3),
      ];
    }),
  ),
  outdoor.free("ball_lamps", [1.5, 1, 0.5], (w, d, h) => [
    ball(-w * 0.32, -d * 0.1, 0, h, h, h, "white"),
    ball(w * 0.12, d * 0.22, 0, h * 0.72, h * 0.72, h * 0.72, "white"),
    ball(w * 0.34, -d * 0.2, 0, h * 0.54, h * 0.54, h * 0.54, "white"),
  ]),
  outdoor.free("spot_light", [0.2, 0.25, 0.35], (w, d, h) => [
    rod(0, -d * 0.2, 0, h * 0.7, 0.03, "main"),
    { ...round(0, 0, h * 0.6, w * 0.8, d * 0.9, h * 0.4, "main"), shape: "box" as const, r: 0.03 },
    box(0, d * 0.44, h * 0.64, w * 0.62, 0.015, h * 0.32, "yellow", 0.03),
  ]),

  // Decoration
  outdoor.free("garden_gnome", [0.3, 0.3, 0.6], (w, d, h) => [
    ...[-1, 1].map((i) =>
      box(i * w * 0.18, d * 0.08, 0, w * 0.26, d * 0.5, h * 0.12, "dark", 0.03),
    ),
    round(0, 0, h * 0.1, w * 0.72, d * 0.66, h * 0.36, "main", 0.8),
    box(0, 0, h * 0.26, w * 0.72, d * 0.66, h * 0.05, "dark", 0.05),
    ...[-1, 1].map((i) =>
      ball(i * w * 0.38, d * 0.08, h * 0.2, w * 0.2, d * 0.24, h * 0.22, "main"),
    ),
    ball(0, 0, h * 0.42, w * 0.56, d * 0.54, h * 0.24, "sand"),
    ball(0, d * 0.2, h * 0.3, w * 0.5, d * 0.34, h * 0.24, "white"),
    ball(0, d * 0.28, h * 0.5, w * 0.14, d * 0.14, h * 0.07, "bloom"),
    round(0, 0, h * 0.58, w * 0.66, d * 0.62, h * 0.42, "red", 0.08),
  ]),
  outdoor.free("gazing_ball", [0.35, 0.35, 0.95], (w, d, h) => [
    round(0, 0, 0, w * 0.9, d * 0.9, h * 0.06, "sand"),
    round(0, 0, h * 0.06, w * 0.4, d * 0.4, h * 0.48, "sand", 0.8),
    round(0, 0, h * 0.54, w * 0.4, d * 0.4, h * 0.08, "sand", 1.7),
    ball(0, 0, h * 0.62, w, d, h * 0.38, "main"),
    ball(-w * 0.14, d * 0.2, h * 0.8, w * 0.24, d * 0.24, h * 0.1, "white"),
  ]),
  outdoor.free("garden_windmill", [1.3, 0.7, 1.8], (w, d, h) => [
    box(0, -d * 0.1, 0, d * 0.76, d * 0.76, h * 0.16, "wood", 0),
    ...times(4, (i) =>
      box(
        0,
        -d * 0.1,
        h * (0.16 + i * 0.13),
        d * (0.66 - i * 0.07),
        d * (0.66 - i * 0.07),
        h * 0.13,
        "white",
        0,
      ),
    ),
    round(0, -d * 0.1, h * 0.68, d * 0.6, d * 0.6, h * 0.14, "main", 0.2),
    box(0, d * 0.24, h * 0.62, 0.05, d * 0.36, 0.05, "wood", 0),
    // Four sails, the longest ones upright.
    box(0, d * 0.42, h * 0.24, 0.12, 0.03, h * 0.76, "main", 0),
    box(0, d * 0.42, h * 0.61, w, 0.03, 0.12, "main", 0),
    ball(0, d * 0.45, h * 0.6, 0.12, 0.06, 0.12, "wood"),
  ]),
  outdoor.free("sundial", [0.5, 0.5, 0.9], (w, d, h) => [
    round(0, 0, 0, w * 0.86, d * 0.86, h * 0.08, "sand"),
    round(0, 0, h * 0.08, w * 0.42, d * 0.42, h * 0.62, "sand", 0.8),
    round(0, 0, h * 0.7, w * 0.4, d * 0.4, h * 0.08, "sand", 2.4),
    round(0, 0, h * 0.78, w * 0.8, d * 0.8, h * 0.02, "metal"),
    ...times(12, (i) => {
      const a = (i * Math.PI) / 6;
      return ball(
        Math.cos(a) * w * 0.33,
        Math.sin(a) * d * 0.33,
        h * 0.79,
        0.03,
        0.03,
        0.02,
        "dark",
      );
    }),
    ...times(4, (i) =>
      box(0, -d * (0.2 - i * 0.07), h * 0.8, 0.02, d * 0.07, h * (0.2 - i * 0.05), "metal", 0),
    ),
  ]),
  outdoor.free("wind_chime", [0.7, 0.4, 2], (w, d, h) => [
    rod(-w * 0.4, 0, 0, h, 0.05, "wood"),
    round(-w * 0.3, 0, 0, d * 0.7, d * 0.7, 0.05, "main"),
    box(0, 0, h - 0.06, w * 0.84, 0.05, 0.05, "wood", 0),
    round(w * 0.24, 0, h * 0.86, d * 0.6, d * 0.6, 0.03, "wood"),
    ...times(6, (i) => {
      const a = (i * Math.PI) / 3;
      const long = h * (0.26 + i * 0.025);
      return rod(
        w * 0.24 + Math.cos(a) * d * 0.22,
        Math.sin(a) * d * 0.22,
        h * 0.84 - long,
        long,
        0.03,
      );
    }),
  ]),
  outdoor.free("garden_buddha", [0.7, 0.55, 0.85], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.1, "dark", 0.04),
    ball(0, d * 0.04, h * 0.06, w * 0.94, d * 0.86, h * 0.3, "main"),
    ball(0, -d * 0.06, h * 0.2, w * 0.6, d * 0.56, h * 0.48, "main"),
    ...[-1, 1].map((i) =>
      ball(i * w * 0.3, d * 0.02, h * 0.24, w * 0.18, d * 0.4, h * 0.34, "main"),
    ),
    ball(0, d * 0.2, h * 0.24, w * 0.34, d * 0.24, h * 0.1, "main"),
    ball(0, -d * 0.04, h * 0.62, w * 0.34, d * 0.42, h * 0.32, "main"),
    ball(0, -d * 0.06, h * 0.86, w * 0.16, d * 0.2, h * 0.14, "main"),
  ]),
  outdoor.free("scarecrow", [1.4, 0.4, 1.8], (w, d, h) => [
    rod(0, 0, 0, h * 0.6, 0.06, "wood"),
    box(0, 0, h * 0.62, w, 0.05, 0.05, "wood", 0),
    box(0, 0, h * 0.36, w * 0.36, d * 0.6, h * 0.36, "main", 0.05),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.31, 0, h * 0.58, w * 0.28, d * 0.4, h * 0.12, "main", 0.04),
      ball(i * w * 0.47, 0, h * 0.59, 0.12, 0.12, 0.12, "yellow"),
    ]),
    ball(0, 0, h * 0.71, d * 0.66, d * 0.66, h * 0.18, "sand"),
    round(0, 0, h * 0.85, d, d, h * 0.02, "wood"),
    round(0, 0, h * 0.87, d * 0.6, d * 0.6, h * 0.13, "wood", 0.6),
  ]),
  outdoor.free("planter_bench", [2.4, 0.6, 0.9], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - d / 2), 0, 0, d, d, h * 0.6, "wood", 0.02),
      box(i * (w / 2 - d / 2), 0, h * 0.6, d * 0.86, d * 0.86, 0.01, "dark", 0),
      ...place(leaves(d * 0.96, d * 0.96, 0, h * 0.42), i * (w / 2 - d / 2), 0, 0, h * 0.57),
    ]),
    ...times(4, (j) =>
      box(0, -d * 0.36 + j * d * 0.24, h * 0.46, w - d * 2, d * 0.2, 0.04, "wood", 0),
    ),
    box(0, 0, h * 0.38, w - d * 2, 0.08, h * 0.08, "wood", 0),
  ]),
  outdoor.free("curved_bench", [2.4, 1.1, 0.46], (w, d, h) => {
    const count = 14;
    return times(count, (i) => {
      const a = Math.PI * (0.12 + (0.76 * (i + 0.5)) / count);
      const at = place(
        [
          box(0, 0, h - 0.06, (w * 1.2) / count, d * 0.38, 0.06, "wood", 0),
          ...(i % 4 === 1 ? [box(0, 0, 0, 0.14, d * 0.28, h - 0.06, "main", 0.02)] : []),
        ],
        -Math.cos(a) * w * 0.44,
        d * 0.36 - Math.sin(a) * d * 0.64,
        ((a - Math.PI / 2) * 180) / Math.PI,
      );
      return at;
    });
  }),

  // Work in the garden
  outdoor.free("log_pile", [2, 0.5, 1.1], (w, d, h) => {
    const size = Math.min(0.28, h / 4);
    const high = Math.max(2, Math.floor(h / size));
    return times(high, (j) =>
      row(Math.max(2, Math.floor(w / size) - (j % 2)), w - (j % 2) * size, (x, each, i) => [
        box(x, 0, j * size, each * 0.94, d, size * 0.94, "wood", size * 0.3),
        ...[-1, 1].map((k) =>
          ball(
            x,
            k * (d / 2 - 0.005),
            (j + 0.14) * size,
            each * 0.66,
            0.03,
            size * 0.66,
            i % 3 ? "sand" : "soft",
          ),
        ),
      ]),
    );
  }),
  outdoor.free("chopping_block", [0.8, 0.6, 0.8], (w, d, h) => [
    round(-w * 0.1, 0, 0, d * 0.86, d * 0.86, h * 0.5, "wood", 0.94),
    round(-w * 0.1, 0, h * 0.5, d * 0.7, d * 0.7, 0.01, "sand"),
    box(-w * 0.1, 0, h * 0.5, 0.2, 0.04, h * 0.14, "metal", 0.01),
    box(w * 0.16, 0, h * 0.56, w * 0.44, 0.035, 0.035, "wood", 0),
    { ...box(w * 0.34, d * 0.24, 0, 0.12, 0.34, 0.1, "sand", 0.02), turn: 30 },
    { ...box(w * 0.32, -d * 0.24, 0, 0.12, 0.32, 0.1, "sand", 0.02), turn: -40 },
  ]),
  outdoor.free("potting_table", [1.2, 0.6, 1.35], (w, d, h) => [
    ...four((i, j) =>
      box(i * (w / 2 - 0.04), j * (d / 2 - 0.04), 0, 0.06, 0.06, j < 0 ? h : h * 0.62, "wood", 0),
    ),
    box(0, 0, h * 0.62, w, d, 0.04, "wood", 0),
    box(0, 0, h * 0.18, w * 0.96, d * 0.92, 0.03, "wood", 0),
    box(0, -d / 2 + 0.03, h * 0.65, w, 0.03, h * 0.35, "wood", 0),
    box(0, -d / 2 + 0.1, h * 0.9, w * 0.96, 0.16, 0.025, "wood", 0),
    ...row(3, w * 0.8, (x, _each, i) =>
      pot(x, -d / 2 + 0.1, h * 0.92, 0.11, 0.11, h * 0.08, i % 2 ? "brick" : "main"),
    ),
    pot(-w * 0.28, d * 0.1, h * 0.65, 0.2, 0.2, 0.17, "brick"),
    ball(-w * 0.28, d * 0.1, h * 0.65 + 0.12, 0.24, 0.24, 0.2, "green"),
    box(w * 0.2, d * 0.06, h * 0.65, w * 0.34, d * 0.44, 0.05, "dark", 0.02),
    pot(w * 0.22, 0, h * 0.2, 0.32, 0.32, h * 0.26, "main"),
  ]),
  outdoor.free("watering_can", [0.55, 0.24, 0.42], (w, d, h) => [
    round(-w * 0.12, 0, 0, d, d, h * 0.62, "main", 0.92),
    round(-w * 0.12, 0, h * 0.62, d * 0.8, d * 0.8, 0.005, "dark"),
    ...times(5, (i) =>
      box(w * (0.08 + i * 0.075), 0, h * (0.14 + i * 0.14), w * 0.1, 0.04, h * 0.18, "main", 0.01),
    ),
    round(w * 0.42, 0, h * 0.76, 0.06, 0.1, h * 0.08, "metal", 1.4),
    box(-w * 0.3, 0, h * 0.94, w * 0.34, 0.03, 0.025, "main", 0),
    ...[-0.46, -0.14].map((x) => box(x * w, 0, h * 0.5, 0.025, 0.03, h * 0.46, "main", 0)),
  ]),
  outdoor.wall("garden_tools", [1.1, 0.25, 1.6], (w, d, h) => [
    box(0, -d / 2 + 0.02, h * 0.74, w, 0.04, 0.09, "wood", 0),
    // A spade, a rake, a fork, a broom and a hoe.
    ...row(5, w * 0.94, (x, each, i) => [
      rod(x, 0, h * 0.2, h * (0.72 + noise(i) * 0.08), 0.035, "wood"),
      ...(i === 0
        ? [box(x, 0, 0, each * 0.7, 0.03, h * 0.22, "metal", 0.03)]
        : i === 1
          ? [
              box(x, 0, h * 0.14, each * 0.9, 0.03, 0.03, "main", 0),
              ...row(6, each * 0.86, (dx) =>
                box(x + dx, 0.03, h * 0.08, 0.012, 0.05, h * 0.07, "main", 0),
              ),
            ]
          : i === 2
            ? [
                box(x, 0, h * 0.18, each * 0.66, 0.025, 0.03, "metal", 0),
                ...row(4, each * 0.66, (dx) =>
                  box(x + dx, 0, 0, 0.015, 0.02, h * 0.19, "metal", 0),
                ),
              ]
            : i === 3
              ? [
                  box(x, 0, h * 0.14, each * 0.9, 0.07, 0.05, "wood", 0),
                  box(x, 0, h * 0.04, each * 0.9, 0.06, h * 0.1, "yellow", 0),
                ]
              : [box(x, 0.05, h * 0.12, each * 0.6, 0.12, 0.02, "metal", 0)]),
    ]),
  ]),
  outdoor.free("leaf_pile", [1.2, 1.1, 0.45], (w, d, h) => [
    ball(0, 0, 0, w * 0.9, d * 0.9, h * 0.8, "wood"),
    ...times(34, (i) => {
      const a = i * 2.4;
      const far = Math.sqrt((i + 0.5) / 34);
      return {
        ...ball(
          Math.cos(a) * far * w * 0.42,
          Math.sin(a) * far * d * 0.42,
          h * 0.4 * (1 + Math.sqrt(1 - (far * 0.93) ** 2)) - 0.02,
          0.17,
          0.11,
          0.05,
          (["fire", "yellow", "red", "brick"] as const)[i % 4]!,
        ),
        turn: noise(i) * 180,
      };
    }),
  ]),
  outdoor.free("garden_cart", [1.5, 0.75, 0.9], (w, d, h) => [
    ...four((i, j) => ({
      ...ball(i * w * 0.24 - w * 0.08, j * (d / 2 - 0.04), 0, h * 0.36, 0.08, h * 0.36, "dark"),
    })),
    box(-w * 0.08, 0, h * 0.28, w * 0.78, d * 0.84, 0.04, "main", 0.02),
    ...[-1, 1].map((j) =>
      box(-w * 0.08, j * d * 0.41, h * 0.3, w * 0.78, 0.025, h * 0.28, "main", 0),
    ),
    ...[-1, 1].map((i) =>
      box(i * w * 0.385 - w * 0.08, 0, h * 0.3, 0.025, d * 0.84, h * 0.28, "main", 0),
    ),
    ...times(4, (i) =>
      ball(
        -w * 0.32 + i * w * 0.16,
        (i % 2 ? 1 : -1) * d * 0.12,
        h * 0.36,
        0.3,
        0.3,
        h * 0.3,
        "green",
      ),
    ),
    ...times(5, (i) =>
      box(w * (0.34 + i * 0.03), 0, h * (0.3 + i * 0.13), 0.05, 0.035, h * 0.14, "metal", 0),
    ),
    box(w * 0.47, 0, h * 0.94, 0.035, d * 0.34, 0.035, "dark", 0.01),
  ]),

  // Animals
  outdoor.free("bird_feeder", [0.5, 0.5, 1.6], (w, d, h) => [
    ...[0, 120, 240].flatMap((turn) =>
      place([box(0, w * 0.22, 0, 0.04, w * 0.44, 0.05, "wood", 0)], 0, 0, turn),
    ),
    rod(0, 0, 0, h * 0.72, 0.05, "wood"),
    box(0, 0, h * 0.72, w * 0.8, d * 0.8, 0.03, "wood", 0),
    ...four((i, j) => box(i * w * 0.32, j * d * 0.32, h * 0.72, 0.03, 0.03, h * 0.15, "wood", 0)),
    ball(0, 0, h * 0.73, w * 0.4, d * 0.4, h * 0.05, "yellow"),
    ...times(4, (i) =>
      box(0, 0, h * (0.86 + i * 0.035), w, d * (1 - i * 0.25), h * 0.036, "main", 0),
    ),
    ball(w * 0.24, d * 0.3, h * 0.745, 0.12, 0.08, 0.08, "red"),
  ]),
  outdoor.free("dovecote", [0.9, 0.9, 2.6], (w, d, h) => [
    rod(0, 0, 0, h * 0.56, 0.13, "wood"),
    box(0, 0, h * 0.54, w * 0.9, d * 0.9, 0.04, "wood", 0),
    box(0, 0, h * 0.56, w * 0.62, d * 0.62, h * 0.24, "white", 0),
    ...[0, 90, 180, 270].flatMap((turn) =>
      place(
        [-1, 1].flatMap((i) =>
          [0.6, 0.71].map((z) =>
            box(i * w * 0.14, d * 0.31, h * z, 0.12, 0.015, h * 0.055, "dark", 0.05),
          ),
        ),
        0,
        0,
        turn,
      ),
    ),
    round(0, 0, h * 0.8, w, d, h * 0.18, "main", 0.05),
    ball(0, 0, h * 0.965, 0.08, 0.08, h * 0.035, "metal"),
    ball(w * 0.36, 0.1, h * 0.555, 0.12, 0.22, 0.13, "white"),
  ]),
  outdoor.free("hens", [1.3, 1, 0.42], (w, d) => [
    ...hen(-w * 0.28, -d * 0.12, 40, false),
    ...hen(w * 0.06, d * 0.22, -70, true),
    ...hen(w * 0.32, -d * 0.2, 150, false),
    ...[-1, 1].map((i) => ball(-w * 0.1 + i * 0.07, -d * 0.36, 0, 0.09, 0.1, 0.09, "yellow")),
  ]),
  outdoor.free("hedgehog_house", [0.7, 0.55, 0.42], (w, d, h) => [
    box(0, -d * 0.12, 0, w * 0.86, d * 0.6, h * 0.62, "wood", 0),
    box(0, d * 0.19, 0, w * 0.32, 0.02, h * 0.42, "dark", 0.04),
    ...times(4, (i) =>
      box(0, -d * 0.12, h * (0.62 + i * 0.095), w, d * (0.76 - i * 0.18), h * 0.096, "main", 0),
    ),
    ball(w * 0.3, d * 0.34, 0, 0.2, 0.15, 0.11, "dark"),
    ball(w * 0.17, d * 0.34, 0, 0.09, 0.08, 0.06, "sand"),
  ]),
  outdoor.free("butterfly_house", [0.35, 0.3, 1.5], (w, d, h) => [
    rod(0, 0, 0, h * 0.6, 0.05, "wood"),
    box(0, 0, h * 0.58, w * 0.7, d * 0.7, h * 0.34, "main", 0),
    ...row(3, w * 0.66, (x) => box(x, d * 0.36, h * 0.63, 0.018, 0.012, h * 0.22, "dark", 0)),
    ...times(3, (i) =>
      box(0, 0, h * (0.92 + i * 0.026), w * (1 - i * 0.3), d, h * 0.028, "wood", 0),
    ),
    ...[-1, 1].map((i) => ({
      ...ball(w * 0.28 + i * 0.035, d * 0.42, h * 0.78, 0.07, 0.02, 0.09, "bloom"),
      turn: 0,
    })),
  ]),

  // Games and rest
  outdoor.free("picnic_blanket", [1.8, 1.5, 0.4], (w, d, h) => [
    box(0, 0, 0, w, d, 0.015, "main", 0.02),
    ...row(4, w, (x, each, i) => (i % 2 ? box(x, 0, 0.015, each * 0.5, d, 0.004, "white", 0) : [])),
    ...times(3, (i) => box(0, -d * 0.33 + i * d * 0.33, 0.017, w, d * 0.1, 0.004, "white", 0)),
    box(-w * 0.26, -d * 0.16, 0.02, w * 0.26, d * 0.22, h * 0.5, "wood", 0.04),
    ...opens(
      "lid",
      [box(-w * 0.26, -d * 0.16, 0.02 + h * 0.5, w * 0.28, d * 0.24, 0.03, "wood", 0.04)],
      "white",
    ),
    ...times(4, (i) =>
      box(-w * 0.26, -d * 0.16, h * (0.6 + i * 0.09), 0.03, d * (0.2 - i * 0.03), 0.03, "wood", 0),
    ),
    ...[-1, 1].map((i) => round(w * (0.16 + i * 0.12), d * 0.16, 0.02, 0.24, 0.24, 0.015, "white")),
    ball(w * 0.04, d * 0.16, 0.03, 0.09, 0.09, 0.08, "red"),
    ball(w * 0.28, d * 0.13, 0.03, 0.08, 0.08, 0.08, "green"),
    round(w * 0.2, -d * 0.2, 0.02, 0.08, 0.08, h * 0.6, "green", 0.5),
    ...[-1, 1].map((i) =>
      round(w * 0.32 + i * 0.05, -d * 0.12 + i * 0.05, 0.02, 0.06, 0.06, 0.13, "glass", 1.2),
    ),
  ]),
  outdoor.free("outdoor_table_tennis", [2.74, 1.53, 0.92], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * w * 0.28, 0, 0, 0.16, d * 0.6, h * 0.78, "sand", 0.02)),
    box(0, 0, h * 0.78, w, d, h * 0.06, "main", 0.03),
    ...[-1, 1].map((j) => box(0, j * (d / 2 - 0.02), h * 0.84, w, 0.03, 0.003, "white", 0)),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.02), 0, h * 0.84, 0.03, d, 0.003, "white", 0)),
    box(0, 0, h * 0.84, w, 0.02, 0.003, "white", 0),
    box(0, 0, h * 0.84, 0.03, d * 1.04, h * 0.16, "metal", 0),
  ]),
  outdoor.free("garden_slide", [0.6, 2.4, 1.6], (w, d, h) => [
    ...four((i, j) => rod(i * w * 0.42, -d * 0.36 + j * 0.24, 0, j < 0 ? h : h * 0.72, 0.05)),
    ...times(4, (i) =>
      box(0, -d * 0.36 - 0.24, h * (0.15 + i * 0.16), w * 0.84, 0.07, 0.03, "metal", 0),
    ),
    box(0, -d * 0.36, h * 0.72, w * 0.86, 0.5, 0.04, "main", 0),
    ...[-1, 1].map((i) => box(i * w * 0.42, -d * 0.36, h - 0.04, 0.04, 0.52, 0.04, "metal", 0.02)),
    ...slide(w * 0.76, -d * 0.26, d * 0.75, h * 0.7, 0.16),
  ]),
  outdoor.free("spring_rider", [0.4, 0.9, 0.85], (w, d, h) => [
    round(0, 0, 0, w, w, 0.04, "dark"),
    ...times(5, (i) =>
      round(0, 0, 0.05 + i * h * 0.07, 0.17, 0.17, 0.03, i % 2 ? "metal" : "dark"),
    ),
    ball(0, 0, h * 0.4, w * 0.6, d * 0.8, h * 0.36, "main"),
    box(0, -d * 0.04, h * 0.7, w * 0.5, d * 0.26, 0.05, "dark", 0.05),
    ball(0, d * 0.34, h * 0.62, w * 0.46, d * 0.28, h * 0.34, "main"),
    ball(0, d * 0.44, h * 0.66, w * 0.3, d * 0.12, h * 0.16, "white"),
    box(0, d * 0.22, h * 0.84, w * 1.05, 0.035, 0.035, "metal", 0.01),
    ...[-1, 1].map((i) => ball(i * w * 0.12, d * 0.32, h * 0.92, w * 0.14, 0.05, h * 0.08, "dark")),
  ]),
  outdoor.free("nest_swing", [2.4, 1.5, 2.1], (w, d, h) => [
    ...[-1, 1].flatMap((i) =>
      [-1, 1].flatMap((j) =>
        times(6, (k) =>
          rod(
            i * (w / 2 - 0.06),
            j * d * (0.46 - k * 0.075),
            (k * h) / 6,
            h / 6 + 0.02,
            0.09,
            "wood",
          ),
        ),
      ),
    ),
    box(0, 0, h - 0.1, w, 0.1, 0.1, "wood", 0.02),
    round(0, 0, h * 0.2, w * 0.48, w * 0.48, 0.07, "main"),
    round(0, 0, h * 0.2 + 0.07, w * 0.41, w * 0.41, 0.01, "soft"),
    ...four((i, j) => rod(i * w * 0.15, j * w * 0.15, h * 0.23, h * 0.72, 0.02, "dark")),
  ]),
  outdoor.free("boules", [1, 0.7, 0.09], (w, d, h) => [
    ...times(6, (i) =>
      ball(
        (noise(i + 0.4) - 0.5) * w * 0.86,
        (noise(i + 0.4, 0.5698) - 0.5) * d * 0.8,
        0,
        h,
        h,
        h,
        i % 2 ? "metal" : "dark",
      ),
    ),
    ball(0, 0, 0, h * 0.5, h * 0.5, h * 0.5, "red"),
  ]),
  outdoor.free("garden_chess", [3, 3, 0.7], (w, d, h) => [
    box(0, 0, 0, w, d, 0.04, "sand", 0.02),
    ...times(8, (j) =>
      row(4, w * 0.94, (x, each) =>
        box(
          x + (j % 2 ? each / 4 : -each / 4),
          (j - 3.5) * ((d * 0.94) / 8),
          0.04,
          each / 2,
          (d * 0.94) / 8,
          0.004,
          "dark",
          0,
        ),
      ),
    ),
    ...times(12, (i) => {
      const white = i < 6;
      const each = (w * 0.94) / 8;
      const x = (Math.floor(noise(i + 0.3) * 8) - 3.5) * each;
      const y = ((white ? i % 3 : 7 - (i % 3)) - 3.5) * ((d * 0.94) / 8);
      const tone = white ? "white" : "wood";
      const tall = h * (0.66 + (i % 3) * 0.17);
      return [
        round(x, y, 0.045, each * 0.7, each * 0.7, tall * 0.14, tone),
        round(x, y, 0.045 + tall * 0.14, each * 0.44, each * 0.44, tall * 0.56, tone, 0.6),
        ball(x, y, tall * 0.68, each * 0.46, each * 0.46, tall * 0.3, tone),
      ];
    }),
  ]),
  outdoor.free("sun_shell", [1.6, 1.7, 1.5], (w, d, h) => [
    round(0, d * 0.04, 0, w * 0.94, d * 0.9, h * 0.2, "wood"),
    round(0, d * 0.04, h * 0.2, w * 0.88, d * 0.84, h * 0.12, "soft"),
    // The roof can be folded down. It is higher at the back.
    ...times(9, (i) => {
      const t = (i + 0.5) / 9;
      const half = Math.sqrt(1 - t * t * 0.86);
      return [
        box(
          0,
          -d * (0.5 - t * 0.14) + 0.03,
          h * (0.2 + t * 0.7),
          w * half * 0.92,
          0.06,
          h * 0.1,
          "main",
          0.02,
        ),
        ...[-1, 1].map((j) =>
          box(
            j * w * half * 0.45,
            -d * 0.24 + t * d * 0.03,
            h * (0.2 + t * 0.7),
            0.05,
            d * (0.42 - t * 0.12),
            h * 0.1,
            "main",
            0.02,
          ),
        ),
      ];
    }),
    box(0, -d * 0.2, h * 0.94, w * 0.42, d * 0.36, h * 0.06, "main", 0.06),
    ...[-1, 1].map((i) =>
      box(i * w * 0.22, -d * 0.16, h * 0.32, w * 0.34, 0.16, h * 0.2, "white", 0.06),
    ),
  ]),
];
