/** Kitchens: counters with all that is built into them, and the cupboards above. */
import { pointInPolygon } from "../../geometry/polygon.ts";
import { distance, dot, normal, rotate, sub, unit } from "../../geometry/vec.ts";
import type { Point } from "../../types.ts";
import { facing, type Finder } from "./finder.ts";
import { machineKind, pieceKind, typeFor } from "./names.ts";
import { armsOf, boxAround, inBox, type Body, type Box } from "./shapes.ts";

/** A block that can be built into a counter. */
export interface Fitting {
  readonly kind: "sink" | "stove";
  readonly box: Box;
}

/** A part of a counter, measured from its middle. */
interface Slot {
  readonly type: string;
  readonly at: number;
  readonly w: number;
}

const DEPTH = [0.48, 0.85] as const;
const isCounter = (b: Body): boolean =>
  b.shape === "box" && b.short >= DEPTH[0] && b.short <= DEPTH[1] && b.long >= 0.9 && b.long <= 7;

const isRing = (b: Body): boolean =>
  b.shape === "round" && b.long >= 0.07 && b.long <= 0.36 && b.short / b.long > 0.85;

/** Four or more rings in a box. */
export function isHob(b: Body): boolean {
  if (b.shape !== "box" || b.short < 0.34 || b.short > 0.78 || b.long < 0.4 || b.long > 1.15) {
    return false;
  }
  const rings = b.inside.filter(isRing).length;
  return rings >= 4 && rings <= 10;
}

/** A box with a bowl or a drain in it. */
const isSink = (b: Body): boolean =>
  b.short >= 0.28 &&
  b.long >= 0.32 &&
  b.long <= 1.3 &&
  b.long / b.short < 2.8 &&
  b.inside.filter(isRing).length < 3 &&
  b.inside.some((i) => i.area > b.area * 0.12 || (i.shape === "round" && i.long < 0.13));

const outermost = (list: readonly Body[]): Body[] =>
  list.filter((b) => !list.some((o) => o.inside.includes(b)));

function slotsIn(f: Finder, counter: Body, fittings: Set<Fitting>): Slot[] {
  const { u, center, inside } = counter;
  const slots: Slot[] = [];
  const add = (type: string, box: Box, more: number): void => {
    const w = Math.abs(dot(box.u, u)) > 0.7 ? box.long : box.short;
    const at = dot(sub(box.center, center), u);
    if (slots.some((s) => Math.abs(s.at - at) < (s.w + w) / 2 - 0.1)) return;
    slots.push({ type, at, w: Math.max(more > 0 ? 0.6 : 0.4, w + more) });
  };

  const hobs = outermost(inside.filter(isHob));
  for (const hob of hobs) add("hob_counter", hob, 0.1);
  for (const fitting of fittings) {
    if (!inBox(fitting.box.center, counter, -0.05)) continue;
    fittings.delete(fitting);
    if (fitting.kind === "stove") add("hob_counter", fitting.box, 0.1);
    else add("kitchen_sink", fitting.box, 0.2);
  }
  for (const sink of outermost(inside.filter(isSink))) add("kitchen_sink", sink, 0.2);
  // Rings that nobody has drawn a frame around.
  const rings = inside.filter((b) => isRing(b) && b.long > 0.11);
  const frame = rings.length > 2 && boxAround(rings.flatMap((r) => [...r.points]));
  if (frame && frame.long < 0.9 && hobs.length === 0) add("hob_counter", frame, 0.1);

  // Machines below the counter, with a word or some letters.
  for (const { text, at } of f.texts) {
    if (!inBox(at, counter, -0.02)) continue;
    const around = inside.filter((b) => b.long < 0.8 && b.short > 0.35 && inBox(at, b));
    const box = around[around.length - 1];
    const kind = box ? machineKind(text) : pieceKind(text);
    if (!kind) continue;
    const place = box ?? { center: at, u, long: 0.6, short: 0.6 };
    const type =
      kind === "stove"
        ? "hob_counter"
        : kind === "sink"
          ? "kitchen_sink"
          : typeFor(kind, place.long, place.short);
    if (type) add(type, place, 0);
  }
  return slots.sort((a, b) => a.at - b.at);
}

/** A counter is one box in a drawing. In the plan, it is a row of cupboards. */
function placeRow(f: Finder, { u, center, long, short }: Box, slots: readonly Slot[]): number {
  const row: { type: string; from: number; to: number }[] = [];
  let done = -long / 2;
  const fill = (to: number): void => {
    if (to - done > 0.2) row.push({ type: "kitchen_counter", from: done, to });
    else if (row.length > 0) row[row.length - 1]!.to = to;
    else return;
    done = to;
  };
  slots.forEach(({ type, at, w }, i) => {
    const next = slots[i + 1];
    const limit = next ? (at + w / 2 + next.at - next.w / 2) / 2 : long / 2;
    if (at - w / 2 > done) fill(at - w / 2);
    const to = Math.min(Math.max(limit, at), Math.max(at + w / 2, done + 0.4), long / 2);
    row.push({ type, from: done, to });
    done = to;
  });
  fill(long / 2);
  if (row.length === 0) row.push({ type: "kitchen_counter", from: -long / 2, to: long / 2 });

  // The whole counter shows where the wall is.
  const v = normal(u);
  const back: Point = [-v[0], -v[1]];
  const rotation = facing(f.wayToWall(center, back) <= f.wayToWall(center, v) ? v : back);
  for (const { type, from, to } of row) {
    const m = (from + to) / 2;
    f.add(type, [center[0] + u[0] * m, center[1] + u[1] * m], { w: to - from, d: short }, rotation);
  }
  return rotation;
}

