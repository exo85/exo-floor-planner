/**
 * Balconies: an area outside on an upper floor, with a railing where the house does not stand,
 * a door in the wall, and posts below it. Nothing here is special in the plan. The area is a
 * ground like a terrace, and the railing consists of the same pieces as any other.
 */
import { addFence, endsOf, isGate, isRun } from "./fences.ts";
import { floorGeometry } from "./floor-geometry.ts";
import { edgeInside } from "./geometry/cut.ts";
import { edges, insetPolygon, pointInPolygon, signedArea } from "./geometry/polygon.ts";
import {
  add,
  along,
  distance,
  distanceToSegment,
  dot,
  middle,
  normal,
  scale,
  sub,
  unit,
} from "./geometry/vec.ts";
import { GROUND_KINDS, addFurniture, addGround, addOpening } from "./ops.ts";
import type { Floor, Furniture, Ground, Opening, Plan, Point } from "./types.ts";

export const RAILINGS = ["railing", "glass_railing", "metal_fence", "rail_fence"] as const;
export type Railing = (typeof RAILINGS)[number];

/** Somebody may draw it to the middle of the wall, or not quite to its outer side. */
const REACH = 0.3;
const NEAR = 0.15;
const DOOR = "sliding_door";
/** Beside a door, and the smallest one. */
const MARGIN = 0.1;
const NARROW = 0.7;
/** From the floor inside to the lower side of the balcony. */
const SLAB = 0.2;
const POST = "pillar";

type Span = readonly [from: number, to: number];

/** Not the lowest floor: from there one can fall. */
export const isUpper = ({ floors }: Plan, floorId: string): boolean =>
  floors.findIndex((f) => f.id === floorId) > 0;

const groundOf = (floor: Floor, id: string): Ground | undefined =>
  floor.grounds.find((g) => g.id === id);

const minus = (whole: Span, taken: readonly Span[]): Span[] => {
  const free: Span[] = [];
  let [from] = whole;
  for (const [s, t] of [...taken].sort((a, b) => a[0] - b[0])) {
    if (s > from) free.push([from, Math.min(s, whole[1])]);
    from = Math.max(from, t);
  }
  if (from < whole[1]) free.push([from, whole[1]]);
  return free;
};

/** The sides of an area where the house does not stand. */
function openEdges(floor: Floor, points: readonly Point[]): [Point, Point][] {
  const rooms = floor.rooms.map((r) => r.points);
  const outwards = signedArea(points) > 0 ? -1 : 1;
  return [...edges(points)].flatMap(([a, b]): [Point, Point][] => {
    const long = distance(a, b);
    if (long < 0.01) return [];
    const u = unit(sub(b, a));
    const house = [outwards * REACH, -outwards * 0.1].flatMap((by) => {
      const [p, q] = [a, b].map((at) => along(at, normal(u), by)) as [Point, Point];
      return edgeInside(p, q, rooms).map(([s, t]): Span => [dot(sub(s, p), u), dot(sub(t, p), u)]);
    });
    return minus([0, long], house).map(([s, t]) => [along(a, u, s), along(a, u, t)]);
  });
}

/** What stands along the edge of an area. */
export function railingOf(floor: Floor, id: string): Furniture[] {
  const ground = groundOf(floor, id);
  if (!ground) return [];
  const sides = [...edges(ground.points)];
  const isAtEdge = (p: Point): boolean =>
    sides.some(([a, b]) => distanceToSegment(p, a, b) <= NEAR);
  return floor.furniture.filter((f) => {
    if (!isRun(f)) return false;
    const [a, b] = endsOf(f);
    return isAtEdge(a) && isAtEdge(b) && isAtEdge(middle(a, b));
  });
}

type Look = Partial<Pick<Furniture, "h" | "color" | "wood_color">>;

/** Another railing around it, or none. */
export function setRailing(floor: Floor, id: string, type: string | null, look: Look = {}): Floor {
  const ground = groundOf(floor, id);
  if (!ground) return floor;
  const old = new Set(railingOf(floor, id));
  let next: Floor = { ...floor, furniture: floor.furniture.filter((f) => !old.has(f)) };
  if (type === null) return next;
  const ids = new Set<string>();
  for (const side of openEdges(floor, ground.points)) {
    const added = addFence(next, type, side);
    next = added.floor;
    for (const part of added.ids) ids.add(part);
  }
  return {
    ...next,
    furniture: next.furniture.map((f) => (ids.has(f.id) ? { ...f, ...look } : f)),
  };
}

export function addBalcony(
  floor: Floor,
  points: readonly Point[],
  railing: string | null,
  name = "",
): { floor: Floor; id: string } {
  const added = addGround(floor, points, { ...GROUND_KINDS.balcony, name });
  return { id: added.id, floor: setRailing(added.floor, added.id, railing) };
}

