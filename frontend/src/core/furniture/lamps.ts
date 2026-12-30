/**
 * Everything that gives light. What shines has the tone "shade", or "fire", "yellow", "white" and
 * "violet" for a few (see `BRIGHT` in piece-buttons.ts).
 */
import {
  ball,
  box,
  four,
  group,
  leaves,
  pot,
  rod,
  round,
  roundTable,
  row,
  times,
  type FurnitureType,
  type MakeParts,
  type Part,
  type Tone,
} from "./parts.ts";

const lamps = group("lamps");
const outside = group("outdoor_lamps");

/**
 * How far some lamps shine at full brightness, in metres. The others light up their room. These
 * are nice to look at, but nobody reads next to them.
 */
export const SMALL_LIGHTS: Readonly<Record<string, number>> = {
  candles: 2.5,
  night_light: 1.4,
  salt_lamp: 2.2,
  lava_lamp: 1.8,
  light_curtain: 3,
  neon_sign: 2.6,
  light_panels: 3.2,
  led_strip: 3.2,
  led_bars: 2.6,
  tv_backlight: 2.8,
  under_bed_light: 2.4,
  shelf_lights: 2.6,
  under_cabinet_light: 2.8,
  picture_light: 2.4,
  grow_light: 2.2,
  window_star: 2.4,
  window_candles: 2.2,
  star_garland: 2.2,
  bollard_lamp: 3.5,
  stone_lantern: 2.6,
  lantern_group: 2.4,
  spot_light: 3.2,
  ground_spot: 1.8,
  ground_spots: 2.6,
  path_spikes: 3,
  solar_light: 1.6,
  step_lights: 2,
  deck_lights: 2.6,
  house_number_light: 2,
  up_down_light: 3,
  facade_light: 3,
  lit_planter: 2.6,
  light_cube: 2.6,
  tree_lights: 3.4,
  icicle_lights: 3.2,
  light_reindeer: 2.4,
};

const lamp: MakeParts = (w, d, h) => [
  round(0, 0, 0, w * 0.7, d * 0.7, 0.025, "dark"),
  round(0, 0, 0.02, 0.03, 0.03, h - 0.26, "dark"),
  round(0, 0, h - 0.28, w, d, 0.28, "shade", 0.62),
];

/** Points on the edge of a circle or an oval. */
const around = (
  count: number,
  w: number,
  d: number,
  make: (x: number, y: number, turn: number, i: number) => Part | Part[],
): Part[] =>
  times(count, (i) => {
    const a = (i / count) * 2 * Math.PI;
    return [make((Math.cos(a) * w) / 2, (Math.sin(a) * d) / 2, (a * 180) / Math.PI, i)].flat();
  });

/** A ring that lies flat, made of short pieces. */
const ring = (
  w: number,
  d: number,
  z: number,
  thick: number,
  h: number,
  tone: Tone = "shade",
  count = 28,
): Part[] => {
  const [rx, ry] = [(w - thick) / 2, (d - thick) / 2];
  const at = (i: number): [number, number] => {
    const a = (i / count) * 2 * Math.PI;
    return [Math.cos(a) * rx, Math.sin(a) * ry];
  };
  return times(count, (i) => {
    const [[x1, y1], [x2, y2]] = [at(i), at(i + 1)];
    const long = Math.hypot(x2 - x1, y2 - y1) * 1.06;
    const turn = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    return { ...box((x1 + x2) / 2, (y1 + y2) / 2, z, long, thick, h, tone, 0), turn };
  });
};

/** A frame that lies flat along the edges. */
const frame = (w: number, d: number, z: number, thick: number, h: number, tone: Tone): Part[] => [
  ...[-1, 1].map((i) => box(0, (i * (d - thick)) / 2, z, w, thick, h, tone, 0)),
  ...[-1, 1].map((i) => box((i * (w - thick)) / 2, 0, z, thick, d - 2 * thick, h, tone, 0)),
];

/** A frame on a wall. */
const upright = (
  w: number,
  h: number,
  y: number,
  thick: number,
  deep: number,
  tone: Tone,
): Part[] => [
  ...[0, h - thick].map((z) => box(0, y, z, w, deep, thick, tone, 0)),
  ...[-1, 1].map((i) => box((i * (w - thick)) / 2, y, thick, thick, deep, h - 2 * thick, tone, 0)),
];

/** A thin leg that leans, from one point to another. */
const lean = (
  [x1, y1, z1]: readonly [number, number, number],
  [x2, y2, z2]: readonly [number, number, number],
  size: number,
  tone: Tone,
  count = 6,
): Part[] =>
  times(count, (i) => {
    const t = (i + 0.5) / count;
    const each = (z2 - z1) / count;
    return box(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, z1 + i * each, size, size, each, tone, 0);
  });

/** What holds a lamp at the ceiling. */
const hangs = (h: number, from: number, tone: Tone = "dark"): Part[] => [
  round(0, 0, h - 0.03, 0.11, 0.11, 0.03, tone),
  rod(0, 0, from, h - 0.03 - from, 0.01, "dark"),
];

/** A lamp on a wall that shines up and down. */
const upDown: MakeParts = (w, d, h) => [
  box(0, -d / 2 + 0.01, h * 0.3, w * 0.5, 0.02, h * 0.4, "metal", 0),
  box(0, 0.01, h * 0.08, w, d - 0.02, h * 0.84, "main", 0.01),
  ...[0, h * 0.92].map((z) => box(0, 0.01, z, w * 0.8, (d - 0.02) * 0.8, h * 0.08, "shade", 0)),
];

/** A small spot in a ceiling. No ceiling is drawn, so one sees its light from above as well. */
const spot = (x: number, y: number, w: number, d: number, h: number): Part[] => [
  round(x, y, h * 0.2, w, d, h * 0.5, "main"),
  round(x, y, 0, w * 0.72, d * 0.72, h, "shade"),
];

/** Letters and signs from strokes on a grid. */
const strokes = (
  lines: readonly (readonly [x: number, z: number, w: number, h: number])[],
  y: number,
  tone: Tone,
): Part[] => lines.map(([x, z, w, h]) => box(x, y, z, w, 0.02, h, tone, 0));

/** Like a star made of paper, with points to all sides. */
const star = (x: number, y: number, z: number, size: number, tone: Tone = "shade"): Part[] => [
  ball(x, y, z + size * 0.25, size * 0.5, Math.min(0.12, size * 0.4), size * 0.5, tone),
  round(x, y, z + size * 0.62, size * 0.3, Math.min(0.1, size * 0.3), size * 0.38, tone, 0.05),
  round(x, y, z, size * 0.05, 0.02, size * 0.38, tone, 5),
  ...[-1, 1].flatMap((i) => [
    box(x + i * size * 0.27, y, z + size * 0.42, size * 0.18, 0.04, size * 0.18, tone, 0),
    box(x + i * size * 0.4, y, z + size * 0.46, size * 0.18, 0.03, size * 0.1, tone, 0),
  ]),
];

