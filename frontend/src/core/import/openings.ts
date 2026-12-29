/** Decides what a gap in a wall is: a door, a window, a passage, or something to check. */
import type { OpeningType, Point } from "../types.ts";
import type { Arc, Role } from "./drawing.ts";
import { toFrame, type Frame } from "./strips.ts";

/** A shape that is not a wall, in metres. */
export interface Hint {
  readonly role: Role;
  /** Name of its layer or block. "Garage door" says more than "door". */
  readonly name: string;
  readonly points: readonly Point[];
  readonly closed: boolean;
  readonly arc: Arc | null;
}

export interface Gap {
  readonly from: number;
  readonly to: number;
  readonly low: number;
  readonly high: number;
}

export interface Finding {
  readonly type: OpeningType;
  /** Where the drawing puts the opening, when it is more exact than the gap. */
  readonly span?: readonly [from: number, to: number];
  readonly hinge: "low" | "high";
  /** Side to which a door opens, along `v`. */
  readonly swing: 1 | -1;
  /** What was drawn for it. One door swing belongs to one door only. */
  readonly hint?: Hint | undefined;
  /** The drawing says it clearly. Otherwise a person should look at it. */
  readonly sure: boolean;
}

const DOOR_MIN = 0.45;

/**
 * Looks at everything that is drawn in and around a gap. Null when there is nothing.
 * @param used door swings that belong to another door already
 */
export function explainGap(
  gap: Gap,
  frame: Frame,
  hints: readonly Hint[],
  used: Set<Hint>,
): Finding | null {
  const width = gap.to - gap.from;
  const thickness = gap.high - gap.low;
  const swing = findSwing(
    gap,
    frame,
    hints.filter((h) => !used.has(h)),
  );
  if (swing?.hint) used.add(swing.hint);
  if (swing) return { type: "door", ...swing, sure: true };

  /** Length of the gap that shapes of a role cover. */
  let windows = 0;
  let doors = 0;
  let doorName = "";
  let span: [number, number] | null = null;
  const levels: number[] = [];
  for (const hint of hints) {
    const inFrame = hint.points.map((p) => toFrame(frame, p));
    const us = inFrame.map((p) => p[0]);
    const vs = inFrame.map((p) => p[1]);
    const from = Math.max(gap.from, Math.min(...us));
    const to = Math.min(gap.to, Math.max(...us));
    if (to - from < width * 0.3 || Math.min(...us) < gap.from - width) continue;
    if (Math.max(...vs) < gap.low - 0.03 || Math.min(...vs) > gap.high + 0.03) continue;
    // The leaf of an open door in the next wall can lie in this gap by chance.
    if (hint.role === "doors" && !hint.closed && to - from < width * 0.85) continue;
    // A long line that only passes by, for example a dimension, starts far outside.
    if (Math.max(...us) - Math.min(...us) > width * 1.6) continue;
    if (hint.role === "windows" || hint.role === "doors") {
      span = span ? [Math.min(span[0], from), Math.max(span[1], to)] : [from, to];
    }
    if (hint.role === "windows") windows = Math.max(windows, to - from);
    if (hint.role === "doors") {
      doors = Math.max(doors, to - from);
      doorName ||= hint.name;
    }
    // Lines along the wall, as in the symbol of a window.
    const count = hint.closed ? inFrame.length : inFrame.length - 1;
    for (let i = 0; i < count; i++) {
      const a = inFrame[i]!;
      const b = inFrame[(i + 1) % inFrame.length]!;
      const along =
        Math.min(gap.to, Math.max(a[0], b[0])) - Math.max(gap.from, Math.min(a[0], b[0]));
      const flat = Math.abs(a[1] - b[1]) < 0.02;
      const v = (a[1] + b[1]) / 2;
      if (flat && along > width * 0.7 && v > gap.low - 0.02 && v < gap.high + 0.02) levels.push(v);
    }
  }
  const lines = levels
    .sort((p, q) => p - q)
    .filter((v, i, all) => i === 0 || v - all[i - 1]! > 0.008);
  const inner = lines.filter((v) => v > gap.low + 0.02 && v < gap.high - 0.02).length;

  const exact = span && span[1] - span[0] > width * 0.6 ? { span } : {};
  const plain = { hinge: "low", swing: 1, ...exact } as const;
  if (windows > width * 0.4) return { type: "window", ...plain, sure: true };
  if (doors > width * 0.4) {
    // A door without a swing: a passage, or a special door that its name tells.
    return { type: doorTypeByName(doorName) ?? "opening", ...plain, sure: true };
  }
  if (inner >= 1 && lines.length >= 3) return { type: "window", ...plain, sure: true };
  if (inner >= 2) return { type: "window", ...plain, sure: true };
  if (lines.length >= 2 && lines[lines.length - 1]! - lines[0]! > thickness * 0.8) {
    // Closed with a line on both sides, but nothing in it.
    return { type: "opening", ...plain, sure: true };
  }
  if (inner === 1) return { type: "window", ...plain, sure: false };
  return null;
}

export function doorTypeByName(name: string): OpeningType | null {
  if (/garag|sectional|rolltor/i.test(name)) return "garage_door";
  if (/slid|schieb|coulis|corred|scorrev|schuif|przesuw|posuv/i.test(name)) return "sliding_door";
  return null;
}

/** The arc that the leaf of a door draws. Double doors have one on each side. */
function findSwing(
  gap: Gap,
  frame: Frame,
  hints: readonly Hint[],
): Pick<Finding, "hinge" | "swing" | "hint"> | null {
  const width = gap.to - gap.from;
  if (width < DOOR_MIN) return null;
  type Swing = { hinge: "low" | "high"; swing: 1 | -1; hint: Hint; error: number };
  let best: Swing | null = null;
  const halves: Swing[] = [];
  for (const hint of hints) {
    const { arc, points } = hint;
    if (!arc || arc.sweep < 25 || arc.sweep > 185) continue;
    const isSingle = arc.radius > width * 0.7 && arc.radius < width * 1.3;
    const isHalf = arc.radius > width * 0.35 && arc.radius < width * 0.65;
    if (!isSingle && !isHalf) continue;
    const [u, v] = toFrame(frame, arc.center);
    const atLow = Math.abs(u - gap.from);
    const atHigh = Math.abs(u - gap.to);
    const error = Math.min(atLow, atHigh);
    if (error > 0.12 + width * 0.08 || v < gap.low - 0.15 || v > gap.high + 0.15) continue;
    // The side on which the middle of the arc lies.
    const [, middle] = toFrame(frame, points[Math.floor(points.length / 2)]!);
    const found: Swing = {
      hinge: atLow <= atHigh ? "low" : "high",
      swing: middle > v ? 1 : -1,
      hint,
      error,
    };
    if (isHalf) halves.push(found);
    else if (!best || error < best.error) best = found;
  }
  if (!best && new Set(halves.map((h) => h.hinge)).size === 2) best = halves[0]!;
  return best && { hinge: best.hinge, swing: best.swing, hint: best.hint };
}
