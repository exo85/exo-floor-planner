/** Finds what is under a finger or the mouse in the editor. */
import type { Device, Floor, Furniture, Point } from "./types.ts";
import { isRun } from "./fences.ts";
import { floorGeometry, groundAt, roomAt } from "./floor-geometry.ts";
import { pointInPolygon, rectangle } from "./geometry/polygon.ts";
import { distance, distanceToSegment, rotate, sub } from "./geometry/vec.ts";
import type { ItemRef } from "./ops.ts";

/** `[x, y]` of a point as seen from a piece: relative to its middle and not turned. */
export function toLocal(f: Pick<Furniture, "x" | "y" | "rotation">, p: Point): Point {
  return rotate(sub(p, [f.x, f.y]), -f.rotation);
}

/** Devices, doors, windows and furniture at a point, the highest one first. */
export function itemsAt(floor: Floor, at: Point, tolerance: number, deviceRadius = 0): ItemRef[] {
  const devices = floor.devices
    .map((d, i) => ({ id: d.id, i, gap: distance([d.x, d.y], at) }))
    .filter((d) => d.gap <= Math.max(tolerance, deviceRadius))
    .sort((p, q) => p.gap - q.gap || q.i - p.i);

  const openings = floorGeometry(floor).openings.filter(
    (g) =>
      distanceToSegment(at, g.hinge, g.latch) <= Math.max(g.wall.wall.thickness / 2, tolerance),
  );

  // Small things get a little more room, but not so much that they hide others.
  const more = Math.min(tolerance / 2, 0.1);
  const pieces = byHeight(floor).filter((f) => {
    const [x, y] = toLocal(f, at);
    return Math.abs(x) <= f.w / 2 + more && Math.abs(y) <= f.d / 2 + more;
  });
  return [
    ...devices.map((d): ItemRef => ({ kind: "device", id: d.id })),
    ...openings.map((g): ItemRef => ({ kind: "opening", id: g.opening.id })),
    ...pieces.map((f): ItemRef => ({ kind: "furniture", id: f.id })),
  ];
}

/** High pieces are drawn on top of low ones. */
const byHeight = (floor: Floor): Furniture[] =>
  floor.furniture
    .map((f, i) => ({ f, i }))
    .sort((p, q) => q.f.z + q.f.h - (p.f.z + p.f.h) || q.i - p.i)
    .map(({ f }) => f);

/** Pieces that stand side by side touch each other, but do not overlap. */
const TOUCH = 0.005;

/** Whether two rectangles cover the same place: on no side is there a line between them. */
function coverSamePlace(a: Furniture, b: Furniture): boolean {
  const corners = [a, b].map((f) => rectangle([f.x, f.y], f.w, f.d, f.rotation));
  return [a.rotation, a.rotation + 90, b.rotation, b.rotation + 90].every((degrees) => {
    const [p, q] = corners.map((all) => all.map((c) => rotate(c, -degrees)[0]));
    return Math.max(...p!) - TOUCH > Math.min(...q!) && Math.max(...q!) - TOUCH > Math.min(...p!);
  });
}

/** Devices and furniture that lie under or on something, the highest one first. */
export function overlapping(floor: Floor, { kind, id }: ItemRef): ItemRef[] {
  const isOn = (d: Device, f: Furniture): boolean => {
    const [x, y] = toLocal(f, [d.x, d.y]);
    return Math.abs(x) <= f.w / 2 && Math.abs(y) <= f.d / 2;
  };
  if (kind === "device") {
    const device = floor.devices.find((d) => d.id === id);
    return byHeight(floor)
      .filter((f) => device && isOn(device, f))
      .map((f) => ({ kind: "furniture", id: f.id }));
  }
  const piece = kind === "furniture" ? floor.furniture.find((f) => f.id === id) : undefined;
  if (!piece) return [];
  return [
    ...floor.devices
      .filter((d) => isOn(d, piece))
      .map((d): ItemRef => ({ kind: "device", id: d.id })),
    ...byHeight(floor)
      .filter((f) => f !== piece && coverSamePlace(piece, f))
      .map((f): ItemRef => ({ kind: "furniture", id: f.id })),
  ];
}

/** Whether a piece has (almost) no free place beside what lies on it, so that one cannot grab it there. */
export function hidesUnder(
  floor: Floor,
  { kind, id }: ItemRef,
  top: ItemRef,
  deviceRadius: number,
): boolean {
  const piece = kind === "furniture" ? floor.furniture.find((f) => f.id === id) : undefined;
  if (!piece) return false;
  if (top.kind === "device") return Math.max(piece.w, piece.d) <= deviceRadius * 2;
  const other = floor.furniture.find((f) => top.kind === "furniture" && f.id === top.id);
  return other !== undefined && piece.w * piece.d < other.w * other.d;
}

/** The topmost thing at a point. `tolerance` makes thin things easier to hit. */
export function hitTest(
  floor: Floor,
  at: Point,
  tolerance: number,
  options: { deviceRadius?: number; wiring?: boolean } = {},
): ItemRef | null {
  const geometry = floorGeometry(floor);
  const [top] = itemsAt(floor, at, tolerance, options.deviceRadius);
  let best = Math.max(tolerance, options.deviceRadius ?? 0);
  // While somebody works on the installation, nothing else is in the way.
  if (options.wiring) {
    let nearest: ItemRef | null = null;
    if (top?.kind === "device") {
      nearest = top;
      const device = floor.devices.find((d) => d.id === top.id)!;
      best = distance([device.x, device.y], at);
    }
    for (const w of floor.wiring) {
      const gap = distance([w.x, w.y], at);
      if (gap <= best) {
        best = gap;
        nearest = { kind: "wiring", id: w.id };
      }
    }
    return nearest;
  }
  if (top) return top;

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