export const LAMPS: readonly FurnitureType[] = [
  // On the ceiling
  lamps.free(
    "ceiling_lamp",
    [0.5, 0.5, 0.14],
    (w, d, h) => [
      round(0, 0, h * 0.7, w * 0.72, d * 0.72, h * 0.3, "main"),
      round(0, 0, 0, w * 0.86, d * 0.86, h * 0.72, "shade", 1.12),
    ],
    2.36,
  ),
  lamps.free(
    "square_ceiling_lamp",
    [0.42, 0.42, 0.1],
    (w, d, h) => [
      box(0, 0, h * 0.7, w * 0.7, d * 0.7, h * 0.3, "main", 0.02),
      box(0, 0, 0, w, d, h * 0.72, "shade", 0.03),
    ],
    2.4,
  ),
  lamps.free(
    "ring_ceiling_lamp",
    [0.6, 0.6, 0.1],
    (w, d, h) => [
      round(0, 0, h * 0.5, w * 0.4, d * 0.4, h * 0.5, "main"),
      ...[0, 90].map((turn) => ({
        ...box(0, 0, h * 0.5, turn ? d * 0.94 : w * 0.94, 0.03, h * 0.2, "main", 0),
        turn,
      })),
      ...ring(w, d, 0, 0.06, h * 0.55),
    ],
    2.4,
  ),
  lamps.free(
    "three_globes",
    [0.5, 0.5, 0.24],
    (w, d, h) => [
      round(0, 0, h * 0.84, w * 0.5, d * 0.5, h * 0.16, "main"),
      ...around(3, w * 0.52, d * 0.52, (x, y) => [
        rod(x, y, h * 0.6, h * 0.26, 0.04, "metal"),
        ball(x, y, 0, w * 0.34, w * 0.34, h * 0.68, "shade"),
      ]),
    ],
    2.26,
  ),
  lamps.free(
    "led_panel",
    [0.6, 0.6, 0.04],
    (w, d, h) => [
      ...frame(w, d, 0, 0.02, h, "white"),
      box(0, 0, 0, w - 0.04, d - 0.04, h * 0.8, "shade", 0),
    ],
    2.46,
  ),
  lamps.free(
    "long_led_panel",
    [1.2, 0.3, 0.04],
    (w, d, h) => [
      ...frame(w, d, 0, 0.02, h, "white"),
      box(0, 0, 0, w - 0.04, d - 0.04, h * 0.8, "shade", 0),
    ],
    2.46,
  ),
  lamps.free(
    "tube_light",
    [1.2, 0.12, 0.09],
    (w, d, h) => [
      box(0, 0, h * 0.6, w, d, h * 0.4, "white", 0.01),
      ...[-1, 1].map((i) => box(i * (w / 2 - 0.02), 0, 0, 0.04, d * 0.6, h * 0.6, "white", 0)),
      box(0, 0, h * 0.08, w - 0.08, d * 0.36, h * 0.46, "shade", 0.015),
    ],
    2.41,
  ),
  lamps.free("recessed_spot", [0.12, 0.12, 0.05], (w, d, h) => spot(0, 0, w, d, h), 2.45),
  lamps.free(
    "recessed_spots",
    [2, 0.12, 0.05],
    (w, d, h) => row(Math.max(2, Math.round(w / 0.6)), w, (x) => spot(x, 0, d, d, h)),
    2.45,
  ),
  lamps.free(
    "spot_grid",
    [2, 2, 0.05],
    (w, d, h) =>
      row(Math.max(2, Math.round(w / 0.9)), w, (x) =>
        row(Math.max(2, Math.round(d / 0.9)), d, (y) => spot(x, y, 0.12, 0.12, h)),
      ),
    2.45,
  ),
  lamps.free(
    "spot_bar",
    [0.75, 0.14, 0.22],
    (w, d, h) => [
      box(0, 0, h * 0.86, w, d * 0.5, h * 0.14, "main", 0.01),
      ...row(3, w, (x) => [
        rod(x, 0, h * 0.62, h * 0.26, 0.02),
        round(x, 0, h * 0.08, d * 0.76, d * 0.76, h * 0.56, "main", 0.7),
        round(x, 0, 0, d * 0.68, d * 0.68, h * 0.08, "shade"),
      ]),
    ],
    2.28,
  ),
  lamps.free(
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
  lamps.free(
    "cove_light",
    [3, 3, 0.05],
    (w, d, h) => [
      ...frame(w, d, h * 0.3, 0.1, h * 0.7, "white"),
      ...frame(w - 0.2, d - 0.2, 0, 0.05, h * 0.6, "shade"),
    ],
    2.42,
  ),

  // Hanging
  lamps.free(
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
  lamps.free(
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
  lamps.free(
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
  lamps.free(
    "globe_pendant",
    [0.36, 0.36, 0.95],
    (w, d, h) => [
      ...hangs(h, h * 0.42),
      round(0, 0, h * 0.36, w * 0.3, d * 0.3, h * 0.07, "main"),
      ball(0, 0, 0, w, d, h * 0.38, "shade"),
    ],
    1.55,
  ),
  lamps.free(
    "dome_pendant",
    [0.6, 0.6, 0.95],
    (w, d, h) => [
      ...hangs(h, h * 0.42),
      round(0, 0, h * 0.34, w * 0.24, d * 0.24, h * 0.1, "main", 0.7),
      round(0, 0, h * 0.2, w * 0.78, d * 0.78, h * 0.15, "main", 0.4),
      round(0, 0, h * 0.05, w, d, h * 0.16, "main", 0.8),
      round(0, 0, h * 0.02, w * 0.84, d * 0.84, h * 0.04, "shade"),
    ],
    1.55,
  ),
  lamps.free(
    "drum_pendant",
    [0.6, 0.6, 0.85],
    (w, d, h) => [
      ...hangs(h, h * 0.34),
      round(0, 0, 0.01, w, d, h * 0.34, "shade"),
      ...[0, h * 0.34].flatMap((z) => ring(w + 0.01, d + 0.01, z, 0.02, 0.015, "main", 20)),
    ],
    1.65,
  ),
  lamps.free(
    "paper_lantern",
    [0.55, 0.55, 0.95],
    (w, d, h) => [
      ...hangs(h, h * 0.5),
      ball(0, 0, 0, w, d, h * 0.54, "shade"),
      ...times(5, (i) => {
        const t = (i + 1) / 6;
        const wide = Math.sqrt(1 - (2 * t - 1) ** 2) * 1.01;
        return round(0, 0, h * 0.54 * t, w * wide, d * wide, 0.006, "white");
      }),
    ],
    1.55,
  ),
  lamps.free(
    "woven_pendant",
    [0.55, 0.55, 0.95],
    (w, d, h) => [
      ...hangs(h, h * 0.44),
      ball(0, 0, h * 0.1, w * 0.5, d * 0.5, h * 0.26, "shade"),
      ...times(6, (i) => {
        const wide = [0.8, 0.96, 1, 0.92, 0.72, 0.42][i]!;
        return ring(w * wide, d * wide, h * (0.02 + i * 0.075), 0.025, h * 0.03, "wood", 14);
      }),
    ],
    1.55,
  ),
  lamps.free(
    "bare_bulb",
    [0.12, 0.12, 0.8],
    (w, d, h) => [
      ...hangs(h, h * 0.28),
      round(0, 0, h * 0.2, w * 0.4, d * 0.4, h * 0.1, "main"),
      ball(0, 0, 0, w, d, h * 0.22, "shade"),
    ],
    1.7,
  ),
  lamps.free(
    "bedside_pendant",
    [0.16, 0.16, 1.4],
    (w, d, h) => [
      ...hangs(h, h * 0.2),
      round(0, 0, h * 0.18, w * 0.6, d * 0.6, h * 0.05, "main"),
      round(0, 0, 0, w, d, h * 0.18, "shade", 0.7),
    ],
    1.1,
  ),
  lamps.free(
    "linear_pendant",
    [1.3, 0.07, 0.95],
    (w, d, h) => [
      box(0, 0, h - 0.03, w * 0.5, d * 0.9, 0.03, "main", 0.01),
      ...[-1, 1].map((i) => rod(i * w * 0.2, 0, 0.07, h - 0.1, 0.008, "dark")),
      box(0, 0, 0.03, w, d * 0.5, 0.05, "main", 0.01),
      box(0, 0, 0, w - 0.03, d, 0.04, "shade", 0),
    ],
    1.55,
  ),
  lamps.free(
    "ring_pendant",
    [0.75, 0.75, 0.95],
    (w, d, h) => [
      round(0, 0, h - 0.03, 0.16, 0.16, 0.03, "main"),
      ...around(3, w * 0.12, d * 0.12, (x, y) =>
        lean([x * 7.6, y * 7.6, 0.05], [x, y, h - 0.03], 0.007, "dark"),
      ),
      ...ring(w - 0.02, d - 0.02, 0.03, 0.015, 0.03, "main"),
      ...ring(w, d, 0, 0.05, 0.035),
    ],
    1.55,
  ),
  lamps.free(
    "double_ring_pendant",
    [0.85, 0.85, 1.05],
    (w, d, h) => [
      round(0, 0, h - 0.03, 0.18, 0.18, 0.03, "main"),
      ...around(3, w * 0.12, d * 0.12, (x, y) =>
        lean([x * 7.6, y * 7.6, 0.05], [x, y, h - 0.03], 0.007, "dark", 7),
      ),
      ...ring(w, d, 0, 0.045, 0.05),
      ...ring(w * 0.6, d * 0.6, h * 0.28, 0.045, 0.05, "shade", 20),
    ],
    1.45,
  ),
  lamps.free(
    "cluster_pendant",
    [0.6, 0.6, 1.1],
    (w, d, h) => [
      round(0, 0, h - 0.03, w * 0.6, d * 0.6, 0.03, "main"),
      ...around(5, w * 0.62, d * 0.62, (x, y, _turn, i) => {
        const z = h * [0, 0.3, 0.12, 0.42, 0.2][i]!;
        return [
          rod(x, y, z + 0.16, h - 0.19 - z, 0.008, "dark"),
          round(x, y, z + 0.14, 0.05, 0.05, 0.05, "main"),
          ball(x, y, z, 0.16, 0.16, 0.16, "shade"),
        ];
      }),
    ],
    1.4,
  ),
  lamps.free(
    "globe_chandelier",
    [0.9, 0.9, 0.75],
    (w, d, h) => [
      ...hangs(h, h * 0.4, "main"),
      ball(0, 0, h * 0.24, 0.12, 0.12, 0.12, "main"),
      ...around(6, w * 0.44, d * 0.44, (x, y, turn, i) => ({
        ...box(x, y, h * (i % 2 ? 0.38 : 0.26), w * 0.42, 0.018, 0.018, "main", 0),
        turn,
      })),
      ...around(6, w * 0.84, d * 0.84, (x, y, _turn, i) =>
        ball(x, y, h * (i % 2 ? 0.3 : 0.18), 0.15, 0.15, 0.15, "shade"),
      ),
    ],
    1.75,
  ),

  // On a wall
  lamps.wall(
    "wall_lamp",
    [0.2, 0.22, 0.3],
    (w, d, h) => [
      box(0, -d / 2 + 0.015, h * 0.2, 0.1, 0.03, h * 0.6, "main", 0.01),
      box(0, -d * 0.1, h * 0.46, 0.02, d * 0.6, 0.02, "metal", 0),
      round(0, d * 0.12, h * 0.1, w * 0.8, w * 0.8, h * 0.8, "shade", 0.8),
    ],
    1.6,
  ),
  lamps.wall("up_down_light", [0.1, 0.12, 0.24], upDown, 1.6),
  lamps.wall(
    "globe_wall_lamp",
    [0.18, 0.22, 0.26],
    (w, d, h) => [
      round(0, -d / 2 + 0.04, h * 0.2, w * 0.5, 0.04, h * 0.34, "main"),
      box(0, -d * 0.14, h * 0.32, 0.02, d * 0.5, 0.02, "main", 0),
      round(0, d * 0.09, h * 0.24, w * 0.4, w * 0.4, h * 0.12, "main"),
      ball(0, d * 0.09, h * 0.32, w * 0.96, w * 0.96, h * 0.68, "shade"),
    ],
    1.6,
  ),
  lamps.wall(
    "swing_arm_lamp",
    [0.18, 0.5, 0.34],
    (w, d, h) => [
      box(0, -d / 2 + 0.015, h * 0.2, 0.08, 0.03, h * 0.5, "main", 0.01),
      box(0, -d * 0.12, h * 0.6, 0.018, d * 0.7, 0.018, "metal", 0),
      rod(0, d / 2 - w / 2, h * 0.5, h * 0.18, 0.02),
      round(0, d / 2 - w / 2, 0, w, w, h * 0.54, "shade", 0.6),
    ],
    1.2,
  ),
  lamps.wall(
    "picture_light",
    [0.45, 0.18, 0.12],
    (w, d, h) => [
      box(0, -d / 2 + 0.01, 0, 0.08, 0.02, h * 0.6, "main", 0),
      box(0, -d * 0.1, h * 0.5, 0.015, d * 0.7, 0.015, "main", 0),
      box(0, d * 0.22, h * 0.45, w, d * 0.2, h * 0.45, "main", 0.02),
      box(0, d * 0.3, h * 0.36, w * 0.94, d * 0.36, h * 0.1, "shade", 0),
    ],
    1.85,
  ),
  lamps.wall(
    "mirror_light",
    [0.6, 0.1, 0.08],
    (w, d, h) => [
      box(0, -d / 2 + 0.015, 0, w * 0.4, 0.03, h, "metal", 0),
      box(0, -d * 0.1, h * 0.36, w * 0.1, d * 0.6, h * 0.26, "metal", 0),
      box(0, d * 0.22, h * 0.12, w, d * 0.5, h * 0.76, "shade", 0.02),
    ],
    1.95,
  ),
  lamps.wall(
    "mirror_with_light",
    [0.8, 0.05, 0.8],
    (w, d, h) => [
      box(0, -d * 0.2, 0, w, d * 0.6, h, "metal", 0),
      box(0, d * 0.12, 0.07, w - 0.14, d * 0.2, h - 0.14, "glass", 0),
      ...upright(w - 0.05, h, d * 0.2, 0.045, d * 0.4, "shade"),
    ],
    1.1,
  ),
  lamps.wall(
    "mirror_with_bulbs",
    [0.8, 0.12, 0.75],
    (w, d, h) => [
      box(0, -d * 0.3, 0, w, d * 0.4, h, "main", 0.01),
      box(0, -d * 0.06, 0.11, w - 0.22, d * 0.1, h - 0.22, "glass", 0),
      ...[-1, 1].flatMap((i) =>
        times(5, (j) =>
          ball(
            i * (w / 2 - 0.055),
            d * 0.12,
            0.03 + j * ((h - 0.13) / 4),
            0.07,
            0.07,
            0.07,
            "shade",
          ),
        ),
      ),
      ...row(4, w - 0.24, (x) => ball(x, d * 0.12, h - 0.1, 0.07, 0.07, 0.07, "shade")),
    ],
    0.85,
  ),
  lamps.wall(
    "light_panels",
    [1, 0.04, 0.75],
    (w, d, h) =>
      (
        [
          [0, 0],
          [0, 1],
          [1, 1],
          [1, 2],
          [2, 1],
          [2, 0],
          [3, 2],
          [3, 1],
        ] as const
      ).map(([i, j]) =>
        box(
          -w / 2 + (w / 4) * (i + 0.5),
          0,
          (h / 3) * j,
          w / 4 - 0.015,
          d,
          h / 3 - 0.015,
          "shade",
          0,
        ),
      ),
    1.2,
  ),
  lamps.wall(
    "neon_sign",
    [0.9, 0.06, 0.45],
    (w, d, h) => {
      const [t, y] = [0.025, d * 0.2];
      const tall = h * 0.6;
      const low = h * 0.2;
      return [
        box(0, -d * 0.3, 0, w, d * 0.3, h, "dark", 0),
        // "HI", and a line below
        ...strokes(
          [
            [-w * 0.24, low, t, tall],
            [-w * 0.04, low, t, tall],
            [-w * 0.14, low + tall / 2, w * 0.2, t],
            [w * 0.2, low, t, tall],
            [w * 0.2, low, w * 0.12, t],
            [w * 0.2, low + tall - t, w * 0.12, t],
            [0, h * 0.08, w * 0.7, t],
          ],
          y,
          "shade",
        ),
      ];
    },
    1.4,
  ),
  lamps.wall(
    "led_wall_bar",
    [0.05, 0.06, 1.2],
    (w, d, h) => [
      box(0, -d * 0.25, 0, w, d * 0.5, h, "main", 0),
      box(0, d * 0.2, 0.02, w * 0.6, d * 0.4, h - 0.04, "shade", 0.01),
    ],
    0.7,
  ),
  lamps.wall(
    "night_light",
    [0.07, 0.06, 0.1],
    (w, d, h) => [
      box(0, -d * 0.2, 0, w, d * 0.6, h, "white", 0.01),
      box(0, d * 0.22, h * 0.25, w * 0.8, d * 0.5, h * 0.7, "shade", 0.02),
    ],
    0.3,
  ),

  // Strips, and light in other furniture
  lamps.wall(
    "led_strip",
    [2, 0.03, 0.03],
    (w, d, h) => [
      box(0, -d * 0.35, 0, w, d * 0.3, h, "white", 0),
      box(0, d * 0.15, h * 0.1, w, d * 0.7, h * 0.8, "shade", 0),
    ],
    2.4,
  ),
  lamps.wall(
    "led_bars",
    [1.7, 0.08, 0.32],
    (w, d, h) =>
      [-1, 1].flatMap((i) => [
        box((i * (w - 0.08)) / 2, 0, 0, 0.08, d, 0.02, "dark", 0),
        box((i * (w - 0.04)) / 2, -d * 0.15, 0.02, 0.04, d * 0.4, h - 0.02, "dark", 0),
        box((i * (w - 0.04)) / 2, d * 0.15, 0.03, 0.03, d * 0.3, h - 0.04, "shade", 0),
      ]),
    0.45,
  ),
  lamps.wall(
    "tv_backlight",
    [1.4, 0.03, 0.8],
    (w, d, h) => upright(w, h, 0, 0.04, d, "shade"),
    0.92,
  ),
  lamps.wall(
    "under_cabinet_light",
    [1.2, 0.06, 0.025],
    (w, d, h) => [
      box(0, -d * 0.25, 0, w, d * 0.5, h, "metal", 0),
      box(0, d * 0.25, 0, w - 0.02, d * 0.5, h * 0.8, "shade", 0),
    ],
    1.42,
  ),
  lamps.free("under_bed_light", [1.7, 2.1, 0.04], (w, d, h) => frame(w, d, 0, 0.04, h, "shade")),
  lamps.wall("shelf_lights", [1, 0.32, 1.8], (w, d, h) => [
    box(0, -d / 2 + 0.01, 0, w, 0.02, h, "main", 0),
    ...[-1, 1].map((i) => box((i * (w - 0.03)) / 2, 0, 0, 0.03, d, h, "main", 0)),
    ...times(5, (i) => box(0, 0, (i * (h - 0.03)) / 4, w, d, 0.03, "main", 0)),
    ...times(4, (i) =>
      box(0, d / 2 - 0.01, ((i + 1) * (h - 0.03)) / 4 - 0.02, w - 0.06, 0.03, 0.02, "shade", 0),
    ),
    ...row(4, w - 0.1, (x, _each, i) =>
      round(x, 0.02, 0.03 + ((i * 3) % 4) * ((h - 0.03) / 4), 0.12, 0.12, 0.18, "wood", 0.7),
    ),
  ]),
  lamps.wall("lit_cabinet", [0.9, 0.4, 1.9], (w, d, h) => [
    box(0, -d / 2 + 0.01, 0, w, 0.02, h, "main", 0),
    ...[-1, 1].map((i) => box((i * (w - 0.03)) / 2, 0, 0, 0.03, d, h, "main", 0)),
    box(0, 0, 0, w, d, 0.35, "main", 0),
    box(0, 0, h - 0.05, w, d, 0.05, "main", 0),
    ...times(3, (i) => box(0, 0, 0.72 + i * 0.37, w - 0.06, d - 0.06, 0.015, "glass", 0)),
    ...[-1, 1].map((i) =>
      box((i * (w - 0.09)) / 2, d / 2 - 0.005, 0.36, 0.025, 0.025, h - 0.42, "shade", 0),
    ),
    box(0, d / 2 - 0.005, h - 0.085, w - 0.1, 0.025, 0.025, "shade", 0),
    ...row(3, w - 0.16, (x, _each, i) => pot(x, 0, 0.36 + i * 0.37, 0.1, 0.1, 0.14, "white")),
    box(0, d / 2 - 0.01, 0.36, w - 0.06, 0.012, h - 0.42, "glass", 0),
  ]),
  lamps.wall("grow_light", [0.7, 0.3, 0.6], (w, d, h) => [
    pot(0, 0, 0, w * 0.96, d * 0.9, 0.12, "white"),
    ...row(3, w * 0.84, (x) => leaves(0.2, 0.2, 0.1, 0.2).map((p) => ({ ...p, x: p.x + x }))),
    ...[-1, 1].map((i) => rod((i * (w - 0.04)) / 2, 0, 0, h - 0.03, 0.018)),
    box(0, 0, h - 0.05, w, 0.09, 0.05, "white", 0),
    box(0, 0, h - 0.065, w - 0.06, 0.07, 0.015, "violet", 0),
  ]),

  // On the floor
  lamps.free("floor_lamp", [0.4, 0.4, 1.6], lamp),
  lamps.free("arc_lamp", [0.4, 1.5, 1.95], (w, d, h) => [
    round(0, -d / 2 + 0.17, 0, 0.34, 0.34, 0.05, "dark"),
    round(0, -d / 2 + 0.17, 0.05, 0.035, 0.035, h - 0.1, "metal"),
    box(0, -0.02, h - 0.06, 0.03, d - 0.3, 0.03, "metal", 0),
    round(0, d / 2 - w / 2, h - 0.3, w, w, 0.24, "shade", 0.4),
  ]),
  lamps.free("tripod_lamp", [0.6, 0.6, 1.5], (w, d, h) => [
    ...around(3, w * 0.92, d * 0.92, (x, y) =>
      lean([x, y, 0], [x * 0.08, y * 0.08, h * 0.74], 0.03, "wood", 9),
    ),
    round(0, 0, h * 0.72, w * 0.76, d * 0.76, h * 0.28, "shade", 0.78),
  ]),
  lamps.free("uplighter", [0.34, 0.34, 1.8], (w, d, h) => [
    round(0, 0, 0, w * 0.86, d * 0.86, 0.025, "main"),
    rod(0, 0, 0.02, h * 0.9, 0.03, "main"),
    round(0, 0, h * 0.9, w * 0.4, d * 0.4, h * 0.08, "main", 2.5),
    round(0, 0, h * 0.98, w * 0.92, d * 0.92, h * 0.02, "shade"),
  ]),
  lamps.free("reading_lamp", [0.26, 0.5, 1.35], (w, d, h) => [
    round(0, -d / 2 + w / 2, 0, w, w, 0.025, "main"),
    rod(0, -d / 2 + w / 2, 0.02, h * 0.92, 0.022, "main"),
    box(0, 0, h * 0.92, 0.02, d - w, 0.02, "main", 0),
    round(0, d / 2 - 0.09, h * 0.78, 0.17, 0.17, h * 0.17, "main", 0.45),
    round(0, d / 2 - 0.09, h * 0.77, 0.15, 0.15, 0.015, "shade"),
  ]),
  lamps.free("globes_floor_lamp", [0.46, 0.46, 1.65], (w, d, h) => [
    round(0, 0, 0, w * 0.64, d * 0.64, 0.025, "main"),
    rod(0, 0, 0.02, h * 0.84, 0.022, "main"),
    ball(0, 0, h - 0.22, 0.2, 0.2, 0.2, "shade"),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.14, 0, h * (i < 0 ? 0.5 : 0.7), w * 0.3, 0.016, 0.016, "main", 0),
      ball(i * (w / 2 - 0.09), 0, h * (i < 0 ? 0.5 : 0.7), 0.17, 0.17, 0.17, "shade"),
    ]),
  ]),
  lamps.free("shelf_floor_lamp", [0.34, 0.34, 1.6], (w, d, h) => [
    ...four((i, j) => box((i * (w - 0.03)) / 2, (j * (d - 0.03)) / 2, 0, 0.03, 0.03, h, "wood", 0)),
    ...[0.02, 0.22, 0.42].map((t) => box(0, 0, h * t, w, d, 0.02, "wood", 0)),
    box(0, 0, h * 0.62, w - 0.05, d - 0.05, h * 0.36, "shade", 0),
    box(0, 0, h - 0.02, w, d, 0.02, "wood", 0),
  ]),
  lamps.free("column_lamp", [0.28, 0.28, 1.25], (w, d, h) => [
    box(0, 0, 0, w, d, 0.03, "wood", 0),
    box(0, 0, 0.03, w * 0.92, d * 0.92, h - 0.05, "shade", 0),
    ...times(4, (i) =>
      box(0, 0, 0.03 + ((i + 1) * (h - 0.05)) / 5, w * 0.94, d * 0.94, 0.012, "wood", 0),
    ),
    box(0, 0, h - 0.02, w, d, 0.02, "wood", 0),
  ]),
  lamps.free("corner_light", [0.24, 0.24, 1.5], (w, d, h) => [
    ...[0, 1].map((i) =>
      i
        ? box(-w * 0.46, 0, 0, w * 0.08, d, 0.02, "main", 0)
        : box(0, -d * 0.46, 0, w, d * 0.08, 0.02, "main", 0),
    ),
    box(-w * 0.42, -d * 0.42, 0.02, 0.035, 0.035, h - 0.02, "main", 0),
    box(-w * 0.42 + 0.03, -d * 0.42 + 0.03, 0.03, 0.04, 0.04, h - 0.03, "shade", 0),
  ]),

  // On a table
  lamps.free(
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
  lamps.free("side_table_lamp", [0.45, 0.45, 0.98], (w, d, h) => [
    ...roundTable(w, d, h * 0.53),
    round(0, 0, h * 0.53, 0.12, 0.12, h * 0.2, "main"),
    round(0, 0, h * 0.72, w * 0.7, d * 0.7, h * 0.28, "shade", 0.65),
  ]),
  lamps.free(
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
  lamps.free(
    "globe_table_lamp",
    [0.24, 0.24, 0.3],
    (w, d, h) => [
      round(0, 0, 0, w * 0.6, d * 0.6, h * 0.2, "main"),
      ball(0, 0, h * 0.16, w, d, h * 0.84, "shade"),
    ],
    0.75,
  ),
  lamps.free(
    "mushroom_lamp",
    [0.32, 0.32, 0.36],
    (w, d, h) => [
      round(0, 0, 0, w * 0.6, d * 0.6, h * 0.55, "main", 0.5),
      round(0, 0, h * 0.48, w, d, h * 0.26, "shade", 0.86),
      round(0, 0, h * 0.74, w * 0.86, d * 0.86, h * 0.26, "shade", 0.35),
    ],
    0.75,
  ),
  lamps.free(
    "bankers_lamp",
    [0.34, 0.2, 0.38],
    (w, d, h) => [
      round(0, 0, 0, w * 0.5, d * 0.86, h * 0.08, "main"),
      rod(0, -d * 0.16, h * 0.06, h * 0.72, 0.02, "main"),
      box(0, 0, h * 0.68, w * 0.94, d * 0.8, h * 0.06, "shade", 0.02),
      box(0, 0, h * 0.74, w, d * 0.9, h * 0.13, "green", 0.03),
      box(0, 0, h * 0.87, w * 0.94, d * 0.56, h * 0.13, "green", 0.03),
    ],
    0.75,
  ),
  lamps.free(
    "salt_lamp",
    [0.19, 0.17, 0.28],
    (w, d, h) => [
      round(0, 0, 0, w * 0.8, d * 0.8, h * 0.12, "wood"),
      round(0, 0, h * 0.12, w * 0.72, d * 0.72, h * 0.34, "fire", 1.36),
      round(w * 0.02, 0, h * 0.46, w * 0.96, d * 0.96, h * 0.3, "fire", 0.7),
      round(-w * 0.03, 0, h * 0.76, w * 0.64, d * 0.64, h * 0.24, "fire", 0.4),
    ],
    0.75,
  ),
  lamps.free(
    "lava_lamp",
    [0.13, 0.13, 0.42],
    (w, d, h) => [
      round(0, 0, 0, w, d, h * 0.16, "metal", 0.6),
      round(0, 0, h * 0.16, w * 0.62, d * 0.62, h * 0.1, "metal", 1.5),
      round(0, 0, h * 0.26, w * 0.94, d * 0.94, h * 0.56, "shade", 0.56),
      round(0, 0, h * 0.82, w * 0.52, d * 0.52, h * 0.18, "metal", 0.6),
    ],
    0.75,
  ),
  lamps.free(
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

  // For the dark season
  lamps.wall(
    "window_star",
    [0.5, 0.16, 0.6],
    (w, _d, h) => [
      rod(0, 0, h * 0.8, h * 0.2, 0.008, "dark"),
      ...star(0, 0, 0, Math.min(w, h * 0.84)),
    ],
    1.3,
  ),
  lamps.wall(
    "window_candles",
    [0.45, 0.08, 0.34],
    (w, d, h) => [
      box(0, 0, 0, w * 0.96, d, h * 0.08, "main", 0),
      ...row(7, w * 0.96, (x, _each, i) => {
        const high = h * (0.24 + 0.4 * Math.sin(((i + 0.5) / 7) * Math.PI));
        return [
          box(x, 0, h * 0.08, 0.018, d * 0.4, high, "main", 0),
          round(x, 0, h * 0.08 + high, 0.018, 0.018, h * 0.14, "white"),
          ball(x, 0, h * 0.21 + high, 0.024, 0.024, h * 0.13, "shade"),
        ];
      }),
    ],
    0.9,
  ),
  lamps.wall(
    "light_curtain",
    [1.5, 0.04, 1.9],
    (w, d, h) => [
      box(0, 0, h - 0.02, w, d * 0.5, 0.02, "dark", 0),
      ...row(Math.min(9, Math.max(3, Math.round(w / 0.24))), w, (x, _each, i) => [
        rod(x, 0, h * 0.06, h * 0.94 - 0.02, 0.005, "dark"),
        ...times(7, (j) =>
          ball(x, 0, h * (0.05 + 0.125 * j + 0.05 * (i % 2)), 0.035, 0.035, 0.035, "shade"),
        ),
      ]),
    ],
    0.55,
  ),
  lamps.wall(
    "star_garland",
    [1.6, 0.05, 0.4],
    (w, d, h) =>
      row(7, w, (x, each) => {
        const t = (x / w) * 2;
        const z = h * (0.5 + t * t * 0.42);
        return [
          box(x, -d * 0.2, z, each, 0.008, 0.008, "dark", 0),
          rod(x, 0, z - h * 0.16, h * 0.16, 0.005, "dark"),
          box(x, 0, z - h * 0.4, each * 0.4, 0.02, h * 0.09, "shade", 0),
          box(x, 0, z - h * 0.48, each * 0.14, 0.025, h * 0.26, "shade", 0),
        ];
      }),
    1.7,
  ),
];

export const OUTDOOR_LAMPS: readonly FurnitureType[] = [
  // At the house
  outside.wall(
    "wall_lantern",
    [0.2, 0.26, 0.42],
    (w, d, h) => [
      box(0, -d / 2 + 0.015, h * 0.3, w * 0.5, 0.03, h * 0.5, "main", 0.01),
      box(0, -d * 0.18, h * 0.86, 0.02, d * 0.6, 0.02, "main", 0),
      box(0, d * 0.12, h * 0.02, w * 0.72, w * 0.72, h * 0.06, "main", 0),
      box(0, d * 0.12, h * 0.08, w * 0.6, w * 0.6, h * 0.56, "shade", 0),
      ...four((i, j) =>
        box(i * w * 0.3, d * 0.12 + j * w * 0.3, h * 0.08, 0.012, 0.012, h * 0.56, "main", 0),
      ),
      round(0, d * 0.12, h * 0.64, w, w, h * 0.22, "main", 0.2),
    ],
    1.7,
  ),
  outside.wall("facade_light", [0.11, 0.13, 0.26], upDown, 1.8),
  outside.wall(
    "round_wall_light",
    [0.26, 0.1, 0.26],
    (w, d, h) => [
      box(0, -d * 0.4, h * 0.3, w * 0.4, d * 0.2, h * 0.4, "main", 0),
      ball(0, d * 0.08, h * 0.02, w * 0.96, d * 0.84, h * 0.96, "shade"),
    ],
    1.8,
  ),
  outside.wall(
    "floodlight",
    [0.26, 0.2, 0.26],
    (w, d, h) => [
      box(0, -d / 2 + 0.02, h * 0.3, w * 0.4, 0.04, h * 0.4, "dark", 0),
      box(0, -d * 0.1, h * 0.44, w * 0.2, d * 0.5, 0.04, "dark", 0),
      box(0, d * 0.22, h * 0.24, w, d * 0.34, h * 0.68, "main", 0),
      box(0, d * 0.42, h * 0.3, w * 0.86, d * 0.08, h * 0.56, "shade", 0),
      ball(0, d * 0.2, 0, 0.07, 0.07, h * 0.24, "dark"),
    ],
    2.2,
  ),
  outside.wall(
    "house_number_light",
    [0.32, 0.07, 0.24],
    (w, d, h) => [
      box(0, -d * 0.25, 0, w, d * 0.5, h, "main", 0),
      box(0, d * 0.05, h * 0.06, w * 0.92, d * 0.16, h * 0.88, "shade", 0),
      ...strokes(
        [
          [-w * 0.2, h * 0.2, 0.02, h * 0.6],
          [w * 0.08, h * 0.2, 0.02, h * 0.3],
          [w * 0.24, h * 0.5, 0.02, h * 0.3],
          ...[0.2, 0.47, 0.73].map((z) => [w * 0.16, h * z, w * 0.2, 0.02] as const),
        ],
        d * 0.2,
        "dark",
      ),
    ],
    1.6,
  ),
  outside.free(
    "porch_light",
    [0.28, 0.28, 0.12],
    (w, d, h) => [
      round(0, 0, h * 0.8, w * 0.7, d * 0.7, h * 0.2, "main"),
      ball(0, 0, 0, w, d, h * 0.94, "shade"),
    ],
    2.34,
  ),
  outside.wall(
    "step_lights",
    [1.2, 0.03, 0.08],
    (w, d, h) =>
      row(Math.max(1, Math.round(w / 0.6)), w, (x) => [
        box(x, -d * 0.2, 0, 0.2, d * 0.6, h, "main", 0),
        box(x, d * 0.2, h * 0.3, 0.16, d * 0.5, h * 0.4, "shade", 0),
      ]),
    0.12,
  ),
  outside.wall(
    "icicle_lights",
    [4, 0.06, 0.5],
    (w, _d, h) => [
      box(0, 0, h - 0.015, w, 0.015, 0.015, "dark", 0),
      ...row(Math.min(20, Math.max(5, Math.round(w / 0.25))), w, (x, _each, i) => {
        const count = [3, 2, 4, 1, 3][i % 5]!;
        const low = h * (0.94 - count * 0.22);
        return [
          rod(x, 0, low, h - 0.015 - low, 0.005, "dark"),
          ...times(count, (j) => ball(x, 0, low + j * h * 0.22, 0.05, 0.05, 0.05, "shade")),
        ];
      }),
    ],
    2,
  ),

  // Along a path
  outside.free("garden_lamp", [0.2, 0.2, 0.9], (w, d, h) => [
    round(0, 0, 0, w * 0.4, d * 0.4, h * 0.78, "dark"),
    round(0, 0, h * 0.78, w * 0.8, d * 0.8, h * 0.16, "shade"),
    round(0, 0, h * 0.94, w, d, h * 0.06, "dark"),
  ]),
  outside.free("bollard_lamp", [0.18, 0.18, 0.65], (w, d, h) => [
    box(0, 0, 0, w * 0.8, d * 0.8, h * 0.74, "dark", 0.02),
    box(0, 0, h * 0.74, w * 0.72, d * 0.72, h * 0.18, "shade", 0.02),
    box(0, 0, h * 0.92, w, d, h * 0.08, "dark", 0.02),
  ]),
  outside.free("light_column", [0.18, 0.18, 1.1], (w, d, h) => [
    round(0, 0, 0, w, d, 0.04, "dark"),
    round(0, 0, 0.04, w * 0.86, d * 0.86, h - 0.08, "shade"),
    round(0, 0, h - 0.04, w, d, 0.04, "dark"),
  ]),
  outside.free("path_spikes", [2.4, 0.16, 0.42], (w, d, h) =>
    row(Math.max(2, Math.round(w / 0.6)), w, (x) => [
      rod(x, 0, 0, h * 0.7, 0.02, "dark"),
      round(x, 0, h * 0.66, d * 0.62, d * 0.62, h * 0.18, "shade"),
      round(x, 0, h * 0.84, d, d, h * 0.16, "main", 0.3),
    ]),
  ),
  outside.free("solar_light", [0.14, 0.14, 0.4], (w, d, h) => [
    rod(0, 0, 0, h * 0.5, 0.02, "metal"),
    round(0, 0, h * 0.48, w * 0.6, d * 0.6, h * 0.34, "shade", 1.4),
    round(0, 0, h * 0.82, w, d, h * 0.1, "metal"),
    box(0, 0, h * 0.92, w * 0.6, d * 0.6, h * 0.04, "screen", 0),
  ]),
  outside.free("ground_spot", [0.16, 0.16, 0.03], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.7, "metal"),
    round(0, 0, h * 0.7, w * 0.72, d * 0.72, h * 0.3, "shade"),
  ]),
  outside.free("ground_spots", [3, 0.14, 0.03], (w, d, h) =>
    row(Math.max(2, Math.round(w / 0.75)), w, (x) => [
      round(x, 0, 0, d, d, h * 0.7, "metal"),
      round(x, 0, h * 0.7, d * 0.72, d * 0.72, h * 0.3, "shade"),
    ]),
  ),
  outside.free("deck_lights", [3, 2.4, 0.025], (w, d, h) =>
    around(8, w - 0.12, d - 0.12, (x, y) => {
      // On the edges, not on an oval.
      const [ex, ey] = [w / 2 - 0.06, d / 2 - 0.06];
      const k = Math.min(ex / Math.max(1e-6, Math.abs(x)), ey / Math.max(1e-6, Math.abs(y)));
      return [
        round(x * k, y * k, 0, 0.1, 0.1, h * 0.6, "metal"),
        round(x * k, y * k, h * 0.6, 0.075, 0.075, h * 0.4, "shade"),
      ];
    }),
  ),

  // High ones
  outside.free("lamp_post", [0.42, 0.42, 2.3], (w, d, h) => [
    round(0, 0, 0, w * 0.6, d * 0.6, h * 0.1, "main", 0.6),
    rod(0, 0, h * 0.08, h * 0.72, 0.06, "main"),
    round(0, 0, h * 0.78, w * 0.34, d * 0.34, h * 0.03, "main", 1.5),
    round(0, 0, h * 0.8, w * 0.56, d * 0.56, h * 0.12, "shade", 1.4),
    round(0, 0, h * 0.92, w, d, h * 0.08, "main", 0.15),
  ]),
  outside.free("double_lamp_post", [1, 0.36, 2.4], (w, d, h) => [
    round(0, 0, 0, d * 0.7, d * 0.7, h * 0.1, "main", 0.6),
    rod(0, 0, h * 0.08, h * 0.84, 0.06, "main"),
    box(0, 0, h * 0.9, w - d, 0.04, 0.04, "main", 0),
    ...[-1, 1].flatMap((i) => [
      rod((i * (w - d)) / 2, 0, h * 0.86, h * 0.06, 0.03, "main"),
      ball((i * (w - d)) / 2, 0, h * 0.72, d * 0.92, d * 0.92, h * 0.15, "shade"),
    ]),
  ]),
  outside.free("street_light", [0.26, 1.5, 4], (w, d, h) => [
    round(0, -d / 2 + 0.12, 0, 0.22, 0.22, h * 0.12, "main"),
    round(0, -d / 2 + 0.12, h * 0.1, 0.12, 0.12, h * 0.87, "main", 0.7),
    box(0, -d * 0.04, h * 0.965, 0.06, d * 0.8, 0.05, "main", 0),
    box(0, d * 0.3, h * 0.95, w, d * 0.4, h * 0.03, "main", 0),
    box(0, d * 0.3, h * 0.94, w * 0.8, d * 0.34, h * 0.012, "shade", 0),
  ]),

  // For evenings outside
  outside.free("string_lights", [4, 0.14, 2.4], (w, d, h) => [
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
  outside.free("light_canopy", [4, 4, 2.5], (w, d, h) => [
    ...four((i, j) => box(i * (w / 2 - 0.05), j * (d / 2 - 0.05), 0, 0.08, 0.08, h, "wood", 0)),
    ...[-1, 1].flatMap((side) =>
      row(11, w - 0.2, (x, each) => {
        // From corner to corner, hanging down a little in the middle.
        const t = (x / (w - 0.2)) * 2;
        const y = side * t * (d / 2 - 0.1);
        const z = h * (0.84 + t * t * 0.13);
        const long = each * Math.hypot(1, (d - 0.2) / (w - 0.2));
        const turn = (Math.atan2(side * (d - 0.2), w - 0.2) * 180) / Math.PI;
        return [
          { ...box(x, y, z, long, 0.012, 0.012, "dark", 0), turn },
          ball(x, y, z - 0.12, 0.09, 0.09, 0.12, "shade"),
        ];
      }),
    ),
  ]),
  outside.free("garden_torches", [1.2, 0.3, 1.5], (w, d, h) =>
    row(3, w, (x) => [
      rod(x, 0, 0, h * 0.76, 0.04, "wood"),
      round(x, 0, h * 0.72, d * 0.3, d * 0.3, h * 0.14, "dark", 1.4),
      ball(x, 0, h * 0.84, d * 0.28, d * 0.28, h * 0.16, "fire"),
    ]),
  ),
  outside.free("lantern_group", [0.7, 0.5, 0.6], (w, d, h) =>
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
  outside.free("stone_lantern", [0.5, 0.5, 1.1], (w, d, h) => [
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
  outside.free("ball_lamps", [1.5, 1, 0.5], (w, d, h) => [
    ball(-w * 0.32, -d * 0.1, 0, h, h, h, "white"),
    ball(w * 0.12, d * 0.22, 0, h * 0.72, h * 0.72, h * 0.72, "white"),
    ball(w * 0.34, -d * 0.2, 0, h * 0.54, h * 0.54, h * 0.54, "white"),
  ]),
  outside.free("spot_light", [0.2, 0.25, 0.35], (w, d, h) => [
    rod(0, -d * 0.2, 0, h * 0.7, 0.03, "main"),
    { ...round(0, 0, h * 0.6, w * 0.8, d * 0.9, h * 0.4, "main"), shape: "box" as const, r: 0.03 },
    box(0, d * 0.44, h * 0.64, w * 0.62, 0.015, h * 0.32, "yellow", 0.03),
  ]),
  outside.free("light_cube", [0.42, 0.42, 0.42], (w, d, h) => [
    box(0, 0, 0, w, d, h, "shade", 0.05),
  ]),
  outside.free("lit_planter", [0.42, 0.42, 1], (w, d, h) => [
    pot(0, 0, 0, w, d, h * 0.5, "shade"),
    round(0, 0, h * 0.48, w * 0.86, d * 0.86, h * 0.03, "brick"),
    ...leaves(w * 0.96, d * 0.96, h * 0.48, h * 0.52),
  ]),
  outside.free("tree_lights", [1.8, 1.8, 2.4], (w, d, h) =>
    times(64, (i) => {
      // Around a tree, from the bottom to the top.
      const t = (i + 0.5) / 64;
      const a = i * 2.4;
      const wide = (1 - t) ** 0.8 * 0.94;
      return ball(
        (Math.cos(a) * w * wide) / 2,
        (Math.sin(a) * d * wide) / 2,
        h * (0.12 + 0.85 * t),
        0.055,
        0.055,
        0.055,
        "shade",
      );
    }),
  ),
  outside.free("light_reindeer", [0.95, 0.3, 1.15], (w, d, h) => [
    ...four((i, j) => box(i * w * 0.24, j * d * 0.28, 0, 0.035, 0.035, h * 0.46, "shade", 0)),
    ball(-w * 0.02, 0, h * 0.4, w * 0.66, d * 0.86, h * 0.26, "shade"),
    ...lean([w * 0.24, 0, h * 0.5], [w * 0.36, 0, h * 0.78], 0.08, "shade", 4),
    ball(w * 0.39, 0, h * 0.72, w * 0.22, d * 0.42, h * 0.14, "shade"),
    ball(-w * 0.36, 0, h * 0.52, 0.07, 0.07, 0.09, "shade"),
    ...[-1, 1].flatMap((i) => [
      ...lean([w * 0.36, i * 0.03, h * 0.84], [w * 0.3, i * d * 0.36, h], 0.02, "shade", 4),
      box(w * 0.36, i * d * 0.26, h * 0.92, 0.1, 0.018, 0.018, "shade", 0),
    ]),
  ]),
];
