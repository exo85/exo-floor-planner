/**
 * Everything the renderers need to know about a floor, worked out once per floor version.
 * Plans are never changed in place, so the floor object itself is the cache key.
 */
import { plannedKind } from "./planned.ts";
import type { Device, Floor, Ground, Opening, Place, Point, Room } from "./types.ts";
import {
  area,
  boundsOf,
  edges,
  insetPolygon,
  labelPoint,
  pointInPolygon,
  rectangle,
  type Bounds,
} from "./geometry/polygon.ts";
import { endsOf, isRun } from "./fences.ts";
import { sharedArea } from "./geometry/cut.ts";
import type { Segment } from "./geometry/light.ts";
import {
  openingSpan,
  pointOnWall,
  wallGeometry,
  wallPieces,
  wallSlice,
  type WallGeometry,
  type WallPiece,
} from "./geometry/walls.ts";
import { add, along, distanceToSegment, scale, sub, unit } from "./geometry/vec.ts";
import { edgeKey } from "./topology.ts";

/** Whether there is nothing at all to see. */
export const isEmpty = (floor: Floor): boolean =>
  [floor.rooms, floor.walls, floor.grounds, floor.furniture, floor.devices].every(
    (list) => list.length === 0,
  );

export interface RoomGeometry {
  readonly room: Room;
  /** The visible floor, between the walls. */
  readonly inner: readonly Point[];
  /** Square metres of the visible floor. */
  readonly area: number;
  readonly label: Point;
  readonly bounds: Bounds;
}

export interface OpeningGeometry {
  readonly opening: Opening;
  readonly wall: WallGeometry;
  readonly from: number;
  readonly to: number;
  readonly center: Point;
  /** The hole in the wall, seen from above. */
  readonly outline: readonly Point[];
  /** Where a door turns, and where its other side is when it is closed. */
  readonly hinge: Point;
  readonly latch: Point;
  /** Direction in which a door opens. */
  readonly swing: Point;
  /** Has a room on both sides, so it does not lead outside. */
  readonly inside: boolean;
  /** Leads to a terrace, a lawn or something else that light can fall on. */
  readonly toGround: boolean;
}

export interface GroundGeometry {
  readonly ground: Ground;
  readonly area: number;
  readonly label: Point;
}

export interface FloorGeometry {
  readonly floor: Floor;
  readonly bounds: Bounds | null;
  /** Only the house with a little space around it. The same as `bounds` without a garden. */
  readonly house: Bounds | null;
  readonly rooms: readonly RoomGeometry[];
  readonly walls: readonly (WallGeometry & {
    readonly height: number;
    readonly pieces: readonly WallPiece[];
  })[];
  readonly joints: readonly (readonly Point[])[];
  readonly openings: readonly OpeningGeometry[];
  /** From the largest to the smallest: small ones lie on top of large ones. */
  readonly grounds: readonly GroundGeometry[];
}

/** How much of the garden one sees at first, in metres. */
const AROUND = 0.8;

const cache = new WeakMap<Floor, FloorGeometry>();

export function floorGeometry(floor: Floor): FloorGeometry {
  let geometry = cache.get(floor);
  if (!geometry) {
    geometry = calculate(floor);
    cache.set(floor, geometry);
  }
  return geometry;
}

