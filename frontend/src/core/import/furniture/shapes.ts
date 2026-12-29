/** Simple shapes among the lines of a drawing: boxes and round things, with what is in them. */
import { area, edges, hull, pointInPolygon } from "../../geometry/polygon.ts";
import {
  closestOnSegment,
  distance,
  distanceToSegment,
  dot,
  intersectSegments,
  normal,
  project,
  samePoint,
  sub,
  unit,
} from "../../geometry/vec.ts";
import { findFaces } from "../../rooms.ts";
import { WELD_DISTANCE, weld } from "../../topology.ts";
import type { Point } from "../../types.ts";

/** A line or an outline of the drawing, in metres on the floor. */
export interface Part {
  readonly points: readonly Point[];
  readonly closed: boolean;
  readonly layer: number;
  /** Not known to be furniture. Then only what is very clear counts. */
  readonly vague: boolean;
}

/** The smallest box around something. It can be turned. */
export interface Box {
  readonly center: Point;
  /** Along the longer side. */
  readonly u: Point;
  readonly long: number;
  readonly short: number;
}

export interface Body extends Box {
  readonly shape: "box" | "round" | "other";
  readonly points: readonly Point[];
  readonly area: number;
  readonly part: Part;
  /** Smaller ones that lie in it. */
  readonly inside: readonly Body[];
}

interface Line {
  readonly a: Point;
  readonly b: Point;
}

/** Turned boxes only count when they are clearly smaller than a straight one. */
const TURNED = 0.96;

/**
 * @param angle the direction that is preferred, in degrees
 * @param only take this direction, also when a turned box would be smaller
 */
export function boxAround(points: readonly Point[], angle = 0, only = false): Box | null {
  const outline = hull(points);
  if (outline.length < 2) return null;
  const radians = (angle * Math.PI) / 180;
  const directions: Point[] = [[Math.cos(radians), Math.sin(radians)]];
  if (!only) {
    for (const [a, b] of edges(outline)) {
      if (distance(a, b) > 0.02) directions.push(unit(sub(b, a)));
    }
  }
  let best: (Box & { size: number }) | null = null;
  directions.forEach((u, i) => {
    const v = normal(u);
    const along = outline.map((p) => dot(p, u));
    const across = outline.map((p) => dot(p, v));
    const [u0, u1] = [Math.min(...along), Math.max(...along)];
    const [v0, v1] = [Math.min(...across), Math.max(...across)];
    const size = Math.max(u1 - u0, 0.001) * Math.max(v1 - v0, 0.001);
    if (best && size > best.size * (i === 0 ? 1 : TURNED)) return;
    const wide = u1 - u0 >= v1 - v0;
    best = {
      size,
      center: pointAt(u, (u0 + u1) / 2, (v0 + v1) / 2),
      u: wide ? u : v,
      long: Math.max(u1 - u0, v1 - v0),
      short: Math.min(u1 - u0, v1 - v0),
    };
  });
  return best;
}

/** From measures along `u` and across it to a point. */
export const pointAt = (u: Point, along: number, across: number): Point => [
  u[0] * along - u[1] * across,
  u[1] * along + u[0] * across,
];

function bodyOf(points: readonly Point[], part: Part): Omit<Body, "inside"> | null {
  const box = boxAround(points);
  if (!box || box.short < 0.02) return null;
  const size = area(points);
  const share = size / (box.long * box.short);
  const shape =
    points.length >= 9 && share > 0.68 && share < 0.84 ? "round" : share > 0.86 ? "box" : "other";
  return { ...box, shape, points, area: size, part };
}

/** Whether a point is in a box that is this much larger on all sides. */
export function inBox(p: Point, { center, u, long, short }: Box, more = 0): boolean {
  const d = sub(p, center);
  return Math.abs(dot(d, u)) <= long / 2 + more && Math.abs(dot(d, normal(u))) <= short / 2 + more;
}

/** Lines are drawn a little too short or too long. */
const SLACK = 0.025;

const contains = (outer: Box & { readonly area: number }, inner: Omit<Body, "inside">): boolean =>
  inner.area < outer.area * 0.97 &&
  inBox(inner.center, outer) &&
  inner.points.every((p) => inBox(p, outer, SLACK));

const MAX_BODIES = 4000;
/** Every line is compared with every other one. */
const MAX_LINES = 3000;
/** More than that is hatching, and not furniture. */
const MAX_CUTS = 12000;

