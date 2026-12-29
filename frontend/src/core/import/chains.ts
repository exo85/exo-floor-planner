/**
 * Puts pieces of wall together. A wall in a drawing is cut into pieces by its doors and
 * windows, and pieces next to a pillar can be thicker. A chain is one straight wall again.
 */
import type { Frame, Strip } from "./strips.ts";
import { fromFrame, toFrame } from "./strips.ts";
import { explainGap, type Finding, type Gap, type Hint } from "./openings.ts";
import type { Point } from "../types.ts";
import { cross, dot, sub } from "../geometry/vec.ts";

export interface ChainOpening extends Gap {
  readonly finding: Finding;
}

export interface Chain {
  readonly frame: Frame;
  /** Middle of the wall. */
  v: number;
  thickness: number;
  from: number;
  to: number;
  readonly openings: ChainOpening[];
  /** Length without the openings. */
  readonly solid: number;
  /** Lower and upper face of all pieces, to see what the chain covers. */
  readonly low: number;
  readonly high: number;
}

/** A gap that nothing in the drawing explains. */
export interface OpenGap {
  readonly a: Point;
  readonly b: Point;
  readonly thickness: number;
}

/** Half centimetres are exact enough, and equal walls stay equal. */
export const roundThickness = (v: number): number => Math.max(0.03, Math.round(v * 200) / 200);

const TOUCH = 0.015;
/** Wider gaps are not a door or a window any more, but two different walls. */
const MAX_OPENING = 8;
/** Up to here, a gap without an explanation is worth a question. */
const MAX_QUESTION = 3;
const MIN_OPENING = 0.12;

const overlapOf = (a: Strip, b: Strip): number => Math.min(a.high, b.high) - Math.max(a.low, b.low);

/** Tells which parts of a gap are really open. Where walls meet, lines are interrupted too. */
export type OpenParts = (gap: Gap) => Gap[];

export function buildChains(
  strips: readonly Strip[],
  frame: Frame,
  hints: readonly Hint[],
  openParts: OpenParts,
  used: Set<Hint>,
): { chains: Chain[]; gaps: OpenGap[] } {
  const chains: Chain[] = [];
  const gaps: OpenGap[] = [];
  const free = new Set(strips);
  const byLength = [...strips].sort((p, q) => q.to - q.from - (p.to - p.from));

  for (const seed of byLength) {
    if (!free.has(seed)) continue;
    free.delete(seed);
    const members: Strip[] = [seed];
    const openings: ChainOpening[] = [];
    for (const direction of [1, -1] as const) {
      let end = seed;
      for (;;) {
        const next = nextStrip(end, direction, free);
        if (!next) break;
        const gap = gapBetween(end, next, direction);
        // Cracks do not count. Drawings are not that exact.
        const open = gap.to - gap.from > TOUCH ? openParts(gap).filter(isWide) : [];
        const explained = open.map((part) => explainGap(part, frame, hints, used));
        const unknown = open.filter((_, i) => !explained[i]);
        if (unknown.length > 0) {
          if (similar(end, next)) gaps.push(...questions(unknown, frame));
          break;
        }
        // One line, but two walls: each long part keeps its own thickness.
        if (open.length === 0 && changesThickness(end, next)) break;
        open.forEach((part, i) => openings.push(toOpening(part, explained[i]!)));
        free.delete(next);
        members.push(next);
        end = next;
      }
    }
    chains.push(makeChain(members, openings, frame));
  }
  return { chains, gaps };
}

const changesThickness = (a: Strip, b: Strip): boolean =>
  Math.min(a.to - a.from, b.to - b.from) > 0.8 &&
  Math.abs(a.low - b.low) + Math.abs(a.high - b.high) > 0.025;

const isWide = (gap: Gap): boolean => gap.to - gap.from >= MIN_OPENING;

const toOpening = (gap: Gap, finding: Finding): ChainOpening => ({
  ...gap,
  from: finding.span?.[0] ?? gap.from,
  to: finding.span?.[1] ?? gap.to,
  finding,
});

