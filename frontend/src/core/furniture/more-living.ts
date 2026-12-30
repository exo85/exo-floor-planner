/** More for living, eating, sleeping and children. */
import {
  ball,
  bed,
  box,
  cabinet,
  chair,
  chairAt,
  drawers,
  four,
  group,
  legs,
  opens,
  place,
  pot,
  round,
  row,
  seat,
  times,
  type FurnitureType,
  type Part,
  type Tone,
} from "./parts.ts";

const living = group("living");
const dining = group("dining");
const sleeping = group("sleeping");
const kids = group("kids");

const noise = (i: number, k = 0.7549): number => (i * k) % 1;

const rod = (x: number, y: number, z: number, h: number, size = 0.03, tone: Tone = "metal"): Part =>
  round(x, y, z, size, size, h, tone);

/** Leaves that hang to all sides. */
const fronds = (count: number, w: number, d: number, z: number, h: number): Part[] =>
  times(count, (i) => {
    const angle = i * 137.5;
    const far = 0.16 + noise(i, 0.5698) * 0.26;
    const [x, y] = [
      Math.cos((angle * Math.PI) / 180) * w * far,
      Math.sin((angle * Math.PI) / 180) * d * far,
    ];
    return {
      ...ball(x, y, z + noise(i) * h * 0.7, w * 0.34, d * 0.2, h * 0.16, "green"),
      turn: angle,
    };
  });

/** Upright blades. */
const blades = (count: number, w: number, d: number, z: number, h: number): Part[] =>
  times(count, (i) => {
    const angle = i * 2.4;
    const far = Math.sqrt(i / count) * 0.36;
    return ball(
      Math.cos(angle) * w * far,
      Math.sin(angle) * d * far,
      z,
      w * 0.2,
      d * 0.14,
      h * (0.72 + noise(i) * 0.28),
      "green",
    );
  });

/** Folds in fabric or leather. */
const buttons = (w: number, y: number, z: number): Part[] =>
  row(Math.max(2, Math.round(w / 0.24)), w, (x) => ball(x, y, z, 0.035, 0.03, 0.035, "dark"));

const books = (w: number, d: number, z: number, h: number, seed = 0): Part[] =>
  row(Math.max(3, Math.round(w / 0.07)), w, (x, each, i) =>
    box(
      x,
      0,
      z,
      each - 0.004,
      d,
      h * (0.72 + noise(i + seed) * 0.28),
      (["main", "soft", "wood", "dark", "brick"] as const)[(i * 3 + seed) % 5]!,
      0,
    ),
  );