/** A line along the counter is the front of the cupboards above it. */
function wallCabinets(f: Finder, counter: Box, rotation: number): void {
  const front = rotate([0, 1], rotation);
  const along = rotate([1, 0], rotation);
  const back = dot(counter.center, front) - counter.short / 2;
  for (const { points, closed } of f.parts) {
    if (points.length > 8) continue;
    const ends = closed ? [...points, points[0]!] : points;
    for (let i = 1; i < ends.length; i++) {
      const [a, b] = [ends[i - 1]!, ends[i]!];
      const long = distance(a, b);
      if (long < 0.55 || Math.abs(dot(unit(sub(b, a)), along)) < 0.995) continue;
      const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const deep = dot(middle, front) - back;
      if (deep < 0.24 || deep > 0.46 || !inBox(middle, counter, 0.02)) continue;
      // The front of a sink is not at the back of the counter on its other side.
      if (closed && Math.min(...points.map((p) => dot(p, front))) - back > 0.04) continue;
      f.add(
        "wall_cabinet",
        [middle[0] - (front[0] * deep) / 2, middle[1] - (front[1] * deep) / 2],
        { w: Math.min(long, counter.long), d: deep },
        rotation,
      );
    }
  }
}

export function findKitchens(f: Finder, blocks: readonly Fitting[]): void {
  const fittings = new Set(blocks);
  const rows: { box: Box; rotation: number }[] = [];
  const place = (body: Body, arms: readonly Body[], slots: readonly (readonly Slot[])[]): void => {
    f.use(body);
    arms.forEach((box, i) => rows.push({ box, rotation: placeRow(f, box, slots[i]!) }));
  };
  const armsIn = (body: Body): readonly Body[] =>
    isCounter(body) ? [body] : (armsOf(body, ...DEPTH) ?? []);

  for (const body of f.clear((b) => b.long > 0.9)) {
    if (!f.isFree(body)) continue;
    const arms = armsIn(body);
    const slots = arms.map((arm) => slotsIn(f, arm, fittings));
    if (!slots.some((s) => s.some(({ type }) => /hob|sink/.test(type)))) continue;
    f.mark(body.center, "kitchen");
    place(body, arms, slots);
  }
  // Without a counter around it.
  for (const hob of f.free(isHob)) {
    if (!f.isFree(hob)) continue;
    f.mark(hob.center, "kitchen");
    f.use(hob);
    f.stand("stove", hob);
  }
  for (const { kind, box } of fittings) {
    const kitchen = f.useOf(box.center) === "kitchen";
    const type =
      kind === "stove" ? "stove" : kitchen ? "kitchen_sink" : typeFor("sink", box.long, box.short);
    if (type) f.stand(type, box);
  }
  labelled(f);
  // The other cupboards of a kitchen.
  for (const body of f.clear((b) => b.long > 0.75 && f.useOf(b.center) === "kitchen")) {
    if (!f.isFree(body) || f.covers(body)) continue;
    const single = body.shape === "box" && body.short >= 0.5 && body.short <= 0.75;
    const arms = single ? [body] : (armsOf(body, ...DEPTH) ?? []);
    if (arms.length === 0 || arms.some((a) => a.long > 4.5 || f.gapBehind(a) > 0.12)) continue;
    place(
      body,
      arms,
      arms.map((arm) => slotsIn(f, arm, fittings)),
    );
  }
  for (const { box, rotation } of rows) wallCabinets(f, box, rotation);
}

/** A box with a word in it, or with a few letters when it is as large as a machine. */
function labelled(f: Finder): void {
  for (const { text, at } of f.texts) {
    const around = f.clear((b) => b.shape === "box" && b.short >= 0.2 && inBox(at, b)).reverse();
    for (const box of around) {
      const isMachine = box.short >= 0.38 && box.long <= 1.3;
      const kind = isMachine ? machineKind(text) : pieceKind(text);
      const type = kind && typeFor(kind, box.long, box.short);
      if (!type || f.covers(box)) continue;
      f.use(box);
      f.stand(type, box);
      break;
    }
  }
}

const CLOSET_MACHINES = new Set([
  "boiler",
  "dryer",
  "freezer",
  "fridge",
  "washing_machine",
  "water_heater",
]);

/** A machine in its own small space: there is no box, only walls around a few letters. */
export function findClosets(f: Finder): void {
  const { niches } = f;
  for (const { text, at } of f.texts) {
    const niche = niches.find((n) => pointInPolygon(at, n));
    const kind = niche && machineKind(text);
    const space = niche && boxAround(niche);
    if (!kind || !space || !CLOSET_MACHINES.has(kind) || space.short < 0.35) continue;
    const box = { ...space, long: Math.min(space.long, 0.6), short: Math.min(space.short, 0.6) };
    const type = typeFor(kind, box.long, box.short);
    if (type && !f.covers(box)) f.stand(type, box);
  }
}
