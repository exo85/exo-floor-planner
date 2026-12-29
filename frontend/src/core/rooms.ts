/** Rooms: finds them from the walls, divides them and puts them together. */
import type { Floor, Point, Room, Wall } from "./types.ts";
import {
  area,
  edges,
  isSimplePolygon,
  labelPoint,
  pointInPolygon,
  signedArea,
  withoutRepeats,
} from "./geometry/polygon.ts";
import { distanceToSegment, pointKey, roundPoint, samePoint } from "./geometry/vec.ts";
import { idMaker } from "./ids.ts";
import { edgeKey, mergeStraightWalls, normalizeFloor } from "./topology.ts";

/** Smaller spaces are shafts and cupboards. */
const MIN_AREA = 0.9;
/** From the middle of the room to the nearest wall. */
const MIN_RADIUS = 0.28;

export interface Faces {
  readonly rooms: readonly (readonly Point[])[];
  /** Too small to be a room. */
  readonly small: readonly (readonly Point[])[];
}

/**
 * Walks along the walls and always turns to the same side. This gives every area once, and
 * the outside. The walls must be split where they meet: see `normalizeFloor`.
 */
export function findFaces(walls: readonly Pick<Wall, "a" | "b">[]): Faces {
  const points = new Map<string, Point>();
  const neighbours = new Map<string, Set<string>>();
  const link = (a: string, b: string): void => {
    const set = neighbours.get(a);
    if (set) set.add(b);
    else neighbours.set(a, new Set([b]));
  };
  for (const { a, b } of walls) {
    const [p, q] = [pointKey(a), pointKey(b)];
    if (p === q) continue;
    points.set(p, a);
    points.set(q, b);
    link(p, q);
    link(q, p);
  }
  // Walls with a free end do not surround anything.
  const loose = [...neighbours].filter(([, set]) => set.size === 1).map(([key]) => key);
  while (loose.length) {
    const key = loose.pop()!;
    const [other] = neighbours.get(key) ?? [];
    neighbours.delete(key);
    if (other === undefined) continue;
    const set = neighbours.get(other);
    set?.delete(key);
    if (set?.size === 1) loose.push(other);
  }

  const angle = (from: string, to: string): number => {
    const p = points.get(from)!;
    const q = points.get(to)!;
    return Math.atan2(q[1] - p[1], q[0] - p[0]);
  };
  const around = new Map(
    [...neighbours].map(([key, set]) => [
      key,
      [...set].sort((p, q) => angle(key, p) - angle(key, q)),
    ]),
  );
  const used = new Set<string>();
  const rooms: Point[][] = [];
  const small: Point[][] = [];
  for (const [start, list] of around) {
    for (const first of list) {
      if (used.has(`${start}>${first}`)) continue;
      const loop: string[] = [];
      let from = start;
      let to = first;
      while (!used.has(`${from}>${to}`)) {
        used.add(`${from}>${to}`);
        loop.push(from);
        const ways = around.get(to)!;
        const back = ways.indexOf(from);
        const next = ways[(back + ways.length - 1) % ways.length]!;
        from = to;
        to = next;
      }
      const outline = loop.map((key) => points.get(key)!);
      // The outside runs the other way round.
      if (outline.length < 3 || signedArea(outline) <= 0) continue;
      const label = labelPoint(outline);
      const radius = Math.min(
        ...[...edges(outline)].map(([a, b]) => distanceToSegment(label, a, b)),
      );
      if (area(outline) < MIN_AREA || radius < MIN_RADIUS) small.push(outline);
      else rooms.push(outline);
    }
  }
  return { rooms, small };
}

/**
 * Makes the rooms fit the walls: a new room for every closed area that has none, and rooms
 * whose walls changed get their new shape. An area with several rooms in it is an open space
 * that was divided on purpose, so it stays as it is.
 */
export function roomsFromWalls(floor: Floor): { floor: Floor; added: string[] } {
  const newId = idMaker("r", floor.rooms);
  const shapes = new Map<string, readonly Point[]>();
  const added: Room[] = [];
  const middles = floor.rooms.map((r) => ({ id: r.id, at: labelPoint(r.points) }));
  for (const face of findFaces(floor.walls).rooms) {
    const inside = middles.filter((m) => pointInPolygon(m.at, face));
    if (inside.length === 1) shapes.set(inside[0]!.id, face);
    else if (inside.length === 0) added.push(newRoom(newId(), face));
  }
  if (shapes.size === 0 && added.length === 0) return { floor, added: [] };
  const rooms = floor.rooms.map((r) => {
    const points = shapes.get(r.id);
    return points && !sameOutline(points, r.points) ? { ...r, points } : r;
  });
  return {
    floor: normalizeFloor({ ...floor, rooms: [...rooms, ...added] }),
    added: added.map((r) => r.id),
  };
}

const newRoom = (id: string, points: readonly Point[], name = ""): Room => ({
  id,
  name,
  area_id: null,
  points,
  floor_material: "wood",
  floor_color: null,
  wall_material: "paint",
  wall_color: null,
});

const sameOutline = (a: readonly Point[], b: readonly Point[]): boolean => {
  const keys = new Set(b.map(pointKey));
  return a.length === b.length && a.every((p) => keys.has(pointKey(p)));
};

/**
 * Divides a room along a line, without a wall. For open spaces such as a kitchen that is
 * open to the living room. The line can start at the free end of a wall in the room: it then
 * follows this wall to the edge.
 */
