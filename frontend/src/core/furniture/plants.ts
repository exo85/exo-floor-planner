/** Trees, bushes, flowers and pots. */
import {
  ball,
  box,
  four,
  group,
  leaves,
  legs,
  noise,
  place,
  pot,
  rod,
  round,
  row,
  times,
  type FurnitureType,
  type MakeParts,
  type Part,
  type Tone,
} from "./parts.ts";

const plants = group("plants");

const LEAVES = ["leaf", "leaf_light", "leaf_dark"] as const;
const leafTone = (i: number): Tone => LEAVES[i % 3]!;

/** In a circle: the angle in degrees, and the place on it for a radius of 1. */
const around = (count: number, i: number, from = 0): { turn: number; c: number; s: number } => {
  const turn = from + (i * 360) / count;
  const a = (turn * Math.PI) / 180;
  return { turn, c: Math.cos(a), s: Math.sin(a) };
};

/** Places that are spread well over an ellipse, from the middle outwards. `far` up to 0.5. */
const spread = (
  count: number,
  far: number,
  make: (x: number, y: number, i: number, out: number) => Part | Part[],
): Part[] =>
  times(count, (i) => {
    const out = Math.sqrt((i + 0.5) / count);
    const a = i * 2.39996;
    return [make(Math.cos(a) * out * far, Math.sin(a) * out * far, i, out)].flat();
  });

const trunk = (w: number, h: number, tone: Tone = "wood", taper = 0.7): Part =>
  round(0, 0, 0, w, w, h, tone, taper);

/** The top of a leafy tree, light above and dark below. */
const crown = (w: number, d: number, z: number, h: number, count = 8): Part[] => [
  ball(0, 0, z, w * 0.76, d * 0.76, h * 0.8, "leaf_dark"),
  ...times(count, (i) => {
    const { c, s } = around(count, i, 20);
    const up = noise(i, 0.5698);
    return ball(
      c * w * 0.25,
      s * d * 0.25,
      z + h * (0.06 + up * 0.32),
      w * 0.5,
      d * 0.5,
      h * 0.5,
      up > 0.5 ? "leaf_light" : "leaf",
    );
  }),
  ball(w * 0.04, -d * 0.04, z + h * 0.42, w * 0.52, d * 0.52, h * 0.58, "leaf_light"),
];

/** Leaves that go up from a middle and hang down at their ends. */
const fronds = (
  count: number,
  w: number,
  d: number,
  z: number,
  h: number,
  width: number,
  tone: (i: number) => Tone = leafTone,
): Part[] =>
  times(count, (i) => {
    const { turn, c, s } = around(count, i, (i % 2) * 11);
    const size = Math.min(w, d);
    const up = i % 2 ? 0.62 : 0.86;
    return [
      {
        ...ball(c * w * 0.13, s * d * 0.13, z + h * up * 0.8, size * 0.26, width, h * 0.2, tone(i)),
        turn,
      },
      {
        ...ball(c * w * 0.31, s * d * 0.31, z + h * up * 0.6, size * 0.3, width, h * 0.18, tone(i)),
        turn,
      },
    ];
  });

/** Stiff leaves like swords, more upright in the middle. */
const swords = (
  count: number,
  w: number,
  d: number,
  z: number,
  h: number,
  width: number,
  tone: (i: number) => Tone = leafTone,
): Part[] =>
  spread(count, 0.34, (x, y, i, out) => ({
    ...ball(
      x * w,
      y * d,
      z,
      Math.min(w, d) * (0.08 + out * 0.2),
      width,
      h * (1 - out * 0.45),
      tone(i),
    ),
    turn: (Math.atan2(y, x) * 180) / Math.PI,
  }));

// ---------------------------------------------------------------------------------------
// Flowers

type Bloom = (x: number, y: number, z: number, i: number) => Part[];

/** Flowers on stems over an area. More of them on a larger one. */
const flowers =
  (
    perSquareMetre: number,
    size: number,
    bloom: Bloom,
    { stem = 0.014, leaf = 0.5, low = 0.72 } = {},
  ): MakeParts =>
  (w, d, h) => {
    const count = Math.min(34, Math.max(5, Math.round(w * d * perSquareMetre)));
    return times(count, (i) => {
      // Like the seeds of a sunflower, but in a rectangle, and a little out of line.
      const x = Math.min(0.5, noise(i, 0.6181) + noise(i, 0.4142) * 0.09) - 0.5;
      const y = (i + noise(i, 0.7321)) / count - 0.5;
      const [px, py] = [x * (w - size), y * (d - size)];
      const top = h * (low + noise(i) * (0.96 - low)) - size * 0.4;
      return [
        rod(px, py, 0, top, stem, "green"),
        ball(px, py, 0, size * 1.1, size * 0.7, top * leaf, leafTone(i + 1)),
        ...bloom(px, py, top, i),
      ];
    });
  };

const daisy =
  (size: number, petals: (i: number) => Tone, middle: Tone = "yellow"): Bloom =>
  (x, y, z, i) => [
    ball(x, y, z, size, size, size * 0.3, petals(i)),
    ball(x, y, z + size * 0.1, size * 0.4, size * 0.4, size * 0.3, middle),
  ];

const spike =
  (width: number, height: number, tone: (i: number) => Tone): Bloom =>
  (x, y, z, i) => [round(x, y, z - height * 0.7, width, width, height, tone(i), 0.35)];

const of =
  (...tones: Tone[]) =>
  (i: number): Tone =>
    tones[i % tones.length]!;

/** Something round that is full of small flowers. */
const sprinkle = (
  count: number,
  w: number,
  d: number,
  z: number,
  h: number,
  size: number,
  tone: (i: number) => Tone,
): Part[] =>
  spread(count, 0.44, (x, y, i, out) =>
    ball(
      x * w,
      y * d,
      z + h * Math.sqrt(1 - out * out * 0.75) - size * 0.7,
      size,
      size,
      size,
      tone(i),
    ),
  );

const flowerBall = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  size: number,
  tone: (i: number) => Tone,
  count = 11,
): Part[] => [
  ball(x, y, z, w, w, h, "green"),
  ...place(sprinkle(count, w, w, z + h * 0.45, h * 0.55, size, tone), x, y),
];

const soilIn = (w: number, d: number, z: number): Part => box(0, 0, z, w, d, 0.012, "dark", 0.01);