export const MORE_LIVING: readonly FurnitureType[] = [
  living.free("recliner", [0.95, 1.5, 1.05], (w, d, h) => [
    box(0, -d * 0.06, 0.06, w * 0.7, d * 0.5, h * 0.36, "main", 0.06),
    box(0, -d * 0.36, h * 0.2, w * 0.72, d * 0.24, h * 0.8, "main", 0.08),
    box(0, d * 0.33, h * 0.28, w * 0.64, d * 0.3, h * 0.12, "main", 0.06),
    box(0, -d * 0.04, h * 0.42, w * 0.62, d * 0.42, 0.07, "soft", 0.05),
    box(0, -d * 0.27, h * 0.62, w * 0.56, d * 0.1, h * 0.3, "soft", 0.05),
    ...[-1, 1].map((i) =>
      box(i * w * 0.42, -d * 0.08, 0.04, w * 0.16, d * 0.56, h * 0.56, "main", 0.07),
    ),
  ]),
  living.free("wing_chair", [0.78, 0.82, 1.1], (w, d, h) => [
    ...legs(w * 0.9, d * 0.86, h * 0.16, 0.05),
    box(0, 0.02, h * 0.16, w * 0.92, d * 0.86, h * 0.18, "main", 0.05),
    box(0, 0.06, h * 0.34, w * 0.66, d * 0.7, h * 0.11, "soft", 0.05),
    box(0, -d * 0.4, h * 0.2, w * 0.86, d * 0.18, h * 0.8, "main", 0.07),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.43, -d * 0.24, h * 0.5, w * 0.12, d * 0.34, h * 0.46, "main", 0.05),
      box(i * w * 0.42, 0.04, h * 0.2, w * 0.15, d * 0.76, h * 0.4, "main", 0.06),
    ]),
  ]),
  living.free("chesterfield", [2.2, 0.95, 0.76], (w, d, h) => [
    box(0, 0, h * 0.08, w, d, h * 0.42, "main", 0.06),
    ...four((i, j) => ball(i * w * 0.46, j * d * 0.4, 0, 0.07, 0.07, h * 0.1, "wood")),
    box(0, -d * 0.38, h * 0.1, w, d * 0.24, h * 0.78, "main", 0.05),
    box(0, -d * 0.38, h * 0.82, w, d * 0.3, h * 0.18, "main", 0.12),
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.11), 0, h * 0.1, 0.2, d, h * 0.76, "main", 0.05),
      box(i * (w / 2 - 0.12), 0, h * 0.82, 0.27, d, h * 0.18, "main", 0.12),
    ]),
    ...row(3, w - 0.46, (x, each) =>
      box(x, d * 0.08, h * 0.5, each - 0.015, d * 0.72, h * 0.14, "soft", 0.04),
    ),
    ...buttons(w - 0.6, -d * 0.24, h * 0.72),
    ...buttons(w - 0.8, -d * 0.24, h * 0.86),
  ]),
  living.free("sofa_bed", [1.9, 1.9, 0.8], (w, d, h) => [
    ...place(seat(w, d * 0.46, h), 0, -d * 0.27),
    box(0, d * 0.18, h * 0.12, w * 0.8, d * 0.6, h * 0.28, "main", 0.03),
    box(0, d * 0.16, h * 0.4, w * 0.78, d * 0.62, h * 0.06, "white", 0.04),
    box(0, d * 0.3, h * 0.45, w * 0.79, d * 0.34, h * 0.05, "soft", 0.04),
  ]),
  living.free("round_sofa", [2.4, 1.3, 0.75], (w, d, h) => [
    ...times(9, (i) => {
      const a = Math.PI * (1.06 + (i * 0.88) / 8);
      const [x, y] = [Math.cos(a), Math.sin(a)];
      const turn = (a * 180) / Math.PI + 90;
      return [
        {
          ...box(
            x * w * 0.36,
            y * d * 0.58 + d * 0.3,
            0.05,
            w * 0.2,
            d * 0.44,
            h * 0.5,
            "main",
            0.05,
          ),
          turn,
        },
        {
          ...box(
            x * w * 0.43,
            y * d * 0.66 + d * 0.3,
            0.05,
            w * 0.2,
            d * 0.16,
            h - 0.05,
            "main",
            0.05,
          ),
          turn,
        },
      ];
    }),
  ]),
  living.free("ottoman", [0.9, 0.6, 0.45], (w, d, h) => [
    ...legs(w * 0.94, d * 0.92, h * 0.24, 0.04),
    box(0, 0, h * 0.24, w, d, h * 0.54, "main", 0.05),
    ...opens("lid", [box(0, 0, h * 0.78, w, d, h * 0.22, "soft", 0.06)]),
  ]),
  living.free("daybed_sofa", [2, 0.95, 0.8], (w, d, h) => [
    ...legs(w, d, h * 0.3, 0.05),
    box(0, 0, h * 0.26, w, d, h * 0.08, "wood", 0.02),
    box(0, 0, h * 0.34, w - 0.04, d - 0.04, h * 0.2, "main", 0.06),
    ...row(3, w * 0.94, (x, each) =>
      box(x, -d * 0.36, h * 0.54, each - 0.04, d * 0.2, h * 0.44, "soft", 0.07),
    ),
    ball(-w * 0.4, d * 0.06, h * 0.52, 0.2, d * 0.62, h * 0.22, "soft"),
  ]),
  living.free("nesting_tables", [0.95, 0.6, 0.5], (w, d, h) => [
    ...place(
      [
        round(0, 0, h - 0.03, d, d, 0.03, "wood"),
        ...times(3, (i) =>
          rod(Math.cos(i * 2.09) * d * 0.4, Math.sin(i * 2.09) * d * 0.4, 0, h - 0.03),
        ),
      ],
      -w / 2 + d / 2,
      0,
    ),
    ...place(
      [
        round(0, 0, h * 0.74, d * 0.78, d * 0.78, 0.03, "main"),
        ...times(3, (i) =>
          rod(Math.cos(i * 2.09) * d * 0.3, Math.sin(i * 2.09) * d * 0.3, 0, h * 0.74),
        ),
      ],
      w / 2 - d * 0.39,
      d * 0.08,
    ),
  ]),
  living.wall("console_table", [1.2, 0.35, 0.8], (w, d, h) => [
    ...legs(w, d, h - 0.04, 0.04),
    box(0, 0, h - 0.04, w, d, 0.04, "wood", 0.01),
    ...drawers(1, w - 0.1, d - 0.04, h * 0.18, "wood").map((p) => ({
      ...p,
      z: p.z + h * 0.77,
      y: p.y,
    })),
    pot(-w * 0.32, 0, h, 0.14, 0.14, 0.2),
    ball(-w * 0.32, 0, h + 0.16, 0.24, 0.24, 0.26, "green"),
  ]),
  living.wall("tv_board", [2, 0.42, 0.45], (w, d, h) => [
    box(0, 0, h * 0.12, w, d, h * 0.88, "wood", 0.01),
    box(0, 0, 0, w * 0.94, d * 0.8, h * 0.12, "dark", 0),
    ...row(3, w, (x, each, i) =>
      i === 1
        ? [
            box(x, d / 2 - 0.01, h * 0.24, each - 0.04, 0.025, h * 0.62, "dark", 0),
            box(x, d / 2 + 0.005, h * 0.3, each * 0.5, 0.02, h * 0.18, "metal", 0),
          ]
        : opens("drawer", [
            box(x, d / 2 - 0.005, h * 0.18, each - 0.02, 0.03, h * 0.74, "main", 0),
          ]),
    ),
  ]),
  living.wall("media_wall", [3, 0.45, 2.1], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.2, "main", 0),
    ...row(4, w, (x, each) =>
      opens("drawer", [box(x, d / 2, 0.03, each - 0.02, 0.02, h * 0.16, "soft", 0)]),
    ),
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.25), -d * 0.12, h * 0.2, 0.5, d * 0.76, h * 0.8, "main", 0),
      ...opens(i < 0 ? "left" : "right", [
        box(i * (w / 2 - 0.25), d * 0.265, h * 0.24, 0.48, 0.02, h * 0.74, "soft", 0),
      ]),
    ]),
    box(0, -d * 0.12, h * 0.84, w - 1, d * 0.6, h * 0.16, "main", 0),
    box(0, -d / 2 + 0.02, h * 0.2, w - 1, 0.03, h * 0.64, "wood", 0),
    box(0, -d / 2 + 0.07, h * 0.28, Math.min(w - 1.1, 1.6), 0.05, h * 0.42, "screen", 0),
  ]),
  living.free("cube_shelf", [1.48, 0.39, 1.48], (w, d, h) => {
    const [cols, rows] = [Math.max(1, Math.round(w / 0.37)), Math.max(1, Math.round(h / 0.37))];
    const [x, z] = [w / cols, (h - 0.03) / rows];
    return [
      ...times(cols + 1, (i) =>
        box(-w / 2 + Math.min(w - 0.015, Math.max(0.015, i * x)), 0, 0, 0.03, d, h, "white", 0),
      ),
      ...times(rows + 1, (j) => box(0, 0, j * z, w, d, 0.03, "white", 0)),
      ...times(rows, (j) =>
        times(cols, (i) => {
          const at = -w / 2 + (i + 0.5) * x;
          const kind = (i * 2 + j * 3) % 4;
          if (kind === 0)
            return [box(at, 0.01, j * z + 0.03, x - 0.05, d - 0.03, z - 0.07, "main", 0.01)];
          if (kind === 2)
            return books(x * 0.7, d * 0.62, j * z + 0.03, z * 0.68, i + j).map((p) => ({
              ...p,
              x: p.x + at,
            }));
          if (kind === 3)
            return [
              pot(at, 0, j * z + 0.03, x * 0.36, x * 0.36, z * 0.3, "soft"),
              ball(at, 0, j * z + z * 0.3, x * 0.6, d * 0.6, z * 0.48, "green"),
            ];
          return [];
        }).flat(),
      ),
    ];
  }),
  living.wall("ladder_shelf", [0.7, 0.42, 1.9], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.02), -d * 0.44, 0, 0.035, 0.04, h, "wood", 0),
      ...times(8, (k) =>
        box(
          i * (w / 2 - 0.02),
          d * (0.44 - k * 0.11),
          (k * h) / 8,
          0.035,
          0.05,
          h / 8 + 0.01,
          "wood",
          0,
        ),
      ),
    ]),
    ...times(4, (i) => {
      const deep = d * (0.94 - i * 0.2);
      const z = h * (0.12 + i * 0.23);
      return [
        box(0, -d / 2 + deep / 2, z, w, deep, 0.025, "wood", 0),
        ...(i % 2
          ? [
              pot(w * 0.2, -d / 2 + deep / 2, z + 0.025, 0.13, 0.13, 0.12),
              ball(w * 0.2, -d / 2 + deep / 2, z + 0.11, 0.22, 0.2, 0.2, "green"),
            ]
          : books(w * 0.5, deep * 0.6, z + 0.025, 0.24, i).map((p) => ({
              ...p,
              x: p.x - w * 0.16,
              y: -d / 2 + deep * 0.4,
            }))),
      ];
    }),
  ]),
  living.wall("corner_shelf", [0.6, 0.6, 1.8], (w, d, h) =>
    times(5, (i) => {
      const z = (i * (h - 0.03)) / 4;
      return [
        box(-w * 0.2, -d * 0.2, z, w * 0.6, d * 0.6, 0.03, "wood", 0),
        box(-w * 0.32, d * 0.1, z, w * 0.36, d * 0.6, 0.03, "wood", 0.06),
        box(d * 0.1, -d * 0.32, z, w * 0.6, d * 0.36, 0.03, "wood", 0.06),
        ...(i < 4
          ? [
              box(
                -w * 0.24 + i * 0.03,
                -d * 0.24,
                z + 0.03,
                0.16,
                0.16,
                h * 0.13,
                i % 2 ? "main" : "soft",
                0.02,
              ),
              box(-w / 2 + 0.02, -d / 2 + 0.02, z, 0.04, 0.04, h / 4, "wood", 0),
            ]
          : []),
      ];
    }),
  ),
  living.wall("bar_cabinet", [0.9, 0.45, 1.5], (w, d, h) => [
    ...legs(w, d, h * 0.12, 0.05),
    box(0, 0, h * 0.1, w, d, h * 0.9, "wood", 0.02),
    ...row(2, w, (x, each, i) =>
      opens(i ? "right" : "left", [
        box(x, d / 2, h * 0.14, each - 0.015, 0.02, h * 0.46, "main", 0),
      ]),
    ),
    box(0, d / 2 - 0.02, h * 0.64, w * 0.94, 0.05, h * 0.32, "dark", 0),
    ...row(6, w * 0.84, (x, _each, i) => [
      round(x, d / 2, h * 0.65, 0.06, 0.05, h * 0.14, i % 2 ? "green" : "fire"),
      round(x, d / 2, h * 0.79, 0.025, 0.025, h * 0.06, i % 2 ? "green" : "fire"),
    ]),
  ]),
  living.free("record_player", [0.9, 0.42, 0.95], (w, d, h) => [
    ...legs(w, d, h * 0.3, 0.035, "metal"),
    box(0, 0, h * 0.3, w, d, h * 0.44, "wood", 0.02),
    ...books(w * 0.88, 0.02, h * 0.36, h * 0.3).map((p) => ({ ...p, y: d / 2 })),
    box(0, 0, h * 0.74, w * 0.56, d * 0.9, h * 0.1, "main", 0.02),
    round(-w * 0.04, 0, h * 0.84, d * 0.74, d * 0.74, 0.012, "dark"),
    round(-w * 0.04, 0, h * 0.853, d * 0.24, d * 0.24, 0.003, "fire"),
    box(w * 0.2, -d * 0.04, h * 0.87, 0.02, d * 0.56, 0.015, "metal", 0),
  ]),

  // Plants and vases
  living.free("floor_vase", [0.34, 0.34, 1.25], (w, d, h) => [
    round(0, 0, 0, w * 0.6, d * 0.6, h * 0.24, "main", 1.66),
    round(0, 0, h * 0.24, w, d, h * 0.2, "main", 0.5),
    round(0, 0, h * 0.44, w * 0.5, d * 0.5, h * 0.06, "main", 1.2),
    ...times(9, (i) => {
      const a = i * 2.4;
      const r = 0.14 + noise(i) * 0.24;
      return [
        rod(Math.cos(a) * w * r * 0.5, Math.sin(a) * d * r * 0.5, h * 0.48, h * 0.3, 0.012, "sand"),
        ball(
          Math.cos(a) * w * r,
          Math.sin(a) * d * r,
          h * (0.7 + noise(i, 0.57) * 0.1),
          0.07,
          0.07,
          h * 0.2,
          "sand",
        ),
      ];
    }),
  ]),
  living.free("monstera", [0.9, 0.9, 1.2], (w, d, h) => [
    pot(0, 0, 0, w * 0.42, d * 0.42, h * 0.3),
    round(0, 0, h * 0.28, 0.05, 0.05, h * 0.4, "wood"),
    ...fronds(12, w * 0.92, d * 0.92, h * 0.42, h * 0.58),
  ]),
  living.free("snake_plant", [0.4, 0.4, 0.95], (w, d, h) => [
    pot(0, 0, 0, w * 0.86, d * 0.86, h * 0.32),
    ...blades(11, w * 0.86, d * 0.86, h * 0.28, h * 0.72),
  ]),
  living.free("bamboo_plant", [0.7, 0.5, 1.8], (w, d, h) => [
    box(0, 0, 0, w, d * 0.7, h * 0.2, "main", 0.03),
    ...times(9, (i) => {
      const [x, y] = [(noise(i) - 0.5) * w * 0.8, (noise(i, 0.57) - 0.5) * d * 0.4];
      const top = h * (0.74 + noise(i, 0.31) * 0.2);
      return [
        rod(x, y, h * 0.18, top - h * 0.18, 0.03, "sand"),
        ball(x, y, top - h * 0.3, 0.24, 0.2, h * 0.32, "green"),
      ];
    }),
  ]),
  living.free("bonsai", [0.5, 0.34, 0.45], (w, d, h) => [
    box(0, 0, 0, w * 0.76, d * 0.8, h * 0.2, "main", 0.04),
    round(-0.02, 0, h * 0.2, 0.06, 0.06, h * 0.36, "wood", 0.7),
    ball(w * 0.1, 0, h * 0.44, w * 0.7, d * 0.8, h * 0.3, "green"),
    ball(-w * 0.2, 0.02, h * 0.36, w * 0.5, d * 0.7, h * 0.24, "green"),
    ball(0, -0.01, h * 0.66, w * 0.5, d * 0.7, h * 0.34, "green"),
  ]),
  living.free("plant_stand", [0.8, 0.3, 0.95], (w, d, h) => [
    ...times(3, (i) => {
      const x = (i - 1) * w * 0.32;
      const z = h * [0.34, 0.6, 0.16][i]!;
      return [
        ...times(3, (k) =>
          rod(x + Math.cos(k * 2.09) * d * 0.3, Math.sin(k * 2.09) * d * 0.3, 0, z, 0.02, "wood"),
        ),
        round(x, 0, z, d * 0.76, d * 0.76, 0.02, "wood"),
        pot(x, 0, z + 0.02, d * 0.64, d * 0.64, h * 0.16, i === 1 ? "soft" : "main"),
        ball(x, 0, z + h * 0.13, d * 0.94, d * 0.94, h * 0.26, "green"),
      ];
    }),
  ]),
  living.free(
    "hanging_plant",
    [0.45, 0.45, 0.85],
    (w, d, h) => [
      ...times(3, (i) =>
        rod(
          Math.cos(i * 2.09) * w * 0.12,
          Math.sin(i * 2.09) * d * 0.12,
          h * 0.5,
          h * 0.5,
          0.008,
          "sand",
        ),
      ),
      pot(0, 0, h * 0.4, w * 0.6, d * 0.6, h * 0.22),
      ball(0, 0, h * 0.52, w * 0.86, d * 0.86, h * 0.22, "green"),
      ...times(8, (i) =>
        ball(
          Math.cos(i * 0.785) * w * 0.38,
          Math.sin(i * 0.785) * d * 0.38,
          h * noise(i) * 0.24,
          w * 0.16,
          d * 0.16,
          h * 0.42,
          "green",
        ),
      ),
    ],
    1.6,
  ),

  // Light
  living.free(
    "table_lamp",
    [0.36, 0.36, 0.58],
    (w, d, h) => [
      round(0, 0, 0, w * 0.44, d * 0.44, h * 0.06, "main"),
      ball(0, 0, h * 0.04, w * 0.5, d * 0.5, h * 0.4, "main"),
      rod(0, 0, h * 0.4, h * 0.2, 0.025),
      round(0, 0, h * 0.54, w, d, h * 0.46, "shade", 0.66),
    ],
    0.75,
  ),
  living.free(
    "pendant_lamp",
    [0.45, 0.45, 0.9],
    (w, d, h) => [
      round(0, 0, h - 0.03, 0.12, 0.12, 0.03, "main"),
      rod(0, 0, h * 0.4, h * 0.58, 0.012, "dark"),
      round(0, 0, h * 0.06, w, d, h * 0.34, "main", 0.3),
      ball(0, 0, 0, w * 0.4, d * 0.4, h * 0.2, "shade"),
    ],
    1.6,
  ),
  living.free(
    "pendant_row",
    [1.2, 0.24, 0.9],
    (w, d, h) => [
      box(0, 0, h - 0.04, w, 0.07, 0.04, "dark", 0.01),
      ...row(3, w * 0.94, (x) => [
        rod(x, 0, h * 0.32, h * 0.66, 0.012, "dark"),
        round(x, 0, h * 0.04, d, d, h * 0.28, "main", 0.4),
        ball(x, 0, 0, d * 0.5, d * 0.5, h * 0.12, "shade"),
      ]),
    ],
    1.55,
  ),
  living.free(
    "chandelier",
    [0.8, 0.8, 0.8],
    (w, d, h) => [
      rod(0, 0, h * 0.4, h * 0.6, 0.02, "main"),
      ball(0, 0, h * 0.22, 0.12, 0.12, h * 0.24, "main"),
      ...times(8, (i) => {
        const turn = i * 45;
        const a = (turn * Math.PI) / 180;
        return [
          {
            ...box(
              Math.cos(a) * w * 0.22,
              Math.sin(a) * d * 0.22,
              h * 0.26,
              w * 0.42,
              0.02,
              0.02,
              "main",
              0,
            ),
            turn,
          },
          rod(Math.cos(a) * w * 0.43, Math.sin(a) * d * 0.43, h * 0.26, h * 0.16, 0.03, "white"),
          ball(Math.cos(a) * w * 0.43, Math.sin(a) * d * 0.43, h * 0.41, 0.06, 0.06, 0.1, "shade"),
          ball(
            Math.cos(a) * w * 0.3,
            Math.sin(a) * d * 0.3,
            h * 0.12,
            0.04,
            0.04,
            h * 0.13,
            "glass",
          ),
        ];
      }),
    ],
    1.7,
  ),
  living.free(
    "ceiling_lamp",
    [0.5, 0.5, 0.14],
    (w, d, h) => [
      round(0, 0, h * 0.5, w, d, h * 0.5, "main"),
      round(0, 0, 0, w * 0.86, d * 0.86, h * 0.5, "shade", 1.12),
    ],
    2.36,
  ),
  living.free(
    "ceiling_fan",
    [1.3, 1.3, 0.42],
    (w, d, h) => [
      rod(0, 0, h * 0.5, h * 0.5, 0.03),
      round(0, 0, h * 0.28, 0.24, 0.24, h * 0.3, "main"),
      ball(0, 0, 0, 0.26, 0.26, h * 0.42, "shade"),
      ...times(5, (i) => {
        const a = (i * 72 * Math.PI) / 180;
        return {
          ...box(
            Math.cos(a) * w * 0.3,
            Math.sin(a) * d * 0.3,
            h * 0.44,
            w * 0.4,
            0.15,
            0.02,
            "wood",
            0.03,
          ),
          turn: i * 72,
        };
      }),
    ],
    2.05,
  ),
  living.free(
    "track_lights",
    [1.4, 0.2, 0.26],
    (w, _d, h) => [
      box(0, 0, h * 0.82, w, 0.04, h * 0.18, "dark", 0),
      ...row(4, w, (x) => [
        rod(x, 0, h * 0.6, h * 0.24, 0.02, "dark"),
        round(x, 0.02, 0.01, 0.09, 0.09, h * 0.6, "main", 0.8),
        round(x, 0.02, 0, 0.08, 0.08, 0.012, "shade"),
      ]),
    ],
    2.2,
  ),
  living.wall(
    "wall_lamp",
    [0.2, 0.22, 0.3],
    (w, d, h) => [
      box(0, -d / 2 + 0.015, h * 0.2, 0.1, 0.03, h * 0.6, "main", 0.01),
      box(0, -d * 0.1, h * 0.46, 0.02, d * 0.6, 0.02, "metal", 0),
      round(0, d * 0.12, h * 0.1, w * 0.8, w * 0.8, h * 0.8, "shade", 0.8),
    ],
    1.6,
  ),
  living.free(
    "candles",
    [0.4, 0.2, 0.32],
    (w, d, h) => [
      box(0, 0, 0, w, d, 0.02, "wood", 0.03),
      ...times(3, (i) => {
        const [x, high] = [(i - 1) * w * 0.3, h * [0.5, 0.8, 0.34][i]!];
        return [
          round(x, 0, 0.02, 0.08, 0.08, high - 0.06, "white"),
          ball(x, 0, high - 0.04, 0.03, 0.03, 0.07, "fire"),
        ];
      }),
    ],
    0.45,
  ),

  // Clocks and sound
  living.wall("grandfather_clock", [0.5, 0.3, 2], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.14, "wood", 0),
    box(0, 0, h * 0.14, w * 0.74, d * 0.84, h * 0.56, "wood", 0),
    ...opens("left", [box(0, d * 0.42, h * 0.18, w * 0.5, 0.02, h * 0.48, "glass", 0)]),
    box(0, d * 0.4, h * 0.3, 0.015, 0.01, h * 0.34, "metal", 0),
    ball(0, d * 0.4, h * 0.24, 0.14, 0.03, 0.14, "fire"),
    box(0, 0, h * 0.7, w * 0.94, d * 0.96, h * 0.24, "wood", 0),
    ball(0, d * 0.47, h * 0.72, w * 0.74, 0.03, h * 0.2, "white"),
    box(0, d * 0.5, h * 0.82, 0.014, 0.01, h * 0.07, "dark", 0),
    box(0.04, d * 0.5, h * 0.815, 0.09, 0.01, 0.014, "dark", 0),
    box(0, 0, h * 0.94, w * 0.7, d * 0.9, h * 0.06, "wood", 0),
  ]),
  living.wall(
    "wall_clock",
    [0.38, 0.05, 0.38],
    (w, d, h) => [
      ball(0, 0, 0, w, d, h, "main"),
      ball(0, d * 0.2, h * 0.07, w * 0.86, d * 0.8, h * 0.86, "white"),
      box(0, d * 0.62, h * 0.5, 0.014, 0.01, h * 0.32, "dark", 0),
      box(w * 0.12, d * 0.62, h * 0.49, w * 0.24, 0.01, 0.014, "dark", 0),
    ],
    1.65,
  ),
  living.wall(
    "soundbar",
    [1, 0.1, 0.08],
    (w, d, h) => [
      box(0, 0, 0, w, d, h, "dark", 0.03),
      box(0, d * 0.4, h * 0.2, w * 0.9, d * 0.24, h * 0.6, "screen", 0),
    ],
    0.78,
  ),
  living.free("subwoofer", [0.36, 0.4, 0.4], (w, d, h) => [
    box(0, 0, 0.02, w, d, h - 0.02, "dark", 0.02),
    ball(0, d * 0.46, h * 0.16, w * 0.76, 0.06, h * 0.7, "metal"),
    ball(0, d * 0.49, h * 0.3, w * 0.36, 0.05, h * 0.42, "screen"),
  ]),
  living.free(
    "projector",
    [0.36, 0.32, 0.4],
    (w, d, h) => [
      rod(0, 0, h * 0.4, h * 0.6, 0.03, "white"),
      box(0, 0, h * 0.06, w, d, h * 0.34, "white", 0.03),
      ball(w * 0.2, d * 0.46, h * 0.12, 0.1, 0.08, 0.1, "screen"),
    ],
    2.05,
  ),
  living.free("log_basket", [0.5, 0.42, 0.5], (w, d, h) => [
    round(0, 0, 0, w * 0.86, d * 0.86, h * 0.62, "sand", 1.14),
    ...times(7, (i) => ({
      ...box(
        (noise(i) - 0.5) * w * 0.4,
        (noise(i, 0.57) - 0.5) * d * 0.3,
        h * (0.5 + i * 0.05),
        w * 0.6,
        0.1,
        0.1,
        "wood",
        0.04,
      ),
      turn: i * 26 - 60,
    })),
  ]),
  living.free("floor_cushion", [0.65, 0.65, 0.18], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.86, "main", 0.12),
    ball(0, 0, h * 0.5, w * 0.8, d * 0.8, h * 0.5, "soft"),
  ]),
];