/**
 * Cuts lines where others meet or cross them, so that the areas between them are closed.
 * Empty when there are too many of them.
 */
export function cutLines(lines: readonly Line[]): Line[] {
  const corner = weld(lines.flatMap(({ a, b }) => [a, b]));
  const own = lines
    .map(({ a, b }) => ({ a: corner(a), b: corner(b) }))
    .filter(({ a, b }) => !samePoint(a, b))
    .map((l) => ({
      ...l,
      minX: Math.min(l.a[0], l.b[0]) - WELD_DISTANCE,
      maxX: Math.max(l.a[0], l.b[0]) + WELD_DISTANCE,
      minY: Math.min(l.a[1], l.b[1]) - WELD_DISTANCE,
      maxY: Math.max(l.a[1], l.b[1]) + WELD_DISTANCE,
    }));
  const cuts = own.map((): Point[] => []);
  let count = 0;
  own.forEach((p, i) => {
    if (count > MAX_CUTS) return;
    for (let j = i + 1; j < own.length; j++) {
      const q = own[j]!;
      if (p.minX > q.maxX || q.minX > p.maxX || p.minY > q.maxY || q.minY > p.maxY) continue;
      let meets = false;
      for (const [line, end, list] of [
        [p, q.a, cuts[i]!],
        [p, q.b, cuts[i]!],
        [q, p.a, cuts[j]!],
        [q, p.b, cuts[j]!],
      ] as const) {
        if (distanceToSegment(end, line.a, line.b) > WELD_DISTANCE) continue;
        meets = true;
        list.push(end);
      }
      const hit = meets ? null : intersectSegments(p.a, p.b, q.a, q.b);
      if (!hit) continue;
      cuts[i]!.push(hit.point);
      cuts[j]!.push(hit.point);
      count++;
    }
  });
  if (count > MAX_CUTS) return [];
  return own.flatMap(({ a, b }, i) => {
    const stops = cuts[i]!.map((at) => ({ at, t: project(at, a, b) }))
      .filter(({ at, t }) => t > 0 && t < 1 && !samePoint(at, a) && !samePoint(at, b))
      .sort((x, y) => x.t - y.t)
      .map(({ at }) => at);
    const all = [a, ...stops, b];
    return all.slice(1).flatMap((to, k) => (samePoint(all[k]!, to) ? [] : [{ a: all[k]!, b: to }]));
  });
}

/** Lines that end this close to a wall were meant to touch it. */
const TO_WALL = 0.04;

/** A counter is often only its front edge: the walls are the other sides. */
function withWalls(lines: readonly Line[], rooms: readonly (readonly Point[])[]): Line[] {
  const near = rooms.filter((r) =>
    lines.some(({ a, b }) => pointInPolygon(a, r) || pointInPolygon(b, r)),
  );
  const walls = near.flatMap((r) => [...edges(r)].map(([a, b]): Line => ({ a, b })));
  const reach = (p: Point): Point => {
    let best = { way: TO_WALL, at: p };
    for (const { a, b } of walls) {
      const at = closestOnSegment(p, a, b);
      const way = distance(p, at);
      if (way < best.way) best = { way, at };
    }
    return best.at;
  };
  return [...lines.map(({ a, b }) => ({ a: reach(a), b: reach(b) })), ...walls];
}

/**
 * All closed outlines, also those that were drawn as single lines.
 *
 * @param rooms the visible floor of each room
 */
