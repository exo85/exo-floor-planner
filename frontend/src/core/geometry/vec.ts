/** Small helpers for points and segments in the plan. */
import type { Point } from "../types.ts";

export const EPS = 1e-9;

export const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
export const scale = (a: Point, k: number): Point => [a[0] * k, a[1] * k];
export const dot = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1];
export const cross = (a: Point, b: Point): number => a[0] * b[1] - a[1] * b[0];
export const length = (a: Point): number => Math.hypot(a[0], a[1]);
export const distance = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lerp = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
export const middle = (a: Point, b: Point): Point => lerp(a, b, 0.5);

/** `a + d * k` */
export const along = (a: Point, d: Point, k: number): Point => [a[0] + d[0] * k, a[1] + d[1] * k];

export function unit(a: Point): Point {
  const l = length(a);
  return l < EPS ? [1, 0] : [a[0] / l, a[1] / l];
}

/** Turned by 90 degrees from `x` towards `y`: on the plan, to the right of the direction. */
export const normal = (d: Point): Point => [-d[1], d[0]];

export function rotate(p: Point, degrees: number, center: Point = [0, 0]): Point {
  const r = (degrees * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const x = p[0] - center[0];
  const y = p[1] - center[1];
  return [center[0] + x * cos - y * sin, center[1] + x * sin + y * cos];
}

/** Coordinates are kept in whole millimetres, so equal corners are really equal. */
export const roundMm = (v: number): number => Math.round(v * 1000) / 1000 + 0;
export const roundPoint = (p: Point): Point => [roundMm(p[0]), roundMm(p[1])];

export const mapPoint = (p: Point | null, move: (p: Point) => Point): Point | null => p && move(p);

/** Two points with the same key are the same corner. */
export const pointKey = (p: Point): string =>
  `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`;
export const samePoint = (a: Point, b: Point): boolean =>
  Math.round(a[0] * 1000) === Math.round(b[0] * 1000) &&
  Math.round(a[1] * 1000) === Math.round(b[1] * 1000);

/** Where `p` lies along the line `a`-`b`: 0 at `a`, 1 at `b`. Not limited. */
export function project(p: Point, a: Point, b: Point): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  return l2 < EPS ? 0 : dot(sub(p, a), ab) / l2;
}

export function closestOnSegment(p: Point, a: Point, b: Point): Point {
  return lerp(a, b, Math.min(1, Math.max(0, project(p, a, b))));
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  return distance(p, closestOnSegment(p, a, b));
}

/** Crossing of two endless lines, each given by a point and a direction. */
export function intersectLines(p: Point, d: Point, q: Point, e: Point): Point | null {
  const den = cross(d, e);
  if (Math.abs(den) < 1e-7) return null;
  return along(p, d, cross(sub(q, p), e) / den);
}

/** Crossing of two segments as positions on both, or null. Parallel segments never cross. */
export function intersectSegments(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
): { t: number; u: number; point: Point } | null {
  const ab = sub(b, a);
  const cd = sub(d, c);
  const den = cross(ab, cd);
  if (Math.abs(den) < EPS) return null;
  const ac = sub(c, a);
  const t = cross(ac, cd) / den;
  const u = cross(ac, ab) / den;
  if (t < -EPS || t > 1 + EPS || u < -EPS || u > 1 + EPS) return null;
  return { t, u, point: along(a, ab, t) };
}

export const degrees = (d: Point): number => (Math.atan2(d[1], d[0]) * 180) / Math.PI;

/** Angle in the range 0 (included) to 360. */
export const normalizeDegrees = (a: number): number => ((a % 360) + 360) % 360;
