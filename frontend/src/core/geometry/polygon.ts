import type { Point } from "../types.ts";
import {
  EPS,
  add,
  along,
  cross,
  distance,
  distanceToSegment,
  intersectLines,
  intersectSegments,
  normal,
  samePoint,
  scale,
  sub,
  unit,
} from "./vec.ts";

export interface Bounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export function boundsOf(points: Iterable<Point>): Bounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return minX === Infinity ? null : { minX, minY, maxX, maxY };
}

export function* edges(points: readonly Point[]): Generator<[Point, Point, number]> {
  for (let i = 0; i < points.length; i++) {
    yield [points[i]!, points[(i + 1) % points.length]!, i];
  }
}

/** Positive when the corners turn from `x` towards `y`: clockwise on the screen. */
export function signedArea(points: readonly Point[]): number {
  let sum = 0;
  for (const [a, b] of edges(points)) sum += cross(a, b);
  return sum / 2;
}

export const area = (points: readonly Point[]): number => Math.abs(signedArea(points));

export function centroid(points: readonly Point[]): Point {
  const a = signedArea(points);
  if (Math.abs(a) < EPS) {
    const sum = points.reduce<Point>((s, p) => add(s, p), [0, 0]);
    return scale(sum, 1 / Math.max(1, points.length));
  }
  let x = 0;
  let y = 0;
  for (const [p, q] of edges(points)) {
    const c = cross(p, q);
    x += (p[0] + q[0]) * c;
    y += (p[1] + q[1]) * c;
  }
  return [x / (6 * a), y / (6 * a)];
}

export function pointInPolygon([x, y]: Point, points: readonly Point[]): boolean {
  let inside = false;
  for (const [a, b] of edges(points)) {
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

function distanceToBorder(p: Point, points: readonly Point[]): number {
  let best = Infinity;
  for (const [a, b] of edges(points)) best = Math.min(best, distanceToSegment(p, a, b));
  return pointInPolygon(p, points) ? best : -best;
}

/**
 * The best place for a label: the point that is furthest away from all walls.
 * Looks at a grid and then looks closer around the best point.
 */
export function labelPoint(points: readonly Point[]): Point {
  const bounds = boundsOf(points);
  if (!bounds) return [0, 0];
  const center = centroid(points);
  let best = center;
  // Prefer the centre when it is almost as good, so labels of normal rooms sit in the middle.
  let bestDistance = distanceToBorder(center, points) + 0.05;
  let width = bounds.maxX - bounds.minX;
  let height = bounds.maxY - bounds.minY;
  let origin: Point = [bounds.minX, bounds.minY];
  const steps = 12;
  for (let round = 0; round < 5; round++) {
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps; j++) {
        const p: Point = [origin[0] + (width * i) / steps, origin[1] + (height * j) / steps];
        const d = distanceToBorder(p, points);
        if (d > bestDistance + 1e-6) {
          best = p;
          bestDistance = d;
        }
      }
    }
    width /= 4;
    height /= 4;
    origin = [best[0] - width / 2, best[1] - height / 2];
  }
  return best;
}

/** True when no edge crosses or touches another edge, except neighbours at their corner. */
export function isSimplePolygon(points: readonly Point[]): boolean {
  const list = [...edges(points)];
  for (let i = 0; i < list.length; i++) {
    const [a, b] = list[i]!;
    if (samePoint(a, b)) return false;
    for (let j = i + 1; j < list.length; j++) {
      const [c, d] = list[j]!;
      const neighbours = j === i + 1 || (i === 0 && j === list.length - 1);
      if (neighbours) {
        // Neighbours share one corner. They are wrong only when one folds back onto the other.
        const shared = j === i + 1 ? b : a;
        const p = j === i + 1 ? a : b;
        const q = j === i + 1 ? d : c;
        const u = unit(sub(p, shared));
        const v = unit(sub(q, shared));
        if (Math.abs(cross(u, v)) < 1e-6 && u[0] * v[0] + u[1] * v[1] > 0) return false;
      } else if (
        intersectSegments(a, b, c, d) ||
        distanceToSegment(c, a, b) < 1e-6 ||
        distanceToSegment(d, a, b) < 1e-6
      ) {
        return false;
      }
    }
  }
  return points.length >= 3;
}

/** Removes repeated corners. Keeps corners in the middle of a straight edge. */
export function withoutRepeats(points: readonly Point[]): Point[] {
  return points.filter(
    (p, i) => !samePoint(p, points[(i + 1) % points.length]!) || points.length === 1,
  );
}

/**
 * Moves every edge inwards by its own distance: from the centre lines of the walls to
 * the visible floor. `insets[i]` belongs to the edge that starts at corner `i`.
 */
export function insetPolygon(points: readonly Point[], insets: readonly number[]): Point[] {
  const n = points.length;
  const inward = signedArea(points) > 0 ? 1 : -1;
  const lines = [...edges(points)].map(([a, b], i) => {
    const direction = unit(sub(b, a));
    const shift = scale(normal(direction), inward * (insets[i] ?? 0));
    return { direction, shift };
  });
  const result: Point[] = [];
  for (let i = 0; i < n; i++) {
    const before = lines[(i + n - 1) % n]!;
    const after = lines[i]!;
    const corner = points[i]!;
    const p = add(corner, before.shift);
    const q = add(corner, after.shift);
    const hit = intersectLines(p, before.direction, q, after.direction);
    const reach = 4 * Math.max(insets[(i + n - 1) % n] ?? 0, insets[i] ?? 0) + 1e-6;
    if (hit && distance(hit, corner) <= reach) {
      result.push(hit);
    } else {
      // A straight line where the thickness changes, or a very sharp corner.
      result.push(p);
      if (distance(p, q) > 1e-6) result.push(q);
    }
  }
  return result;
}

/** A rectangle around a middle point, turned by `rotation` degrees. */
export function rectangle(center: Point, w: number, d: number, rotation: number): Point[] {
  const r = (rotation * Math.PI) / 180;
  const x: Point = [Math.cos(r), Math.sin(r)];
  const y = normal(x);
  const corner = (i: number, j: number): Point =>
    along(along(center, x, (i * w) / 2), y, (j * d) / 2);
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
}

/** The outline around points. */
export function hull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly Point[]): Point[] => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2]!, out[out.length - 1]!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}