function calculate(floor: Floor): FloorGeometry {
  const { walls, joints } = wallGeometry(floor.walls);
  const byId = new Map(walls.map((w) => [w.wall.id, w]));
  const byEdge = new Map(walls.map((w) => [edgeKey(w.wall.a, w.wall.b), w]));

  const openingsOf = new Map<string, Opening[]>();
  for (const opening of floor.openings) {
    const list = openingsOf.get(opening.wall_id);
    if (list) list.push(opening);
    else openingsOf.set(opening.wall_id, [opening]);
  }

  const rooms = floor.rooms.map((room): RoomGeometry => {
    const insets = [...edges(room.points)].map(
      ([a, b]) => (byEdge.get(edgeKey(a, b))?.wall.thickness ?? 0) / 2,
    );
    const inner = insetPolygon(room.points, insets);
    return {
      room,
      inner,
      area: area(inner) - floor.holes.reduce((sum, h) => sum + sharedArea(inner, h.points), 0),
      label: labelPoint(inner),
      bounds: boundsOf(room.points)!,
    };
  });

  const openings: OpeningGeometry[] = [];
  for (const opening of floor.openings) {
    const wall = byId.get(opening.wall_id);
    if (wall) openings.push(openingGeometry(opening, wall, floor.rooms, floor.grounds));
  }

  const grounds = floor.grounds
    .map((ground): GroundGeometry => ({
      ground,
      area: area(ground.points),
      label: labelPoint(ground.points),
    }))
    .sort((a, b) => b.area - a.area);

  const house = [...walls.flatMap((w) => w.outline), ...floor.rooms.flatMap((room) => room.points)];
  const things = [
    ...floor.furniture.flatMap((f): Point[] => (isRun(f) ? endsOf(f) : [[f.x, f.y]])),
    ...floor.devices.map((d): Point => [d.x, d.y]),
    // A small room can have its name next to the house.
    ...[...floor.rooms, ...floor.grounds].flatMap((r) => (r.name && r.name_at ? [r.name_at] : [])),
  ];
  const bounds = boundsOf([...house, ...floor.grounds.flatMap((g) => g.points), ...things]);
  const total = (shapes: readonly { readonly points: readonly Point[] }[]): number =>
    shapes.reduce((sum, { points }) => sum + area(points), 0);
  // A balcony belongs to the house. A garden would make it small.
  const hasGarden = total(floor.grounds) > total(floor.rooms) / 2;
  const inner = hasGarden ? boundsOf(house) : null;

  return {
    floor,
    rooms,
    joints,
    openings,
    grounds,
    bounds,
    house: inner
      ? {
          minX: inner.minX - AROUND,
          minY: inner.minY - AROUND,
          maxX: inner.maxX + AROUND,
          maxY: inner.maxY + AROUND,
        }
      : bounds,
    walls: walls.map((w) => {
      const height = w.wall.height ?? floor.height;
      return { ...w, height, pieces: wallPieces(w, openingsOf.get(w.wall.id) ?? [], height) };
    }),
  };
}

export function openingGeometry(
  opening: Opening,
  wall: WallGeometry,
  rooms: readonly Room[] = [],
  grounds: readonly Ground[] = [],
): OpeningGeometry {
  const { from, to } = openingSpan(wall, opening);
  const atA = opening.hinge === "left";
  const center = pointOnWall(wall, (from + to) / 2);
  const beside = wall.wall.thickness / 2 + 0.05;
  const isIn = (
    places: readonly { readonly points: readonly Point[] }[],
    side: number,
  ): boolean => {
    const p = add(center, scale(wall.normal, side * beside));
    return places.some(({ points }) => pointInPolygon(p, points));
  };
  const [right, left] = [isIn(rooms, 1), isIn(rooms, -1)];
  return {
    inside: right && left,
    toGround: (right || isIn(grounds, 1)) && (left || isIn(grounds, -1)),
    opening,
    wall,
    from,
    to,
    center,
    outline: wallSlice(wall, from, to),
    hinge: pointOnWall(wall, atA ? from : to),
    latch: pointOnWall(wall, atA ? to : from),
    swing: opening.swing === "in" ? wall.normal : scale(wall.normal, -1),
  };
}

/** The room at a point, or null. The smallest one wins when rooms overlap. */
export function roomAt(geometry: FloorGeometry, point: Point): RoomGeometry | null {
  let best: RoomGeometry | null = null;
  for (const room of geometry.rooms) {
    if (pointInPolygon(point, room.room.points) && (!best || room.area < best.area)) best = room;
  }
  return best;
}

/** The area outside at a point. The smallest one is on top. */
export function groundAt(geometry: FloorGeometry, point: Point): GroundGeometry | null {
  const found = geometry.grounds.filter((g) => pointInPolygon(point, g.ground.points));
  return found[found.length - 1] ?? null;
}

/** The room at a point, or else the area outside. A lawn without a name is only a lawn. */
export function placeAt(geometry: FloorGeometry, point: Point): Place | null {
  const room = roomAt(geometry, point)?.room;
  if (room) return room;
  const ground = groundAt(geometry, point)?.ground;
  return ground && (ground.name || ground.area_id) ? ground : null;
}