const tableOn = (w: number, d: number, h: number): Part[] => [
  ...[-1, 1].map((i) => box(i * w * 0.3, 0, 0, 0.08, d * 0.7, 0.05, "wood", 0.02)),
  ...[-1, 1].map((i) => box(i * w * 0.3, 0, 0.05, 0.08, 0.14, h - 0.09, "wood", 0)),
  round(0, 0, h - 0.04, w, d, 0.04, "wood"),
];

export const MORE_DINING: readonly FurnitureType[] = [
  dining.free("oval_table", [2, 1.05, 0.75], tableOn),
  dining.free("oval_set_6", [2.4, 2, 0.85], (w, d, h) => [
    ...tableOn(w * 0.76, d * 0.52, h * 0.88),
    ...row(2, w * 0.56, (x) => [...chairAt(x, -d / 2 + 0.23, 0), ...chairAt(x, d / 2 - 0.23, 180)]),
    ...chairAt(-w / 2 + 0.23, 0, -90),
    ...chairAt(w / 2 - 0.23, 0, 90),
  ]),
  dining.free("square_table", [0.9, 0.9, 0.75], (w, d, h) => [
    box(0, 0, 0, w * 0.56, d * 0.56, 0.03, "metal", 0.02),
    rod(0, 0, 0.03, h - 0.07, 0.09),
    box(0, 0, h - 0.04, w, d, 0.04, "wood", 0.02),
  ]),
  dining.free("extendable_table", [2.6, 1, 0.75], (w, d, h) => [
    ...legs(w * 0.7, d, h - 0.05, 0.08),
    ...[-1, 0, 1].map((i) =>
      box(i * w * 0.335, 0, h - 0.045, w * 0.33, d, 0.045, i ? "soft" : "wood", 0.01),
    ),
    box(0, 0, h - 0.13, w * 0.66, d * 0.8, 0.08, "wood", 0),
  ]),
  dining.free("dining_bench", [1.6, 0.4, 0.86], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * w * 0.4, 0, 0, 0.05, d * 0.9, h * 0.5, "metal", 0)),
    box(0, 0.02, h * 0.5, w, d - 0.04, 0.08, "main", 0.04),
    box(0, -d / 2 + 0.04, h * 0.6, w, 0.07, h * 0.4, "main", 0.03),
  ]),
  dining.free("high_table_set", [1.4, 1.3, 1.08], (w, d, h) => [
    ...legs(w, d * 0.46, h - 0.05, 0.06, "metal"),
    box(0, 0, h - 0.05, w, d * 0.5, 0.05, "wood", 0.02),
    ...row(2, w, (x) =>
      [-1, 1].flatMap((j) =>
        place(
          [
            ...legs(0.32, 0.32, h * 0.66, 0.025, "metal"),
            box(0, 0, h * 0.66, 0.36, 0.34, 0.05, "main", 0.05),
          ],
          x,
          j * d * 0.36,
        ),
      ),
    ),
  ]),
  dining.free("bar_counter", [2.2, 0.65, 1.1], (w, d, h) => [
    box(0, -d * 0.06, 0, w, d * 0.7, h - 0.05, "main", 0),
    ...row(Math.round(w / 0.2), w, (x, each) =>
      box(x, d * 0.3, 0.06, each - 0.03, 0.02, h * 0.82, "wood", 0),
    ),
    box(0, 0, h - 0.05, w + 0.04, d, 0.05, "wood", 0.02),
    box(0, d * 0.4, h * 0.16, w, 0.04, 0.04, "metal", 0),
  ]),
  dining.free("serving_cart", [0.8, 0.45, 0.85], (w, d, h) => [
    ...four((i, j) => rod((i * (w - 0.06)) / 2, (j * (d - 0.06)) / 2, 0.07, h - 0.07, 0.025)),
    ...four((i, j) =>
      ball((i * (w - 0.06)) / 2, (j * (d - 0.06)) / 2, 0, 0.05, 0.05, 0.08, "dark"),
    ),
    ...[0.24, 0.8].map((z) => box(0, 0, h * z, w, d, 0.025, "wood", 0.02)),
    ...times(4, (i) => [
      round((i - 1.5) * w * 0.2, 0, h * 0.83, 0.07, 0.07, h * 0.2, i % 2 ? "green" : "glass"),
      round((i - 1.5) * w * 0.2, 0.02, h * 0.27, 0.1, 0.1, h * 0.12, i % 2 ? "main" : "white"),
    ]),
  ]),
  dining.wall("china_cabinet", [1.1, 0.42, 2], (w, d, h) => [
    ...cabinet(w, d, h * 0.4, 0.55, "wood"),
    box(0, -d * 0.12, h * 0.4, w * 0.96, d * 0.72, h * 0.56, "wood", 0),
    box(0, d * 0.24, h * 0.44, w * 0.9, 0.02, h * 0.48, "dark", 0),
    ...times(3, (j) => [
      box(0, d * 0.25, h * (0.44 + j * 0.16), w * 0.88, 0.03, 0.015, "wood", 0),
      ...row(4, w * 0.8, (x) =>
        ball(x, d * 0.25, h * (0.45 + j * 0.16), 0.13, 0.04, 0.13, "white"),
      ),
    ]),
    ...row(2, w * 0.92, (x, each, i) =>
      opens(i ? "right" : "left", [
        box(x, d * 0.28, h * 0.43, each - 0.02, 0.02, h * 0.5, "glass", 0),
      ]),
    ),
    box(0, -d * 0.1, h * 0.96, w, d * 0.8, h * 0.04, "wood", 0.01),
  ]),
  dining.free("cafe_chair", [0.45, 0.48, 0.85], (w, d, h) =>
    chair(w, d, h).map((p) => (p.tone === "main" ? { ...p, r: 0.18 } : p)),
  ),
];