export function findBodies(parts: readonly Part[], rooms: readonly (readonly Point[])[]): Body[] {
  const bodies: Omit<Body, "inside">[] = [];
  const add = (points: readonly Point[], part: Part): void => {
    const body = points.length >= 3 ? bodyOf(points, part) : null;
    if (!body || body.long > 8 || bodies.length >= MAX_BODIES) return;
    // Drawn twice, for example as an outline and as a filled area.
    const twice = bodies.some(
      (o) =>
        distance(o.center, body.center) < 0.012 &&
        Math.abs(o.long - body.long) < 0.012 &&
        Math.abs(o.short - body.short) < 0.012,
    );
    if (!twice) bodies.push(body);
  };
  const loose = new Map<number, { part: Part; lines: Line[] }>();
  for (const part of parts) {
    if (part.closed) {
      add(part.points, part);
      continue;
    }
    const group = loose.get(part.layer) ?? { part, lines: [] };
    loose.set(part.layer, group);
    for (let i = 1; i < part.points.length; i++) {
      group.lines.push({ a: part.points[i - 1]!, b: part.points[i]! });
    }
  }
  for (const { part, lines } of loose.values()) {
    if (lines.length > MAX_LINES) continue;
    const all = cutLines(part.vague ? lines : withWalls(lines, rooms));
    const faces = findFaces(all);
    for (const face of [...faces.rooms, ...faces.small]) {
      const middle = boxAround(face)!.center;
      const room = rooms.find((r) => pointInPolygon(middle, r));
      // What is left of the room is not a thing.
      if (room && area(face) > area(room) * 0.5) continue;
      add(face, part);
    }
  }
  // The largest first, so that `inside` can hold the finished smaller ones.
  const all = bodies.sort((a, b) => b.area - a.area).map((b) => ({ ...b, inside: [] as Body[] }));
  all.forEach((outer, i) => {
    outer.inside.push(...all.slice(i + 1).filter((inner) => contains(outer, inner)));
  });
  return all;
}

/** Without the points in the middle of a straight line. */
function cornersOf(points: readonly Point[]): Point[] {
  return points.filter((p, i) => {
    const before = points[(i + points.length - 1) % points.length]!;
    const after = points[(i + 1) % points.length]!;
    return distanceToSegment(p, before, after) > 0.004;
  });
}

/**
 * The arms of an L or a U, each as a box of its own, the longest one first. Null for every
 * other shape.
 */
export function armsOf(body: Body, least: number, most: number): Body[] | null {
  if (body.shape === "round" || body.points.length > 40) return null;
  const corners = cornersOf(body.points);
  if (corners.length < 6 || corners.length > 12) return null;
  const { u } = body;
  const local = corners.map((p): Point => [dot(p, u), dot(p, normal(u))]);
  for (const [a, b] of edges(local)) {
    if (Math.min(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) > 0.03) return null;
  }
  const levels = (axis: 0 | 1): number[] =>
    local
      .map((p) => p[axis])
      .sort((a, b) => a - b)
      .filter((v, i, all) => i === 0 || v - all[i - 1]! > 0.03);
  const [xs, ys] = [levels(0), levels(1)];
  const free = new Set<string>();
  for (let i = 1; i < xs.length; i++) {
    for (let j = 1; j < ys.length; j++) {
      const middle: Point = [(xs[i - 1]! + xs[i]!) / 2, (ys[j - 1]! + ys[j]!) / 2];
      if (pointInPolygon(middle, local)) free.add(`${i},${j}`);
    }
  }
  const arms: Body[] = [];
  for (;;) {
    let best: { cells: string[]; box: Box } | null = null;
    for (let i0 = 0; i0 < xs.length; i0++) {
      for (let i1 = i0 + 1; i1 < xs.length; i1++) {
        for (let j0 = 0; j0 < ys.length; j0++) {
          for (let j1 = j0 + 1; j1 < ys.length; j1++) {
            const [w, h] = [xs[i1]! - xs[i0]!, ys[j1]! - ys[j0]!];
            const [short, long] = [Math.min(w, h), Math.max(w, h)];
            if (short < least || short > most || (best && long <= best.box.long)) continue;
            const cells: string[] = [];
            for (let i = i0 + 1; i <= i1; i++) {
              for (let j = j0 + 1; j <= j1; j++) cells.push(`${i},${j}`);
            }
            if (!cells.every((c) => free.has(c))) continue;
            const center = pointAt(u, (xs[i0]! + xs[i1]!) / 2, (ys[j0]! + ys[j1]!) / 2);
            best = { cells, box: { center, u: w >= h ? u : normal(u), long, short } };
          }
        }
      }
    }
    if (!best) break;
    const { box, cells } = best;
    for (const cell of cells) free.delete(cell);
    const half = [box.long / 2, box.short / 2] as const;
    const points = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i, j]): Point => {
      const [x, y] = pointAt(box.u, i! * half[0], j! * half[1]);
      return [box.center[0] + x, box.center[1] + y];
    });
    const arm = { ...box, shape: "box" as const, points, area: box.long * box.short };
    arms.push({ ...arm, part: body.part, inside: body.inside.filter((b) => contains(arm, b)) });
  }
  const covered = arms.reduce((sum, a) => sum + a.area, 0);
  return arms.length > 1 && covered > body.area * 0.9 ? arms : null;
}
