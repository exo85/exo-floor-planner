/**
 * Keeps rooms and walls consistent after an edit:
 *
 * - corners that nearly touch become one corner,
 * - walls are split where another wall or corner touches them or crosses them,
 * - two walls between the same corners become one, so rooms that touch share a wall,
 * - openings stay where they were.
 *
 * After this, every room edge that has a wall has exactly one, with the same two ends.
 */
import { mirrored } from "./wings.ts";
import type { Floor, Opening, Point, Room, Wall } from "./types.ts";
import {
  cross,
  distance,
  distanceToSegment,
  dot,
  intersectSegments,
  lerp,
  pointKey,
  project,
  roundMm,
  roundPoint,
  samePoint,
  sub,
  unit,
} from "./geometry/vec.ts";
import { area, edges, withoutRepeats } from "./geometry/polygon.ts";
import { idMaker } from "./ids.ts";

/** Corners closer than this are the same corner. */
export const WELD_DISTANCE = 0.005;
/** Smallest distance between an opening and the end of its wall. */
export const OPENING_MARGIN = 0.02;
export const MIN_OPENING_WIDTH = 0.2;

export const edgeKey = (a: Point, b: Point): string => {
  const p = pointKey(a);
  const q = pointKey(b);
  return p < q ? `${p}|${q}` : `${q}|${p}`;
};

export const wallLength = (wall: Wall): number => distance(wall.a, wall.b);

/** Moves an opening so that it fits on its wall, and makes it smaller when it has to. */
export function fitOpening(opening: Opening, wall: Wall): Opening {
  const available = wallLength(wall) - 2 * OPENING_MARGIN;
  const width = roundMm(Math.min(opening.width, Math.max(MIN_OPENING_WIDTH, available)));
  const min = OPENING_MARGIN + width / 2;
  const max = Math.max(min, wallLength(wall) - min);
  const offset = roundMm(Math.min(max, Math.max(min, opening.offset)));
  return offset === opening.offset && width === opening.width
    ? opening
    : { ...opening, offset, width };
}

/** Returns a function that maps every point to its corner. Close points get the same corner. */
export function weld(points: Iterable<Point>): (p: Point) => Point {
  const cell = WELD_DISTANCE * 2;
  const grid = new Map<string, Point[]>();
  const known = new Map<string, Point>();
  const find = (p: Point): Point | undefined => {
    const cx = Math.round(p[0] / cell);
    const cy = Math.round(p[1] / cell);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const hit = grid.get(`${cx + i},${cy + j}`)?.find((q) => distance(p, q) <= WELD_DISTANCE);
        if (hit) return hit;
      }
    }
    return undefined;
  };
  for (const raw of points) {
    const p = roundPoint(raw);
    const key = pointKey(p);
    if (known.has(key)) continue;
    let corner = find(p);
    if (!corner) {
      corner = p;
      const at = `${Math.round(p[0] / cell)},${Math.round(p[1] / cell)}`;
      grid.set(at, [...(grid.get(at) ?? []), p]);
    }
    known.set(key, corner);
  }
  return (raw) => known.get(pointKey(raw)) ?? roundPoint(raw);
}

/** All corners that lie on the segment between `a` and `b`, in order, without the ends. */
function cornersBetween(a: Point, b: Point, corners: readonly Point[]): Point[] {
  const minX = Math.min(a[0], b[0]) - WELD_DISTANCE;
  const maxX = Math.max(a[0], b[0]) + WELD_DISTANCE;
  const minY = Math.min(a[1], b[1]) - WELD_DISTANCE;
  const maxY = Math.max(a[1], b[1]) + WELD_DISTANCE;
  return corners
    .filter(
      (p) =>
        p[0] >= minX &&
        p[0] <= maxX &&
        p[1] >= minY &&
        p[1] <= maxY &&
        !samePoint(p, a) &&
        !samePoint(p, b) &&
        distanceToSegment(p, a, b) <= WELD_DISTANCE,
    )
    .map((p) => ({ p, t: project(p, a, b) }))
    .sort((x, y) => x.t - y.t)
    .map(({ p }) => p);
}