const frame = (w: number, d: number, h: number, size: number, tone: Tone): Part[] => [
  ...four((i, j) => box((i * (w - size)) / 2, (j * (d - size)) / 2, 0, size, size, h, tone, 0)),
  ...[-1, 1].flatMap((i) => [
    box(0, (i * (d - size)) / 2, h - size, w, size, size, tone, 0),
    box((i * (w - size)) / 2, 0, h - size, size, d, size, tone, 0),
  ]),
];

export const MORE_SLEEPING: readonly FurnitureType[] = [
  sleeping.wall("box_spring_bed", [1.8, 2.15, 1.2], (w, d, h) => [
    box(0, 0.05, 0.04, w, d - 0.1, h * 0.26, "main", 0.03),
    box(0, 0.05, h * 0.3, w - 0.02, d - 0.12, h * 0.17, "white", 0.06),
    box(0, -d / 2 + 0.06, 0.02, w + 0.06, 0.12, h - 0.02, "main", 0.04),
    ...row(4, w, (x, each) =>
      box(x, -d / 2 + 0.125, h * 0.5, each - 0.02, 0.03, h * 0.46, "soft", 0.02),
    ),
    ...row(2, w - 0.12, (x, each) =>
      box(x, -d / 2 + 0.38, h * 0.46, each - 0.08, 0.4, h * 0.11, "white", 0.09),
    ),
    box(0, d * 0.18, h * 0.46, w + 0.02, d * 0.6, 0.05, "soft", 0.05),
  ]),
  sleeping.wall("canopy_bed", [1.8, 2.15, 2.1], (w, d, h) => [
    ...bed(w - 0.1, d - 0.1, h * 0.46),
    ...frame(w, d, h, 0.07, "wood"),
    ...four((i, j) =>
      box(i * (w / 2 - 0.06), j * (d / 2 - 0.12), h * 0.2, 0.05, 0.2, h * 0.76, "soft", 0.02),
    ),
  ]),
  sleeping.free("round_bed", [2.2, 2.2, 0.85], (w, d, h) => [
    round(0, 0, 0.04, w, d, h * 0.34, "main"),
    round(0, 0, h * 0.4, w * 0.92, d * 0.92, h * 0.2, "white"),
    ...times(7, (i) => {
      const a = Math.PI * (1.2 + i * 0.1);
      return {
        ...box(
          Math.cos(a) * w * 0.47,
          Math.sin(a) * d * 0.47,
          h * 0.3,
          w * 0.17,
          0.12,
          h * 0.7,
          "main",
          0.04,
        ),
        turn: (a * 180) / Math.PI + 90,
      };
    }),
    ...[-1, 1].map((i) =>
      box(i * w * 0.17, -d * 0.28, h * 0.58, w * 0.28, d * 0.17, h * 0.14, "white", 0.08),
    ),
    round(0, d * 0.1, h * 0.6, w * 0.78, d * 0.64, h * 0.05, "soft"),
  ]),
  sleeping.wall("storage_bed", [1.6, 2.1, 0.95], (w, d, h) => [
    ...bed(w, d, h),
    box(0, 0.04, 0, w, d - 0.08, h * 0.34, "wood", 0),
    ...row(2, w, (x, each) =>
      opens("drawer", [
        box(x, d / 2, 0.03, each - 0.04, 0.03, h * 0.27, "main", 0),
        box(x, d / 2 + 0.02, h * 0.16, 0.16, 0.02, 0.02, "metal", 0),
      ]),
    ),
  ]),
  sleeping.free("air_bed", [1.4, 1.95, 0.45], (w, d, h) => [
    ...row(7, w, (x, each) => box(x, 0, 0, each + 0.01, d, h * 0.9, "main", 0.05)),
    box(0, -d * 0.36, h * 0.86, w * 0.84, d * 0.18, h * 0.22, "white", 0.08),
  ]),
  sleeping.wall("mirror_wardrobe", [2, 0.62, 2.2], (w, d, h) => [
    box(0, -0.02, 0, w, d - 0.04, h, "main", 0),
    ...row(3, w, (x, each, i) =>
      opens(i === 2 ? "slide_left" : "slide_right", [
        box(
          x,
          d / 2 - 0.02 + (i % 2) * 0.01,
          0.05,
          each - 0.01,
          0.03,
          h - 0.1,
          i === 1 ? "glass" : "soft",
          0,
        ),
      ]),
    ),
    ...row(3, w, (x, each) =>
      box(x + each / 2 - 0.01, d / 2, 0.05, 0.02, 0.02, h - 0.1, "metal", 0),
    ),
  ]),
  sleeping.wall("corner_wardrobe", [1.15, 1.15, 2.1], (w, d, h) => [
    box(0, -d * 0.24, 0, w, d * 0.52, h, "main", 0),
    box(-w * 0.24, 0, 0, w * 0.52, d, h, "main", 0),
    { ...box(w * 0.13, d * 0.13, 0, w * 0.56, w * 0.3, h, "main", 0), turn: -45 },
    { ...box(w * 0.24, d * 0.24, 0.04, w * 0.5, 0.03, h - 0.08, "soft", 0), turn: -45 },
  ]),
  sleeping.wall("tall_dresser", [0.6, 0.45, 1.25], (w, d, h) => drawers(6, w, d, h)),
  sleeping.free("blanket_chest", [1.2, 0.45, 0.5], (w, d, h) => [
    box(0, 0, 0.04, w, d, h * 0.76, "wood", 0),
    ...[-1, 1].map((i) => box(i * w * 0.36, d / 2, 0.04, 0.05, 0.015, h * 0.76, "metal", 0)),
    ...opens("lid", [box(0, 0, h * 0.84, w + 0.03, d + 0.03, h * 0.16, "wood", 0.02)]),
  ]),
  sleeping.free("valet_stand", [0.46, 0.35, 1.1], (w, d, h) => [
    box(0, 0, 0, w * 0.9, d, 0.03, "wood", 0.02),
    ...[-1, 1].map((i) => rod(i * w * 0.24, 0, 0.03, h * 0.86, 0.03, "wood")),
    box(0, 0, h * 0.86, w, 0.05, h * 0.14, "wood", 0.02),
    box(0, 0.03, h * 0.38, w * 0.92, 0.04, h * 0.5, "main", 0.03),
    box(0, 0, h * 0.4, w * 0.8, 0.03, 0.03, "wood", 0),
  ]),
  sleeping.wall("shoe_rack", [0.9, 0.32, 0.9], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.015), 0, 0, 0.03, d, h, "metal", 0)),
    ...times(4, (j) => [
      box(0, 0, (j * h * 0.94) / 3.4 + 0.05, w, d, 0.02, "wood", 0),
      ...(j < 3
        ? row(4, w * 0.92, (x, each, i) =>
            [-1, 1].map((k) =>
              ball(
                x + k * each * 0.2,
                0.02,
                (j * h * 0.94) / 3.4 + 0.07,
                each * 0.34,
                d * 0.82,
                0.1,
                (["main", "dark", "soft", "brick"] as const)[(i + j) % 4]!,
              ),
            ),
          )
        : []),
    ]),
  ]),
  sleeping.wall("walk_in_rack", [2.2, 0.55, 2.2], (w, d, h) => [
    ...times(4, (i) => box(-w / 2 + 0.015 + (i * (w - 0.03)) / 3, 0, 0, 0.03, d, h, "wood", 0)),
    ...[0, 0.86, 0.985].map((z) => box(0, 0, h * z, w, d, 0.03, "wood", 0)),
    ...[-1, 1].flatMap((k) =>
      row(9, w * 0.3, (x, each, i) =>
        box(
          k * w * 0.333 + x,
          0,
          h * (0.36 + noise(i) * 0.08),
          each * 0.7,
          d * 0.8,
          h * 0.42,
          (["main", "soft", "dark", "white"] as const)[(i + (k > 0 ? 1 : 0)) % 4]!,
          0.02,
        ),
      ),
    ),
    ...times(5, (j) => [
      box(0, 0, h * (0.14 + j * 0.15), w / 3, d, 0.02, "wood", 0),
      ...row(2, w * 0.28, (x, each, i) =>
        box(
          x,
          0,
          h * (0.15 + j * 0.15),
          each * 0.8,
          d * 0.7,
          h * 0.09,
          (i + j) % 2 ? "main" : "soft",
          0.03,
        ),
      ),
    ]),
  ]),
  sleeping.wall("dressing_mirror", [0.6, 0.4, 1.75], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.02), 0, 0, 0.04, d * 0.9, 0.04, "wood", 0)),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.02), 0, 0.04, 0.04, 0.05, h * 0.56, "wood", 0)),
    ball(0, 0, h * 0.08, w * 0.9, 0.06, h * 0.92, "wood"),
    ball(0, 0.02, h * 0.12, w * 0.78, 0.04, h * 0.84, "glass"),
  ]),
];

