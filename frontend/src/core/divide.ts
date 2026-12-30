/** Divides a room along a line, without a wall. */
import {
  area,
  edges,
  isSimplePolygon,
  labelPoint,
  pointInPolygon,
  signedArea,
  withoutRepeats,
} from "./geometry/polygon.ts";
import {
  along,
  closestOnSegment,
  cross,
  distance,
  distanceToSegment,
  dot,
  intersectSegments,
  length,
  lerp,
  middle,
  pointKey,
  project,
  roundMm,
  roundPoint,
  samePoint,
  sub,
  unit,
} from "./geometry/vec.ts";
import { idMaker } from "./ids.ts";
import { newRoom } from "./rooms.ts";
import {
  MIN_OPENING_WIDTH,
  OPENING_MARGIN,
  edgeKey,
  normalizeFloor,
  wallLength,
} from "./topology.ts";
import type { Floor, Opening, Point, Room, Wall } from "./types.ts";

/** Closer than this is on a line. Less than what makes two corners one. */
const ON = 0.004;
/** Two taps that are closer together do not make a line. */
const SHORTEST = 0.05;
/** The cosine of the angle up to which a line goes on where a wall points to. */
const GOES_ON = 0.85;
/** From this width on, a gap or a sliding door can belong to both rooms. */
const WIDE = 1.5;
/** Square metres. A line that only cuts off a corner is a mistake. */
const MIN_AREA = 0.2;
/** Lines that end this close to a corner of the room end there. */
const AT_CORNER = 0.05;

const nearEdge = (p: Point, points: readonly Point[]): boolean =>
  [...edges(points)].some(([a, b]) => distanceToSegment(p, a, b) <= ON);

/** The walls that stand in a room, and the shortest way along them from an end to the edge. */
interface WallsInside {
  readonly walls: readonly Wall[];
  readonly ways: ReadonlyMap<string, readonly Point[]>;
}

function wallsInside(floor: Floor, { points }: Room): WallsInside {
  const outline = new Set([...edges(points)].map(([a, b]) => edgeKey(a, b)));
  const walls = floor.walls.filter(
    ({ a, b }) => !outline.has(edgeKey(a, b)) && pointInPolygon(middle(a, b), points),
  );
  const ways = new Map<string, readonly Point[]>();
  const queue: Point[] = [];
  const visit = (p: Point, rest: readonly Point[]): void => {
    if (ways.has(pointKey(p))) return;
    ways.set(pointKey(p), [p, ...rest]);
    queue.push(p);
  };
  for (const p of walls.flatMap(({ a, b }) => [a, b])) if (nearEdge(p, points)) visit(p, []);
  // Breadth first, so the shortest way in corners wins.
  for (let p = queue.shift(); p; p = queue.shift()) {
    for (const { a, b } of walls) {
      const next = samePoint(a, p) ? b : samePoint(b, p) ? a : null;
      if (next) visit(next, ways.get(pointKey(p))!);
    }
  }
  return { walls, ways };
}

/**
 * Where people usually want to begin: the free ends of walls in the room, and corners of the
 * room that point into it.
 */
export function dividingCorners(floor: Floor, room: Room): Point[] {
  const ends = wallsInside(floor, room).walls.flatMap(({ a, b }) => [a, b]);
  const free = ends.filter(
    (p) => ends.filter((q) => samePoint(p, q)).length === 1 && !nearEdge(p, room.points),
  );
  const { points } = room;
  const turn = Math.sign(signedArea(points));
  const inward = points.filter((p, i) => {
    const before = unit(sub(p, points[(i + points.length - 1) % points.length]!));
    const after = unit(sub(points[(i + 1) % points.length]!, p));
    return cross(before, after) * turn < -0.05;
  });
  return [...free, ...inward];
}

/** A door or window at a place on the edge, and where on its wall this place is. */
function openingAt(
  { walls, openings }: Floor,
  p: Point,
): { wall: Wall; opening: Opening; at: number } | null {
  for (const opening of openings) {
    const wall = walls.find((w) => w.id === opening.wall_id);
    if (!wall || distanceToSegment(p, wall.a, wall.b) > ON) continue;
    const at = project(p, wall.a, wall.b) * wallLength(wall);
    if (Math.abs(at - opening.offset) < opening.width / 2 + OPENING_MARGIN) {
      return { wall, opening, at };
    }
  }
  return null;
}

/** Both parts of a wide window, one for each room. Null when a part would be too small. */
function halves(o: Opening, at: number): [Opening, Opening] | null {
  if (o.type === "door" || (o.type !== "window" && o.width < WIDE)) return null;
  const [from, to] = [o.offset - o.width / 2, o.offset + o.width / 2];
  const [left, right] = [at - OPENING_MARGIN - from, to - at - OPENING_MARGIN].map(roundMm) as [
    number,
    number,
  ];
  if (Math.min(left, right) < MIN_OPENING_WIDTH) return null;
  return [
    { ...o, width: left, offset: roundMm(from + left / 2) },
    { ...o, width: right, offset: roundMm(to - right / 2) },
  ];
}

