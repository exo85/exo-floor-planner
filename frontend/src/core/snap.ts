/** Helps to draw straight and connected: snaps a point to what is near it. */
import type { Floor, Point, Wall } from "./types.ts";
import { closestOnSegment, distance, normalizeDegrees, roundPoint, sub } from "./geometry/vec.ts";
import { floorGeometry } from "./floor-geometry.ts";

export interface SnapOptions {
  /** How near something must be, in metres. The editor derives it from the zoom. */
  readonly tolerance: number;
  /** Distance of the grid lines in metres, 0 for no grid. */
  readonly grid: number;
  /** The corner that the new point is connected with, for right angles. */
  readonly anchor?: Point | null;
  /** More corners to line up with, for example of the shape that is being drawn. */
  readonly extra?: readonly Point[];
  /** Corners that are being moved and must not catch themselves. */
  readonly ignore?: (p: Point) => boolean;
  /**
   * For new walls: they connect with what they touch on the screen. People see how thick a wall
   * is, but not the line in its middle.
   */
  readonly thick?: boolean;
}

export interface SnapGuide {
  readonly from: Point;
  readonly to: Point;
}

export interface SnapResult {
  readonly point: Point;
  readonly kind: "corner" | "wall" | "line" | "grid" | "none";
  /** Whether `x` and `y` come from something in the plan, not from the grid or the hand. */
  readonly fixed: readonly [x: boolean, y: boolean];
  /** Lines that explain why the point is where it is. */
  readonly guides: readonly SnapGuide[];
}

export function snapPoint(floor: Floor, raw: Point, options: SnapOptions): SnapResult {
  const { tolerance, grid, anchor, extra = [], ignore = () => false } = options;
  /** How far from the middle of a wall a point can be. `k` is 1 for its side. */
  const reach = ({ thickness }: Wall, k: number): number =>
    options.thick && tolerance > 0
      ? Math.max(tolerance, (thickness / 2) * k + tolerance / 2)
      : tolerance;

  // 1. Corners are the strongest: rooms that touch must share them exactly.
  const corners: Point[] = [...extra];
  for (const wall of floor.walls) corners.push(wall.a, wall.b);
  for (const room of floor.rooms) corners.push(...room.points);
  for (const { points } of [...floor.grounds, ...floor.holes]) corners.push(...points);
  let corner: Point | null = null;
  let best = Infinity;
  const look = (p: Point, limit: number): void => {
    const d = distance(p, raw);
    if (d <= limit && d <= best && !ignore(p)) {
      best = d;
      corner = p;
    }
  };
  for (const p of corners) look(p, tolerance);
  // Where two walls meet, people see the corner of their sides.
  for (const wall of floor.walls)
    for (const p of [wall.a, wall.b]) look(p, reach(wall, Math.SQRT2));
  if (corner) return { point: corner, kind: "corner", fixed: [true, true], guides: [] };

  // 2. Line up with the anchor and with other corners, separately for x and y.
  const align = (axis: 0 | 1): { value: number; from: Point } | null => {
    let found: { value: number; from: Point; score: number } | null = null;
    const compare = (p: Point, bonus: number): void => {
      const off = Math.abs(p[axis] - raw[axis]);
      if (off > tolerance * bonus) return;
      // Prefer what is nearly in line, then what is close by.
      const score = off / bonus + distance(p, raw) * 0.001;
      if (!found || score < found.score) found = { value: p[axis], from: p, score };
    };
    if (anchor) compare(anchor, 1.5);
    for (const p of corners) if (!ignore(p)) compare(p, 0.75);
    return found;
  };
  const x = align(0);
  const y = align(1);

  // 3. On a wall. Together with a line-up, the point slides along the wall to the crossing.
  let wallHit: { point: Point; a: Point; b: Point } | null = null;
  best = Infinity;
  for (const wall of floor.walls) {
    const { a, b } = wall;
    if (ignore(a) || ignore(b)) continue;
    const p = closestOnSegment(raw, a, b);
    const d = distance(p, raw);
    if (d <= reach(wall, 1) && d <= best) {
      best = d;
      wallHit = { point: p, a, b };
    }
  }
  if (wallHit) {
    const { a, b } = wallHit;
    const along = sub(b, a);
    let point = wallHit.point;
    let guide: SnapGuide | null = null;
    const inside = (t: number): boolean => t > 0 && t < 1;
    if (x && Math.abs(along[0]) > Math.abs(along[1]) * 0.05) {
      const t = (x.value - a[0]) / along[0];
      if (inside(t)) {
        point = [x.value, a[1] + along[1] * t];
        guide = { from: x.from, to: point };
      }
    }
    if (!guide && y && Math.abs(along[1]) > Math.abs(along[0]) * 0.05) {
      const t = (y.value - a[1]) / along[1];
      if (inside(t)) {
        point = [a[0] + along[0] * t, y.value];
        guide = { from: y.from, to: point };
      }
    }
    if (!guide && grid > 0) {
      const horizontal = Math.abs(along[1]) < 1e-6;
      const vertical = Math.abs(along[0]) < 1e-6;
      if (horizontal) point = [Math.round(point[0] / grid) * grid, a[1]];
      if (vertical) point = [a[0], Math.round(point[1] / grid) * grid];
    }
    return {
      point: roundPoint(point),
      kind: "wall",
      fixed: [
        guide !== null || Math.abs(along[0]) < 1e-6,
        guide !== null || Math.abs(along[1]) < 1e-6,
      ],
      guides: guide ? [guide] : [],
    };
  }

  const onGrid = (v: number): number => (grid > 0 ? Math.round(v / grid) * grid : v);
  const point = roundPoint([x ? x.value : onGrid(raw[0]), y ? y.value : onGrid(raw[1])]);
  const guides: SnapGuide[] = [];
  if (x) guides.push({ from: x.from, to: point });
  if (y) guides.push({ from: y.from, to: point });
  return {
    point,
    kind: x || y ? "line" : grid > 0 ? "grid" : "none",
    fixed: [x !== null, y !== null],
    guides,
  };
}

