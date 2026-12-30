/** Cuts holes out of areas, and measures how much two areas share. */
import type { Point } from "../types.ts";
import { area, pointInPolygon, signedArea, withoutRepeats } from "./polygon.ts";
import { cross, distance, sub } from "./vec.ts";

type Triangle = readonly [Point, Point, Point];

const turn = (a: Point, b: Point, c: Point): number => cross(sub(b, a), sub(c, a));

/** Triangles that fill an outline. It must not cross itself. */
export function triangles(outline: readonly Point[]): Triangle[] {
  const rest = withoutRepeats(outline);
  if (signedArea(rest) < 0) rest.reverse();
  const result: Triangle[] = [];
  while (rest.length > 3) {
    const n = rest.length;
    let ear = -1;
    for (let i = 0; i < n && ear < 0; i++) {
      const [a, b, c] = [rest[(i + n - 1) % n]!, rest[i]!, rest[(i + 1) % n]!];
      if (turn(a, b, c) <= 1e-9) continue;
      const blocked = rest.some(
        (p) =>
          p !== a &&
          p !== b &&
          p !== c &&
          turn(a, b, p) >= 0 &&
          turn(b, c, p) >= 0 &&
          turn(c, a, p) >= 0,
      );
      if (!blocked) ear = i;
    }
    // Only corners in a straight line are left: any of them can go.
    if (ear < 0) {
      const straight = rest.findIndex(
        (p, i) => Math.abs(turn(rest[(i + n - 1) % n]!, p, rest[(i + 1) % n]!)) <= 1e-9,
      );
      if (straight < 0) break;
      rest.splice(straight, 1);
      continue;
    }
    result.push([rest[(ear + n - 1) % n]!, rest[ear]!, rest[(ear + 1) % n]!]);
    rest.splice(ear, 1);
  }
  if (rest.length === 3) result.push([rest[0]!, rest[1]!, rest[2]!]);
  return result;
}

/** The parts of an outline on both sides of the line through `a` and `b`. */
function split(outline: readonly Point[], a: Point, b: Point): [inside: Point[], outside: Point[]] {
  const inside: Point[] = [];
  const outside: Point[] = [];
  const long = distance(a, b);
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    const [s, t] = [turn(a, b, p) / long, turn(a, b, q) / long];
    if (s >= -1e-7) inside.push(p);
    if (s <= 1e-7) outside.push(p);
    if ((s > 1e-7 && t < -1e-7) || (s < -1e-7 && t > 1e-7)) {
      const k = s / (s - t);
      const at: Point = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
      inside.push(at);
      outside.push(at);
    }
  });
  return [inside, outside];
}

const TINY = 1e-6;
const isReal = (outline: readonly Point[]): boolean => outline.length > 2 && area(outline) > TINY;

/** What of an outline lies in a triangle. */
function inTriangle(outline: readonly Point[], corners: Triangle): Point[] {
  let rest = [...outline];
  corners.forEach((a, i) => {
    if (rest.length > 2) [rest] = split(rest, a, corners[(i + 1) % 3]!);
  });
  return rest;
}

/** How much two areas have in common, in square metres. */
export const sharedArea = (a: readonly Point[], b: readonly Point[]): number =>
  triangles(b).reduce((sum, t) => {
    const part = inTriangle(a, t);
    return sum + (part.length > 2 ? area(part) : 0);
  }, 0);

/** What two areas have in common, as pieces without dents. */
export const commonParts = (a: readonly Point[], b: readonly Point[]): Point[][] =>
  triangles(a).flatMap((s) =>
    triangles(b)
      .map((t) => inTriangle(s, t))
      .filter(isReal),
  );

/** An area without its holes, as pieces without dents. Without holes, it stays one piece. */
export function cutOut(
  outline: readonly Point[],
  holes: readonly (readonly Point[])[],
): (readonly Point[])[] {
  const cuts = holes.filter((h) => sharedArea(outline, h) > TINY).flatMap(triangles);
  if (cuts.length === 0) return [outline];
  let pieces: (readonly Point[])[] = triangles(outline);
  for (const cut of cuts) {
    pieces = pieces.flatMap((piece) => {
      if (!isReal(inTriangle(piece, cut))) return [piece];
      const left: Point[][] = [];
      let rest = [...piece];
      cut.forEach((a, i) => {
        const [inside, outside] = split(rest, a, cut[(i + 1) % 3]!);
        if (isReal(outside)) left.push(outside);
        rest = inside;
      });
      return left;
    });
  }
  return pieces;
}

/** The parts of an edge that run through one of these areas. */
export function edgeInside(
  a: Point,
  b: Point,
  areas: readonly (readonly Point[])[],
): [Point, Point][] {
  const at = (t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const stops = [0, 1];
  for (const outline of areas) {
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length]!;
      const den = cross(sub(b, a), sub(q, p));
      if (Math.abs(den) < 1e-12) return;
      const t = cross(sub(p, a), sub(q, p)) / den;
      if (t > 0 && t < 1) stops.push(t);
    });
  }
  stops.sort((x, y) => x - y);
  return stops.slice(1).flatMap((t, i): [Point, Point][] => {
    const from = stops[i]!;
    if (t - from < 1e-6) return [];
    const middle = at((from + t) / 2);
    return areas.some((o) => pointInPolygon(middle, o)) ? [[at(from), at(t)]] : [];
  });
}

/** What of an outline is inside of a convex shape. Where it has several parts, thin lines join them. */
export function clipTo(outline: readonly Point[], convex: readonly Point[]): Point[] {
  const turn = Math.sign(signedArea(convex));
  let points = [...outline];
  convex.forEach((a, i) => {
    const b = convex[(i + 1) % convex.length]!;
    const side = ([x, y]: Point): number =>
      ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) * turn;
    const before = points;
    points = [];
    before.forEach((p, k) => {
      const q = before[(k + 1) % before.length]!;
      const [s, t] = [side(p), side(q)];
      if (s >= 0) points.push(p);
      if (s >= 0 !== t >= 0) {
        const at = s / (s - t);
        points.push([p[0] + (q[0] - p[0]) * at, p[1] + (q[1] - p[1]) * at]);
      }
    });
  });
  return points;
}
