/**
 * Awnings, terrace roofs, tents and shelters. What covers something is `clear`, so that one
 * still sees the table below it. The cloth of an awning follows its drive.
 */
import {
  box,
  clear,
  four,
  group,
  opens,
  peak,
  place,
  rod,
  round,
  row,
  slope,
  times,
  type FurnitureType,
  type MakeParts,
  type Part,
  type Tone,
} from "./parts.ts";

const roofs = group("roofs");

/** The cloth from the wall to the front, in stripes along `y`. The first part is the whole cloth. */
const cloth = (
  w: number,
  d: number,
  high: number,
  low: number,
  stripes: boolean,
  hem = 0.12,
  /** What comes in with the cloth. */
  below: readonly Part[] = [],
): Part[] => {
  const rise = high - low;
  // The stripes are a little higher than the cloth, so that they do not flicker.
  const count = Math.max(4, Math.round(w / 0.5));
  return opens(
    "roll",
    clear([
      slope(0, 0, low, w, d, 0.02, rise, "main"),
      ...(stripes
        ? row(count, w, (x, each, i) =>
            i % 2 ? [slope(x, 0, low + 0.02, each, d, 0.006, rise, "white")] : [],
          )
        : []),
      ...(hem > 0 ? [box(0, d / 2 - 0.015, Math.max(0, low - hem), w, 0.03, hem, "main", 0)] : []),
      ...below,
    ]),
    null,
  );
};

/** The arms below the cloth. */
const arms = (w: number, d: number, high: number, low: number, tone: Tone = "metal"): Part[] =>
  clear(
    [-1, 1].map((i) =>
      slope(
        i * w * 0.4,
        -d * 0.02,
        Math.max(0, low - 0.05),
        0.04,
        d * 0.9,
        0.035,
        high - low,
        tone,
      ),
    ),
  );

/** A window for a roof. It lies flat here: the roof leans it. */
const roofWindow =
  (dome: boolean): MakeParts =>
  (w, d, h) => {
    const [bar, sash] = [0.06, 0.07];
    const ring = (z: number, high: number, inset: number, size: number, tone: Tone): Part[] => {
      const [a, b] = [w - inset * 2, d - inset * 2];
      return [
        box(0, -b / 2 + size / 2, z, a, size, high, tone, 0),
        box(0, b / 2 - size / 2, z, a, size, high, tone, 0),
        box(-a / 2 + size / 2, 0, z, size, b - size * 2, high, tone, 0),
        box(a / 2 - size / 2, 0, z, size, b - size * 2, high, tone, 0),
      ];
    };
    const [a, b] = [w - bar * 2, d - bar * 2];
    return [
      ...ring(0, h - 0.02, 0, bar, dome ? "white" : "dark"),
      ...opens(
        "vent",
        [
          ...ring(h - 0.06, 0.06, bar, sash, "main"),
          dome
            ? { ...box(0, 0, h - 0.03, a - sash, b - sash, 0.13, "glass", 0.04), taper: 0.75 }
            : box(0, 0, h - 0.035, a - sash * 2, b - sash * 2, 0.015, "glass", 0),
        ],
        null,
      ),
    ];
  };

const posts = (w: number, d: number, h: number, size: number, tone: Tone = "wood"): Part[] =>
  four((i, j) => box((i * (w - size)) / 2, (j * (d - size)) / 2, 0, size, size, h, tone, 0));

/** Posts only at the front, because the back is on the wall. More of them when it is wide. */
const frontPosts = (w: number, d: number, h: number, size: number, tone: Tone): Part[] => {
  const count = Math.max(1, Math.round(w / 3.4));
  return times(count + 1, (i) =>
    box(
      -w / 2 + size / 2 + (i * (w - size)) / count,
      d / 2 - size / 2 - 0.05,
      0,
      size,
      size,
      h,
      tone,
      0,
    ),
  );
};

/** A roof that leans on the wall of the house: rafters, and something on top of them. */
const terraceRoof =
  (
    frame: Tone,
    size: number,
    cover: (w: number, d: number, low: number, rise: number) => Part[],
  ): MakeParts =>
  (w, d, h) => {
    const rise = Math.min(0.5, h * 0.16);
    const low = h - rise - 0.06;
    const count = Math.max(3, Math.round(w / 0.9));
    return [
      ...frontPosts(w, d, low - size, size, frame),
      box(0, d / 2 - size / 2 - 0.05, low - size, w, size, size, frame, 0),
      box(0, -d / 2 + 0.03, h - 0.2, w, 0.06, 0.14, frame, 0),
      ...times(count + 1, (i) =>
        slope(-w / 2 + 0.03 + (i * (w - 0.06)) / count, 0, low - 0.04, 0.06, d, 0.07, rise, frame),
      ),
      ...cover(w, d, low + 0.03, rise),
    ];
  };