export function normalizeFloor(floor: Floor): Floor {
  const toCorner = weld(
    (function* () {
      for (const room of floor.rooms) yield* room.points;
      for (const wall of floor.walls) {
        yield wall.a;
        yield wall.b;
      }
    })(),
  );

  let rooms: Room[] = floor.rooms
    .map((room) => ({ ...room, points: withoutRepeats(room.points.map(toCorner)) }))
    .filter((room) => room.points.length >= 3 && area(room.points) > 0.01);
  const walls = floor.walls
    .map((wall) => ({ ...wall, a: toCorner(wall.a), b: toCorner(wall.b) }))
    .filter((wall) => !samePoint(wall.a, wall.b));

  // Every corner, and every place where two walls cross.
  const corners = new Map<string, Point>();
  const addCorner = (p: Point): void => {
    const key = pointKey(p);
    if (!corners.has(key)) corners.set(key, p);
  };
  for (const room of rooms) room.points.forEach(addCorner);
  for (const wall of walls) {
    addCorner(wall.a);
    addCorner(wall.b);
  }
  for (let i = 0; i < walls.length; i++) {
    const p = walls[i]!;
    for (let j = i + 1; j < walls.length; j++) {
      const q = walls[j]!;
      const hit = intersectSegments(p.a, p.b, q.a, q.b);
      if (!hit) continue;
      const point = roundPoint(hit.point);
      const atEnd = [p.a, p.b, q.a, q.b].some((e) => distance(e, point) <= WELD_DISTANCE);
      if (!atEnd) addCorner(point);
    }
  }
  const all = [...corners.values()];

  // Split walls. The piece that keeps the most of the old wall keeps its id.
  const newId = idMaker("w", walls);
  const byEdge = new Map<string, Wall>();
  const pieces = new Map<string, { wall: Wall; from: number; to: number }[]>();
  for (const wall of walls) {
    const stops = [wall.a, ...cornersBetween(wall.a, wall.b, all), wall.b];
    const list: { wall: Wall; from: number; to: number }[] = [];
    let from = 0;
    const longest = stops.slice(1).reduce(
      (best, p, i) => {
        const l = distance(stops[i]!, p);
        return l > best.l + 1e-9 ? { l, i } : best;
      },
      { l: 0, i: 0 },
    ).i;
    for (let i = 0; i + 1 < stops.length; i++) {
      const a = stops[i]!;
      const b = stops[i + 1]!;
      const to = from + distance(a, b);
      const key = edgeKey(a, b);
      let piece = byEdge.get(key);
      if (!piece) {
        piece =
          stops.length === 2 ? wall : { ...wall, id: i === longest ? wall.id : newId(), a, b };
        byEdge.set(key, piece);
      }
      list.push({ wall: piece, from, to });
      from = to;
    }
    pieces.set(wall.id, list);
  }

  // Put openings on the piece where their middle is.
  const old = new Map(walls.map((wall) => [wall.id, wall]));
  const openings: Opening[] = [];
  for (const opening of floor.openings) {
    const source = old.get(opening.wall_id);
    const list = pieces.get(opening.wall_id);
    if (!source || !list) continue;
    const target =
      list.find((p) => opening.offset >= p.from && opening.offset <= p.to) ??
      [...list].sort(
        (p, q) => Math.abs(p.from - opening.offset) - Math.abs(q.from - opening.offset),
      )[0]!;
    // The piece can belong to another wall that runs the other way round.
    const position = lerp(source.a, source.b, opening.offset / wallLength(source));
    const turned = !sameDirection(source, target.wall);
    const offset = project(position, target.wall.a, target.wall.b) * wallLength(target.wall);
    openings.push(
      fitOpening(
        {
          ...opening,
          wall_id: target.wall.id,
          offset: roundMm(offset),
          ...(turned ? turnOpening(opening) : {}),
        },
        target.wall,
      ),
    );
  }

  // Room edges get the same corners as the walls.
  rooms = rooms.map((room) => {
    const points: Point[] = [];
    for (const [a, b] of edges(room.points)) points.push(a, ...cornersBetween(a, b, all));
    return points.length === room.points.length ? room : { ...room, points };
  });

  return { ...floor, rooms, walls: [...byEdge.values()], openings };
}

const sameDirection = (p: Wall, q: Wall): boolean => dot(sub(p.b, p.a), sub(q.b, q.a)) >= 0;

/** The same opening, described for a wall that runs in the other direction. */
export const turnOpening = (o: Opening): Pick<Opening, "hinge" | "swing" | "wings"> => ({
  ...mirrored(o),
  swing: o.swing === "in" ? "out" : "in",
});

/**
 * Removes corners that became useless: two walls in one line with nothing else there.
 * Only looks at the given places, because a user can also add a corner on purpose.
 */
export function mergeStraightWalls(floor: Floor, places: readonly Point[]): Floor {
  let { rooms, walls, openings } = floor;
  for (const place of places) {
    const at = walls.filter((w) => samePoint(w.a, place) || samePoint(w.b, place));
    if (at.length !== 2) continue;
    const [first, second] = at as [Wall, Wall];
    const start = samePoint(first.a, place) ? first.b : first.a;
    const end = samePoint(second.a, place) ? second.b : second.a;
    const straight = (a: Point, b: Point): boolean =>
      distanceToSegment(place, a, b) < WELD_DISTANCE / 2 &&
      Math.abs(cross(unit(sub(place, a)), unit(sub(b, place)))) < 1e-3;
    if (
      !straight(start, end) ||
      first.thickness !== second.thickness ||
      first.height !== second.height
    ) {
      continue;
    }
    const used = rooms.filter((r) => r.points.some((p) => samePoint(p, place)));
    const onlyPassing = used.every((room) => {
      const i = room.points.findIndex((p) => samePoint(p, place));
      const n = room.points.length;
      return n > 3 && straight(room.points[(i + n - 1) % n]!, room.points[(i + 1) % n]!);
    });
    if (!onlyPassing) continue;

    const merged: Wall = { ...first, a: start, b: end };
    const l1 = wallLength(first);
    openings = openings.map((o) => {
      if (o.wall_id === first.id) {
        const forward = samePoint(first.a, start);
        return {
          ...o,
          wall_id: merged.id,
          offset: roundMm(forward ? o.offset : l1 - o.offset),
          ...(forward ? {} : turnOpening(o)),
        };
      }
      if (o.wall_id === second.id) {
        const forward = samePoint(second.a, place);
        return {
          ...o,
          wall_id: merged.id,
          offset: roundMm(l1 + (forward ? o.offset : wallLength(second) - o.offset)),
          ...(forward ? {} : turnOpening(o)),
        };
      }
      return o;
    });
    walls = walls.filter((w) => w !== second).map((w) => (w === first ? merged : w));
    rooms = rooms.map((room) =>
      used.includes(room)
        ? { ...room, points: room.points.filter((p) => !samePoint(p, place)) }
        : room,
    );
  }
  return walls === floor.walls ? floor : { ...floor, rooms, walls, openings };
}