const star = (x: number, y: number, z: number, size: number, tone: Tone): Part =>
  ball(x, y, z, size, size, size, tone);

export const MORE_KIDS: readonly FurnitureType[] = [
  kids.wall("house_bed", [1, 2.05, 1.75], (w, d, h) => [
    box(0, 0, 0.06, w, d, h * 0.1, "wood", 0.01),
    box(0, 0, h * 0.12, w - 0.08, d - 0.08, h * 0.09, "white", 0.04),
    box(0, d * 0.14, h * 0.2, w - 0.06, d * 0.66, 0.05, "main", 0.05),
    box(0, -d * 0.38, h * 0.2, w * 0.66, d * 0.15, 0.09, "white", 0.06),
    ...four((i, j) =>
      box((i * (w - 0.06)) / 2, (j * (d - 0.06)) / 2, 0, 0.06, 0.06, h * 0.68, "wood", 0),
    ),
    ...[-1, 1].flatMap((j) =>
      times(5, (i) =>
        [-1, 1].map((k) =>
          box(
            k * w * (0.42 - i * 0.095),
            (j * (d - 0.06)) / 2,
            h * (0.66 + i * 0.066),
            w * 0.12,
            0.06,
            0.07,
            "wood",
            0,
          ),
        ),
      ).flat(),
    ),
    ...[-1, 1].map((k) => box((k * (w - 0.06)) / 2, 0, h * 0.64, 0.06, d, 0.06, "wood", 0)),
    box(0, 0, h - 0.07, 0.06, d, 0.07, "wood", 0),
  ]),
  kids.wall("loft_bed", [2.05, 1, 1.9], (w, d, h) => [
    ...four((i, j) =>
      box((i * (w - 0.08)) / 2, (j * (d - 0.08)) / 2, 0, 0.08, 0.08, h * 0.98, "wood", 0),
    ),
    box(0, 0, h * 0.72, w, d, 0.1, "wood", 0),
    box(0, 0, h * 0.77, w - 0.12, d - 0.12, 0.13, "white", 0.03),
    box(w * 0.12, 0, h * 0.83, w * 0.6, d - 0.1, 0.05, "main", 0.04),
    ...[-1, 1].map((j) =>
      box(
        j > 0 ? -w * 0.1 : 0,
        (j * (d - 0.04)) / 2,
        h * 0.9,
        w * (j > 0 ? 0.76 : 1),
        0.03,
        0.1,
        "wood",
        0,
      ),
    ),
    ...times(5, (i) =>
      box(w * 0.38, d / 2 - 0.03, h * (0.1 + i * 0.13), w * 0.2, 0.05, 0.04, "wood", 0),
    ),
    box(-w * 0.12, -d * 0.24, h * 0.36, w * 0.66, d * 0.46, 0.04, "soft", 0),
    box(-w * 0.12, -d * 0.4, h * 0.38, w * 0.3, 0.03, h * 0.17, "screen", 0),
  ]),
  kids.free("car_bed", [1.05, 2.2, 0.75], (w, d, h) => [
    box(0, 0, h * 0.18, w, d, h * 0.34, "main", 0.12),
    box(0, d * 0.03, h * 0.5, w * 0.8, d * 0.84, h * 0.12, "white", 0.05),
    box(0, d * 0.12, h * 0.6, w * 0.8, d * 0.6, 0.05, "soft", 0.05),
    box(0, -d * 0.47, h * 0.3, w * 0.94, 0.1, h * 0.7, "main", 0.04),
    ...four((i, j) => ball(i * (w / 2 - 0.03), j * d * 0.32, 0, 0.12, h * 0.56, h * 0.56, "dark")),
    ...four((i, j) =>
      ball(i * (w / 2 - 0.01), j * d * 0.32, h * 0.14, 0.12, h * 0.28, h * 0.28, "metal"),
    ),
    ...[-1, 1].map((i) => ball(i * w * 0.32, d * 0.49, h * 0.26, 0.18, 0.06, 0.13, "shade")),
  ]),
  kids.free("kids_desk", [1, 0.55, 0.62], (w, d, h) => [
    ...legs(w, d, h - 0.04, 0.05),
    box(0, 0, h - 0.04, w, d, 0.04, "main", 0.04),
    ...opens("drawer", [box(0, d / 2 - 0.02, h * 0.74, w * 0.5, 0.03, h * 0.16, "soft", 0)]),
    box(-w * 0.14, 0, h, 0.3, 0.22, 0.004, "white", 0),
    ...times(4, (i) =>
      round(
        w * 0.34 + (i % 2) * 0.03,
        -d * 0.24 + (i > 1 ? 0.03 : 0),
        h,
        0.018,
        0.018,
        0.14 + i * 0.01,
        (["fire", "green", "main", "brick"] as const)[i]!,
      ),
    ),
    round(w * 0.355, -d * 0.215, h, 0.09, 0.09, 0.08, "soft"),
  ]),
  kids.free("kids_chair", [0.34, 0.34, 0.58], (w, d, h) => chair(w, d, h)),
  kids.wall("play_kitchen", [0.9, 0.35, 1.05], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.52, "white", 0.01),
    box(0, 0, h * 0.52, w, d, 0.03, "wood", 0),
    box(0, -d * 0.42, h * 0.54, w, 0.05, h * 0.46, "white", 0),
    ...opens("flap", [box(-w * 0.24, d / 2, h * 0.12, w * 0.42, 0.02, h * 0.32, "main", 0)]),
    ...opens("right", [box(w * 0.24, d / 2, h * 0.05, w * 0.42, 0.02, h * 0.42, "soft", 0)]),
    ...[-1, 1].map((i) => round(-w * 0.24 + i * 0.1, 0.02, h * 0.55, 0.13, 0.13, 0.01, "dark")),
    box(w * 0.24, 0.02, h * 0.551, 0.24, 0.2, 0.008, "water", 0.04),
    round(-w * 0.34, 0.02, h * 0.56, 0.12, 0.12, 0.08, "fire"),
    box(0, -d * 0.3, h * 0.84, w, d * 0.36, 0.02, "wood", 0),
  ]),
  kids.free("rocking_horse", [0.34, 0.95, 0.75], (w, d, h) => [
    ...[-1, 1].flatMap((i) =>
      times(9, (k) => {
        const t = (k - 4) / 4;
        return box(i * w * 0.4, t * d * 0.44, t * t * h * 0.13, 0.04, d * 0.12, 0.05, "wood", 0);
      }),
    ),
    ...four((i, j) => box(i * w * 0.34, j * d * 0.18, h * 0.06, 0.05, 0.05, h * 0.42, "main", 0)),
    ball(0, 0, h * 0.4, w * 0.76, d * 0.56, h * 0.28, "main"),
    box(0, d * 0.24, h * 0.52, w * 0.3, d * 0.14, h * 0.4, "main", 0.05),
    ball(0, d * 0.34, h * 0.76, w * 0.36, d * 0.28, h * 0.2, "main"),
    box(0, d * 0.17, h * 0.62, 0.05, 0.07, h * 0.36, "dark", 0.02),
    ball(0, -d * 0.32, h * 0.36, 0.08, 0.12, h * 0.28, "dark"),
    box(0, -d * 0.02, h * 0.64, w * 0.7, d * 0.24, 0.05, "fire", 0.03),
    box(0, d * 0.24, h * 0.76, w * 1.0, 0.03, 0.03, "wood", 0),
  ]),
  kids.free("blackboard", [0.7, 0.55, 1.15], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.02), d * 0.18, 0, 0.04, 0.05, h, "wood", 0)),
    ...[-1, 1].flatMap((i) =>
      times(7, (k) =>
        box(
          i * (w / 2 - 0.02),
          d * (0.1 - k * 0.09),
          h * 0.8 * (1 - (k + 1) / 7),
          0.035,
          0.055,
          h * 0.13,
          "wood",
          0,
        ),
      ),
    ),
    box(0, d * 0.17, h * 0.36, w - 0.08, 0.03, h * 0.6, "dark", 0),
    box(-w * 0.14, d * 0.2, h * 0.6, 0.2, 0.005, 0.015, "white", 0),
    star(w * 0.14, d * 0.19, h * 0.7, 0.09, "fire"),
    box(0, d * 0.24, h * 0.33, w - 0.04, 0.08, 0.02, "wood", 0),
  ]),
  kids.free("doll_house", [0.8, 0.34, 0.95], (w, d, h) => [
    box(0, -d * 0.45, 0, w * 0.94, 0.03, h * 0.7, "main", 0),
    ...[-1, 0, 1].map((i) => box(i * w * 0.46, 0, 0, 0.025, d, h * 0.7, "white", 0)),
    ...times(3, (i) => box(0, 0, i * h * 0.33, w * 0.94, d, 0.025, "wood", 0)),
    ...times(5, (i) =>
      box(0, 0, h * (0.68 + i * 0.064), w * (1 - i * 0.2), d + 0.04, h * 0.066, "brick", 0),
    ),
    box(-w * 0.24, 0, 0.025, 0.2, 0.14, 0.1, "soft", 0.02),
    box(w * 0.24, 0, 0.025, 0.12, 0.12, 0.14, "wood", 0.02),
    box(-w * 0.24, 0, h * 0.36, 0.12, 0.2, 0.08, "fire", 0.02),
    box(w * 0.24, 0, h * 0.36, 0.18, 0.12, 0.18, "green", 0.02),
  ]),
  kids.free("ball_pit", [1.1, 1.1, 0.35], (w, d, h) => [
    round(0, 0, 0, w, d, h, "main"),
    round(0, 0, h * 0.72, w * 0.84, d * 0.84, h * 0.285, "soft"),
    ...times(34, (i) => {
      const a = i * 2.4;
      const r = Math.sqrt(i / 34) * 0.37;
      return star(
        Math.cos(a) * w * r,
        Math.sin(a) * d * r,
        h * 0.86,
        0.1,
        (["fire", "water", "green", "white", "brick"] as const)[i % 5]!,
      );
    }),
  ]),
  kids.free("train_table", [1.2, 0.85, 0.5], (w, d, h) => [
    ...legs(w, d, h * 0.7, 0.07),
    box(0, 0, h * 0.7, w, d, 0.06, "wood", 0.02),
    box(0, 0, h * 0.7 + 0.06, w - 0.08, d - 0.08, 0.006, "green", 0.02),
    ...times(24, (i) => {
      const a = (i * Math.PI) / 12;
      return {
        ...box(
          Math.cos(a) * w * 0.35,
          Math.sin(a) * d * 0.33,
          h * 0.7 + 0.066,
          0.12,
          0.035,
          0.012,
          "sand",
          0,
        ),
        turn: (Math.atan2(Math.cos(a) * d * 0.33, -Math.sin(a) * w * 0.35) * 180) / Math.PI,
      };
    }),
    ...times(3, (i) =>
      box(
        (i - 1) * 0.12,
        d * 0.33,
        h * 0.7 + 0.08,
        0.1,
        0.05,
        0.06,
        (["main", "fire", "soft"] as const)[i]!,
        0.01,
      ),
    ),
    box(-w * 0.06, -0.02, h * 0.7 + 0.066, 0.16, 0.12, 0.12, "brick", 0),
    ball(w * 0.12, 0.04, h * 0.7 + 0.066, 0.1, 0.1, 0.14, "green"),
  ]),
  kids.free("climbing_triangle", [0.85, 1.1, 0.85], (w, d, h) => [
    ...[-1, 1].flatMap((j) =>
      times(6, (i) => {
        const t = i / 5.6;
        return [
          box(
            0,
            j * d * 0.48 * (1 - t),
            h * t,
            w,
            0.035,
            0.035,
            (["wood", "main"] as const)[i % 2]!,
            0.01,
          ),
          ...[-1, 1].map((k) =>
            box(
              k * (w / 2 - 0.02),
              j * d * 0.48 * (1 - t) - j * d * 0.04,
              h * t,
              0.04,
              d * 0.1,
              h * 0.18,
              "wood",
              0,
            ),
          ),
        ];
      }),
    ),
    box(0, 0, h * 0.96, w, 0.05, 0.04, "wood", 0),
  ]),
  kids.free("teddy", [0.5, 0.45, 0.65], (w, d, h) => [
    ball(0, 0, 0, w * 0.66, d * 0.7, h * 0.56, "wood"),
    ball(0, d * 0.12, h * 0.1, w * 0.42, d * 0.56, h * 0.38, "sand"),
    ball(0, 0, h * 0.46, w * 0.56, d * 0.6, h * 0.46, "wood"),
    ball(0, d * 0.24, h * 0.52, w * 0.26, d * 0.24, h * 0.18, "sand"),
    ball(0, d * 0.35, h * 0.6, 0.05, 0.03, 0.04, "dark"),
    ...[-1, 1].flatMap((i) => [
      ball(i * w * 0.22, 0, h * 0.82, w * 0.2, d * 0.14, h * 0.18, "wood"),
      ball(i * w * 0.34, d * 0.14, h * 0.24, w * 0.24, d * 0.3, h * 0.18, "wood"),
      ball(i * w * 0.24, d * 0.36, 0, w * 0.28, d * 0.36, h * 0.24, "wood"),
      ball(i * w * 0.1, d * 0.28, h * 0.72, 0.03, 0.02, 0.03, "dark"),
    ]),
  ]),
  kids.free("toy_car", [0.55, 1.05, 0.55], (w, d, h) => [
    box(0, 0, h * 0.2, w, d, h * 0.34, "main", 0.12),
    box(0, -d * 0.12, h * 0.52, w * 0.7, d * 0.3, h * 0.08, "dark", 0.03),
    box(0, -d * 0.32, h * 0.5, w * 0.8, d * 0.14, h * 0.42, "main", 0.05),
    box(0, d * 0.12, h * 0.52, w * 0.8, 0.03, h * 0.26, "glass", 0.02),
    ball(0, d * 0.04, h * 0.6, 0.2, 0.06, 0.2, "dark"),
    ...four((i, j) => ball(i * w * 0.46, j * d * 0.3, 0, 0.1, h * 0.46, h * 0.46, "dark")),
    ...[-1, 1].map((i) => ball(i * w * 0.32, d * 0.49, h * 0.34, 0.1, 0.05, 0.1, "shade")),
  ]),
  kids.free("baby_bouncer", [0.45, 0.75, 0.6], (w, d, h) => [
    box(0, 0, 0, w, d, 0.03, "metal", 0.12),
    box(0, d * 0.08, h * 0.26, w * 0.7, d * 0.42, h * 0.12, "main", 0.08),
    ...times(4, (i) =>
      box(
        0,
        -d * (0.14 + i * 0.09),
        h * (0.34 + i * 0.15),
        w * 0.68,
        d * 0.12,
        h * 0.16,
        "main",
        0.06,
      ),
    ),
    box(0, d * 0.14, h * 0.48, w * 0.76, 0.03, 0.03, "wood", 0),
    ...times(3, (i) =>
      star((i - 1) * w * 0.2, d * 0.14, h * 0.4, 0.06, (["fire", "green", "water"] as const)[i]!),
    ),
  ]),
  kids.free("changing_bath", [0.55, 0.85, 0.95], (w, d, h) => [
    ...four((i, j) => rod(i * w * 0.42, j * d * 0.4, 0, h * 0.74, 0.03, "white")),
    box(0, 0, h * 0.7, w, d, h * 0.28, "white", 0.14),
    box(0, 0, h * 0.94, w * 0.84, d * 0.88, h * 0.045, "water", 0.12),
    ball(w * 0.1, d * 0.16, h * 0.94, 0.1, 0.12, 0.1, "fire"),
    box(0, 0, h * 0.2, w * 0.9, d * 0.86, 0.03, "main", 0.02),
  ]),
];