export const PLANTS: readonly FurnitureType[] = [
  // Trees
  plants.free("oak", [6, 6, 7.5], (w, d, h) => [
    trunk(w * 0.1, h * 0.42),
    ...[-1, 1].map((i) => ({ ...round(i * w * 0.08, 0, h * 0.26, 0.2, 0.2, h * 0.22, "wood") })),
    ...crown(w, d, h * 0.28, h * 0.72, 10),
  ]),
  plants.free("maple", [4, 4, 5.5], (w, d, h) => [
    trunk(w * 0.07, h * 0.4),
    ...crown(w, d, h * 0.28, h * 0.72).map((p, i) => ({
      ...p,
      tone: (["brick", "fire", "yellow", "red"] as const)[i % 4]!,
    })),
  ]),
  plants.free("japanese_maple", [2, 2, 1.9], (w, d, h) => [
    ...[-1, 0, 1].map((i) => round(i * 0.09, i * 0.05, 0, 0.07, 0.07, h * 0.6, "wood", 0.6)),
    ...times(9, (i) => {
      const { c, s } = around(9, i);
      const low = i % 3;
      return ball(
        c * w * (0.14 + low * 0.07),
        s * d * (0.14 + low * 0.07),
        h * (0.68 - low * 0.16),
        w * 0.44,
        d * 0.44,
        h * 0.24,
        i % 2 ? "red" : "brick",
      );
    }),
    ball(0, 0, h * 0.74, w * 0.5, d * 0.5, h * 0.26, "red"),
  ]),
  plants.free("plane_tree", [3, 3, 3.6], (w, d, h) => [
    trunk(0.2, h * 0.66, "sand", 0.85),
    box(0, 0, h * 0.62, w, d, h * 0.3, "leaf", 0.25),
    ...times(9, (i) =>
      ball(
        ((i % 3) - 1) * w * 0.3,
        (Math.floor(i / 3) - 1) * d * 0.3,
        h * 0.84,
        w * 0.38,
        d * 0.38,
        h * 0.16,
        leafTone(i),
      ),
    ),
  ]),
  plants.free("ball_tree", [1.7, 1.7, 3], (w, d, h) => [
    trunk(0.12, h * 0.6, "wood", 0.9),
    ball(0, 0, h - Math.min(w, h * 0.6), w, d, Math.min(w, h * 0.6), "leaf"),
    ball(
      -w * 0.1,
      d * 0.06,
      h - Math.min(w, h * 0.6) * 0.72,
      w * 0.72,
      d * 0.72,
      w * 0.68,
      "leaf_light",
    ),
  ]),
  plants.free("weeping_willow", [5, 5, 5.5], (w, d, h) => [
    trunk(0.45, h * 0.6),
    ball(0, 0, h * 0.5, w * 0.8, d * 0.8, h * 0.5, "leaf"),
    ...times(18, (i) => {
      const { c, s } = around(18, i);
      const r = i % 2 ? 0.4 : 0.32;
      return ball(
        c * w * r,
        s * d * r,
        h * (0.08 + noise(i) * 0.14),
        w * 0.17,
        d * 0.17,
        h * 0.66,
        leafTone(i),
      );
    }),
    ball(0, 0, h * 0.72, w * 0.56, d * 0.56, h * 0.28, "leaf_light"),
  ]),
  plants.free("poplar", [1.8, 1.8, 8], (w, d, h) => [
    trunk(0.26, h * 0.2),
    ball(0, 0, h * 0.08, w * 0.9, d * 0.9, h * 0.86, "leaf_dark"),
    ...times(9, (i) => {
      const { c, s } = around(3, i, i * 40);
      const wide = 1 - Math.abs(i - 3) * 0.1;
      return ball(
        c * w * 0.2 * wide,
        s * d * 0.2 * wide,
        h * (0.1 + i * 0.075),
        w * 0.56 * wide,
        d * 0.56 * wide,
        h * 0.28,
        leafTone(i),
      );
    }),
  ]),
  plants.free("multi_stem_tree", [2.8, 2.8, 3.8], (w, d, h) => [
    ...times(5, (i) => {
      const { c, s } = around(5, i);
      return times(4, (k) =>
        round(
          c * w * (0.03 + k * 0.035),
          s * d * (0.03 + k * 0.035),
          k * h * 0.14,
          0.09,
          0.09,
          h * 0.15,
          "wood",
        ),
      );
    }),
    ...crown(w, d, h * 0.42, h * 0.58, 7),
  ]),
  plants.free("pine", [3.4, 3.4, 7], (w, d, h) => [
    trunk(0.34, h * 0.86, "brick", 0.6),
    ...times(8, (i) => {
      const { c, s } = around(8, i, i * 50);
      return ball(
        c * w * 0.26,
        s * d * 0.26,
        h * (0.58 + (i % 4) * 0.08),
        w * 0.48,
        d * 0.48,
        h * 0.11,
        i % 2 ? "leaf_dark" : "leaf",
      );
    }),
    ball(0, 0, h * 0.84, w * 0.6, d * 0.6, h * 0.16, "leaf_dark"),
  ]),
  plants.free("umbrella_pine", [4.4, 4.4, 6.5], (w, d, h) => [
    trunk(0.3, h * 0.8, "brick", 0.8),
    ...times(4, (i) => {
      const { c, s } = around(4, i, 30);
      return round(c * w * 0.1, s * d * 0.1, h * 0.62, 0.12, 0.12, h * 0.2, "brick");
    }),
    ball(0, 0, h * 0.72, w, d, h * 0.2, "leaf_dark"),
    ...times(7, (i) => {
      const { c, s } = around(7, i);
      return ball(c * w * 0.28, s * d * 0.28, h * 0.79, w * 0.42, d * 0.42, h * 0.14, leafTone(i));
    }),
    ball(0, 0, h * 0.84, w * 0.5, d * 0.5, h * 0.16, "leaf_light"),
  ]),
  plants.free("spruce", [2.6, 2.6, 6.5], (w, d, h) => [
    trunk(0.24, h * 0.14),
    ...times(7, (i) => {
      const wide = 1 - i * 0.135;
      return round(
        0,
        0,
        h * (0.07 + i * 0.125),
        w * wide,
        d * wide,
        h * (i === 6 ? 0.18 : 0.17),
        i % 2 ? "leaf" : "leaf_dark",
        i === 6 ? 0.04 : 0.45,
      );
    }),
  ]),
  plants.free("outdoor_christmas_tree", [1.7, 1.7, 2.6], (w, d, h) => [
    trunk(0.14, h * 0.12),
    ...times(4, (i) => {
      const wide = 1 - i * 0.22;
      return [
        round(0, 0, h * (0.08 + i * 0.2), w * wide, d * wide, h * 0.27, "green", 0.36),
        ...times(6 - i, (k) => {
          const { c, s } = around(6 - i, k, i * 25);
          return ball(
            c * w * wide * 0.42,
            s * d * wide * 0.42,
            h * (0.1 + i * 0.2),
            0.1,
            0.1,
            0.1,
            of("red", "yellow", "shade")(i + k),
          );
        }),
      ];
    }),
    ball(0, 0, h * 0.93, 0.18, 0.08, h * 0.07, "yellow"),
  ]),
  plants.free("magnolia", [3, 3, 3.4], (w, d, h) => [
    trunk(0.2, h * 0.5),
    ...times(6, (i) => {
      const { c, s } = around(6, i);
      return times(3, (k) =>
        round(
          c * w * (0.06 + k * 0.1),
          s * d * (0.06 + k * 0.1),
          h * (0.34 + k * 0.13),
          0.07,
          0.07,
          h * 0.15,
          "wood",
        ),
      );
    }),
    ...spread(26, 0.42, (x, y, i, out) => [
      round(x * w, y * d, h * (0.9 - out * 0.34), 0.16, 0.16, h * 0.08, "bloom", 1.5),
      ...(i % 3
        ? []
        : [ball(x * w, y * d, h * (0.84 - out * 0.34), 0.34, 0.34, 0.16, "leaf_light")]),
    ]),
  ]),
  plants.free("apple_tree", [3, 3, 3.4], (w, d, h) => [
    trunk(0.22, h * 0.42),
    ...crown(w, d, h * 0.3, h * 0.7, 7),
    ...times(20, (i) => {
      const { c, s } = around(20, i, i * 100);
      const up = noise(i, 0.5698);
      const r = 0.46 * Math.sin(Math.PI * (0.24 + up * 0.5));
      return ball(c * w * r, s * d * r, h * (0.36 + up * 0.44), 0.12, 0.12, 0.12, "red");
    }),
  ]),
  plants.free("lemon_tree", [0.9, 0.9, 1.7], (w, d, h) => [
    pot(0, 0, 0, w * 0.6, d * 0.6, h * 0.28, "brick"),
    rod(0, 0, h * 0.26, h * 0.32, 0.05, "wood"),
    ...leaves(w, d, h * 0.44, h * 0.56),
    ...times(9, (i) => {
      const { c, s } = around(9, i, i * 90);
      const up = noise(i, 0.5698);
      return ball(c * w * 0.38, s * d * 0.38, h * (0.52 + up * 0.28), 0.09, 0.09, 0.11, "yellow");
    }),
  ]),
  plants.free("espalier", [2.4, 0.35, 1.9], (w, d, h) => [
    round(0, 0, 0, 0.1, 0.1, h * 0.9, "wood", 0.7),
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.03), 0, 0, 0.06, 0.06, h, "wood", 0)),
    ...times(3, (k) => [
      box(0, 0, h * (0.32 + k * 0.27), w * 0.94, 0.045, 0.045, "wood", 0.02),
      ...row(6, w * 0.92, (x, each, i) => [
        ball(x, 0, h * (0.27 + k * 0.27), each * 0.9, d * 0.9, h * 0.16, leafTone(i + k)),
        ...((i + k) % 2 ? [ball(x, d * 0.36, h * (0.3 + k * 0.27), 0.09, 0.09, 0.09, "red")] : []),
      ]),
    ]),
  ]),
  plants.free("tree_stump", [0.6, 0.6, 0.4], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.3, "wood", 0.82),
    round(0, 0, h * 0.3, w * 0.82, d * 0.82, h * 0.68, "wood"),
    round(0, 0, h * 0.98, w * 0.72, d * 0.72, 0.008, "sand"),
    round(0, 0, h * 0.98 + 0.008, w * 0.4, d * 0.4, 0.004, "wood"),
    ...times(3, (i) => {
      const { turn, c, s } = around(3, i, 40);
      return { ...ball(c * w * 0.36, s * d * 0.36, 0, w * 0.28, d * 0.18, h * 0.24, "wood"), turn };
    }),
  ]),

  // Palms and plants from warm countries
  plants.free("palm_tree", [3.2, 3.2, 5], (w, d, h) => [
    ...times(9, (i) =>
      round(
        Math.sin(i * 0.22) * 0.12,
        0,
        i * h * 0.09,
        0.26 - i * 0.012,
        0.26 - i * 0.012,
        h * 0.092,
        "wood",
        1.12,
      ),
    ),
    ...fronds(12, w, d, h * 0.66, h * 0.4, 0.3),
    ...times(4, (i) => {
      const { c, s } = around(4, i);
      return ball(c * 0.15, s * 0.15, h * 0.76, 0.2, 0.2, 0.22, "brick");
    }),
  ]),
  plants.free("fan_palm", [1.8, 1.8, 2.2], (w, d, h) => [
    ...times(4, (i) => round(0, 0, i * h * 0.11, 0.24, 0.24, h * 0.115, "wood", 1.15)),
    ...times(11, (i) => {
      const { turn, c, s } = around(11, i, (i % 2) * 14);
      const up = i % 2 ? 0.5 : 0.72;
      return [
        {
          ...box(c * w * 0.13, s * d * 0.13, h * up * 0.94, w * 0.24, 0.02, 0.02, "leaf_dark", 0),
          turn,
        },
        {
          ...ball(
            c * w * 0.33,
            s * d * 0.33,
            h * (up - 0.06),
            w * 0.26,
            d * 0.32,
            h * 0.2,
            leafTone(i),
          ),
          turn,
        },
      ];
    }),
    ball(0, 0, h * 0.72, w * 0.26, d * 0.26, h * 0.28, "leaf_light"),
  ]),
  plants.free("banana_plant", [1.8, 1.8, 2.8], (w, d, h) => [
    round(0, 0, 0, 0.22, 0.22, h * 0.52, "leaf_light", 0.7),
    ...times(8, (i) => {
      const { turn, c, s } = around(8, i, 10);
      const up = 0.42 + (i % 3) * 0.12;
      return [
        {
          ...ball(
            c * w * 0.14,
            s * d * 0.14,
            h * (up + 0.08),
            w * 0.3,
            d * 0.2,
            h * 0.24,
            leafTone(i),
          ),
          turn,
        },
        {
          ...ball(c * w * 0.32, s * d * 0.32, h * up, w * 0.32, d * 0.2, h * 0.24, leafTone(i)),
          turn,
        },
      ];
    }),
    ball(0, 0, h * 0.62, 0.16, 0.16, h * 0.38, "leaf_light"),
  ]),
  plants.free("yucca", [1.1, 1.1, 1.9], (w, d, h) => [
    rod(0, 0, 0, h * 0.4, 0.12, "wood"),
    ...swords(18, w, d, h * 0.3, h * 0.42, 0.07),
    rod(0, 0, h * 0.6, h * 0.24, 0.03, "leaf_light"),
    round(0, 0, h * 0.68, 0.24, 0.24, h * 0.32, "white", 0.3),
  ]),
  plants.free("agave", [1.1, 1.1, 0.7], (w, d, h) => [
    ...times(14, (i) => {
      const { turn, c, s } = around(14, i, (i % 2) * 13);
      const out = i % 2;
      return {
        ...ball(
          c * w * (0.16 + out * 0.12),
          s * d * (0.16 + out * 0.12),
          h * (out ? 0 : 0.14),
          w * 0.4,
          0.12,
          h * (out ? 0.5 : 0.74),
          out ? "leaf" : "leaf_light",
        ),
        turn,
      };
    }),
    round(0, 0, 0, w * 0.18, d * 0.18, h, "leaf_light", 0.2),
  ]),
  plants.free("tall_cactus", [0.8, 0.45, 1.7], (w, _d, h) => [
    round(0, 0, 0, w * 0.32, w * 0.32, h * 0.9, "leaf"),
    ball(0, 0, h * 0.8, w * 0.32, w * 0.32, h * 0.2, "leaf"),
    ...[-1, 1].flatMap((i) => {
      const z = h * (i > 0 ? 0.34 : 0.46);
      return [
        box(i * w * 0.26, 0, z, w * 0.3, w * 0.18, w * 0.18, "leaf", 0.05),
        round(i * w * 0.39, 0, z, w * 0.2, w * 0.2, h * 0.28, "leaf"),
        ball(i * w * 0.39, 0, z + h * 0.24, w * 0.2, w * 0.2, h * 0.09, "leaf"),
        ball(i * w * 0.39, 0, z + h * 0.31, 0.07, 0.07, 0.05, "red"),
      ];
    }),
    ball(0, 0, h * 0.96, 0.1, 0.1, h * 0.04 + 0.03, "red"),
  ]),
  plants.free("tree_fern", [2.2, 2.2, 2.4], (w, d, h) => [
    rod(0, 0, 0, h * 0.62, 0.2, "wood"),
    ...fronds(14, w, d, h * 0.44, h * 0.62, 0.22),
  ]),

  // Bushes
  plants.free("box_ball", [0.7, 0.7, 0.7], (w, d, h) => [
    ball(0, 0, 0, w, d, h, "leaf_dark"),
    ball(-w * 0.03, d * 0.02, h * 0.16, w * 0.8, d * 0.8, h * 0.84, "leaf"),
  ]),
  plants.free("box_cone", [0.7, 0.7, 1.4], (w, d, h) => [
    round(0, 0, 0, w, d, h, "leaf_dark", 0.05),
    round(0, 0, h * 0.02, w * 0.66, d * 0.66, h * 0.9, "leaf", 0.1),
  ]),
  plants.free("topiary_spiral", [0.7, 0.7, 1.8], (w, d, h) => [
    rod(0, 0, 0, h * 0.94, 0.05, "wood"),
    ...times(22, (i) => {
      const { c, s } = around(8, i);
      const wide = 1 - i * 0.036;
      return ball(
        c * w * 0.2 * wide,
        s * d * 0.2 * wide,
        h * i * 0.04,
        w * 0.54 * wide,
        d * 0.54 * wide,
        h * 0.13,
        i % 2 ? "leaf" : "leaf_dark",
      );
    }),
  ]),
  plants.free("topiary_animal", [0.6, 1.3, 1.1], (w, d, h) => [
    ...four((i, j) =>
      round(i * w * 0.2, j * d * 0.2, 0, w * 0.26, w * 0.26, h * 0.46, "leaf_dark"),
    ),
    ball(0, -d * 0.02, h * 0.3, w * 0.9, d * 0.8, h * 0.4, "leaf"),
    ball(0, d * 0.24, h * 0.5, w * 0.44, d * 0.24, h * 0.4, "leaf"),
    ball(0, d * 0.34, h * 0.7, w * 0.5, d * 0.3, h * 0.28, "leaf_light"),
    ...[-1, 1].map((i) =>
      ball(i * w * 0.18, d * 0.28, h * 0.86, w * 0.14, d * 0.06, h * 0.14, "leaf"),
    ),
    ball(0, -d * 0.38, h * 0.42, w * 0.26, d * 0.16, h * 0.22, "leaf_light"),
  ]),
  plants.free("box_cube", [0.6, 0.6, 0.6], (w, d, h) => [
    box(0, 0, 0, w, d, h, "leaf_dark", 0.05),
    box(0, 0, h, w * 0.88, d * 0.88, 0.01, "leaf", 0.04),
  ]),
  plants.free("rhododendron", [2, 1.8, 1.7], (w, d, h) => [
    ...leaves(w, d, 0, h * 0.94, "leaf_dark"),
    ...sprinkle(26, w * 0.94, d * 0.94, h * 0.2, h * 0.76, 0.26, of("bloom")),
  ]),
  plants.free("hydrangea", [1.2, 1.2, 1.1], (w, d, h) => [
    ball(0, 0, 0, w * 0.9, d * 0.9, h * 0.86, "green"),
    ...sprinkle(15, w * 0.92, d * 0.92, h * 0.26, h * 0.72, 0.28, of("violet", "bloom", "violet")),
  ]),
  plants.free("rose_bush", [0.8, 0.8, 1], (w, d, h) => [
    ...times(5, (i) =>
      rod(((i % 3) - 1) * 0.06, ((i % 2) - 0.5) * 0.08, 0, h * 0.4, 0.025, "wood"),
    ),
    ...leaves(w * 0.94, d * 0.94, h * 0.18, h * 0.72),
    ...sprinkle(13, w * 0.94, d * 0.94, h * 0.34, h * 0.62, 0.13, of("bloom")),
  ]),
  plants.free("rose_tree", [0.6, 0.6, 1.4], (w, d, h) => [
    rod(0, 0, 0, h * 0.7, 0.035, "wood"),
    ball(0, 0, h - w * 0.92, w * 0.9, d * 0.9, w * 0.84, "green"),
    ...sprinkle(14, w * 0.92, d * 0.92, h - w * 0.6, w * 0.54, 0.12, of("bloom")),
    ball(0, 0, 0, w * 0.5, d * 0.5, 0.12, "leaf_dark"),
  ]),
  plants.free("lilac", [2, 2, 2.6], (w, d, h) => [
    ...times(4, (i) => {
      const { c, s } = around(4, i);
      return rod(c * 0.12, s * 0.12, 0, h * 0.4, 0.06, "wood");
    }),
    ...leaves(w, d, h * 0.2, h * 0.72),
    ...spread(16, 0.42, (x, y, _i, out) =>
      round(x * w, y * d, h * (0.82 - out * 0.32), 0.2, 0.2, h * 0.17, "violet", 0.3),
    ),
  ]),
  plants.free("forsythia", [1.7, 1.7, 1.8], (w, d, h) =>
    times(18, (i) => {
      const { c, s } = around(18, i, i * 137.5);
      const out = 0.08 + noise(i, 0.5698) * 0.32;
      return [
        ball(c * w * out * 0.5, s * d * out * 0.5, 0, 0.1, 0.1, h * 0.5, "wood"),
        ball(
          c * w * out,
          s * d * out,
          h * (0.24 - out * 0.3),
          0.26,
          0.26,
          h * (0.76 - out * 0.5),
          i % 5 ? "yellow" : "leaf_light",
        ),
      ];
    }),
  ),
  plants.free("berry_bush", [1.1, 1.1, 1.2], (w, d, h) => [
    ...leaves(w, d, 0, h * 0.96),
    ...sprinkle(24, w * 0.96, d * 0.96, h * 0.16, h * 0.76, 0.075, of("red")),
  ]),
  plants.free("raspberries", [2, 0.5, 1.6], (w, d, h) => [
    ...[-1, 1].map((i) => box(i * (w / 2 - 0.04), 0, 0, 0.07, 0.07, h, "wood", 0)),
    ...[0.42, 0.78].map((z) => box(0, 0, h * z, w, 0.012, 0.012, "metal", 0)),
    ...row(Math.max(3, Math.round(w / 0.34)), w * 0.92, (x, each, i) => [
      rod(x, 0, 0, h * 0.86, 0.02, "wood"),
      ...times(3, (k) => [
        ball(
          x,
          ((k % 2) - 0.5) * 0.1,
          h * (0.24 + k * 0.22),
          each * 0.86,
          d * 0.8,
          h * 0.26,
          leafTone(i + k),
        ),
        ball(x + 0.06, d * 0.36, h * (0.32 + k * 0.2), 0.05, 0.05, 0.06, "red"),
      ]),
    ]),
  ]),
  plants.free("grape_vine", [2.2, 0.45, 1.8], (w, d, h) => [
    ...row(3, w * 0.98, (x) => box(x, 0, 0, 0.06, 0.06, h * 0.98, "wood", 0)),
    ...[0.5, 0.86].map((z) => box(0, 0, h * z, w, 0.012, 0.012, "metal", 0)),
    ...row(Math.max(4, Math.round(w / 0.4)), w * 0.96, (x, each, i) => [
      ball(x, 0, h * 0.62, each * 1.04, d * 0.94, h * 0.36, leafTone(i)),
      ball(x, 0, h * 0.42, each * 0.8, d * 0.7, h * 0.24, leafTone(i + 1)),
      round(x + 0.04, d * 0.34, h * 0.4, 0.05, 0.05, h * 0.13, "violet", 2.2),
    ]),
  ]),
  plants.free("juniper", [1.8, 1.4, 0.6], (w, d, h) =>
    times(13, (i) => {
      const { turn, c, s } = around(13, i, i * 120);
      const out = 0.1 + (i % 3) * 0.08;
      return {
        ...ball(
          c * w * out,
          s * d * out,
          h * 0.3 * (1 - out * 2),
          Math.min(w, d) * 0.48,
          Math.min(w, d) * 0.27,
          h * (0.8 - out),
          leafTone(i),
        ),
        turn,
      };
    }),
  ),
  plants.free("heather", [1.2, 0.7, 0.35], (w, d, h) =>
    times(9, (i) => {
      const [x, y] = [((i % 3) - 1) * w * 0.31, (Math.floor(i / 3) - 1) * d * 0.29];
      return [
        ball(x, y, 0, w * 0.38, d * 0.42, h * 0.7, "leaf_dark"),
        ball(
          x,
          y,
          h * 0.16,
          w * 0.33,
          d * 0.36,
          h * (0.68 + noise(i) * 0.14),
          (["bloom", "violet", "white"] as const)[(i * 2) % 3]!,
        ),
      ];
    }),
  ),

  // Climbing plants
  plants.wall("ivy", [1.8, 0.2, 2.2], (w, d, h) =>
    times(Math.min(40, Math.max(10, Math.round(w * h * 8))), (i) => {
      const x = noise(i + 0.5) - 0.5;
      const z = noise(i + 0.5, 0.5698);
      const size = 0.34 + noise(i, 0.31) * 0.14;
      return ball(x * (w - size), -d * 0.12, z * (h - size), size, d * 0.76, size, leafTone(i));
    }),
  ),
  plants.wall("climbing_rose", [1.4, 0.3, 2.2], (w, d, h) => [
    ...times(3, (i) => box((i - 1) * w * 0.36, -d / 2 + 0.02, 0, 0.03, 0.03, h, "wood", 0)),
    ...times(6, (i) => box(0, -d / 2 + 0.02, h * (0.1 + i * 0.16), w, 0.025, 0.03, "wood", 0)),
    ...times(20, (i) => {
      const z = noise(i + 0.5, 0.5698);
      const x = (noise(i + 0.5) - 0.5) * (0.4 + z * 0.6);
      return [
        ball(x * (w - 0.34), 0, z * (h - 0.36), 0.34, d * 0.7, 0.34, "green"),
        ball(x * (w - 0.34) + 0.05, d * 0.3, z * (h - 0.36) + 0.12, 0.13, 0.11, 0.13, "bloom"),
      ];
    }),
  ]),
  plants.wall("wisteria", [2.8, 0.5, 2.5], (w, d, h) => [
    ...times(6, (i) =>
      round(-w * 0.42 + Math.sin(i) * 0.04, -d * 0.2, i * h * 0.13, 0.1, 0.1, h * 0.135, "wood"),
    ),
    box(0, -d * 0.2, h * 0.78, w * 0.94, 0.07, 0.07, "wood", 0.02),
    ...row(Math.max(6, Math.round(w / 0.28)), w * 0.96, (x, each, i) => [
      ball(x, -d * 0.04, h * 0.76, each * 1.2, d * 0.8, h * 0.22, leafTone(i)),
      round(
        x,
        d * 0.18 * (i % 2 ? 1 : 0.2),
        h * (0.5 + noise(i) * 0.1),
        0.05,
        0.05,
        h * 0.26,
        i % 3 ? "violet" : "bloom",
        3,
      ),
    ]),
  ]),
  plants.free("rose_obelisk", [0.55, 0.55, 2.1], (w, d, h) => [
    ...four((i, j) => box(i * w * 0.3, j * d * 0.3, 0, 0.025, 0.025, h * 0.86, "dark", 0)),
    ...times(4, (k) =>
      [-1, 1].flatMap((i) => [
        box(i * w * 0.3, 0, h * (0.2 + k * 0.2), 0.02, d * 0.6, 0.02, "dark", 0),
        box(0, i * d * 0.3, h * (0.2 + k * 0.2), w * 0.6, 0.02, 0.02, "dark", 0),
      ]),
    ),
    ball(0, 0, h * 0.94, 0.09, 0.09, h * 0.06, "dark"),
    ...times(16, (i) => {
      const { c, s } = around(5, i, i * 20);
      const z = i * h * 0.05;
      return ball(c * w * 0.3, s * d * 0.3, z, 0.24, 0.24, 0.24, i % 3 ? "green" : "bloom");
    }),
  ]),

  // Grasses and leaves
  plants.free("pampas_grass", [1.4, 1.4, 2.3], (w, d, h) => [
    ...times(12, (i) => {
      const { turn, c, s } = around(12, i);
      return {
        ...ball(c * w * 0.24, s * d * 0.24, 0, w * 0.48, 0.16, h * 0.48, leafTone(i)),
        turn,
      };
    }),
    ...spread(9, 0.24, (x, y, i) => [
      rod(x * w, y * d, 0, h * 0.72, 0.02, "sand"),
      ball(
        x * w * 1.3,
        y * d * 1.3,
        h * (0.6 + noise(i) * 0.06),
        0.17,
        0.17,
        h * 0.34,
        i % 3 ? "sand" : "white",
      ),
    ]),
  ]),
  plants.free("bamboo_grove", [1.8, 0.7, 3.4], (w, d, h) =>
    times(Math.min(16, Math.max(6, Math.round(w * 7))), (i) => {
      const x = (noise(i + 0.5) - 0.5) * (w - 0.5);
      const y = (noise(i + 0.5, 0.5698) - 0.5) * (d - 0.4);
      const top = h * (0.8 + noise(i, 0.31) * 0.16);
      return [
        rod(x, y, 0, top, 0.045, i % 3 ? "leaf_light" : "sand"),
        ball(x, y, top - h * 0.32, 0.48, 0.38, h * 0.34, leafTone(i)),
        ball(x + 0.02, y, top - h * 0.52, 0.4, 0.34, h * 0.24, leafTone(i + 1)),
      ];
    }),
  ),
  plants.free("reeds", [1.2, 0.6, 1.7], (w, d, h) =>
    times(Math.min(30, Math.max(8, Math.round(w * 15))), (i) => {
      const x = (noise(i + 0.5) - 0.5) * (w - 0.1);
      const y = (noise(i + 0.5, 0.5698) - 0.5) * (d - 0.1);
      const top = h * (0.62 + noise(i, 0.31) * 0.34);
      return i % 3
        ? [round(x, y, 0, 0.05, 0.02, top, leafTone(i), 0.2)]
        : [rod(x, y, 0, top, 0.014, "green"), rod(x, y, top - 0.22, 0.2, 0.05, "wood")];
    }),
  ),
  plants.free("fern", [1, 1, 0.7], (w, d, h) =>
    fronds(13, w, d, -h * 0.1, h * 1.12, 0.13).map((p) => ({ ...p, z: Math.max(0, p.z) })),
  ),
  plants.free("hosta", [0.8, 0.8, 0.5], (w, d, h) =>
    times(16, (i) => {
      const { turn, c, s } = around(8, i, i > 7 ? 22 : 0);
      const inner = i > 7;
      return {
        ...ball(
          c * w * (inner ? 0.16 : 0.29),
          s * d * (inner ? 0.16 : 0.29),
          h * (inner ? 0.42 : 0.16),
          w * 0.4,
          d * 0.26,
          h * 0.3,
          inner ? "leaf_light" : i % 2 ? "leaf" : "leaf_dark",
        ),
        turn,
      };
    }),
  ),
  plants.free("ground_cover", [1.4, 1, 0.16], (w, d, h) => [
    ...times(Math.min(24, Math.max(8, Math.round(w * d * 12))), (i) => {
      const x = (noise(i + 0.5) - 0.5) * (w - 0.42);
      const y = (noise(i + 0.5, 0.5698) - 0.5) * (d - 0.36);
      return [
        ball(x, y, 0, 0.42, 0.36, h * (0.8 + noise(i, 0.31) * 0.2), leafTone(i)),
        ...(i % 2 ? [ball(x, y, h * 0.8, 0.05, 0.05, h * 0.3, "white")] : []),
      ];
    }),
  ]),
  plants.free("mushrooms", [0.6, 0.5, 0.25], (w, d, h) =>
    times(6, (i) => {
      const { c, s } = around(6, i);
      const size = h * (0.5 + noise(i) * 0.5);
      const [x, y] = [c * w * 0.3, s * d * 0.3];
      return [
        rod(x, y, 0, size * 0.7, size * 0.28, "white"),
        ball(x, y, size * 0.5, size * 0.72, size * 0.72, size * 0.5, "red"),
        ball(x, y + size * 0.12, size * 0.88, size * 0.16, size * 0.16, size * 0.1, "white"),
      ];
    }),
  ),

  // Flowers
  plants.free(
    "tulips",
    [1.2, 0.6, 0.45],
    flowers(40, 0.09, (x, y, z, i) => [
      round(x, y, z - 0.03, 0.055, 0.055, 0.085, of("red", "yellow", "bloom", "white")(i), 1.45),
    ]),
  ),
  plants.free(
    "daffodils",
    [1.2, 0.6, 0.4],
    flowers(40, 0.1, (x, y, z) => [
      ball(x, y, z, 0.1, 0.1, 0.03, "yellow"),
      round(x, y, z + 0.02, 0.035, 0.035, 0.04, "fire", 1.4),
    ]),
  ),
  plants.free(
    "crocuses",
    [1, 0.6, 0.16],
    flowers(
      48,
      0.06,
      (x, y, z, i) => [
        round(x, y, z - 0.03, 0.03, 0.03, 0.07, of("violet", "violet", "yellow", "white")(i), 1.9),
      ],
      { low: 0.5 },
    ),
  ),
  plants.free(
    "poppies",
    [1.2, 0.7, 0.65],
    flowers(
      30,
      0.12,
      (x, y, z) => [
        round(x, y, z, 0.06, 0.06, 0.04, "red", 2),
        ball(x, y, z + 0.02, 0.045, 0.045, 0.035, "dark"),
      ],
      { leaf: 0.3 },
    ),
  ),
  plants.free("daisies", [1.2, 0.7, 0.5], flowers(34, 0.12, daisy(0.12, of("white")))),
  plants.free(
    "coneflowers",
    [1.1, 0.6, 0.85],
    flowers(34, 0.13, daisy(0.13, of("bloom", "bloom", "white"), "brick")),
  ),
  plants.free(
    "dahlias",
    [1.2, 0.6, 0.95],
    flowers(
      24,
      0.19,
      (x, y, z, i) => [
        ball(x, y, z - 0.04, 0.19, 0.19, 0.12, of("red", "fire", "bloom", "yellow")(i)),
        ball(x, y, z + 0.02, 0.1, 0.1, 0.08, of("red", "fire", "bloom", "yellow")(i)),
      ],
      { leaf: 0.72 },
    ),
  ),
  plants.free(
    "lilies",
    [0.9, 0.5, 1],
    flowers(26, 0.17, (x, y, z, i) => [
      round(x, y, z - 0.03, 0.05, 0.05, 0.1, i % 3 ? "white" : "bloom", 3.2),
      rod(x, y, z + 0.04, 0.06, 0.02, "fire"),
    ]),
  ),
  plants.free(
    "irises",
    [0.9, 0.5, 0.8],
    flowers(
      30,
      0.11,
      (x, y, z) => [
        ball(x, y, z - 0.03, 0.12, 0.12, 0.07, "violet"),
        ball(x, y, z, 0.05, 0.05, 0.12, "violet"),
        ball(x, y + 0.03, z, 0.03, 0.05, 0.03, "yellow"),
      ],
      { leaf: 0.8 },
    ),
  ),
  plants.free(
    "alliums",
    [1, 0.6, 1.05],
    flowers(22, 0.17, (x, y, z) => [ball(x, y, z - 0.07, 0.17, 0.17, 0.17, "violet")], {
      leaf: 0.22,
    }),
  ),
  plants.free(
    "delphiniums",
    [1, 0.5, 1.5],
    flowers(24, 0.13, spike(0.13, 0.6, of("violet", "violet", "bloom")), { leaf: 0.42 }),
  ),
  plants.free("hollyhocks", [0.9, 0.4, 2], (w, d, h) =>
    row(Math.max(2, Math.round(w / 0.3)), w, (x, _each, i) => {
      const y = (i % 2 ? 1 : -1) * d * 0.12;
      const top = h * (0.86 + noise(i) * 0.14);
      return [
        rod(x, y, 0, top, 0.03, "green"),
        ball(x, y, 0, 0.32, d * 0.7, top * 0.34, leafTone(i)),
        ...times(6, (k) =>
          ball(
            x + (k % 2 ? 0.04 : -0.04),
            y + 0.04,
            top * (0.4 + k * 0.095),
            0.15 - k * 0.013,
            0.12,
            0.13 - k * 0.01,
            of("bloom", "red", "white")(i),
          ),
        ),
      ];
    }),
  ),
  plants.free(
    "marigolds",
    [1, 0.4, 0.3],
    flowers(
      50,
      0.12,
      (x, y, z, i) => [ball(x, y, z - 0.03, 0.12, 0.12, 0.09, i % 2 ? "fire" : "yellow")],
      { leaf: 0.95 },
    ),
  ),
  plants.free(
    "pansies",
    [1, 0.4, 0.22],
    flowers(56, 0.1, daisy(0.1, of("violet", "yellow", "white", "brick"), "yellow"), { leaf: 0.9 }),
  ),
  plants.free("wildflowers", [2, 1.2, 0.7], (w, d, h) => [
    ...flowers(
      14,
      0.09,
      (x, y, z, i) => [
        ball(x, y, z, 0.09, 0.09, 0.05, of("red", "white", "violet", "yellow", "water")(i)),
      ],
      { low: 0.5, leaf: 0.6 },
    )(w, d, h),
  ]),
  plants.free("perennial_border", [2.4, 0.9, 1.3], (w, d, h) => {
    const count = Math.max(4, Math.round(w / 0.4));
    return [
      box(0, 0, 0, w, d, 0.03, "dark", 0.05),
      ...row(count, w * 0.96, (x, each, i) => [
        ball(x, -d * 0.27, 0.02, each, d * 0.42, h * 0.62, leafTone(i)),
        ...times(3, (k) =>
          round(
            x + (k - 1) * each * 0.26,
            -d * 0.27,
            h * (0.5 + noise(i + k) * 0.1),
            0.1,
            0.1,
            h * 0.38,
            i % 2 ? "violet" : "bloom",
            0.3,
          ),
        ),
        ball(x, 0.02, 0.02, each * 0.94, d * 0.36, h * 0.34, leafTone(i + 1)),
        ...times(3, (k) =>
          ball(
            x + (k - 1) * each * 0.27,
            0.05,
            h * 0.28 + (k % 2) * 0.05,
            0.13,
            0.13,
            0.1,
            i % 2 ? "yellow" : "white",
          ),
        ),
        ball(x, d * 0.32, 0.02, each * 0.98, d * 0.3, h * 0.14, i % 2 ? "bloom" : "leaf_light"),
      ]),
    ];
  }),
  plants.free("round_flower_bed", [1.6, 1.6, 0.6], (w, d, h) => [
    round(0, 0, 0, w, d, h * 0.16, "brick"),
    round(0, 0, h * 0.16, w * 0.88, d * 0.88, 0.02, "dark"),
    ...[
      [18, 0.38, 0.4, "yellow"],
      [12, 0.25, 0.56, "red"],
      [6, 0.12, 0.72, "white"],
    ].flatMap(([count, far, top, tone]) =>
      times(count as number, (i) => {
        const { c, s } = around(count as number, i);
        const [x, y] = [c * w * (far as number), s * d * (far as number)];
        return [
          ball(x, y, h * 0.14, 0.2, 0.2, h * (top as number) - 0.04, "green"),
          ball(x, y, h * (top as number), 0.15, 0.15, 0.1, tone as Tone),
        ];
      }),
    ),
    ball(0, 0, h * 0.14, 0.24, 0.24, h * 0.86, "leaf_dark"),
  ]),
  plants.free("rock_garden", [2, 1.4, 0.65], (w, d, h) => [
    ball(0, 0, 0, w * 0.96, d * 0.96, h * 0.5, "leaf_dark"),
    ...times(9, (i) => {
      const { turn, c, s } = around(9, i, i * 130);
      const out = 0.12 + (i % 3) * 0.11;
      return {
        ...ball(
          c * w * out,
          s * d * out,
          h * (0.24 - out * 0.4),
          Math.min(w, d) * 0.3,
          Math.min(w, d) * 0.24,
          h * 0.5,
          i % 2 ? "main" : "soft",
        ),
        turn,
      };
    }),
    ...times(10, (i) => {
      const { c, s } = around(10, i, 17);
      const out = 0.16 + (i % 3) * 0.12;
      return ball(
        c * w * out,
        s * d * out,
        h * (0.5 - out * 0.62),
        0.2,
        0.2,
        0.14,
        of("bloom", "yellow", "violet", "white")(i),
      );
    }),
  ]),

  // Vegetables and herbs
  plants.free("tomato_plants", [1.6, 0.5, 1.5], (w, d, h) =>
    row(Math.max(2, Math.round(w / 0.4)), w, (x, each, i) => [
      rod(x, 0, 0, h, 0.02, "wood"),
      ...times(4, (k) => [
        ball(
          x,
          0,
          h * (0.06 + k * 0.21),
          each * (0.84 - k * 0.1),
          d * (0.84 - k * 0.1),
          h * 0.26,
          leafTone(i + k),
        ),
        ball(
          x + (k % 2 ? 0.1 : -0.08),
          d * 0.3,
          h * (0.16 + k * 0.17),
          0.08,
          0.08,
          0.08,
          k > 2 ? "leaf_light" : "red",
        ),
      ]),
    ]),
  ),
  plants.free("bean_poles", [1, 1, 2.3], (w, d, h) =>
    times(6, (i) => {
      const { c, s } = around(6, i);
      return times(7, (k) => {
        const out = 0.42 * (1 - k / 7.4);
        const [x, y] = [c * w * out, s * d * out];
        return [
          rod(x, y, (k * h) / 7, h / 6.8, 0.025, "wood"),
          ...(k < 6 ? [ball(x, y, (k * h) / 7, 0.24, 0.24, h * 0.15, leafTone(i + k))] : []),
          ...(k === 2 || k === 4
            ? [ball(x * 1.1, y * 1.1, (k * h) / 7, 0.05, 0.05, 0.05, "red")]
            : []),
        ];
      }).slice(0, 18);
    }),
  ),
  plants.free("sweetcorn", [1.6, 0.8, 2], (w, d, h) =>
    times(Math.min(14, Math.max(6, Math.round(w * d * 7))), (i) => {
      const x = (noise(i + 0.5) - 0.5) * (w - 0.46);
      const y = (noise(i + 0.5, 0.5698) - 0.5) * (d - 0.46);
      return [
        rod(x, y, 0, h * 0.86, 0.035, "leaf_light"),
        ...times(3, (k) => ({
          ...ball(x, y, h * (0.26 + k * 0.18), 0.44, 0.08, h * 0.16, leafTone(i + k)),
          turn: k * 60 + i * 20,
        })),
        ball(x + 0.05, y + 0.03, h * 0.46, 0.08, 0.08, h * 0.14, "yellow"),
        ball(x, y, h * 0.84, 0.1, 0.1, h * 0.14, "sand"),
      ];
    }),
  ),
  plants.free("pumpkins", [1.8, 1.2, 0.45], (w, d, h) => [
    ...times(10, (i) => {
      const { turn, c, s } = around(10, i, i * 100);
      const out = 0.12 + (i % 3) * 0.1;
      return { ...ball(c * w * out, s * d * out, 0, 0.44, 0.36, h * 0.5, leafTone(i)), turn };
    }),
    ...times(4, (i) => {
      const { c, s } = around(4, i, 35);
      const size = 0.3 + noise(i) * 0.14;
      return [
        ball(c * w * 0.28, s * d * 0.28, 0, size, size, size * 0.78, "fire"),
        rod(c * w * 0.28, s * d * 0.28, size * 0.7, 0.08, 0.035, "green"),
      ];
    }),
  ]),
  plants.free("strawberries", [1.4, 0.5, 0.25], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.2, "sand", 0.03),
    ...row(Math.max(3, Math.round(w / 0.3)), w, (x, each, i) => [
      ball(x, 0, h * 0.14, each * 0.94, d * 0.7, h * 0.78, leafTone(i)),
      ...times(4, (k) => {
        const { c, s } = around(4, k, 45);
        return ball(
          x + c * each * 0.36,
          s * d * 0.36,
          h * 0.2,
          0.06,
          0.06,
          0.07,
          k === 1 ? "white" : "red",
        );
      }),
    ]),
  ]),
  plants.free("herb_spiral", [1.7, 1.7, 0.85], (w, d, h) => [
    ...times(26, (i) => {
      const { turn, c, s } = around(13, i);
      const out = 0.45 - i * 0.0145;
      return {
        ...box(
          c * w * out,
          s * d * out,
          0,
          0.16,
          w * out * 0.52,
          h * (0.22 + i * 0.022),
          i % 2 ? "main" : "soft",
          0.03,
        ),
        turn,
      };
    }),
    ...times(18, (i) => {
      const { c, s } = around(9, i, 20);
      const out = 0.36 - i * 0.0165;
      return ball(
        c * w * out,
        s * d * out,
        h * (0.18 + i * 0.022),
        0.2,
        0.2,
        h * 0.28,
        i % 6 === 3 ? "violet" : leafTone(i),
      );
    }),
  ]),
  plants.free("herb_table", [1.2, 0.6, 0.95], (w, d, h) => [
    ...legs(w, d, h * 0.7, 0.07),
    ...times(2, (i) => box(0, 0, h * (0.56 + i * 0.12), w, d, h * 0.115, "wood", 0)),
    soilIn(w - 0.08, d - 0.08, h * 0.8),
    ...times(10, (i) =>
      ball(
        ((i % 5) - 2) * w * 0.18,
        (i < 5 ? -1 : 1) * d * 0.2,
        h * 0.78,
        0.2,
        0.2,
        h * (0.13 + noise(i) * 0.09),
        i === 3 || i === 7 ? "violet" : leafTone(i),
      ),
    ),
  ]),

  // Pots
  plants.free("clay_pot", [0.45, 0.45, 0.42], (w, d, h) => [
    pot(0, 0, 0, w * 0.88, d * 0.88, h * 0.8, "brick"),
    round(0, 0, h * 0.78, w, d, h * 0.22, "brick"),
    round(0, 0, h, w * 0.82, d * 0.82, 0.006, "dark"),
  ]),
  plants.free("amphora", [0.55, 0.55, 1], (w, d, h) => [
    round(0, 0, 0, w * 0.4, d * 0.4, h * 0.36, "main", 2.4),
    round(0, 0, h * 0.36, w * 0.96, d * 0.96, h * 0.34, "main", 0.5),
    round(0, 0, h * 0.7, w * 0.44, d * 0.44, h * 0.2, "main", 0.9),
    round(0, 0, h * 0.9, w * 0.56, d * 0.56, h * 0.1, "main"),
    round(0, 0, h, w * 0.4, d * 0.4, 0.006, "dark"),
    ...[-1, 1].flatMap((i) => [
      box(i * w * 0.32, 0, h * 0.62, 0.035, 0.06, h * 0.26, "main", 0.01),
      box(i * w * 0.27, 0, h * 0.85, 0.09, 0.06, 0.035, "main", 0.01),
    ]),
  ]),
  plants.free("pot_group", [1.2, 0.9, 1.2], (w, d, h) => [
    ...place(
      [
        pot(0, 0, 0, 0.5, 0.5, h * 0.42),
        ball(0, 0, h * 0.36, 0.58, 0.58, h * 0.64, "green"),
        ball(-0.05, 0.04, h * 0.5, 0.44, 0.44, h * 0.46, "leaf_light"),
      ],
      -w * 0.24,
      -d * 0.14,
    ),
    ...place(
      [
        pot(0, 0, 0, 0.42, 0.42, h * 0.3, "brick"),
        ...flowerBall(0, 0, h * 0.24, 0.48, h * 0.32, 0.1, of("bloom", "white")),
      ],
      w * 0.24,
      -d * 0.12,
    ),
    ...place(
      [
        pot(0, 0, 0, 0.32, 0.32, h * 0.2, "soft"),
        ...swords(9, 0.42, 0.42, h * 0.16, h * 0.3, 0.05, () => "green"),
      ],
      w * 0.02,
      d * 0.28,
    ),
  ]),
  plants.free("flower_bowl", [0.75, 0.75, 0.6], (w, d, h) => [
    round(0, 0, 0, w * 0.44, d * 0.44, h * 0.12, "main"),
    round(0, 0, h * 0.12, w * 0.5, d * 0.5, h * 0.36, "main", 1.9),
    ball(0, 0, h * 0.34, w * 0.88, d * 0.88, h * 0.46, "green"),
    ...sprinkle(18, w * 0.92, d * 0.92, h * 0.52, h * 0.4, 0.12, of("red", "white", "bloom")),
  ]),
  plants.free("square_planter", [0.5, 0.5, 1.05], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.46, "main", 0.01),
    soilIn(w - 0.06, d - 0.06, h * 0.46),
    ball(0, 0, h * 0.5, w * 0.96, d * 0.96, h * 0.5, "green"),
    ball(-0.02, 0.02, h * 0.58, w * 0.78, d * 0.78, h * 0.42, "leaf_light"),
  ]),
  plants.free("tall_planter", [0.42, 0.42, 1.5], (w, d, h) => [
    round(0, 0, 0, w * 0.66, d * 0.66, h * 0.5, "main", 1.5),
    round(0, 0, h * 0.5, w * 0.84, d * 0.84, 0.01, "dark"),
    ...swords(16, w * 1.2, d * 1.2, h * 0.46, h * 0.54, 0.04, () => "green"),
  ]),
  plants.free("long_planter", [1.4, 0.4, 1.1], (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.42, "main", 0.01),
    soilIn(w - 0.06, d - 0.06, h * 0.42),
    ...row(Math.max(3, Math.round(w / 0.32)), w * 0.94, (x, each, i) => [
      round(x, 0, h * 0.4, each * 0.3, d * 0.4, h * 0.34, "green", 2.1),
      ball(
        x,
        0,
        h * 0.56,
        each * 0.8,
        d * 0.74,
        h * (0.36 + (i % 2) * 0.08),
        i % 2 ? "leaf_light" : "green",
      ),
      ball(x + 0.03, d * 0.24, h * 0.44, 0.18, 0.14, 0.12, i % 2 ? "violet" : "white"),
    ]),
  ]),
  plants.free("wooden_barrel", [0.75, 0.75, 0.95], (w, d, h) => [
    // Half a barrel: staves, and two hoops between them.
    round(0, 0, 0, w * 0.76, d * 0.76, h * 0.1, "wood", 1.04),
    round(0, 0, h * 0.1, w * 0.81, d * 0.81, 0.04, "dark"),
    round(0, 0, h * 0.1 + 0.04, w * 0.8, d * 0.8, h * 0.2, "wood", 1.08),
    round(0, 0, h * 0.3 + 0.04, w * 0.89, d * 0.89, 0.04, "dark"),
    round(0, 0, h * 0.3 + 0.08, w * 0.88, d * 0.88, h * 0.08, "wood", 1.03),
    round(0, 0, h * 0.38 + 0.08, w * 0.8, d * 0.8, 0.01, "dark"),
    ball(0, 0, h * 0.42, w * 0.86, d * 0.86, h * 0.4, "green"),
    ...sprinkle(16, w * 0.9, d * 0.9, h * 0.5, h * 0.4, 0.13, of("fire", "yellow", "red")),
  ]),
  plants.free("zinc_tub", [0.9, 0.5, 0.6], (w, d, h) => [
    round(0, 0, 0, w * 0.84, d * 0.84, h * 0.5, "metal", 1.14),
    ...[-1, 1].map((i) => box(i * w * 0.48, 0, h * 0.36, 0.035, 0.14, 0.03, "metal", 0.01)),
    round(0, 0, h * 0.5, w * 0.88, d * 0.86, 0.01, "dark"),
    ...row(3, w * 0.8, (x) => ball(x, 0, h * 0.44, 0.34, d * 0.8, h * 0.4, "green")),
    ...times(12, (i) =>
      ball(
        (noise(i + 0.5) - 0.5) * w * 0.76,
        (noise(i + 0.5, 0.5698) - 0.5) * d * 0.6,
        h * 0.76,
        0.11,
        0.11,
        h * 0.18,
        of("bloom", "white", "violet")(i),
      ),
    ),
  ]),
  plants.wall(
    "window_box",
    [1, 0.26, 0.5],
    (w, d, h) => [
      box(0, 0, 0, w, d * 0.86, h * 0.42, "main", 0.02),
      ...row(Math.max(4, Math.round(w / 0.18)), w * 0.96, (x, each, i) => [
        ball(x, 0, h * 0.34, each * 1.1, d * 0.9, h * 0.42, "green"),
        ball(x, d * 0.1, h * 0.62, 0.14, 0.14, h * 0.32, of("red", "bloom", "red", "white")(i)),
        ball(x, d * 0.42, h * (0.1 + (i % 2) * 0.1), 0.1, 0.06, h * 0.34, i % 2 ? "green" : "red"),
      ]),
    ],
    0.75,
  ),
  plants.free(
    "hanging_basket",
    [0.5, 0.5, 0.85],
    (w, d, h) => [
      ...times(3, (i) => {
        const { c, s } = around(3, i);
        return rod(c * w * 0.14, s * d * 0.14, h * 0.5, h * 0.5, 0.01, "dark");
      }),
      round(0, 0, h * 0.2, w * 0.4, d * 0.4, h * 0.3, "wood", 1.8),
      ball(0, 0, h * 0.36, w * 0.88, d * 0.88, h * 0.34, "green"),
      ...sprinkle(14, w * 0.88, d * 0.88, h * 0.46, h * 0.24, 0.1, of("bloom", "violet", "white")),
      ...times(9, (i) => {
        const { c, s } = around(9, i);
        return ball(
          c * w * 0.41,
          s * d * 0.41,
          h * (0.02 + noise(i) * 0.16),
          0.09,
          0.09,
          h * 0.36,
          i % 2 ? "green" : "bloom",
        );
      }),
    ],
    1.5,
  ),
  plants.wall("flower_stairs", [0.9, 0.7, 1.1], (w, d, h) =>
    times(3, (k) => {
      const y = d * (0.33 - k * 0.33);
      const z = h * (0.16 + k * 0.24);
      return [
        box(0, y, z, w, d * 0.3, 0.025, "wood", 0),
        ...[-1, 1].map((i) => box(i * (w / 2 - 0.02), y - d * 0.1, 0, 0.035, 0.035, z, "wood", 0)),
        ...row(3, w * 0.96, (x, _each, i) => [
          pot(
            x,
            y,
            z + 0.025,
            0.19,
            0.19,
            0.15,
            (["brick", "main", "soft"] as const)[(i + k) % 3]!,
          ),
          ball(x, y, z + 0.14, 0.24, 0.22, h * 0.15, "green"),
          ...((i + k) % 2
            ? []
            : [
                ball(
                  x,
                  y + 0.02,
                  z + 0.14 + h * 0.08,
                  0.13,
                  0.13,
                  h * 0.1,
                  of("red", "yellow", "violet")(i + k),
                ),
              ]),
        ]),
      ];
    }),
  ),
  plants.free("planter_tower", [0.55, 0.55, 1.35], (w, d, h) =>
    times(4, (k) => {
      const wide = 1 - k * 0.17;
      const z = k * h * 0.22;
      return [
        round(0, 0, z, w * wide * 0.62, d * wide * 0.62, h * 0.17, "main", 1.24),
        ...times(6, (i) => {
          const { c, s } = around(6, i, k * 30);
          return ball(
            c * w * wide * 0.36,
            s * d * wide * 0.36,
            z + h * 0.12,
            0.17,
            0.17,
            h * 0.12,
            (i + k) % 3 === 0 ? "red" : leafTone(i),
          );
        }),
        ...(k === 3 ? [ball(0, 0, z + h * 0.14, w * 0.5, d * 0.5, h * 0.2, "leaf_light")] : []),
      ];
    }),
  ),
  plants.free("flower_cart", [0.75, 1.5, 0.95], (w, d, h) => [
    ...[-1, 1].flatMap((i) => [
      ball(i * w * 0.42, -d * 0.08, 0, 0.07, h * 0.52, h * 0.52, "wood"),
      ball(i * w * 0.44, -d * 0.08, h * 0.17, 0.08, h * 0.18, h * 0.18, "dark"),
    ]),
    box(0, -d * 0.12, h * 0.3, w * 0.7, d * 0.66, h * 0.24, "main", 0.02),
    ...[-1, 1].map((i) => box(i * w * 0.28, d * 0.32, h * 0.36, 0.045, d * 0.34, 0.045, "wood", 0)),
    ...[-1, 1].map((i) => box(i * w * 0.28, d * 0.18, 0, 0.045, 0.045, h * 0.36, "wood", 0)),
    ...times(6, (i) =>
      ball(
        ((i % 2) - 0.5) * w * 0.32,
        -d * 0.34 + Math.floor(i / 2) * d * 0.22,
        h * 0.46,
        0.36,
        0.36,
        h * 0.34,
        "green",
      ),
    ),
    ...times(14, (i) =>
      ball(
        (noise(i + 0.5) - 0.5) * w * 0.6,
        -d * 0.12 + (noise(i + 0.5, 0.5698) - 0.5) * d * 0.56,
        h * 0.74,
        0.13,
        0.13,
        h * 0.16,
        of("bloom", "yellow", "violet", "white")(i),
      ),
    ),
  ]),
  plants.wall("vertical_garden", [1.2, 0.25, 1.7], (w, d, h) => [
    box(0, -d * 0.4, 0, w, d * 0.2, h, "wood", 0),
    ...times(4, (k) => [
      box(0, 0, h * (0.06 + k * 0.24), w * 0.96, d * 0.5, h * 0.09, "wood", 0),
      ...row(Math.max(4, Math.round(w / 0.24)), w * 0.92, (x, each, i) => [
        ball(x, d * 0.02, h * (0.12 + k * 0.24), each, d * 0.8, h * 0.13, leafTone(i + k)),
        ...((i + k * 2) % 3
          ? []
          : [
              ball(
                x,
                d * 0.3,
                h * (0.17 + k * 0.24),
                0.1,
                0.1,
                0.1,
                of("red", "yellow", "violet")(i + k),
              ),
            ]),
      ]),
    ]),
  ]),
  plants.free("potted_palm", [1.1, 1.1, 1.8], (w, d, h) => [
    pot(0, 0, 0, w * 0.46, d * 0.46, h * 0.26),
    ...times(4, (i) => round(0, 0, h * (0.24 + i * 0.09), 0.12, 0.12, h * 0.095, "wood", 1.15)),
    ball(0, 0, h * 0.52, 0.2, 0.2, h * 0.16, "green"),
    ...fronds(11, w, d, h * 0.38, h * 0.66, 0.13, () => "green"),
  ]),
  plants.free("potted_conifer", [0.55, 0.55, 1.6], (w, d, h) => [
    pot(0, 0, 0, w * 0.86, d * 0.86, h * 0.26),
    round(0, 0, h * 0.26, w * 0.9, d * 0.9, h * 0.72, "green", 0.06),
  ]),
  plants.free("potted_hydrangea", [0.75, 0.75, 1], (w, d, h) => [
    pot(0, 0, 0, w * 0.66, d * 0.66, h * 0.38),
    ball(0, 0, h * 0.32, w * 0.92, d * 0.92, h * 0.52, "green"),
    ...sprinkle(12, w * 0.94, d * 0.94, h * 0.46, h * 0.5, 0.21, of("violet", "bloom", "violet")),
  ]),
  plants.free("potted_grass", [0.7, 0.7, 1.2], (w, d, h) => [
    pot(0, 0, 0, w * 0.6, d * 0.6, h * 0.34),
    ...swords(18, w * 1.1, d * 1.1, h * 0.28, h * 0.66, 0.035, () => "green"),
    ...spread(7, 0.26, (x, y, i) =>
      ball(x * w, y * d, h * (0.76 + noise(i) * 0.04), 0.06, 0.06, h * 0.2, "sand"),
    ),
  ]),
];