const questions = (gaps: readonly Gap[], frame: Frame, max = MAX_QUESTION): OpenGap[] =>
  gaps
    .filter((g) => g.to - g.from <= max)
    .map((g) => ({
      a: fromFrame(frame, g.from, (g.low + g.high) / 2),
      b: fromFrame(frame, g.to, (g.low + g.high) / 2),
      thickness: g.high - g.low,
    }));

const similar = (a: Strip, b: Strip): boolean =>
  Math.abs(a.high - a.low - (b.high - b.low)) < 0.05 && overlapOf(a, b) > (a.high - a.low) * 0.6;

/** The nearest piece that goes on in the same line. */
function nextStrip(end: Strip, direction: 1 | -1, free: ReadonlySet<Strip>): Strip | null {
  let best: Strip | null = null;
  let bestGap = MAX_OPENING;
  for (const s of free) {
    const gap = direction === 1 ? s.from - end.to : end.from - s.to;
    if (gap < -TOUCH || gap > bestGap) continue;
    const thinner = Math.min(s.high - s.low, end.high - end.low);
    if (overlapOf(s, end) < thinner * 0.6) continue;
    best = s;
    bestGap = gap;
  }
  return best;
}

function gapBetween(end: Strip, next: Strip, direction: 1 | -1): Gap {
  const [first, second] = direction === 1 ? [end, next] : [next, end];
  // Next to a pillar, the opening is as thick as the thinner side.
  const thin = first.high - first.low <= second.high - second.low ? first : second;
  return { from: first.to, to: second.from, low: thin.low, high: thin.high };
}

function makeChain(members: readonly Strip[], openings: ChainOpening[], frame: Frame): Chain {
  // The thickness that most of the wall has. Pillars do not change it.
  const totals: { low: number; high: number; length: number }[] = [];
  let solid = 0;
  for (const m of members) {
    const length = m.to - m.from;
    if (m.inner === 0) solid += length;
    const same = totals.find(
      (t) => Math.abs(t.low - m.low) < 0.02 && Math.abs(t.high - m.high) < 0.02,
    );
    if (same) same.length += length;
    else totals.push({ low: m.low, high: m.high, length });
  }
  for (const o of openings) {
    const same = totals.find(
      (t) => Math.abs(t.low - o.low) < 0.02 && Math.abs(t.high - o.high) < 0.02,
    );
    if (same) same.length += o.to - o.from;
  }
  const main = totals.reduce((best, t) => (t.length > best.length ? t : best));
  // A piece with lines inside, between solid pieces, is a window on the same layer.
  const windows = members
    .filter((m) => m.inner > 0 && m.to - m.from > 0.3 && solid > m.to - m.from)
    .map((m): ChainOpening => ({
      from: m.from,
      to: m.to,
      low: m.low,
      high: m.high,
      finding: { type: "window", hinge: "low", swing: 1, sure: false },
    }));
  return {
    frame,
    v: (main.low + main.high) / 2,
    thickness: main.high - main.low,
    from: Math.min(...members.map((m) => m.from)),
    to: Math.max(...members.map((m) => m.to)),
    openings: [...openings, ...windows].sort((p, q) => p.from - q.from),
    solid,
    low: Math.min(...members.map((m) => m.low)),
    high: Math.max(...members.map((m) => m.high)),
  };
}

/**
 * Removes pieces that only exist because a wall is also a little thick the other way
 * round: the ends of walls, narrow pieces between two windows, and pillars.
 */
export function withoutStubs(chains: readonly Chain[]): { chains: Chain[]; pillars: number } {
  const sorted = [...chains].sort((p, q) => q.to - q.from - (p.to - p.from));
  const kept: Chain[] = [];
  const pillars: Chain[] = [];
  for (const c of sorted) {
    const length = c.to - c.from;
    const covered = kept.some((k) => coverage(c, k) > 0.7);
    if (covered) continue;
    if (length < Math.max(0.3, c.thickness * 1.3) && c.openings.length === 0) {
      // A pillar looks like a short wall in both directions.
      if (c.thickness > 0.12 && !pillars.some((p) => coverage(c, p) > 0.5)) pillars.push(c);
      continue;
    }
    kept.push(c);
  }
  return { chains: kept, pillars: pillars.length };
}