export interface WallSnap {
  readonly wallId: string;
  /** Distance from the wall's end `a`. */
  readonly offset: number;
  readonly point: Point;
  readonly distance: number;
}

/** The nearest wall, for doors and windows. */
export function nearestWall(floor: Floor, raw: Point, tolerance: number): WallSnap | null {
  let best: WallSnap | null = null;
  for (const { wall } of floorGeometry(floor).walls) {
    const point = closestOnSegment(raw, wall.a, wall.b);
    const d = distance(point, raw);
    if (d <= Math.max(tolerance, wall.thickness / 2) && (!best || d < best.distance)) {
      best = { wallId: wall.id, offset: distance(wall.a, point), point, distance: d };
    }
  }
  return best;
}

/** Puts the back of a piece of furniture against a wall that is near, and turns it to fit. */
export function snapFurnitureToWall(
  floor: Floor,
  at: Point,
  size: { w: number; d: number },
  tolerance: number,
): { point: Point; rotation: number } | null {
  let best: { point: Point; rotation: number; gap: number } | null = null;
  for (const { wall, direction, normal } of floorGeometry(floor).walls) {
    const onWall = closestOnSegment(at, wall.a, wall.b);
    const away = sub(at, onWall);
    const side = away[0] * normal[0] + away[1] * normal[1];
    const reach = Math.hypot(away[0], away[1]);
    // Only straight in front of the wall, not past its ends.
    if (reach > 1e-6 && Math.abs(Math.abs(side) - reach) > 1e-6) continue;
    const front = side >= 0 ? 1 : -1;
    const gap = Math.abs(side) - wall.thickness / 2 - size.d / 2;
    if (Math.abs(gap) > tolerance || (best && Math.abs(gap) >= Math.abs(best.gap))) continue;
    const out = wall.thickness / 2 + size.d / 2;
    best = {
      gap,
      point: roundPoint([onWall[0] + normal[0] * front * out, onWall[1] + normal[1] * front * out]),
      // The front of a piece looks to +y, so away from the wall.
      rotation: Math.round(
        normalizeDegrees(
          (Math.atan2(direction[1], direction[0]) * 180) / Math.PI + (front > 0 ? 0 : 180),
        ),
      ),
    };
  }
  return best ? { point: best.point, rotation: best.rotation } : null;
}