/** Two sides that meet in the middle. The ridge runs along `x`. */
const gable = (w: number, d: number, z: number, h: number, thick: number, tone: Tone): Part[] => [
  slope(0, d / 4, z, w, d / 2, thick, h - thick, tone),
  ...place([slope(0, d / 4, z, w, d / 2, thick, h - thick, tone)], 0, 0, 180),
];

/** A piece of cloth between posts of different heights, made of narrow strips. */
const sail = (
  points: readonly (readonly [x: number, y: number, z: number])[],
  tone: Tone,
): Part[] => {
  const ys = points.map((p) => p[1]);
  const [from, to] = [Math.min(...ys), Math.max(...ys)];
  const count = 16;
  const at = (y: number): { min: number; max: number; z: number } => {
    const hits = points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length]!;
      const [low, high] = a[1] <= b[1] ? [a, b] : [b, a];
      if (y < low[1] || y > high[1] || high[1] - low[1] < 1e-6) return [];
      const t = (y - low[1]) / (high[1] - low[1]);
      return [[low[0] + (high[0] - low[0]) * t, low[2] + (high[2] - low[2]) * t] as const];
    });
    const xs = hits.map((p) => p[0]);
    const z = hits.reduce((sum, p) => sum + p[1], 0) / hits.length;
    return { min: Math.min(...xs), max: Math.max(...xs), z };
  };
  const each = (to - from) / count;
  return times(count, (i) => {
    const y = from + (i + 0.5) * each;
    const { min, max, z } = at(y);
    // The edges of a sail are drawn inwards.
    const t = (i + 0.5) / count;
    const pull = Math.sin(t * Math.PI) * (to - from) * 0.045;
    const [back, front] = [at(y - each * 0.49).z, at(y + each * 0.49).z];
    const w = Math.max(0.03, max - min - pull * 2);
    const x = (min + max) / 2;
    const plain = slope(
      x,
      y,
      Math.min(back, front),
      w,
      each + 0.004,
      0.015,
      Math.abs(back - front),
      tone,
    );
    return back >= front ? plain : { ...place([{ ...plain, x: 0, y: 0 }], x, y, 180)[0]!, z };
  });
};

const pole = (x: number, y: number, h: number, tone: Tone = "metal"): Part[] => [
  round(x, y, 0, 0.2, 0.2, 0.02, "dark"),
  rod(x, y, 0.02, h - 0.02, 0.07, tone),
];

const glassRoof = (w: number, d: number, z: number, rise: number): Part[] => [
  slope(0, 0, z, w, d, 0.02, rise, "glass"),
];

