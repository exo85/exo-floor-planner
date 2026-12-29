/**
 * Finds the walls in a pile of lines. A wall is the space between two parallel lines, 5 to
 * 60 cm apart. It does not matter whether the lines are loose, or belong to an outline.
 *
 * All lines of one direction are looked at together, turned so that they run along `u`.
 * Between two neighbouring ends of lines nothing changes, so there the lines can simply be
 * sorted by `v`, and the narrow gaps between them are pieces of wall.
 */
import type { Point } from "../types.ts";
import { distance, dot } from "../geometry/vec.ts";
import { pointInPolygon } from "../geometry/polygon.ts";

export type Line = readonly [Point, Point];

export const MIN_THICKNESS = 0.045;
export const MAX_THICKNESS = 0.6;
/** Lines closer than this are the same line. */
const SAME = 0.012;

/** A direction and the frame that belongs to it. */
export interface Frame {
  readonly u: Point;
  readonly v: Point;
}

export const toFrame = (f: Frame, p: Point): Point => [dot(p, f.u), dot(p, f.v)];
export const fromFrame = (f: Frame, u: number, v: number): Point => [
  f.u[0] * u + f.v[0] * v,
  f.u[1] * u + f.v[1] * v,
];

/** A line along `u`. */
export interface Track {
  readonly v: number;
  readonly from: number;
  readonly to: number;
}

/** A piece of wall. `inner` counts lines inside it, as in a window. */
export interface Strip {
  readonly from: number;
  readonly to: number;
  readonly low: number;
  readonly high: number;
  readonly inner: number;
}

export interface DirectionGroup {
  readonly frame: Frame;
  readonly tracks: readonly Track[];
}

/**
 * The turn of the whole drawing in degrees, between -45 and 45: most walls are at right
 * angles to each other, so the longest total length of lines wins.
 */
export function mainDirection(lines: readonly Line[]): number {
  const bins = new Map<number, { length: number; sum: number }>();
  for (const [a, b] of lines) {
    const l = distance(a, b);
    if (l < 0.05) continue;
    let angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    angle = (((angle % 90) + 135) % 90) - 45;
    const key = Math.round(angle * 2);
    for (const k of [key - 1, key, key + 1]) {
      const bin = bins.get(k) ?? { length: 0, sum: 0 };
      bin.length += l;
      bin.sum += l * angle;
      bins.set(k, bin);
    }
  }
  let best = { length: 0, sum: 0 };
  for (const bin of bins.values()) if (bin.length > best.length) best = bin;
  const angle = best.length > 0 ? best.sum / best.length : 0;
  return Math.abs(angle) < 0.01 ? 0 : angle;
}

/** Sorts lines by direction. Almost straight lines become straight. */
export function groupLines(lines: readonly Line[]): DirectionGroup[] {
  const groups: { angle: number; length: number; lines: Line[] }[] = [];
  const angleOf = ([a, b]: Line): number => {
    const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    return ((angle % 180) + 180) % 180;
  };
  const difference = (p: number, q: number): number => {
    const d = Math.abs(p - q) % 180;
    return Math.min(d, 180 - d);
  };
  const sorted = lines
    .map((line) => ({ line, length: distance(...line), angle: angleOf(line) }))
    .filter((l) => l.length > 1e-4)
    .sort((p, q) => q.length - p.length);
  // The main directions always exist, so walls that are a little off join them.
  for (const angle of [0, 90]) groups.push({ angle, length: 0, lines: [] });
  for (const { line, length, angle } of sorted) {
    // Short lines have an inexact direction.
    const allowed = Math.min(8, 1.5 + 0.1 / length);
    let group = groups.find((g) => difference(g.angle, angle) <= allowed);
    if (!group) {
      group = { angle, length: 0, lines: [] };
      groups.push(group);
    }
    group.lines.push(line);
    group.length += length;
  }
  return groups
    .filter((g) => g.lines.length > 0)
    .map(({ angle, lines: members }) => {
      const r = (angle * Math.PI) / 180;
      const u: Point = [Math.abs(Math.cos(r)) < 1e-9 ? 0 : Math.cos(r), Math.sin(r)];
      const frame: Frame = { u, v: [-u[1], u[0]] };
      const tracks = members.map(([a, b]): Track => {
        const p = toFrame(frame, a);
        const q = toFrame(frame, b);
        return { v: (p[1] + q[1]) / 2, from: Math.min(p[0], q[0]), to: Math.max(p[0], q[0]) };
      });
      return { frame, tracks: mergeTracks(tracks) };
    });
}