/** Which part of `c` lies inside the wall `k`. Good enough for walls at right angles. */
function coverage(c: Chain, k: Chain): number {
  const corners = [
    [c.from, c.v - c.thickness / 2],
    [c.to, c.v - c.thickness / 2],
    [c.to, c.v + c.thickness / 2],
    [c.from, c.v + c.thickness / 2],
  ].map(([u, v]) => toFrame(k.frame, fromFrame(c.frame, u!, v!)));
  const us = corners.map((p) => p[0]);
  const vs = corners.map((p) => p[1]);
  const [u0, u1] = [Math.min(...us), Math.max(...us)];
  const [v0, v1] = [Math.min(...vs), Math.max(...vs)];
  const du = Math.min(u1, k.to + 0.02) - Math.max(u0, k.from - 0.02);
  const dv = Math.min(v1, Math.max(k.high, k.v) + 0.02) - Math.max(v0, Math.min(k.low, k.v) - 0.02);
  if (du <= 0 || dv <= 0) return 0;
  return (du * dv) / Math.max(1e-6, (u1 - u0) * (v1 - v0));
}

/** Where the middle line of one wall crosses another one, along the first. */
function crossing(c: Chain, other: Chain): { u: number; turn: number; past: number } | null {
  const turn = cross(c.frame.u, other.frame.u);
  if (Math.abs(turn) < 0.2) return null;
  const p = fromFrame(c.frame, 0, c.v);
  const q = fromFrame(other.frame, 0, other.v);
  const u = cross(sub(q, p), other.frame.u) / turn;
  const at = dot(fromFrame(c.frame, u, c.v), other.frame.u);
  return { u, turn, past: Math.max(other.from - at, at - other.to, 0) };
}

/**
 * A door right next to a crossing wall: there is no piece of wall on its other side. Looks
 * from the end of a wall to the next wall, and closes the way when a door is drawn there.
 */
export function closeEnds(
  chains: readonly Chain[],
  hints: readonly Hint[],
  openParts: ReadonlyMap<Frame, OpenParts>,
  used: Set<Hint>,
): OpenGap[] {
  const gaps: OpenGap[] = [];
  for (const c of chains) {
    for (const side of ["from", "to"] as const) {
      const outward = side === "from" ? -1 : 1;
      const end = c[side];
      let next: { face: number; middle: number } | null = null;
      let touches = false;
      for (const other of chains) {
        const hit = other === c ? null : crossing(c, other);
        if (!hit || hit.past > c.thickness + 0.06) continue;
        const face = hit.u - (outward * other.thickness) / 2 / Math.abs(hit.turn);
        const way = (face - end) * outward;
        if (way < -other.thickness - 0.02) continue;
        // This wall ends at another one already. A door can still follow after the corner.
        if (way < 0.07) {
          touches = true;
          continue;
        }
        if (!next || way < (next.face - end) * outward) next = { face, middle: hit.u };
      }
      if (!next) continue;
      const gap: Gap = {
        from: Math.min(end, next.face),
        to: Math.max(end, next.face),
        low: c.v - c.thickness / 2,
        high: c.v + c.thickness / 2,
      };
      if (gap.to - gap.from > MAX_OPENING) continue;
      const open = (openParts.get(c.frame)?.(gap) ?? [gap]).filter(isWide);
      const explained = open.map((part) => explainGap(part, c.frame, hints, used));
      const unknown = open.filter((_, i) => !explained[i]);
      if (unknown.length > 0) {
        // Many walls simply end. Only ask when it could be a door.
        if (!touches) gaps.push(...questions(unknown, c.frame, 1.3));
        continue;
      }
      // Nothing is open and nothing is drawn: the wall ends at the corner.
      if (open.length === 0 && touches) continue;
      open.forEach((part, i) => c.openings.push(toOpening(part, explained[i]!)));
      c[side] = next.middle;
    }
  }
  return gaps;
}

/**
 * Doors and windows that fill the whole way between two walls. There is no piece of wall in
 * their line at all, so nothing has found them yet.
 */
