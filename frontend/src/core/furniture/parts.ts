/**
 * The building blocks of furniture.
 *
 * Coordinates of parts: `x`/`y` is the middle, relative to the middle of the piece, and `z`
 * the bottom, from the bottom of the piece. The back of a piece, the side that stands against a
 * wall, is at `-y`.
 */
import { rotate } from "../geometry/vec.ts";
import type { PartRole, Point } from "../types.ts";

export const TONES = [
  "main",
  "soft",
  "wood",
  "dark",
  "metal",
  "white",
  "glass",
  "water",
  "green",
  "screen",
  "shade",
  "fire",
  "brick",
  "sand",
  "bloom",
  "leaf",
  "leaf_light",
  "leaf_dark",
  "red",
  "yellow",
  "violet",
] as const;
/**
 * The colour of the piece changes `main`, `soft`, `bloom` (flowers) and `leaf` with its two
 * shades, and its second colour `wood`. Leaves that keep their colour, for example in a pot,
 * are `green`.
 */
export type Tone = (typeof TONES)[number];

/**
 * How a door opens: around its left or right side, down like the one of an oven, up like a
 * lid (a `vent` only a little), out like a drawer, or to the side. The cloth of an awning rolls out,
 * or folds up like a fan. A `hatch` in the ceiling comes down with its ladder.
 */
export type DoorKind =
  | "left"
  | "right"
  | "flap"
  | "lid"
  | "vent"
  | "drawer"
  | "slide_left"
  | "slide_right"
  | "hatch"
  | "roll"
  | "fold";

/** Parts with the same door open together. */
export interface Door {
  readonly kind: DoorKind;
  /** What one sees behind it. Null when there is something real behind it. */
  readonly inside: Tone | null;
  /** Somebody has chosen how many of these there are. */
  readonly chosen?: true;
  /** In a kitchen from parts, the unit that it belongs to. */
  readonly unit?: number;
}

export interface Part {
  readonly shape: "box" | "cylinder" | "ball";
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
  /** Corner radius, for boxes seen from above. */
  readonly r: number;
  readonly tone: Tone;
  /** Turned around its own middle, in degrees. */
  readonly turn: number;
  /** Size of the top compared with the bottom. For cones and the roofs of tents. */
  readonly taper: number;
  /** How much higher a box is at its back than at its front, in metres. */
  readonly rise: number;
  /** A roof that one looks through, because more important things are below it. */
  readonly clear: boolean;
  readonly door: Door | null;
  /** For own models: the corners around its middle, for a box that is not a rectangle. */
  readonly outline?: readonly Point[];
  /** What it is for people who choose colours. `null`: nothing of its own. */
  readonly role: PartRole | null;
}

export const FURNITURE_GROUPS = [
  "living",
  "lamps",
  "dining",
  "work",
  "sleeping",
  "kids",
  "kitchen",
  "bath",
  "utility",
  "hobby",
  "outdoor",
  "outdoor_lamps",
  "roofs",
  "plants",
  "water",
  "fences",
  "vehicles",
  "building",
] as const;
export type FurnitureGroup = (typeof FURNITURE_GROUPS)[number];

export type MakeParts = (w: number, d: number, h: number) => Part[];

export interface FurnitureType {
  readonly type: string;
  readonly group: FurnitureGroup;
  readonly w: number;
  readonly d: number;
  readonly h: number;
  /** How high above the floor it usually hangs. */
  readonly z: number;
  /** Stands with its back against a wall, so the editor snaps it there. */
  readonly againstWall: boolean;
  readonly parts: MakeParts;
}

/** Pieces of one group: `wall` stand against a wall or hang on it, `free` anywhere. */
export const group = (
  name: FurnitureGroup,
): Readonly<
  Record<
    "wall" | "free",
    (
      type: string,
      size: readonly [w: number, d: number, h: number],
      parts: MakeParts,
      z?: number,
    ) => FurnitureType
  >
