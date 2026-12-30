/** Helpers that make editing feel right: straight walls, sizes, free places, scaling. */
import type { Background, Floor, Point, Room, Wall } from "./types.ts";
import { floorGeometry } from "./floor-geometry.ts";
import { boundsOf, edges, pointInPolygon } from "./geometry/polygon.ts";
import {
  add,
  cross,
  distance,
  distanceToSegment,
  dot,
  normal,
  pointKey,
  rotate,
  roundPoint,
  samePoint,
  scale,
  sub,
  unit,
} from "./geometry/vec.ts";
import { moveCorners, type CornerMoves } from "./ops.ts";
import { snapPoint, type SnapGuide, type SnapOptions } from "./snap.ts";
import { edgeKey } from "./topology.ts";

/**
 * The whole straight line of walls that a wall belongs to. A wall is split where others
 * meet it, but a person sees and moves one long wall.
 */
export function wallRun(floor: Floor, wallId: string): Wall[] {
  const first = floor.walls.find((w) => w.id === wallId);
  if (!first) return [];
  const direction = unit(sub(first.b, first.a));
  const run = [first];
  const found = new Set([first.id]);
  for (const wall of run) {
    for (const other of floor.walls) {
      if (found.has(other.id)) continue;
      const touches = [other.a, other.b].some((p) => samePoint(p, wall.a) || samePoint(p, wall.b));
      if (touches && Math.abs(cross(direction, unit(sub(other.b, other.a)))) < 0.01) {
        found.add(other.id);
        run.push(other);
      }
    }
  }
  return run;
}

const cornersOfWalls = (walls: readonly Wall[]): Point[] => {
  const corners = new Map<string, Point>();
  for (const { a, b } of walls) for (const p of [a, b]) corners.set(pointKey(p), p);
  return [...corners.values()];
};

/** Moves for shifting a straight line of walls sideways. Other walls get longer or shorter. */
export function shiftWall(floor: Floor, wallId: string, by: Point): CornerMoves {
  const run = wallRun(floor, wallId);
  if (run.length === 0) return new Map();
  const side = normal(unit(sub(run[0]!.b, run[0]!.a)));
  const step = scale(side, dot(by, side));
  return new Map(cornersOfWalls(run).map((p) => [pointKey(p), roundPoint(add(p, step))]));
}

/** Direction in which a wall may move, for the snapping. */
export const wallNormal = (wall: Wall): Point => normal(unit(sub(wall.b, wall.a)));

export interface SnappedMove {
  readonly by: Point;
  readonly guides: readonly SnapGuide[];
}

/**
 * Snaps a move of several corners: finds the corner that is nearest to something useful,
 * separately for `x` and `y`, and moves all corners by the same amount. What does not
 * snap moves in steps of the grid. With `along`, everything only moves in that direction.
 */
export function snapMove(
  floor: Floor,
  corners: readonly Point[],
  by: Point,
  options: SnapOptions,
  along?: Point,
): SnappedMove {
  const { grid, tolerance } = options;
  const limited = along ? scale(along, dot(by, along)) : by;
  const moving = new Set(corners.map(pointKey));
  const ignore = (p: Point): boolean => moving.has(pointKey(p));

  const best: [number | null, number | null] = [null, null];
  const guides: [SnapGuide | null, SnapGuide | null] = [null, null];
  for (const corner of corners.slice(0, 40)) {
    const target = add(corner, limited);
    const snapped = snapPoint(floor, target, { ...options, grid: 0, ignore });
    const correction = sub(snapped.point, target);
    for (const axis of [0, 1] as const) {
      const value = correction[axis];
      const known = best[axis];
      if (!snapped.fixed[axis] || Math.abs(value) > tolerance) continue;
      if (known === null || Math.abs(value) < Math.abs(known)) {
        best[axis] = value;
        guides[axis] =
          snapped.guides.find((g) => Math.abs(g.from[axis] - g.to[axis]) < 0.002) ?? null;
      }
    }
  }

  if (along) {
    // Only the axis that the wall moves along can help it. A slanted wall uses the grid.
    const axis = Math.abs(along[1]) < 1e-6 ? 0 : Math.abs(along[0]) < 1e-6 ? 1 : null;
    const correction = axis === null ? null : best[axis];
    const guide = axis === null ? null : guides[axis];
    if (axis !== null && correction !== null) {
      const step: Point = axis === 0 ? [correction, 0] : [0, correction];
      return { by: add(limited, step), guides: guide ? [guide] : [] };
    }
    const steps = dot(limited, along);
    return { by: scale(along, grid > 0 ? Math.round(steps / grid) * grid : steps), guides: [] };
  }
  const move = (axis: 0 | 1): number => {
    const correction = best[axis];
    if (correction !== null) return limited[axis] + correction;
    return grid > 0 ? Math.round(limited[axis] / grid) * grid : limited[axis];
  };
  return {
    by: [move(0), move(1)],
    guides: guides.filter((g): g is SnapGuide => g !== null),
  };
}