export function divideRoom(
  floor: Floor,
  roomId: string,
  from: Point,
  to: Point,
): { floor: Floor; id: string } | null {
  const room = floor.rooms.find((r) => r.id === roomId);
  if (!room) return null;
  const start = wayToEdge(floor, room, from, to);
  const end = wayToEdge(floor, room, to, from);
  if (!start || !end) return null;
  const path = withoutRepeats([...start.reverse(), ...end]);
  const first = path[0]!;
  const last = path[path.length - 1]!;
  if (path.length < 2 || samePoint(first, last)) return null;

  const outline = withCorner(withCorner(room.points, first), last);
  const i = outline.findIndex((p) => samePoint(p, first));
  const j = outline.findIndex((p) => samePoint(p, last));
  if (i < 0 || j < 0) return null;
  /** Along the edge from one corner to another. */
  const along = (p: number, q: number): Point[] => {
    const points: Point[] = [];
    for (let k = p; k !== q; k = (k + 1) % outline.length) points.push(outline[k]!);
    return points;
  };
  const inner = path.slice(1, -1);
  const one = [...along(i, j), last, ...[...inner].reverse()];
  const two = [...along(j, i), first, ...inner];
  const total = area(room.points);
  const valid = (points: readonly Point[]): boolean =>
    points.length >= 3 && area(points) > 0.2 && isSimplePolygon(points);
  if (!valid(one) || !valid(two)) return null;
  // A line that leaves the room makes one part larger than the room.
  if (Math.abs(area(one) + area(two) - total) > total * 0.001 + 1e-6) return null;

  const keepsOne = pointInPolygon(labelPoint(room.points), one);
  const id = idMaker("r", floor.rooms)();
  return {
    id,
    floor: normalizeFloor({
      ...floor,
      rooms: [
        ...floor.rooms.map((r) => (r === room ? { ...room, points: keepsOne ? one : two } : r)),
        { ...newRoom(id, keepsOne ? two : one), floor_material: room.floor_material },
      ],
    }),
  };
}

/** From a point to the edge of the room. Follows walls when the point is in the middle. */
function wayToEdge(floor: Floor, room: Room, point: Point, other: Point): Point[] | null {
  const onEdge = (p: Point): boolean =>
    [...edges(room.points)].some(([a, b]) => distanceToSegment(p, a, b) < 0.004);
  if (onEdge(point)) return [point];
  // Breadth first, so the shortest way in corners wins.
  const ways: Point[][] = [[point]];
  const seen = new Set([pointKey(point)]);
  while (ways.length) {
    const way = ways.shift()!;
    const at = way[way.length - 1]!;
    for (const wall of floor.walls) {
      const next = samePoint(wall.a, at) ? wall.b : samePoint(wall.b, at) ? wall.a : null;
      if (!next || seen.has(pointKey(next)) || samePoint(next, other)) continue;
      seen.add(pointKey(next));
      if (onEdge(next)) return [...way, next];
      ways.push([...way, next]);
    }
  }
  return null;
}

/** The same outline with one more corner on its edge. */
function withCorner(points: readonly Point[], corner: Point): readonly Point[] {
  if (points.some((p) => samePoint(p, corner))) return points;
  const result: Point[] = [];
  let found = false;
  for (const [a, b] of edges(points)) {
    result.push(a);
    if (!found && distanceToSegment(corner, a, b) < 0.004) {
      result.push(roundPoint(corner));
      found = true;
    }
  }
  return result;
}

/**
 * Makes one room out of several that touch. Walls between them go away. Returns null when
 * they do not touch, or when there would be a hole in the middle.
 */
export function mergeRooms(floor: Floor, ids: readonly string[]): Floor | null {
  const rooms = floor.rooms.filter((r) => ids.includes(r.id));
  if (rooms.length < 2) return null;
  // Every edge that two of the rooms share is inside. The others are the new outline.
  const count = new Map<string, number>();
  for (const r of rooms) {
    for (const [a, b] of edges(clockwise(r.points))) {
      const key = edgeKey(a, b);
      count.set(key, (count.get(key) ?? 0) + 1);
    }
  }
  const next = new Map<string, Point[]>();
  let outside = 0;
  let start: Point | null = null;
  for (const r of rooms) {
    for (const [a, b] of edges(clockwise(r.points))) {
      if (count.get(edgeKey(a, b)) !== 1) continue;
      next.set(pointKey(a), [...(next.get(pointKey(a)) ?? []), b]);
      start ??= a;
      outside++;
    }
  }
  if (!start) return null;
  const outline: Point[] = [];
  let at = start;
  do {
    const options = next.get(pointKey(at));
    // Two ways to go: the rooms only touch at a corner.
    if (options?.length !== 1) return null;
    outline.push(at);
    at = options[0]!;
  } while (!samePoint(at, start) && outline.length <= outside);
  if (outline.length !== outside) return null;

  const inner = new Set([...count].filter(([, n]) => n > 1).map(([key]) => key));
  const gone = floor.walls.filter((w) => inner.has(edgeKey(w.a, w.b)));
  // The name and the area come from the largest room that has them.
  const known = rooms.filter((r) => r.name || r.area_id);
  const keep = (known.length ? known : rooms).reduce((best, r) =>
    area(r.points) > area(best.points) ? r : best,
  );
  const left = floor.walls.filter((w) => !gone.includes(w));
  const wallIds = new Set(left.map((w) => w.id));
  return mergeStraightWalls(
    {
      ...floor,
      rooms: floor.rooms
        .filter((r) => r === keep || !rooms.includes(r))
        .map((r) => (r === keep ? { ...r, points: outline } : r)),
      walls: left,
      openings: floor.openings.filter((o) => wallIds.has(o.wall_id)),
    },
    gone.flatMap((w) => [w.a, w.b]),
  );
}

const clockwise = (points: readonly Point[]): readonly Point[] =>
  signedArea(points) >= 0 ? points : [...points].reverse();