> => {
  const make =
    (againstWall: boolean) =>
    (
      type: string,
      [w, d, h]: readonly [number, number, number],
      parts: MakeParts,
      z = 0,
    ): FurnitureType => ({
      type,
      group: name,
      w,
      d,
      h,
      z,
      againstWall,
      parts,
    });
  return { wall: make(true), free: make(false) };
};

// ---------------------------------------------------------------------------------------
// Shapes

const PLAIN = { turn: 0, taper: 1, rise: 0, clear: false, door: null, role: null } as const;

export const box = (
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  tone: Tone = "main",
  r = 0.02,
): Part => ({ ...PLAIN, shape: "box", x, y, z, w, d, h, r, tone });

export const round = (
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  tone: Tone = "main",
  taper = 1,
): Part => ({ ...PLAIN, shape: "cylinder", x, y, z, w, d, h, r: 0, tone, taper });

export const ball = (
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  tone: Tone = "main",
): Part => ({ ...PLAIN, shape: "ball", x, y, z, w, d, h, r: 0, tone });

/** A board that is `rise` higher at its back (`-y`) than at its front. */
export const slope = (
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  rise: number,
  tone: Tone = "main",
  r = 0,
): Part => ({ ...box(x, y, z, w, d, h, tone, r), rise });

/** A roof with four sides that lean towards the middle. With `taper` 0, it ends in a point. */
export const peak = (
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  tone: Tone = "main",
  taper = 0,
): Part => ({ ...box(x, y, z, w, d, h, tone, 0), taper });

/** Says what these parts are, for example the top of a counter. */
export const as = (role: PartRole, parts: readonly Part[]): Part[] =>
  parts.map((p) => ({ ...p, role }));

/** One looks through these. */
export const clear = (parts: readonly Part[]): Part[] => parts.map((p) => ({ ...p, clear: true }));

/** A slide that goes down towards the front, from `z` to the ground, with sides that hold one in. */
export const slide = (w: number, y: number, long: number, z: number, side: number): Part[] => {
  const count = 7;
  const each = long / count;
  const heightAt = (t: number): number => 0.06 + (z - 0.06) * (1 - t) ** 1.35;
  return times(count, (i) => {
    const low = heightAt((i + 1) / count);
    const rise = heightAt(i / count) - low;
    const at = y + (i + 0.5) * each;
    return [
      slope(0, at, low, w, each, 0.04, rise, "main"),
      ...[-1, 1].map((j) => slope((j * w) / 2, at, low, 0.05, each, side, rise, "main")),
    ];
  });
};

// ---------------------------------------------------------------------------------------
// Groups of shapes

/** Parts at another place, turned around the middle that they had. */
export const place = (parts: readonly Part[], x: number, y: number, turn = 0, z = 0): Part[] =>
  parts.map((p) => {
    const [dx, dy] = rotate([p.x, p.y], turn);
    return { ...p, x: x + dx, y: y + dy, z: p.z + z, turn: p.turn + turn };
  });

/** Left becomes right. */
export const mirror = (parts: readonly Part[]): Part[] =>
  parts.map((p) => ({ ...p, x: -p.x, turn: -p.turn }));

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

/** The same thing in all four corners. */
export const four = (make: (i: number, j: number) => Part): Part[] =>
  CORNERS.map(([i, j]) => make(i, j));

/** Four legs, a little inside the edges. */
export const legs = (w: number, d: number, h: number, size = 0.05, tone: Tone = "wood"): Part[] =>
  as(
    "legs",
    four((i, j) =>
      box((i * (w - size * 2)) / 2, (j * (d - size * 2)) / 2, 0, size, size, h, tone, 0),
    ),
  );

/** `count` equal pieces next to each other over a width. */
export const row = <T extends Part | Part[]>(
  count: number,
  w: number,
  make: (x: number, w: number, i: number) => T,
): Part[] => {
  const each = w / count;
  return Array.from({ length: count }, (_, i) => make(-w / 2 + each * (i + 0.5), each, i)).flat();
};

/** Numbers from 0 to `count - 1`. */
export const times = <T extends Part | Part[]>(count: number, make: (i: number) => T): Part[] =>
  Array.from({ length: count }, (_, i) => make(i)).flat();

