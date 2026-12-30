/** Finds what is under a finger or the mouse in the editor. */
import type { Floor, Furniture, Point } from "./types.ts";
import { isRun } from "./fences.ts";
import { floorGeometry, groundAt, roomAt } from "./floor-geometry.ts";
import { pointInPolygon, rectangle } from "./geometry/polygon.ts";
import { distance, distanceToSegment, rotate, sub } from "./geometry/vec.ts";
import type { ItemRef } from "./ops.ts";

/** `[x, y]` of a point as seen from a piece: relative to its middle and not turned. */
export function toLocal(f: Pick<Furniture, "x" | "y" | "rotation">, p: Point): Point {
  return rotate(sub(p, [f.x, f.y]), -f.rotation);
}

/** The topmost thing at a point. `tolerance` makes thin things easier to hit. */
export function hitTest(
  floor: Floor,
  at: Point,
  tolerance: number,
  options: { deviceRadius?: number; wiring?: boolean } = {},
): ItemRef | null {
  const geometry = floorGeometry(floor);

  let nearest: ItemRef | null = null;
  let best = Math.max(tolerance, options.deviceRadius ?? 0);
  for (const d of floor.devices) {
    const gap = distance([d.x, d.y], at);
    if (gap <= best) {
      best = gap;
      nearest = { kind: "device", id: d.id };
    }
  }
  // While somebody works on the installation, nothing else is in the way.
  if (options.wiring) {
    for (const w of floor.wiring) {
      const gap = distance([w.x, w.y], at);
      if (gap <= best) {
        best = gap;
        nearest = { kind: "wiring", id: w.id };
      }
    }
    return nearest;
  }
  if (nearest) return nearest;

  for (const g of geometry.openings) {
    const reach = Math.max(g.wall.wall.thickness / 2, tolerance);
    const a = g.hinge;
    const b = g.latch;
    if (distanceToSegment(at, a, b) <= reach) return { kind: "opening", id: g.opening.id };
  }

  // High pieces are drawn on top of low ones.
  const pieces = floor.furniture
    .map((f, i) => ({ f, i }))
    .sort((p, q) => q.f.z + q.f.h - (p.f.z + p.f.h) || q.i - p.i);
  for (const { f } of pieces) {
    const [x, y] = toLocal(f, at);
    // Small things get a little more room, but not so much that they hide others.
    const more = Math.min(tolerance / 2, 0.1);
    if (Math.abs(x) <= f.w / 2 + more && Math.abs(y) <= f.d / 2 + more) {
      return { kind: "furniture", id: f.id };
    }
  }

  // A fence is thin, and as long as a room. It gets as much space as a wall.
  const run = floor.furniture.find((f) => {
    if (!isRun(f)) return false;
    const [x, y] = toLocal(f, at);
    return Math.abs(x) <= f.w / 2 + tolerance / 2 && Math.abs(y) <= f.d / 2 + tolerance * 0.7;
  });
  if (run) return { kind: "furniture", id: run.id };

  let wall: ItemRef | null = null;
  best = Infinity;
  for (const { wall: w } of geometry.walls) {
    const gap = distanceToSegment(at, w.a, w.b);
    if (gap <= Math.max(w.thickness / 2, tolerance * 0.7) && gap < best) {
      best = gap;
      wall = { kind: "wall", id: w.id };
    }
  }
  if (wall) return wall;

  const hole = floor.holes.find((h) => pointInPolygon(at, h.points));
  if (hole) return { kind: "hole", id: hole.id };
  const room = roomAt(geometry, at);
  if (room) return { kind: "room", id: room.room.id };
  const ground = groundAt(geometry, at);
  return ground ? { kind: "ground", id: ground.ground.id } : null;
}

/** The shape of a thing on the plan. A device is only a point. */
export function outlineOf(floor: Floor, { kind, id }: ItemRef): readonly Point[] {
  const geometry = floorGeometry(floor);
  switch (kind) {
    case "room":
      return geometry.rooms.find((r) => r.room.id === id)?.inner ?? [];
    case "wall":
      return geometry.walls.find((w) => w.wall.id === id)?.outline ?? [];
    case "opening":
      return geometry.openings.find((o) => o.opening.id === id)?.outline ?? [];
    case "ground":
      return floor.grounds.find((g) => g.id === id)?.points ?? [];
    case "hole":
      return floor.holes.find((h) => h.id === id)?.points ?? [];
    case "furniture": {
      const f = floor.furniture.find((i) => i.id === id);
      return f ? rectangle([f.x, f.y], f.w, f.d, f.rotation) : [];
    }
    case "device": {
      const d = floor.devices.find((i) => i.id === id);
      return d ? [[d.x, d.y]] : [];
    }
    case "wiring": {
      const w = floor.wiring.find((i) => i.id === id);
      return w ? [[w.x, w.y]] : [];
    }
  }
}

/** Everything inside a rectangle, for selecting many things at once. */
export function itemsInside(floor: Floor, a: Point, b: Point, wiring = false): ItemRef[] {
  const minX = Math.min(a[0], b[0]);
  const maxX = Math.max(a[0], b[0]);
  const minY = Math.min(a[1], b[1]);
  const maxY = Math.max(a[1], b[1]);
  const inside = ([x, y]: Point): boolean => x >= minX && x <= maxX && y >= minY && y <= maxY;
  const points = floor.wiring
    .filter((w) => inside([w.x, w.y]))
    .map((w): ItemRef => ({ kind: "wiring", id: w.id }));
  if (wiring) return points;
  return [
    ...floor.rooms
      .filter((r) => r.points.every(inside))
      .map((r): ItemRef => ({ kind: "room", id: r.id })),
    ...floor.walls
      .filter((w) => inside(w.a) && inside(w.b))
      .map((w): ItemRef => ({ kind: "wall", id: w.id })),
    ...floor.grounds
      .filter((g) => g.points.every(inside))
      .map((g): ItemRef => ({ kind: "ground", id: g.id })),
    ...floor.holes
      .filter((h) => h.points.every(inside))
      .map((h): ItemRef => ({ kind: "hole", id: h.id })),
    ...floor.furniture
      .filter((f) => inside([f.x, f.y]))
      .map((f): ItemRef => ({ kind: "furniture", id: f.id })),
    ...floor.devices
      .filter((d) => inside([d.x, d.y]))
      .map((d): ItemRef => ({ kind: "device", id: d.id })),
  ];
}