export const ROOFS: readonly FurnitureType[] = [
  // Windows in the roof itself.
  roofs.free("roof_window", [0.78, 0.98, 0.26], roofWindow(false), 2.3),
  roofs.free("roof_dome", [1, 1, 0.32], roofWindow(true), 2.3),
  // Awnings: on the wall, and rolled out by hand or by a drive.
  roofs.wall(
    "awning",
    [3.2, 1.8, 0.6],
    (w, d, h) => [
      box(0, -d / 2 + 0.08, h - 0.16, w, 0.16, 0.16, "white", 0.03),
      ...cloth(w - 0.08, d - 0.06, h - 0.08, 0.12, true, 0.12, arms(w, d - 0.1, h - 0.1, 0.12)),
    ],
    2.1,
  ),
  roofs.wall(
    "cassette_awning",
    [4.5, 3, 0.7],
    (w, d, h) => [
      box(0, -d / 2 + 0.1, h - 0.2, w, 0.2, 0.2, "metal", 0.05),
      box(0, -d / 2 + 0.215, h - 0.17, w * 0.98, 0.03, 0.14, "white", 0.01),
      ...cloth(w - 0.12, d - 0.1, h - 0.1, 0.06, false, 0.06, arms(w, d - 0.14, h - 0.12, 0.06)),
    ],
    2.1,
  ),
  roofs.free("free_awning", [4, 4.4, 2.6], (w, d, h) => [
    // Stands by itself, with cloth to both sides.
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.1), 0, 0, 0.12, 0.12, h - 0.14, "metal", 0),
      box(i * (w / 2 - 0.1), 0, 0, 0.2, d * 0.44, 0.05, "metal", 0.02),
    ]),
    box(0, 0, h - 0.16, w, 0.22, 0.16, "white", 0.04),
    ...cloth(w - 0.3, d / 2 - 0.05, h - 0.1, h - 0.5, false, 0.08).map((p) => ({
      ...p,
      y: p.y + d / 4,
    })),
    ...place(cloth(w - 0.3, d / 2 - 0.05, h - 0.1, h - 0.5, false, 0.08), 0, -d / 4, 180),
  ]),
  roofs.wall(
    "window_awning",
    [1.4, 0.8, 0.9],
    (w, d, h) => [
      box(0, -d / 2 + 0.05, h - 0.1, w, 0.1, 0.1, "white", 0.02),
      ...cloth(
        w - 0.04,
        d - 0.04,
        h - 0.06,
        0.14,
        true,
        0.14,
        [-1, 1].map((i) => box(i * (w / 2 - 0.03), 0, 0.14, 0.02, d - 0.06, 0.02, "metal", 0)),
      ),
    ],
    1.5,
  ),
  roofs.wall(
    "dutch_awning",
    [1.6, 0.8, 0.8],
    (w, d, h) =>
      // A round one that folds up like a fan.
      opens(
        "fold",
        clear(
          times(7, (i) => {
            const [from, to] = [i, i + 1].map((k) => (k / 7) * (Math.PI / 2)) as [number, number];
            const low = Math.max(0, Math.cos(to) * h - 0.02);
            const rise = Math.cos(from) * h - 0.02 - low;
            const deep = (Math.sin(to) - Math.sin(from)) * d;
            const y = -d / 2 + ((Math.sin(to) + Math.sin(from)) / 2) * d;
            return [
              slope(0, y, low, w, deep, 0.02, rise, i % 2 ? "white" : "main"),
              ...[-1, 1].map((j) =>
                box(j * (w / 2 - 0.01), y, 0, 0.02, deep, low + 0.02, "main", 0),
              ),
            ];
          }),
        ),
        null,
      ),
    1.6,
  ),
  roofs.free("side_awning", [3, 0.2, 1.7], (w, d, h) => [
    // Pulled out sideways, against looks and wind.
    box(-w / 2 + 0.07, 0, 0, 0.14, d * 0.8, h, "metal", 0.03),
    // It is made as if it came out of the wall, and turned.
    ...opens(
      "roll",
      place(
        [
          ...row(3, w - 0.2, (y, each, i) =>
            box(0, y, 0.12, 0.02, each, h - 0.2, i % 2 ? "soft" : "main", 0),
          ),
          box(0, w / 2 - 0.03, 0, 0.06, 0.05, h, "metal", 0),
          box(0, w / 2 - 0.05, 0, d, 0.1, 0.03, "metal", 0.02),
        ],
        0,
        0,
        -90,
      ),
      null,
    ),
  ]),

  // Roofs over a terrace, against the wall of the house.
  roofs.wall("glass_roof", [5, 3, 2.7], terraceRoof("metal", 0.11, glassRoof)),
  roofs.wall("wooden_glass_roof", [5, 3, 2.7], terraceRoof("wood", 0.14, glassRoof)),
  roofs.wall(
    "wooden_terrace_roof",
    [4.5, 3, 2.7],
    terraceRoof("wood", 0.14, (w, d, z, rise) =>
      clear([
        ...times(Math.max(8, Math.round(d / 0.22)), (i) => {
          const count = Math.max(8, Math.round(d / 0.22));
          const each = d / count;
          const t = (i + 0.5) / count;
          return slope(
            0,
            -d / 2 + t * d,
            z + rise * (1 - (i + 1) / count),
            w,
            each - 0.01,
            0.025,
            rise / count,
            "wood",
          );
        }),
      ]),
    ),
  ),
  roofs.wall(
    "tiled_terrace_roof",
    [4.5, 3, 2.7],
    terraceRoof("wood", 0.14, (w, d, z, rise) => {
      const lines = Math.max(6, Math.round(d / 0.34));
      return clear(
        times(lines, (i) => {
          const each = d / lines;
          return slope(
            0,
            -d / 2 + (i + 0.5) * each,
            z + rise * (1 - (i + 1) / lines),
            w,
            each,
            0.05,
            rise / lines + 0.03,
            i % 2 ? "main" : "brick",
          );
        }),
      );
    }),
  ),
  roofs.wall(
    "wavy_terrace_roof",
    [4, 3, 2.6],
    terraceRoof("wood", 0.12, (w, d, z, rise) =>
      row(Math.max(10, Math.round(w / 0.24)), w, (x, each, i) =>
        slope(x, 0, z + (i % 2) * 0.03, each, d, 0.02, rise, "glass"),
      ),
    ),
  ),
  roofs.wall("solar_terrace_roof", [5, 3, 2.7], (w, d, h) =>
    terraceRoof("metal", 0.12, (w2, d2, z, rise) =>
      clear([
        slope(0, 0, z, w2, d2, 0.02, rise, "dark"),
        ...row(Math.max(3, Math.round(w2 / 1.1)), w2, (x, each) =>
          [-1, 1].map((j) =>
            slope(
              x,
              (j * d2) / 4,
              z + 0.03 + (j < 0 ? rise / 2 : 0),
              each - 0.06,
              d2 / 2 - 0.06,
              0.015,
              rise / 2,
              "screen",
            ),
          ),
        ),
      ]),
    )(w, d, h),
  ),
  roofs.free("louvre_roof", [4, 3, 2.5], (w, d, h) => [
    // Its slats turn. Here they are half open.
    ...posts(w, d, h, 0.14, "main"),
    ...[-1, 1].map((j) => box(0, j * (d / 2 - 0.07), h - 0.2, w, 0.14, 0.2, "main", 0)),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.07), 0, h - 0.2, 0.14, d, 0.2, "main", 0)),
    ...clear(
      times(Math.max(8, Math.round((d - 0.3) / 0.2)), (i) => {
        const count = Math.max(8, Math.round((d - 0.3) / 0.2));
        const each = (d - 0.3) / count;
        return slope(
          0,
          -d / 2 + 0.15 + (i + 0.5) * each,
          h - 0.14,
          w - 0.28,
          each * 0.8,
          0.02,
          0.07,
          "soft",
        );
      }),
    ),
  ]),
  roofs.free("cloth_pergola", [3.6, 3, 2.4], (w, d, h) => [
    ...posts(w, d, h, 0.1, "metal"),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.05), 0, h - 0.1, 0.1, d, 0.1, "metal", 0)),
    // The cloth hangs in waves between the bars.
    ...times(5, (i) =>
      box(0, -d / 2 + 0.05 + (i * (d - 0.1)) / 4, h - 0.08, w, 0.05, 0.05, "metal", 0),
    ),
    ...opens(
      "roll",
      clear(
        times(16, (i) => {
          const t = ((i + 0.5) / 16) * 4;
          const deep = Math.sin((t % 1) * Math.PI) * 0.2;
          return box(
            0,
            -d / 2 + 0.05 + ((i + 0.5) * (d - 0.1)) / 16,
            h - 0.1 - deep,
            w - 0.26,
            (d - 0.1) / 16 + 0.005,
            0.02,
            "main",
            0,
          );
        }),
      ),
      null,
    ),
  ]),
  roofs.free("pergola", [3.6, 3, 2.4], (w, d, h) => [
    ...posts(w, d, h - 0.3, 0.14),
    ...[-1, 1].map((j) => box(0, j * (d / 2 - 0.07), h - 0.3, w, 0.1, 0.16, "wood", 0)),
    ...row(Math.max(5, Math.round(w / 0.45)), w, (x) =>
      box(x, 0, h - 0.14, 0.06, d, 0.14, "wood", 0),
    ),
  ]),
  roofs.wall("wall_pergola", [4, 2.6, 2.5], (w, d, h) => [
    ...frontPosts(w, d, h - 0.3, 0.14, "wood"),
    box(0, d / 2 - 0.12, h - 0.3, w, 0.1, 0.16, "wood", 0),
    box(0, -d / 2 + 0.03, h - 0.3, w, 0.06, 0.16, "wood", 0),
    ...row(Math.max(5, Math.round(w / 0.45)), w, (x) =>
      box(x, 0, h - 0.14, 0.06, d, 0.14, "wood", 0),
    ),
  ]),

  // Sails
  roofs.free("sun_sail", [4, 3.6, 2.8], (w, d, h) => {
    const corners = [
      [-w / 2 + 0.1, d / 2 - 0.1, h * 0.78],
      [w / 2 - 0.1, d / 2 - 0.1, h * 0.78],
      [0, -d / 2 + 0.1, h * 0.98],
    ] as const;
    return [
      ...corners.flatMap(([x, y, z]) => pole(x, y, z + 0.05)),
      ...clear(sail(corners, "main")),
    ];
  }),
  roofs.free("square_sun_sail", [4, 4, 2.8], (w, d, h) => {
    const [x, y] = [w / 2 - 0.1, d / 2 - 0.1];
    return [
      ...four((i, j) => pole(i * x, j * y, j < 0 ? h : h * 0.82)[1]!),
      ...four((i, j) => pole(i * x, j * y, 1)[0]!),
      ...clear(
        sail(
          [
            [-x, -y, h * 0.97],
            [x, -y, h * 0.97],
            [x, y, h * 0.79],
            [-x, y, h * 0.79],
          ],
          "main",
        ),
      ),
    ];
  }),

  // Tents
  roofs.free("gazebo", [3, 3, 2.8], (w, d, h) => [
    ...posts(w * 0.96, d * 0.96, h * 0.76, 0.07, "metal"),
    ...four((i, j) =>
      box(i * w * 0.42, j * d * 0.42, h * 0.08, 0.16, 0.16, h * 0.64, "soft", 0.05),
    ),
    ...clear([
      box(0, 0, h * 0.72, w, d, h * 0.06, "main", 0),
      peak(0, 0, h * 0.78, w, d, h * 0.18, "main", 0.2),
      peak(0, 0, h * 0.96, w * 0.26, d * 0.26, h * 0.04, "main"),
    ]),
  ]),
  roofs.free("folding_tent", [3, 3, 3.1], (w, d, h) => [
    ...posts(w, d, h * 0.68, 0.06, "metal"),
    // Bars that fold up like scissors.
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.03), 0, h * 0.6, 0.025, d, 0.03, "metal", 0),
      box(0, i * (d / 2 - 0.03), h * 0.6, w, 0.025, 0.03, "metal", 0),
    ]),
    ...clear([
      box(0, 0, h * 0.61, w, d, h * 0.08, "soft", 0),
      peak(0, 0, h * 0.69, w, d, h * 0.31, "main", 0.02),
    ]),
  ]),
  roofs.free("party_tent", [6, 4, 3], (w, d, h) => {
    const bays = Math.max(2, Math.round(w / 2));
    return [
      ...times(bays + 1, (i) =>
        [-1, 1].map((j) =>
          rod(-w / 2 + 0.05 + (i * (w - 0.1)) / bays, j * (d / 2 - 0.05), 0, h * 0.7, 0.07),
        ),
      ),
      // The back and one side are closed, with windows.
      ...clear([
        box(0, -d / 2 + 0.05, 0, w, 0.03, h * 0.68, "main", 0),
        ...gable(w, d, h * 0.68, h * 0.32, 0.03, "main"),
        box(0, d / 2 - 0.015, h * 0.6, w, 0.03, h * 0.1, "main", 0),
      ]),
      ...row(bays, w, (x, each) => [
        box(x, -d / 2 + 0.07, h * 0.26, each * 0.56, 0.02, h * 0.26, "glass", 0),
      ]),
    ];
  }),
  roofs.free("marquee", [8, 5, 3.8], (w, d, h) => {
    // A big one with several points.
    const points = Math.max(1, Math.round(w / d));
    return [
      ...times(points + 1, (i) =>
        [-1, 1].map((j) =>
          rod(-w / 2 + 0.06 + (i * (w - 0.12)) / points, j * (d / 2 - 0.06), 0, h * 0.6, 0.09),
        ),
      ),
      ...row(points, w, (x) => [rod(x, 0, 0, h, 0.09, "wood")]),
      ...clear([
        box(0, 0, h * 0.54, w, d, h * 0.07, "soft", 0),
        ...row(points, w, (x, each) => [
          peak(x, 0, h * 0.61, each, d, h * 0.16, "main", 0.42),
          peak(x, 0, h * 0.77, each * 0.42, d * 0.42, h * 0.2, "main", 0.04),
        ]),
      ]),
      ...row(points, w, (x) => [box(x + 0.14, 0, h * 0.95, 0.26, 0.015, h * 0.05, "red", 0)]),
    ];
  }),
  roofs.free("pavilion", [3.6, 3.6, 3.2], (w, d, h) => {
    const at = (turn: number): readonly [number, number] => {
      const a = (turn * Math.PI) / 180;
      return [Math.cos(a), Math.sin(a)];
    };
    return [
      round(0, 0, 0, w * 0.96, d * 0.96, 0.12, "wood"),
      ...times(8, (i) => {
        const [c, s] = at(i * 45 + 22.5);
        return round(c * w * 0.43, s * d * 0.43, 0.12, 0.12, 0.12, h * 0.6, "white");
      }),
      // A rail all around, but not at the entrance.
      ...times(8, (i) => {
        if (i === 2) return [];
        const [c, s] = at(i * 45);
        const long = w * 0.33;
        const turn = i * 45 + 90;
        return [
          { ...box(c * w * 0.4, s * d * 0.4, 0.86, long, 0.06, 0.06, "white", 0), turn },
          { ...box(c * w * 0.4, s * d * 0.4, 0.2, long * 0.96, 0.03, 0.56, "soft", 0), turn },
        ];
      }),
      ...clear([
        round(0, 0, h * 0.64, w, d, h * 0.06, "main"),
        round(0, 0, h * 0.7, w, d, h * 0.24, "main", 0.12),
        round(0, 0, h * 0.94, 0.3, 0.3, h * 0.06, "main", 0.1),
      ]),
    ];
  }),
  roofs.free("hardtop_pavilion", [4, 3, 2.8], (w, d, h) => [
    ...posts(w * 0.96, d * 0.96, h * 0.72, 0.13, "metal"),
    ...[-1, 1].map((j) => box(0, j * d * 0.455, h * 0.68, w * 0.96, 0.12, h * 0.05, "metal", 0)),
    ...[-1, 1].map((i) => box(i * w * 0.463, 0, h * 0.68, 0.12, d * 0.96, h * 0.05, "metal", 0)),
    ...clear([
      peak(0, 0, h * 0.73, w, d, h * 0.17, "main", 0.4),
      peak(0, 0, h * 0.88, w * 0.48, d * 0.48, h * 0.12, "main", 0.1),
    ]),
  ]),
  roofs.free("wooden_pavilion", [4, 3.4, 3], (w, d, h) => [
    ...posts(w * 0.94, d * 0.94, h * 0.7, 0.16, "wood"),
    ...[-1, 1].map((j) => box(0, j * d * 0.43, h * 0.67, w, 0.14, h * 0.06, "wood", 0)),
    ...times(5, (i) =>
      [-1, 1].map((j) => ({
        ...place(
          [slope(0, d / 4, h * 0.69, 0.07, d / 2, 0.08, h * 0.25, "wood")],
          0,
          0,
          j < 0 ? 180 : 0,
        )[0]!,
        x: -w * 0.46 + i * w * 0.23,
      })),
    ),
    ...clear(gable(w, d, h * 0.72, h * 0.28, 0.05, "main")),
  ]),
  roofs.free("beach_tent", [2, 1.5, 1.3], (w, d, h) => [
    box(0, 0, 0, w, d, 0.02, "soft", 0.05),
    // Open to the front.
    ...clear([
      slope(0, -d * 0.12, h * 0.02, w, d * 0.76, 0.03, 0.01, "soft"),
      ...place([slope(0, 0, 0.02, w, d * 0.5, 0.03, h * 0.94, "main")], 0, -d * 0.25, 180),
      slope(0, d * 0.13, h * 0.76, w * 0.96, d * 0.26, 0.03, h * 0.2, "main"),
    ]),
    ...[-1, 1].map((i) => rod(i * w * 0.46, d * 0.24, 0, h * 0.76, 0.03)),
    ...clear(
      [-1, 1].map((i) =>
        box(i * (w / 2 - 0.02), -d * 0.2, 0.02, 0.02, d * 0.4, h * 0.5, "main", 0),
      ),
    ),
  ]),

  // Over a door
  roofs.wall(
    "glass_canopy",
    [1.6, 0.95, 0.4],
    (w, d, h) => [
      slope(0, 0, 0.1, w, d, 0.02, 0.08, "glass"),
      box(0, -d / 2 + 0.02, 0.14, w, 0.04, 0.06, "metal", 0),
      ...[-1, 1].flatMap((i) => [
        slope(i * w * 0.36, -d * 0.08, 0.13, 0.025, d * 0.76, 0.025, h - 0.18, "metal"),
        round(i * w * 0.36, d * 0.28, 0.1, 0.06, 0.06, 0.05, "metal"),
      ]),
    ],
    2.2,
  ),
  roofs.wall(
    "wooden_canopy",
    [1.8, 1.1, 0.75],
    (w, d, h) => [
      ...[-1, 1].flatMap((i) => [
        box(i * (w / 2 - 0.15), 0, h * 0.34, 0.08, d - 0.06, 0.08, "wood", 0),
        box(i * (w / 2 - 0.15), -d / 2 + 0.05, 0, 0.08, 0.1, h * 0.4, "wood", 0),
        ...times(4, (k) =>
          box(
            i * (w / 2 - 0.15),
            -d / 2 + 0.12 + k * d * 0.14,
            h * (0.06 + k * 0.08),
            0.06,
            d * 0.15,
            h * 0.1,
            "wood",
            0,
          ),
        ),
      ]),
      // The ridge runs away from the wall.
      ...clear(place(gable(d, w, h * 0.44, h * 0.56, 0.05, "main"), 0, 0, 90)),
    ],
    2.1,
  ),
  roofs.wall(
    "metal_canopy",
    [1.6, 0.9, 0.3],
    (w, d, h) => [
      ...clear([box(0, 0, h * 0.4, w, d, 0.08, "main", 0)]),
      box(0, -d / 2 + 0.02, 0, w, 0.04, h, "main", 0),
      box(0, d * 0.2, h * 0.4 - 0.012, w * 0.7, 0.05, 0.012, "yellow", 0),
    ],
    2.2,
  ),
  roofs.wall("porch", [2.4, 1.6, 3], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.14), d / 2 - 0.14, 0, 0.26, 0.26, 0.12, "sand", 0),
      round(i * (w / 2 - 0.14), d / 2 - 0.14, 0.12, 0.17, 0.17, h * 0.7, "white"),
      box(i * (w / 2 - 0.14), 0, h * 0.7 + 0.12, 0.2, d, 0.16, "white", 0),
    ]),
    box(0, d / 2 - 0.1, h * 0.7 + 0.12, w, 0.2, 0.16, "white", 0),
    ...clear(place(gable(d, w, h * 0.7 + 0.28, h * 0.3 - 0.28, 0.05, "main"), 0, 0, 90)),
  ]),

  // For cars, bicycles and bins
  roofs.free("carport", [3.2, 5.4, 2.4], (w, d, h) => [
    ...four((i, j) => box(i * (w / 2 - 0.08), j * d * 0.38, 0, 0.14, 0.14, h - 0.18, "wood", 0)),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.08), 0, h - 0.24, 0.12, d, 0.12, "wood", 0)),
    ...times(6, (i) => box(0, -d / 2 + ((i + 0.5) * d) / 6, h - 0.12, w, 0.08, 0.06, "wood", 0)),
    box(0, 0, h - 0.05, w, d, 0.05, "glass", 0),
  ]),
  roofs.free("double_carport", [6, 5.6, 2.5], (w, d, h) => [
    ...[-1, 0, 1].flatMap((i) =>
      [-1, 1].map((j) => box(i * (w / 2 - 0.1), j * d * 0.38, 0, 0.14, 0.14, h - 0.24, "main", 0)),
    ),
    ...[-1, 1].map((j) => box(0, j * d * 0.38, h - 0.24, w, 0.12, 0.14, "main", 0)),
    ...times(Math.max(6, Math.round(w / 0.8)) + 1, (i) =>
      box(
        -w / 2 + 0.05 + (i * (w - 0.1)) / Math.max(6, Math.round(w / 0.8)),
        0,
        h - 0.1,
        0.07,
        d,
        0.05,
        "main",
        0,
      ),
    ),
    ...clear([box(0, 0, h - 0.05, w, d, 0.05, "dark", 0)]),
  ]),
  roofs.free("solar_carport", [5.6, 5.4, 2.9], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.42, -d * 0.2, 0, 0.18, 0.26, h * 0.8, "metal", 0),
      slope(i * w * 0.42, 0, h * 0.68, 0.14, d * 0.94, 0.12, h * 0.22, "metal"),
    ]),
    ...clear([
      slope(0, 0, h * 0.73, w, d, 0.04, h * 0.24, "dark"),
      ...row(Math.max(3, Math.round(w / 1.15)), w, (x, each) =>
        times(3, (j) =>
          slope(
            x,
            -d / 3 + (j * d) / 3,
            h * 0.73 + 0.045 + h * 0.08 * (2 - j),
            each - 0.05,
            d / 3 - 0.05,
            0.012,
            h * 0.08,
            "screen",
          ),
        ),
      ),
    ]),
  ]),
  roofs.wall("bike_shelter", [2.6, 2, 2.2], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      box(i * (w / 2 - 0.04), -d * 0.42, 0, 0.07, 0.07, h * 0.94, "metal", 0),
      box(i * (w / 2 - 0.04), d * 0.2, 0, 0.07, 0.07, h * 0.86, "metal", 0),
    ]),
    box(0, -d * 0.46, h * 0.1, w, 0.02, h * 0.78, "glass", 0),
    ...times(8, (i) => {
      const a = (i + 0.5) / 8;
      const y = -d / 2 + a * d;
      const z = (t: number): number => h * (0.97 - 0.18 * t ** 2.2);
      const [back, front] = [z(i / 8), z((i + 1) / 8)];
      return slope(0, y, front - 0.02, w, d / 8 + 0.004, 0.02, back - front, "glass");
    }),
    ...row(Math.max(2, Math.round(w / 0.6)), w * 0.9, (x) => [
      box(x, 0, 0, 0.03, d * 0.5, 0.03, "metal", 0),
      ...[-1, 1].map((i) => box(x + i * 0.05, -d * 0.12, 0, 0.02, 0.34, 0.36, "metal", 0.02)),
    ]),
  ]),
  roofs.wall("bin_shelter", [2.1, 0.9, 1.35], (w, d, h) => [
    ...times(4, (i) =>
      box(-w / 2 + 0.04 + (i * (w - 0.08)) / 3, 0, 0, 0.06, d - 0.04, h * 0.88, "wood", 0),
    ),
    box(0, -d / 2 + 0.03, 0, w, 0.03, h * 0.88, "wood", 0),
    ...row(3, w, (x, each, i) => [
      box(x, 0, 0, each * 0.76, d * 0.72, h * 0.7, "dark", 0.04),
      box(
        x,
        0.02,
        h * 0.7,
        each * 0.8,
        d * 0.78,
        h * 0.06,
        (["yellow", "screen", "green"] as const)[i]!,
        0.04,
      ),
    ]),
    ...clear([slope(0, 0, h * 0.88, w + 0.06, d + 0.06, 0.05, h * 0.08, "main")]),
  ]),
  roofs.free("bus_shelter", [3, 1.4, 2.4], (w, d, h) => [
    ...four((i, j) => box(i * (w / 2 - 0.05), j * d * 0.36, 0, 0.07, 0.07, h * 0.94, "metal", 0)),
    box(0, -d * 0.38, h * 0.08, w - 0.1, 0.02, h * 0.82, "glass", 0),
    box(-w / 2 + 0.05, 0, h * 0.08, 0.02, d * 0.66, h * 0.82, "glass", 0),
    box(0, -d * 0.18, h * 0.18, w * 0.7, 0.34, 0.04, "wood", 0),
    ...[-1, 1].map((i) => box(i * w * 0.28, -d * 0.18, 0, 0.05, 0.28, h * 0.18, "metal", 0)),
    ...clear([box(0, 0, h * 0.94, w, d, h * 0.06, "main", 0.03)]),
  ]),
  roofs.free("covered_deck", [4, 3, 2.7], (w, d, h) => [
    ...row(Math.max(8, Math.round(w / 0.16)), w, (x, each) =>
      box(x, 0, 0, each - 0.01, d, 0.12, "wood", 0),
    ),
    ...posts(w, d, h * 0.86, 0.13).map((p) => ({ ...p, z: 0.12, h: p.h - 0.12 })),
    ...[-1, 1].map((j) => box(0, j * (d / 2 - 0.065), h * 0.86, w, 0.13, 0.12, "wood", 0)),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.03), 0, 0.9, 0.05, d - 0.26, 0.05, "wood", 0)),
    ...[-1, 1].flatMap((i) =>
      times(Math.max(4, Math.round(d / 0.3)), (k) => {
        const count = Math.max(4, Math.round(d / 0.3));
        return box(
          i * (w / 2 - 0.03),
          -d / 2 + ((k + 0.5) * d) / count,
          0.12,
          0.03,
          0.03,
          0.78,
          "wood",
          0,
        );
      }),
    ),
    ...clear([slope(0, 0, h * 0.86 + 0.12, w, d, 0.05, h * 0.05, "main")]),
  ]),
];
