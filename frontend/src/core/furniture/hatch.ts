/** The attic ladder: a lid in the ceiling, on which a ladder lies folded when it is closed. */
import { box, slope, times, type Door, type Part } from "./parts.ts";

export const ATTIC_LADDER = "attic_ladder";

/** How long the lid is, compared with the way that the ladder needs on the floor. */
const LID = 0.62;
/** So far below the ceiling the lid ends. */
const GAP = 0.03;
const THICK = 0.04;
const FRAME = 0.05;

export const hatchLength = (d: number): number => d * LID;

const frame = (w: number, d: number, h: number): Part[] => {
  const long = hatchLength(d);
  const y = -d / 2 + long / 2;
  return [
    ...[-1, 1].map((i) => box((i * (w - FRAME)) / 2, y, h - 0.08, FRAME, long, 0.08, "wood", 0)),
    ...[-1, 1].map((i) =>
      box(0, y + (i * (long - FRAME)) / 2, h - 0.08, w - FRAME * 2, FRAME, 0.08, "wood", 0),
    ),
  ];
};

/** Drawn as it is when it is open. The first part of the door is the lid. */
export function atticLadder(w: number, d: number, h: number): Part[] {
  const door: Door = { kind: "hatch", inside: null };
  const long = Math.hypot(d, h);
  const share = (hatchLength(d) - FRAME) / long;
  const wide = w - FRAME * 2 - 0.02;
  const count = Math.max(4, Math.round(h / 0.26));
  const lid = slope(
    0,
    (-d + d * share) / 2,
    h * (1 - share) - GAP - THICK,
    wide,
    d * share,
    THICK,
    h * share,
    "white",
  );
  const ladder = [
    ...[-1, 1].map((i) => slope(i * wide * 0.36, 0, 0, 0.035, d, 0.1, h - 0.02, "wood")),
    ...times(count, (i) => {
      const k = (i + 1) / (count + 1);
      // Also its back lies on the ladder, and not below it.
      return box(0, d / 2 - d * k, h * k + (0.04 * h) / d, wide * 0.72, 0.08, 0.025, "wood", 0);
    }),
  ];
  return [...frame(w, d, h), ...[lid, ...ladder].map((p) => ({ ...p, door }))];
}

/** Closed by hand: only the lid and its frame. */
export const closedHatch = (all: readonly Part[], w: number, d: number, h: number): Part[] => {
  const long = hatchLength(d) - FRAME;
  const lid = all.find((p) => p.door)!;
  const y = -d / 2 + long / 2;
  return [
    ...all.filter((p) => !p.door),
    { ...lid, y, z: h - GAP - THICK, w: w - FRAME * 2 - 0.02, d: long, rise: 0 },
  ];
};

/**
 * From where a point is when the hatch is open to where it is when it is open this far. The lid
 * turns around its back, and the ladder on it unfolds.
 */
export function hatchMotion(
  parts: readonly Part[],
  open: number,
): (y: number, z: number) => readonly [y: number, z: number] {
  const lid = parts[0]!;
  const [y0, z0] = [lid.y - lid.d / 2, lid.z + lid.rise + lid.h];
  const angle = Math.atan2(lid.rise, lid.d);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const long = Math.hypot(lid.d, lid.rise);
  const along = (y: number, z: number): number => (y - y0) * c - (z - z0) * s;
  const whole = Math.max(...parts.map((p) => along(p.y + p.d / 2, p.z)));
  const fold = long / whole + (1 - long / whole) * open;
  const [co, so] = [Math.cos(angle * open), Math.sin(angle * open)];
  return (y, z) => {
    const u = along(y, z);
    const v = (y - y0) * s + (z - z0) * c;
    const at = v > 1e-6 ? u * fold : u;
    return [y0 + at * co + v * so, z0 - at * so + v * co];
  };
}