// ---------------------------------------------------------------------------------------
// Doors

/** Parts that open together. The first one is the door, the others are on it. */
export const opens = (
  kind: DoorKind,
  parts: readonly Part[],
  inside: Tone | null = "dark",
  chosen = false,
): Part[] => {
  const door: Door = chosen ? { kind, inside, chosen } : { kind, inside };
  return parts.map((p) => ({ ...p, door }));
};

/** Two doors next to each other open away from each other. */
const hingeOf = (i: number): DoorKind => (i % 2 ? "right" : "left");

// ---------------------------------------------------------------------------------------
// Things that many pieces are made of

export const seat: MakeParts = (w, d, h) => {
  const arm = Math.min(0.18, w * 0.16);
  const back = Math.min(0.22, d * 0.28);
  const inner = w - 2 * arm;
  const count = Math.max(1, Math.round(inner / 0.75));
  return [
    box(0, 0, h * 0.08, w, d, h * 0.3, "main", 0.08),
    box(0, -d / 2 + back / 2, 0.1, w, back, h - 0.1, "main", 0.08),
    box(-w / 2 + arm / 2, 0, 0.1, arm, d, h * 0.66, "main", 0.07),
    box(w / 2 - arm / 2, 0, 0.1, arm, d, h * 0.66, "main", 0.07),
    ...row(count, inner, (x, each) => [
      ...as("cushion", [
        box(x, back / 2, h * 0.38, each - 0.02, d - back - 0.02, h * 0.14, "soft", 0.06),
        box(x, -d / 2 + back + 0.05, h * 0.5, each - 0.06, 0.13, h * 0.38, "soft", 0.05),
      ]),
    ]),
  ];
};

export const table: MakeParts = (w, d, h) => [
  ...legs(w, d, h - 0.04, 0.06),
  ...as("top", [box(0, 0, h - 0.04, w, d, 0.04, "wood", 0.03)]),
];

export const roundTable: MakeParts = (w, d, h) => [
  ...as("legs", [
    round(0, 0, 0, w * 0.5, d * 0.5, 0.03, "wood"),
    round(0, 0, 0.03, 0.1, 0.1, h - 0.07, "wood"),
  ]),
  ...as("top", [round(0, 0, h - 0.04, w, d, 0.04, "wood")]),
];

export const chair: MakeParts = (w, d, h) => [
  ...legs(w, d, h * 0.5, 0.035),
  box(0, 0, h * 0.5, w, d, 0.04, "main", 0.05),
  box(0, -d / 2 + 0.03, h * 0.5, w, 0.05, h * 0.5, "main", 0.02),
];

const CHAIR = { w: 0.44, d: 0.46, h: 0.85 } as const;
/** A chair whose seat looks at the middle from this side. `turn` 0 stands at the back. */
export const chairAt = (x: number, y: number, turn: number): Part[] =>
  place(chair(CHAIR.w, CHAIR.d, CHAIR.h), x, y, turn);
export const CHAIR_DEPTH = CHAIR.d;

export const bed: MakeParts = (w, d, h) => {
  const mattress = Math.max(0.2, h * 0.55);
  const pillows = w > 1.2 ? 2 : 1;
  return [
    box(0, 0, 0.05, w, d, mattress * 0.55, "wood", 0.03),
    box(0, -d / 2 + 0.04, 0, w, 0.08, h, "wood", 0.02),
    box(0, 0.04, mattress * 0.6, w - 0.06, d - 0.12, mattress * 0.5, "white", 0.06),
    ...row(pillows, w - 0.16, (x, each) =>
      as("cushion", [box(x, -d / 2 + 0.34, mattress * 1.1, each - 0.1, 0.36, 0.1, "white", 0.08)]),
    ),
    box(0, d * 0.14, mattress * 1.08, w - 0.02, d * 0.68, 0.06, "main", 0.06),
  ];
};

export const cabinet = (
  w: number,
  d: number,
  h: number,
  doorWidth: number,
  tone: Tone = "main",
): Part[] => [
  box(0, 0, 0, w, d, h, tone, 0.01),
  ...row(Math.max(1, Math.round(w / doorWidth)), w, (x, each, i) =>
    opens(hingeOf(i), [box(x, d / 2 - 0.01, 0.04, each - 0.02, 0.03, h - 0.08, "soft", 0)]),
  ),
];