export function addLoneOpenings(
  chains: Chain[],
  hints: readonly Hint[],
  frames: readonly Frame[],
  used: Set<Hint>,
): void {
  for (const hint of hints) {
    if ((hint.role !== "doors" && hint.role !== "windows") || !hint.closed) continue;
    if (hint.points.length < 4 || hint.points.length > 6) continue;
    for (const frame of frames) {
      const inFrame = hint.points.map((p) => toFrame(frame, p));
      const us = inFrame.map((p) => p[0]);
      const vs = inFrame.map((p) => p[1]);
      const gap: Gap = {
        from: Math.min(...us),
        to: Math.max(...us),
        low: Math.min(...vs),
        high: Math.max(...vs),
      };
      const thickness = gap.high - gap.low;
      const width = gap.to - gap.from;
      if (width < 0.5 || width < thickness * 1.5 || thickness < 0.045 || thickness > 0.6) continue;
      const middle = fromFrame(frame, (gap.from + gap.to) / 2, (gap.low + gap.high) / 2);
      if (chains.some((c) => contains(c, middle))) break;
      const lone: Chain = {
        frame,
        v: (gap.low + gap.high) / 2,
        thickness,
        from: gap.from,
        to: gap.to,
        openings: [],
        solid: 0,
        low: gap.low,
        high: gap.high,
      };
      // Both sides must touch a wall, otherwise it is a loose symbol.
      const held = ([-1, 1] as const).every((outward) =>
        chains.some((other) => {
          const hit = crossing(lone, other);
          if (!hit || hit.past > thickness + 0.06) return false;
          const end = outward < 0 ? lone.from : lone.to;
          const way = (hit.u - end) * outward;
          return way > -0.05 && way < other.thickness / 2 + 0.08;
        }),
      );
      const finding = held ? explainGap(gap, frame, hints, used) : null;
      if (finding) {
        lone.openings.push(toOpening(gap, finding));
        chains.push(lone);
      }
      break;
    }
  }
}

function contains(c: Chain, p: Point): boolean {
  const [u, v] = toFrame(c.frame, p);
  return u > c.from - 0.05 && u < c.to + 0.05 && Math.abs(v - c.v) < c.thickness / 2 + 0.05;
}

/**
 * Makes the middle lines of the walls meet. In a drawing, walls end at the face of the next
 * wall, which is half a thickness too early.
 */
export function joinEnds(chains: readonly Chain[]): void {
  // Two pieces of one wall with a different thickness get the same middle line.
  const sorted = [...chains].sort((p, q) => q.to - q.from - (p.to - p.from));
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]!;
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j]!;
      if (Math.abs(cross(a.frame.u, b.frame.u)) > 0.01) continue;
      const along = dot(a.frame.u, b.frame.u) > 0 ? 1 : -1;
      const v = b.v * along;
      const [from, to] = along > 0 ? [b.from, b.to] : [-b.to, -b.from];
      const gap = Math.max(from - a.to, a.from - to);
      const off = Math.abs(v - a.v);
      // Another wall can end between them.
      if (gap > 0.65 || gap < -0.05 || off < 1e-6 || off > 0.13) continue;
      b.v = a.v * along;
    }
  }

  const ends = chains.flatMap((c) => [
    { c, side: "from" as const },
    { c, side: "to" as const },
  ]);
  const moves: { c: Chain; side: "from" | "to"; u: number }[] = [];
  for (const { c, side } of ends) {
    const end = side === "from" ? c.from : c.to;
    const outward = side === "from" ? -1 : 1;
    let best: { u: number; cost: number } | null = null;
    for (const other of chains) {
      if (other === c) continue;
      const hit = crossing(c, other);
      if (!hit) continue;
      const { u, turn, past } = hit;
      const beyond = (u - end) * outward;
      const reach = other.thickness / Math.abs(turn);
      if (beyond > reach + 0.06 || beyond < -reach - 0.02) continue;
      // The other wall has to be there, or end close to it.
      if (past > c.thickness + 0.06) continue;
      const cost = Math.abs(beyond) + past * 0.5;
      if (!best || cost < best.cost) best = { u, cost };
    }
    if (best) moves.push({ c, side, u: best.u });
  }
  for (const { c, side, u } of moves) c[side] = u;
}