/** Where a line can end. In a door it can not, so then on both sides of it, the nearer one first. */
function endsNear(floor: Floor, p: Point): Point[] {
  const found = openingAt(floor, p);
  if (!found || halves(found.opening, found.at)) return [p];
  const { wall, opening, at } = found;
  const total = wallLength(wall);
  const half = opening.width / 2 + OPENING_MARGIN;
  return [opening.offset - half, opening.offset + half]
    .sort((q, r) => Math.abs(q - at) - Math.abs(r - at))
    .map((q) => roundPoint(lerp(wall.a, wall.b, Math.min(total, Math.max(0, q)) / total)));
}

/** Windows stay where they are: the wall gets a corner here, and a window can not go around it. */
function divideOpening(floor: Floor, p: Point): Floor {
  const found = openingAt(floor, p);
  const parts = found && halves(found.opening, found.at);
  if (!parts) return floor;
  const id = idMaker("o", floor.openings)();
  return {
    ...floor,
    openings: floor.openings.flatMap((o) =>
      o === found.opening ? [parts[0], { ...parts[1], id }] : [o],
    ),
  };
}

/** The first wall on the straight way from `p` to `q`. A wall is as wide as people see it. */
function firstWall({ walls, ways }: WallsInside, p: Point, q: Point): Wall | null {
  let first: Wall | null = null;
  let best = Infinity;
  for (const wall of walls) {
    // One that stands free does not lead to the edge.
    if (!ways.has(pointKey(wall.a))) continue;
    const reach = wall.thickness / 2 + ON;
    const hits = [wall.a, wall.b]
      .filter((end) => distanceToSegment(end, p, q) <= reach)
      .map((end) => Math.min(1, Math.max(0, project(end, p, q))));
    const crossing = intersectSegments(p, q, wall.a, wall.b);
    if (crossing) hits.push(crossing.t);
    if (distanceToSegment(p, wall.a, wall.b) <= reach) hits.push(0);
    const hit = Math.min(...hits);
    if (hit < best) {
      best = hit;
      first = wall;
    }
  }
  return first;
}

/** From the place on a wall where the line to `other` begins, along walls to the edge. */
function wayFrom({ ways }: WallsInside, wall: Wall, tap: Point, other: Point): readonly Point[] {
  const { a, b } = wall;
  const goesOn = (end: Point, start: Point): boolean => {
    const rest = sub(other, end);
    return dot(rest, unit(sub(end, start))) > GOES_ON * length(rest) && length(rest) > ON;
  };
  const at = closestOnSegment(tap, a, b);
  const near = Math.max(wall.thickness, 0.15);
  const end = goesOn(a, b)
    ? a
    : goesOn(b, a)
      ? b
      : [a, b].find((p) => distance(p, at) <= Math.min(near, distance(a, b) / 2));
  if (end) return ways.get(pointKey(end))!;
  const [one, two] = [ways.get(pointKey(a))!, ways.get(pointKey(b))!];
  return [roundPoint(at), ...(one.length <= two.length ? one : two)];
}

/** The parts of the endless line through both points that are in the room and between them. */
function spansInRoom(
  points: readonly Point[],
  from: Point,
  to: Point,
): { start: Point; end: Point }[] {
  const direction = unit(sub(to, from));
  const total = distance(from, to);
  const at = (t: number): Point => along(from, direction, t);
  // Where the line meets the edge, in metres from the first point.
  const stops: number[] = [];
  for (const [a, b] of edges(points)) {
    const p = cross(direction, sub(a, from));
    const q = cross(direction, sub(b, from));
    if (Math.abs(p) <= ON) stops.push(dot(direction, sub(a, from)));
    else if (Math.abs(q) > ON && p * q < 0) {
      stops.push(dot(direction, sub(lerp(a, b, p / (p - q)), from)));
    }
  }
  stops.sort((p, q) => p - q);
  return stops.slice(1).flatMap((end, i) => {
    const start = stops[i]!;
    const between = at((start + end) / 2);
    const touched = Math.min(end, total) - Math.max(start, 0) > SHORTEST / 2;
    return touched && pointInPolygon(between, points) && !nearEdge(between, points)
      ? [{ start: at(start), end: at(end) }]
      : [];
  });
}

interface Cut {
  /** From edge to edge, with the way along a wall that ends in the room. */
  readonly line: readonly Point[];
  readonly parts: readonly [readonly Point[], readonly Point[]];
}