/** Puts pieces of the same line together, and removes lines that were drawn twice. */
export function mergeTracks(tracks: readonly Track[]): Track[] {
  const sorted = [...tracks].sort((p, q) => p.v - q.v);
  const result: Track[] = [];
  let level: Track[] = [];
  const flush = (): void => {
    level.sort((p, q) => p.from - q.from);
    let now: { v: number; from: number; to: number } | null = null;
    let longest = 0;
    for (const t of level) {
      if (now && t.from <= now.to + SAME) {
        if (t.to - t.from > longest) {
          longest = t.to - t.from;
          now.v = t.v;
        }
        now.to = Math.max(now.to, t.to);
      } else {
        if (now) result.push(now);
        now = { ...t };
        longest = t.to - t.from;
      }
    }
    if (now) result.push(now);
    level = [];
  };
  for (const t of sorted) {
    if (level.length && t.v - level[level.length - 1]!.v > SAME / 2) flush();
    level.push(t);
  }
  flush();
  return result;
}

/**
 * Says whether a point is inside a wall, for drawings where walls are closed outlines.
 * Works for wall bodies, and for an outer outline with the rooms cut out of it.
 */
export class Bodies {
  private readonly outlines: { points: readonly Point[]; filled: boolean; box: number[] }[] = [];

  constructor(outlines: readonly { points: readonly Point[]; filled: boolean }[]) {
    const seen = new Set<string>();
    for (const { points, filled } of outlines) {
      const xs = points.map((p) => p[0]);
      const ys = points.map((p) => p[1]);
      const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      // The same outline drawn twice, for example with its hatching, counts once.
      const key = `${box.map((v) => Math.round(v * 200)).join()}/${filled}`;
      if (seen.has(key)) continue;
      seen.add(key);
      this.outlines.push({ points, filled, box });
    }
  }

  get count(): number {
    return this.outlines.length;
  }

  has(p: Point): boolean {
    let odd = false;
    for (const { points, filled, box } of this.outlines) {
      if (p[0] < box[0]! || p[1] < box[1]! || p[0] > box[2]! || p[1] > box[3]!) continue;
      if (!pointInPolygon(p, points)) continue;
      if (filled) return true;
      odd = !odd;
    }
    return odd;
  }
}

/** All pieces of wall in one direction. */
export function findStrips(group: DirectionGroup, bodies: Bodies | null): Strip[] {
  const { tracks, frame } = group;
  const events = [...new Set(tracks.flatMap((t) => [t.from, t.to]))].sort((p, q) => p - q);
  const starts = [...tracks].sort((p, q) => p.from - q.from);
  let next = 0;
  let active: Track[] = [];
  /** One entry per interval in which nothing changes. */
  const intervals: { from: number; to: number; levels: number[] }[] = [];
  for (let i = 0; i + 1 < events.length; i++) {
    const from = events[i]!;
    const to = events[i + 1]!;
    active = active.filter((t) => t.to > from + 1e-9);
    while (next < starts.length && starts[next]!.from <= from + 1e-9) {
      const t = starts[next++]!;
      if (t.to > from + 1e-9) active.push(t);
    }
    if (to - from < 1e-4 || active.length < 2) continue;
    intervals.push({ from, to, levels: active.map((t) => t.v).sort((p, q) => p - q) });
  }

  // How often each thickness occurs where there is no doubt. It decides where there is.
  const usual = new Map<number, number>();
  if (!bodies) {
    for (const { from, to, levels } of intervals) {
      for (const run of runsOf(levels)) {
        if (run.length === 2) {
          const key = Math.round((run[1]! - run[0]!) * 100);
          usual.set(key, (usual.get(key) ?? 0) + to - from);
        }
      }
    }
  }

  const strips: Strip[] = [];
  for (const { from, to, levels } of intervals) {
    const found = bodies
      ? insideBodies(levels, (from + to) / 2, frame, bodies)
      : runsOf(levels).flatMap((run) => chooseWalls(run, usual));
    for (const piece of found) strips.push({ from, to, ...piece });
  }
  return joinStrips(strips);
}

