import type { Point } from "../types.ts";
import { closestOnSegment, distance } from "./vec.ts";

export type Segment = readonly [Point, Point];

/**
 * The area that a lamp can reach: a circle that stops at walls.
 * Sends rays to every wall end, and a little past it on both sides, and keeps the first hit.
 */
export function lightPolygon(
  lamp: Point,
  radius: number,
  walls: readonly Segment[],
  circleSteps = 48,
): Point[] {
  const near = walls.filter(([a, b]) => distance(closestOnSegment(lamp, a, b), lamp) < radius);
  // Work relative to the lamp.
  const segments = near.map(
    ([a, b]) => [a[0] - lamp[0], a[1] - lamp[1], b[0] - lamp[0], b[1] - lamp[1]] as const,
  );

  const angles: number[] = [];
  for (let i = 0; i < circleSteps; i++) angles.push((i / circleSteps) * 2 * Math.PI - Math.PI);
  for (const [ax, ay, bx, by] of segments) {
    for (const [x, y] of [
      [ax, ay],
      [bx, by],
    ] as const) {
      const angle = Math.atan2(y, x);
      angles.push(angle - 1e-4, angle, angle + 1e-4);
    }
    // Where the wall leaves the circle, so the round edge stays exact there.
    const dx = bx - ax;
    const dy = by - ay;
    const a = dx * dx + dy * dy;
    const b = 2 * (ax * dx + ay * dy);
    const c = ax * ax + ay * ay - radius * radius;
    const d = b * b - 4 * a * c;
    if (a > 0 && d > 0) {
      for (const t of [(-b - Math.sqrt(d)) / (2 * a), (-b + Math.sqrt(d)) / (2 * a)]) {
        if (t > 0 && t < 1) angles.push(Math.atan2(ay + t * dy, ax + t * dx));
      }
    }
  }
  angles.sort((p, q) => p - q);

  const polygon: Point[] = [];
  let last = NaN;
  for (const angle of angles) {
    if (Math.abs(angle - last) < 1e-6) continue;
    last = angle;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let reach = radius;
    for (const [ax, ay, bx, by] of segments) {
      const ex = bx - ax;
      const ey = by - ay;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = (ax * ey - ay * ex) / den;
      const u = (ax * dy - ay * dx) / den;
      if (t >= 0 && t < reach && u >= -1e-9 && u <= 1 + 1e-9) reach = t;
    }
    polygon.push([lamp[0] + dx * reach, lamp[1] + dy * reach]);
  }
  return polygon;
}