/** Cuts the outline of a room along a line from edge to edge. */
function cutAlong(points: readonly Point[], line: readonly Point[]): Cut | null {
  const first = line[0]!;
  const last = line[line.length - 1]!;
  if (line.length < 2 || samePoint(first, last)) return null;
  const outline = withCorner(withCorner(points, first), last);
  const i = outline.findIndex((p) => samePoint(p, first));
  const j = outline.findIndex((p) => samePoint(p, last));
  if (i < 0 || j < 0) return null;
  /** Along the edge from one corner to another. */
  const around = (p: number, q: number): Point[] => {
    const way: Point[] = [];
    for (let k = p; k !== q; k = (k + 1) % outline.length) way.push(outline[k]!);
    return way;
  };
  const inner = line.slice(1, -1);
  const parts = [
    [...around(i, j), last, ...[...inner].reverse()],
    [...around(j, i), first, ...inner],
  ] as const;
  const total = area(points);
  const works =
    parts.every((p) => p.length >= 3 && area(p) > MIN_AREA && isSimplePolygon(p)) &&
    // A line that leaves the room makes one part larger than the room.
    Math.abs(area(parts[0]) + area(parts[1]) - total) <= total * 0.001 + 1e-6;
  return works ? { line, parts } : null;
}

/** People tap on what they see: see `dividingLine`. */
function cutRoom(floor: Floor, room: Room, from: Point, to: Point): Cut | null {
  const { points } = room;
  if (distance(from, to) < SHORTEST) return null;
  const spans = spansInRoom(points, from, to);
  if (spans.length !== 1) return null;
  const { start, end } = spans[0]!;

  const inside = wallsInside(floor, room);
  /** All ways from a tap to the edge, the best one first. A tap can also be behind the wall. */
  const waysTo = (tap: Point, edge: Point, other: Point): (readonly Point[])[] => {
    const wall = firstWall(inside, pointInPolygon(tap, points) ? tap : edge, edge);
    if (wall) return [wayFrom(inside, wall, tap, other)];
    return endsNear(floor, roundPoint(edge)).map((p) => [
      points.find((corner) => distance(corner, p) < AT_CORNER) ?? p,
    ]);
  };
  for (const one of waysTo(from, start, to)) {
    for (const two of waysTo(to, end, from)) {
      // The ends are not exactly where the taps were. The line has to fit there as well.
      const [span, ...more] = spansInRoom(points, one[0]!, two[0]!);
      if (!span || more.length > 0) continue;
      const alone = (way: readonly Point[], p: Point): readonly Point[] =>
        way.length === 1 ? [roundPoint(p)] : way;
      const line = [...alone(one, span.start)].reverse().concat(alone(two, span.end));
      const cut = cutAlong(points, withoutRepeats(line));
      if (cut) return cut;
    }
  }
  return null;
}

/**
 * The line that two taps mean, from edge to edge. People tap on what they see: the side of a
 * wall, or a place a little before it. So the line goes on straight to the next wall. When this
 * wall ends in the room, the line follows it to the edge. Null when the line does not make two
 * rooms: it leaves the room on its way, runs along the edge, or only cuts off a corner.
 */
export const dividingLine = (
  floor: Floor,
  room: Room,
  from: Point,
  to: Point,
): readonly Point[] | null => cutRoom(floor, room, from, to)?.line ?? null;

/**
 * Divides a room, for open spaces such as a kitchen that is open to the living room. The part
 * with the name of the room stays the old one. Null when the line does not make two rooms.
 */
export function divideRoom(
  floor: Floor,
  roomId: string,
  from: Point,
  to: Point,
): { floor: Floor; id: string } | null {
  const room = floor.rooms.find((r) => r.id === roomId);
  const cut = room && cutRoom(floor, room, from, to);
  if (!room || !cut) return null;
  const { line, parts } = cut;
  const { name_at, points } = room;
  const name = name_at && pointInPolygon(name_at, points) ? name_at : labelPoint(points);
  const [mine, other] = pointInPolygon(name, parts[0]) ? parts : [parts[1], parts[0]];
  const id = idMaker("r", floor.rooms)();
  return {
    id,
    floor: normalizeFloor({
      ...[line[0]!, line[line.length - 1]!].reduce(divideOpening, floor),
      rooms: [
        ...floor.rooms.map((r) => (r === room ? { ...room, points: mine } : r)),
        {
          ...newRoom(id, other),
          floor_material: room.floor_material,
          // Half of a private room is not for everybody.
          seen_by: room.seen_by,
        },
      ],
    }),
  };
}

/** The same outline with one more corner on its edge. */
function withCorner(points: readonly Point[], corner: Point): readonly Point[] {
  if (points.some((p) => samePoint(p, corner))) return points;
  const result: Point[] = [];
  let found = false;
  for (const [a, b] of edges(points)) {
    result.push(a);
    if (!found && distanceToSegment(corner, a, b) <= ON) {
      result.push(corner);
      found = true;
    }
  }
  return result;
}