/**
 * When a balcony changed, its railing goes along. Not when somebody changed the railing in the
 * same step, and not in the garden, where a fence is a thing of its own.
 */
export function followBalconies(before: Plan, next: Plan): Plan {
  let changed = false;
  const floors = next.floors.map((floor) => {
    const old = before.floors.find((f) => f.id === floor.id);
    if (!old || old === floor || old.grounds === floor.grounds || !isUpper(next, floor.id)) {
      return floor;
    }
    let result = floor;
    const still = new Set(floor.furniture);
    for (const ground of old.grounds) {
      const now = groundOf(floor, ground.id);
      if (now && String(now.points) === String(ground.points)) continue;
      const rails = railingOf(old, ground.id);
      const first = rails.find((f) => !isGate(f));
      if (!first || !rails.every((f) => still.has(f))) continue;
      const without = new Set(rails);
      result = { ...result, furniture: result.furniture.filter((f) => !without.has(f)) };
      const { type, h, color, wood_color } = first;
      if (now) result = setRailing(result, ground.id, type, { h, color, wood_color });
    }
    if (result !== floor) changed = true;
    return result;
  });
  return changed ? { ...next, floors } : next;
}

/** Where a door to a balcony fits. `null`: there is one, or there is no wall for it. */
export function doorPlace(
  floor: Floor,
  id: string,
): { wallId: string; at: number; width: number } | null {
  const ground = groundOf(floor, id);
  if (!ground) return null;
  const { walls, openings } = floorGeometry(floor);
  let best: { wallId: string; at: number; width: number } | null = null;
  for (const w of walls) {
    const { a, thickness } = w.wall;
    for (const side of [1, -1]) {
      const beside = (p: Point, by: number): Point =>
        add(p, scale(w.normal, side * (thickness / 2 + by)));
      const [p, q] = [beside(a, REACH - 0.1), beside(w.wall.b, REACH - 0.1)];
      const own = openings.filter((o) => o.opening.wall_id === w.wall.id);
      for (const [s, t] of edgeInside(p, q, [ground.points])) {
        const span: Span = [dot(sub(s, p), w.direction), dot(sub(t, p), w.direction)];
        const inside = add(
          along(a, w.direction, (span[0] + span[1]) / 2),
          scale(w.normal, -side * (thickness / 2 + 0.1)),
        );
        if (!floor.rooms.some((r) => pointInPolygon(inside, r.points))) continue;
        const here = own.filter((o) => o.to > span[0] && o.from < span[1]);
        if (here.some((o) => o.opening.type !== "window")) return null;
        for (const [from, to] of minus(
          span,
          here.map((o): Span => [o.from, o.to]),
        )) {
          const width = to - from - MARGIN * 2;
          if (width >= NARROW && (!best || width > best.width)) {
            best = { wallId: w.wall.id, at: (from + to) / 2, width };
          }
        }
      }
    }
  }
  return best;
}

/** A glass door from the house to a balcony. */
export function addBalconyDoor(floor: Floor, id: string): { floor: Floor; id: string } | null {
  const place = doorPlace(floor, id);
  const added = place && addOpening(floor, place.wallId, place.at, DOOR);
  if (!added) return null;
  const fits = (o: Opening): Opening =>
    o.id === added.id
      ? { ...o, width: Math.round(Math.min(o.width, place.width) * 100) / 100, offset: place.at }
      : o;
  return { id: added.id, floor: { ...added.floor, openings: added.floor.openings.map(fits) } };
}

/** Posts on the floor below that carry a balcony. `null`: they are there, or it has none below. */
export function addBalconyPosts(plan: Plan, floorId: string, id: string): Plan | null {
  const i = plan.floors.findIndex((f) => f.id === floorId);
  const [floor, below] = [plan.floors[i], plan.floors[i - 1]];
  const ground = floor && groundOf(floor, id);
  if (!floor || !below || !ground) return null;
  const { points } = ground;
  const outline = floor.rooms.map((r) => r.points);
  const isAtHouse = (p: Point): boolean =>
    outline.some((r) => [...edges(r)].some(([a, b]) => distanceToSegment(p, a, b) <= REACH + 0.1));
  const stands = (p: Point): boolean =>
    below.furniture.some((f) => f.type === POST && distance([f.x, f.y], p) < 0.3);
  const spots = insetPolygon(
    points,
    points.map(() => 0.1),
  ).filter((p) => !isAtHouse(p) && !stands(p));
  if (spots.length === 0) return null;
  const h = Math.max(0.5, Math.round((floor.elevation - below.elevation - SLAB) * 100) / 100);
  const carried = spots.reduce(
    (next, p) => addFurniture(next, POST, p, 0, { w: 0.14, d: 0.14, h }).floor,
    below,
  );
  return { ...plan, floors: plan.floors.map((f) => (f === below ? carried : f)) };
}