/** Drawers over the whole width, one above the other. */
export const drawers = (
  count: number,
  w: number,
  d: number,
  h: number,
  tone: Tone = "main",
): Part[] => [
  box(0, 0, 0, w, d, h, tone, 0.01),
  ...times(count, (i) => {
    const each = (h - 0.08) / count;
    return opens("drawer", [
      box(0, d / 2 - 0.01, 0.05 + i * each, w - 0.03, 0.03, each - 0.02, "soft", 0),
      box(0, d / 2 + 0.01, 0.05 + (i + 0.5) * each, w * 0.24, 0.02, 0.02, "metal", 0),
    ]);
  }),
];

/** Boards between two sides, with things on them. */
export const shelves = (w: number, d: number, h: number, count: number, filled = true): Part[] => {
  const gap = (h - 0.03) / count;
  return [
    box(0, -d / 2 + 0.01, 0, w, 0.02, h, "wood", 0),
    box(-w / 2 + 0.015, 0, 0, 0.03, d, h, "wood", 0),
    box(w / 2 - 0.015, 0, 0, 0.03, d, h, "wood", 0),
    ...times(count + 1, (i) => box(0, 0, i * gap, w, d, 0.03, "wood", 0)),
    ...(filled
      ? times(count, (i) =>
          box(
            (i % 2 ? 1 : -1) * w * 0.1,
            -0.02,
            i * gap + 0.03,
            w * 0.7,
            d * 0.7,
            gap * 0.62,
            i % 2 ? "main" : "soft",
            0,
          ),
        )
      : []),
  ];
};

export const counter: MakeParts = (w, d, h) => [
  box(0, -0.01, 0, w, d - 0.04, h - 0.04, "main", 0),
  ...row(Math.max(1, Math.round(w / 0.6)), w, (x, each, i) =>
    opens(hingeOf(i), [box(x, d / 2 - 0.03, 0.1, each - 0.02, 0.02, h - 0.2, "soft", 0)]),
  ),
  ...as("top", [box(0, 0, h - 0.04, w, d, 0.04, "wood", 0.01)]),
];

/** Always the same, but without a pattern that one sees. From 0 to 1. */
export const noise = (i: number, k = 0.7549): number => (i * k) % 1;

/** A thin upright stick. */
export const rod = (
  x: number,
  y: number,
  z: number,
  h: number,
  size = 0.03,
  tone: Tone = "metal",
): Part => round(x, y, z, size, size, h, tone);

/** Leaves of a plant or a tree around a middle. */
export const leaves = (
  w: number,
  d: number,
  z: number,
  h: number,
  tone: Tone = "green",
): Part[] => [
  ball(0, 0, z, w * 0.78, d * 0.78, h * 0.86, tone),
  ball(-w * 0.17, d * 0.13, z + h * 0.1, w * 0.62, d * 0.62, h * 0.6, tone),
  ball(w * 0.18, -d * 0.12, z + h * 0.2, w * 0.6, d * 0.6, h * 0.62, tone),
  ball(w * 0.06, d * 0.17, z + h * 0.42, w * 0.55, d * 0.55, h * 0.58, tone),
];

/** A bin, a pot, a bucket: wider at the top. */
export const pot = (
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  tone: Tone = "main",
): Part => round(x, y, z, w * 0.76, d * 0.76, h, tone, 1 / 0.76);

/** The front of a machine with a round door. */
export const machine = (w: number, d: number, h: number, z = 0): Part[] => [
  box(0, -0.02, z, w, d - 0.04, h - z, "white", 0.02),
  box(0, d / 2 - 0.03, h - 0.14, w - 0.04, 0.03, 0.1, "metal", 0),
  ...opens("left", [
    box(0, d / 2 - 0.02, z + (h - z) * 0.2, w * 0.62, 0.03, (h - z) * 0.5, "dark", 0),
  ]),
];