// ---------------------------------------------------------------------------------------
// Sizes

export interface RoomSize {
  readonly width: number;
  readonly depth: number;
}

/** Size between the walls, for rooms that are a straight rectangle. Otherwise null. */
export function roomSize(floor: Floor, room: Room): RoomSize | null {
  const g = floorGeometry(floor).rooms.find((r) => r.room.id === room.id);
  const outer = boundsOf(room.points);
  const inner = g && boundsOf(g.inner);
  if (!inner || !outer) return null;
  const onBorder = room.points.every(
    ([x, y]) =>
      [outer.minX, outer.maxX].some((v) => Math.abs(v - x) < 0.002) ||
      [outer.minY, outer.maxY].some((v) => Math.abs(v - y) < 0.002),
  );
  const isRectangle =
    onBorder &&
    [
      [outer.minX, outer.minY],
      [outer.maxX, outer.minY],
      [outer.maxX, outer.maxY],
      [outer.minX, outer.maxY],
    ].every((c) => room.points.some((p) => distance(p, c as unknown as Point) < 0.002));
  if (!isRectangle) return null;
  return { width: inner.maxX - inner.minX, depth: inner.maxY - inner.minY };
}

/** Makes a rectangular room wider or deeper by moving its right or lower side. */
export function resizeRoom(floor: Floor, room: Room, to: Partial<RoomSize>): Floor {
  const size = roomSize(floor, room);
  const outer = boundsOf(room.points);
  if (!size || !outer) return floor;
  const moves = new Map<string, Point>();
  const push = (axis: 0 | 1, edge: number, by: number): void => {
    if (Math.abs(by) < 0.0005) return;
    const step: Point = axis === 0 ? [by, 0] : [0, by];
    // The whole line of walls moves, so rooms next to it stay rectangular.
    const side = floor.walls.find((w) =>
      [w.a, w.b].every(
        (p) => Math.abs(p[axis] - edge) < 0.002 && room.points.some((q) => samePoint(p, q)),
      ),
    );
    const corners = side
      ? cornersOfWalls(wallRun(floor, side.id))
      : room.points.filter((p) => Math.abs(p[axis] - edge) < 0.002);
    for (const p of corners) {
      const key = pointKey(p);
      moves.set(key, roundPoint(add(moves.get(key) ?? p, step)));
    }
  };
  if (to.width !== undefined) push(0, outer.maxX, Math.max(0.2, to.width) - size.width);
  if (to.depth !== undefined) push(1, outer.maxY, Math.max(0.2, to.depth) - size.depth);
  return moveCorners(floor, moves);
}

/** Changes the length of a wall by moving its end `b`. */
export function resizeWall(floor: Floor, wall: Wall, length: number): Floor {
  const end = roundPoint(add(wall.a, scale(unit(sub(wall.b, wall.a)), Math.max(0.05, length))));
  return moveCorners(floor, new Map([[pointKey(wall.b), end]]));
}

export type WallSide = "outer" | "inner";