/** A room or an area outside by its id. */
export const findPlace = (floor: Floor, id: string | null): Place | undefined =>
  floor.rooms.find((r) => r.id === id) ?? floor.grounds.find((g) => g.id === id);

/**
 * The parts of the walls that stop light, seen from above.
 * `isOpen` tells whether light passes through an opening right now.
 */
export function lightBlockers(
  geometry: FloorGeometry,
  isOpen: (opening: Opening) => boolean,
): Segment[] {
  const gaps = new Map<string, { from: number; to: number }[]>();
  for (const { opening, from, to } of geometry.openings) {
    if (!isOpen(opening)) continue;
    const list = gaps.get(opening.wall_id);
    if (list) list.push({ from, to });
    else gaps.set(opening.wall_id, [{ from, to }]);
  }
  const segments: Segment[] = [];
  for (const wall of geometry.walls) {
    let done = 0;
    for (const { from, to } of (gaps.get(wall.wall.id) ?? []).sort((p, q) => p.from - q.from)) {
      if (from > done) segments.push([pointOnWall(wall, done), pointOnWall(wall, from)]);
      done = Math.max(done, to);
    }
    if (done < wall.length) segments.push([pointOnWall(wall, done), wall.wall.b]);
  }
  return segments;
}

/** The end of a door leaf that is open by `fraction` (0 closed, 1 fully open). */
export function doorLeafEnd(
  { hinge, latch, swing }: Pick<OpeningGeometry, "hinge" | "latch" | "swing">,
  fraction: number,
): Point {
  const closed = sub(latch, hinge);
  const angle = (fraction * Math.PI) / 2;
  return add(
    hinge,
    add(scale(closed, Math.cos(angle)), scale(swing, Math.sin(angle) * Math.hypot(...closed))),
  );
}

/** Radius of the sign for a lock, in metres. */
export const LOCK_SIZE = 0.17;

/**
 * Where the sign for the lock of a door is: on the wall next to the handle. When a window or
 * another door is there, it is beside the wall, on the side to which the door does not open.
 */
export function lockPlace(g: OpeningGeometry, all: readonly OpeningGeometry[]): Point {
  const away = unit(sub(g.latch, g.hinge));
  const onWall = add(g.latch, scale(away, LOCK_SIZE + 0.05));
  const ends = ({ wall, from, to }: OpeningGeometry): [Point, Point] => [
    along(wall.wall.a, wall.direction, from),
    along(wall.wall.a, wall.direction, to),
  ];
  const taken = all.some((o) => o !== g && distanceToSegment(onWall, ...ends(o)) < LOCK_SIZE);
  if (!taken) return onWall;
  const beside = g.wall.wall.thickness / 2 + LOCK_SIZE + 0.04;
  return add(g.latch, add(scale(away, -LOCK_SIZE), scale(g.swing, -beside)));
}

/** Closer than this, a device outside hangs on the wall. */
const ON_WALL = 0.5;
/** Lower than this, it lies on the ground. */
const ON_GROUND = 0.4;

/** Devices outside that do not hang on the house. */
export function devicesOutside(geometry: FloorGeometry): Device[] {
  const { walls, floor } = geometry;
  // Only walls so far: nobody knows what is outside.
  if (floor.rooms.length === 0) return [];
  return floor.devices.filter((d) => {
    const at: Point = [d.x, d.y];
    return (
      roomAt(geometry, at) === null &&
      walls.every(({ wall: w }) => distanceToSegment(at, w.a, w.b) > w.thickness / 2 + ON_WALL)
    );
  });
}

/** Those of them that need a post: no piece of furniture holds them, and they do not lie. */
export const standingOutside = (geometry: FloorGeometry): Device[] =>
  devicesOutside(geometry).filter(
    ({ entity_id: id, x, y, z }) =>
      z > ON_GROUND &&
      plannedKind(id) === null &&
      !geometry.floor.furniture.some((f) =>
        pointInPolygon([x, y], rectangle([f.x, f.y], f.w, f.d, f.rotation)),
      ),
  );
