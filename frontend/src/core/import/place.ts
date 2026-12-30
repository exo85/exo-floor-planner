/** Puts imported floors into a plan, and lines them up with what is there. */
import type { Floor, Plan, Point, Wall } from "../types.ts";
import { boundsOf, type Bounds } from "../geometry/polygon.ts";
import { add, dot, mapPoint, roundPoint, sub, unit } from "../geometry/vec.ts";
import { addFloor, updateFloor } from "../ops.ts";
import { stairsFromBelow } from "../stairwell.ts";

export const isEmptyFloor = (f: Floor): boolean =>
  f.rooms.length + f.walls.length + f.furniture.length + f.devices.length === 0;

const wallBox = (floor: Floor): Bounds | null => boundsOf(floor.walls.flatMap((w) => [w.a, w.b]));

/** How many metres of the walls lie on walls of the other floor. */
function shared(walls: readonly Wall[], others: readonly Wall[], by: Point): number {
  let total = 0;
  for (const w of walls) {
    const a = add(w.a, by);
    const b = add(w.b, by);
    const u = unit(sub(b, a));
    const n: Point = [-u[1], u[0]];
    for (const o of others) {
      const [p, q] = [sub(o.a, a), sub(o.b, a)];
      if (Math.abs(dot(p, n)) > 0.06 || Math.abs(dot(q, n)) > 0.06) continue;
      const from = Math.max(0, Math.min(dot(p, u), dot(q, u)));
      const to = Math.min(dot(sub(b, a), u), Math.max(dot(p, u), dot(q, u)));
      if (to > from) total += to - from;
    }
  }
  return total;
}

/**
 * How far a floor has to move to stand on the one below. Tries to put the outer walls on
 * top of each other, on any side, and takes what makes the most walls meet.
 */
export function lineUp(floor: Floor, below: Floor): Point | null {
  const [box, base] = [wallBox(floor), wallBox(below)];
  if (!box || !base) return null;
  const options = (low: number, high: number, baseLow: number, baseHigh: number): number[] => [
    baseLow - low,
    baseHigh - high,
    (baseLow + baseHigh - low - high) / 2,
  ];
  let best: { by: Point; score: number } | null = null;
  for (const dx of options(box.minX, box.maxX, base.minX, base.maxX)) {
    for (const dy of options(box.minY, box.maxY, base.minY, base.maxY)) {
      const by = roundPoint([dx, dy]);
      const score = shared(floor.walls, below.walls, by);
      if (!best || score > best.score + 0.01) best = { by, score };
    }
  }
  return best!.by;
}

/** Moves a whole floor with everything on it, also the picture. */
export function moveFloor(floor: Floor, by: Point): Floor {
  if (by[0] === 0 && by[1] === 0) return floor;
  const move = (p: Point): Point => roundPoint(add(p, by));
  const [x, y] = move([floor.background.x, floor.background.y]);
  return {
    ...floor,
    rooms: floor.rooms.map((r) => ({
      ...r,
      points: r.points.map(move),
      name_at: mapPoint(r.name_at, move),
    })),
    walls: floor.walls.map((w) => ({ ...w, a: move(w.a), b: move(w.b) })),
    grounds: floor.grounds.map((g) => ({
      ...g,
      points: g.points.map(move),
      name_at: mapPoint(g.name_at, move),
    })),
    furniture: floor.furniture.map((f) => {
      const [fx, fy] = move([f.x, f.y]);
      return { ...f, x: fx, y: fy };
    }),
    devices: floor.devices.map((d) => {
      const [dx, dy] = move([d.x, d.y]);
      return { ...d, x: dx, y: dy };
    }),
    holes: floor.holes.map((h) => ({ ...h, points: h.points.map(move) })),
    wiring: floor.wiring.map((w) => {
      const [wx, wy] = move([w.x, w.y]);
      return { ...w, x: wx, y: wy };
    }),
    background: { ...floor.background, x, y },
  };
}

/** Snaps a move so that a wall ends up exactly above or below one of the other floor. */
export function snapToFloor(floor: Floor, other: Floor, by: Point, tolerance: number): Point {
  const levels = (f: Floor, axis: 0 | 1): number[] => [
    ...new Set(
      f.walls.flatMap((w) => (Math.abs(w.a[axis] - w.b[axis]) < 0.002 ? [w.a[axis]] : [])),
    ),
  ];
  const snap = (axis: 0 | 1): number => {
    let best = Infinity;
    const targets = levels(other, axis);
    for (const from of levels(floor, axis)) {
      for (const to of targets) {
        const off = to - (from + by[axis]);
        if (Math.abs(off) < Math.abs(best)) best = off;
      }
    }
    return Math.abs(best) <= tolerance ? by[axis] + best : by[axis];
  };
  return roundPoint([snap(0), snap(1)]);
}

export interface PlacedFloor {
  readonly floor: Floor;
  readonly name: string;
  /** An empty floor that is filled, or null for a new one. */
  readonly target: string | null;
}

/**
 * Adds floors to a plan. A floor with something on it is never touched: then a new floor is
 * added instead. Returns the ids in the same order.
 */
export function placeFloors(
  plan: Plan,
  floors: readonly PlacedFloor[],
): { plan: Plan; ids: string[] } {
  const ids: string[] = [];
  let next = plan;
  for (const { floor, name, target } of floors) {
    let id = next.floors.find((f) => f.id === target && isEmptyFloor(f))?.id;
    if (!id) ({ plan: next, id } = addFloor(next, name));
    // Stand on the floor below, or under the floor above when this is the lowest.
    const i = next.floors.findIndex((f) => f.id === id);
    const others = [...next.floors.slice(0, i).reverse(), ...next.floors.slice(i + 1)];
    const other = others.find((f) => f.walls.length > 0);
    const by = other ? lineUp(floor, other) : centred(floor);
    const placed = by ? moveFloor(floor, by) : floor;
    next = updateFloor(next, id, (old) => ({
      ...old,
      name: old.name || name,
      rooms: placed.rooms,
      walls: placed.walls,
      openings: placed.openings,
      furniture: placed.furniture,
      holes: placed.holes,
      background: placed.background,
    }));
    ids.push(id);
  }
  return { plan: stairsFromBelow(next, ids), ids };
}

/** The corner of the first floor is a good zero. */
function centred(floor: Floor): Point | null {
  const box = wallBox(floor);
  return box && roundPoint([-box.minX, -box.minY]);
}