/** Outer walls have a room on one side only. Free-standing walls are neither. */
function wallsOf(floor: Floor, side: WallSide): Wall[] {
  const uses = new Map<string, number>();
  for (const room of floor.rooms) {
    for (const [a, b] of edges(room.points)) {
      const key = edgeKey(a, b);
      uses.set(key, (uses.get(key) ?? 0) + 1);
    }
  }
  const wanted = side === "outer" ? 1 : 2;
  return floor.walls.filter((w) => uses.get(edgeKey(w.a, w.b)) === wanted);
}

/** The thickness that most of these walls have, or null when there are none. */
export function commonThickness(floor: Floor, side: WallSide): number | null {
  const lengths = new Map<number, number>();
  for (const { a, b, thickness } of wallsOf(floor, side)) {
    lengths.set(thickness, (lengths.get(thickness) ?? 0) + distance(a, b));
  }
  let best: number | null = null;
  for (const [thickness, length] of lengths) {
    if (best === null || length > lengths.get(best)!) best = thickness;
  }
  return best;
}

export function setThickness(floor: Floor, side: WallSide, thickness: number): Floor {
  const ids = new Set(wallsOf(floor, side).map((w) => w.id));
  return {
    ...floor,
    walls: floor.walls.map((w) => (ids.has(w.id) ? { ...w, thickness } : w)),
  };
}

// ---------------------------------------------------------------------------------------
// Places

/** A place in a room or an area outside that is not taken by another device, close to the middle. */
export function freeSpot(floor: Floor, placeId: string, spacing = 0.7): Point | null {
  const { rooms, grounds } = floorGeometry(floor);
  const ground = grounds.find((g) => g.ground.id === placeId);
  const room =
    rooms.find((r) => r.room.id === placeId) ??
    (ground && { label: ground.label, inner: ground.ground.points });
  if (!room) return null;
  // The middle of a lawn can be below a big house. Then the free part is further away.
  const reach = ground ? Math.max(...room.inner.map((p) => distance(p, room.label))) / spacing : 8;
  const rings = Math.min(40, Math.max(8, Math.ceil(reach)));
  const taken = floor.devices.map((d): Point => [d.x, d.y]);
  let best: Point | null = ground ? null : room.label;
  let bestScore = -Infinity;
  for (let ring = 0; ring <= rings; ring++) {
    const count = ring === 0 ? 1 : ring * 6;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * 2 * Math.PI;
      const p = add(room.label, scale([Math.cos(angle), Math.sin(angle)], ring * spacing));
      if (!pointInPolygon(p, room.inner)) continue;
      // The house stands on the lawn.
      if (ground && rooms.some((r) => pointInPolygon(p, r.room.points))) continue;
      const gap = Math.min(spacing, ...taken.map((q) => distance(p, q)));
      const wall = Math.min(0.3, ...floor.walls.map((w) => distanceToSegment(p, w.a, w.b)));
      const score = Math.round(gap * 10) + wall * 5 - ring * 0.1;
      if (score > bestScore) {
        best = p;
        bestScore = score;
      }
    }
  }
  return best && roundPoint(best);
}

// ---------------------------------------------------------------------------------------
// Background picture

/** Sets the scale so that two points of the picture are `metres` apart. `a` stays in place. */
export function scaleBackground(
  background: Background,
  a: Point,
  b: Point,
  metres: number,
): Background {
  const now = distance(a, b);
  if (now < 1e-6 || !(metres > 0)) return background;
  const k = metres / now;
  const corner: Point = [background.x, background.y];
  const [x, y] = roundPoint(add(a, scale(sub(corner, a), k)));
  return { ...background, scale: background.scale * k, x, y };
}

/** Turns the picture around a point of the plan. */
export function rotateBackground(
  background: Background,
  degrees: number,
  around: Point,
): Background {
  const [x, y] = roundPoint(rotate([background.x, background.y], degrees, around));
  const rotation = ((((background.rotation + degrees) % 360) + 540) % 360) - 180;
  return { ...background, x, y, rotation: Math.round(rotation * 100) / 100 };
}

/** The middle of a picture on the plan. */
export const backgroundCenter = (b: Background, width: number, height: number): Point =>
  add([b.x, b.y], rotate([(width * b.scale) / 2, (height * b.scale) / 2], b.rotation));