type Piece = Pick<Strip, "low" | "high" | "inner">;

/** Neighbouring lines that are close enough to be a wall, as groups. */
function runsOf(levels: readonly number[]): number[][] {
  const runs: number[][] = [];
  let run: number[] = [];
  for (const v of levels) {
    const last = run[run.length - 1];
    if (last === undefined || v - last <= MAX_THICKNESS) run.push(v);
    else {
      runs.push(run);
      run = [v];
    }
  }
  runs.push(run);
  return runs.filter((r) => r.length > 1);
}

/**
 * Several lines close together: a wall with a window in it, a wall with layers, or a wall
 * with a cupboard in front. Prefers the thickness that other walls have.
 */
function chooseWalls(run: readonly number[], usual: ReadonlyMap<number, number>): Piece[] {
  const score = (low: number, high: number): number => {
    const key = Math.round((high - low) * 100);
    return [key - 1, key, key + 1].reduce((sum, k) => sum + (usual.get(k) ?? 0), 0);
  };
  let best: { piece: Piece; score: number; from: number; to: number } | null = null;
  for (let i = 0; i < run.length; i++) {
    for (let j = i + 1; j < run.length; j++) {
      const low = run[i]!;
      const high = run[j]!;
      const thickness = high - low;
      if (thickness < MIN_THICKNESS || thickness > MAX_THICKNESS) continue;
      // Without a usual thickness: the widest up to 40 cm.
      const fallback = thickness <= 0.4 ? thickness * 0.01 : 0.001;
      const value = score(low, high) + fallback;
      if (!best || value > best.score) {
        best = { piece: { low, high, inner: j - i - 1 }, score: value, from: i, to: j };
      }
    }
  }
  if (!best) return [];
  // What is left on both sides can be another wall, but not one that touches this one.
  return [
    ...chooseWalls(run.slice(0, best.from), usual),
    best.piece,
    ...chooseWalls(run.slice(best.to + 1), usual),
  ];
}

function insideBodies(levels: readonly number[], u: number, frame: Frame, bodies: Bodies): Piece[] {
  const pieces: Piece[] = [];
  let open: { low: number; high: number; inner: number } | null = null;
  for (let i = 0; i + 1 < levels.length; i++) {
    const low = levels[i]!;
    const high = levels[i + 1]!;
    if (high - low < 0.002) {
      if (open) open.high = high;
      continue;
    }
    if (!bodies.has(fromFrame(frame, u, (low + high) / 2))) {
      open = null;
      continue;
    }
    if (open) {
      open.high = high;
      open.inner++;
    } else {
      open = { low, high, inner: 0 };
      pieces.push(open);
    }
  }
  return pieces.filter((p) => p.high - p.low >= MIN_THICKNESS && p.high - p.low <= MAX_THICKNESS);
}

/** Joins pieces that follow each other with the same thickness. */
function joinStrips(strips: readonly Strip[]): Strip[] {
  const sorted = [...strips].sort((p, q) => p.from - q.from);
  const result: { from: number; to: number; low: number; high: number; inner: number }[] = [];
  let open: typeof result = [];
  for (const s of sorted) {
    open = open.filter((o) => o.to >= s.from - SAME);
    const same = open.find(
      (o) =>
        Math.abs(o.low - s.low) < 0.006 &&
        Math.abs(o.high - s.high) < 0.006 &&
        o.inner > 0 === s.inner > 0,
    );
    if (same) {
      same.to = Math.max(same.to, s.to);
      same.inner = Math.max(same.inner, s.inner);
    } else {
      const added = { ...s };
      result.push(added);
      open.push(added);
    }
  }
  return result;
}
