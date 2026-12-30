/** Parts of a plan: the devices of a room, and a floor with only some of its rooms. */
import type { Floor, Place, Room } from "./types.ts";
import { edges, labelPoint, pointInPolygon } from "./geometry/polygon.ts";
import { isRun } from "./fences.ts";
import { floorGeometry, devicesOutside } from "./floor-geometry.ts";
import { plannedKind } from "./planned.ts";
import { sensorDoors } from "./piece-doors.ts";
import { edgeKey } from "./topology.ts";

const edgesOf = (room: Pick<Room, "points">): string[] =>
  [...edges(room.points)].map(([a, b]) => edgeKey(a, b));

/**
 * Entities that somebody placed in a room: devices, the blinds and locks of its doors and
 * windows, and what belongs to its furniture.
 */
export function entitiesInRoom(floor: Floor, room: Place): string[] {
  // Under the house is the lawn as well, but what stands in a room belongs to that room.
  const outside = floor.grounds.some((g) => g.id === room.id);
  const inRoom = (x: number, y: number): boolean =>
    floor.rooms.some((r) => pointInPolygon([x, y], r.points));
  const walls = new Set(outside ? [] : edgesOf(room));
  const own = new Set(floor.walls.filter((w) => walls.has(edgeKey(w.a, w.b))).map((w) => w.id));
  return [
    ...new Set([
      ...floor.devices
        .filter((d) => pointInPolygon([d.x, d.y], room.points) && !(outside && inRoom(d.x, d.y)))
        .map((d) => d.entity_id)
        .filter((id) => plannedKind(id) === null),
      ...floor.openings
        .flatMap((o) => (own.has(o.wall_id) ? [o.cover_entity, o.lock_entity] : []))
        .filter((id): id is string => id !== null),
      ...floor.furniture
        .filter(({ x, y }) => pointInPolygon([x, y], room.points) && !(outside && inRoom(x, y)))
        .flatMap((f) => [
          f.entity,
          ...sensorDoors(floor).flatMap((d) => (d.piece === f ? [d.sensor] : [])),
        ])
        .filter((id): id is string => id !== null),
    ]),
  ];
}

const cache = new WeakMap<Floor, Map<string, Floor>>();

/** A floor with only these rooms and what is in them. Without any of them, the whole floor. */
export function onlyRooms(floor: Floor, ids: readonly string[]): Floor {
  const rooms = floor.rooms.filter((r) => ids.includes(r.id));
  if (rooms.length === 0) return floor;
  const key = rooms.map((r) => r.id).join();
  let known = cache.get(floor);
  if (!known) {
    known = new Map();
    cache.set(floor, known);
  }
  let part = known.get(key);
  if (!part) {
    const inside = ({ x, y }: { readonly x: number; readonly y: number }): boolean =>
      rooms.some((r) => pointInPolygon([x, y], r.points));
    const sides = new Set(rooms.flatMap(edgesOf));
    const walls = floor.walls.filter((w) => {
      if (sides.has(edgeKey(w.a, w.b))) return true;
      // A wall that stands free in one of the rooms.
      const [x, y] = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
      return inside({ x, y });
    });
    const wallIds = new Set(walls.map((w) => w.id));
    part = {
      ...floor,
      rooms,
      walls,
      openings: floor.openings.filter((o) => wallIds.has(o.wall_id)),
      grounds: [],
      holes: floor.holes.filter(({ points }) => {
        const [x, y] = labelPoint(points);
        return inside({ x, y });
      }),
      furniture: floor.furniture.filter(inside),
      devices: floor.devices.filter(inside),
      wiring: floor.wiring.filter(inside),
    };
    known.set(key, part);
  }
  return part;
}

const inner = new WeakMap<Floor, Floor>();

/** A floor without the garden and what stands outside. */
export function withoutSurroundings(floor: Floor): Floor {
  const free = new Set(devicesOutside(floorGeometry(floor)));
  if (floor.grounds.length === 0 && free.size === 0) return floor;
  const indoors = ({ x, y }: { readonly x: number; readonly y: number }): boolean =>
    floor.rooms.some((r) => pointInPolygon([x, y], r.points));
  let house = inner.get(floor);
  if (!house) {
    const outside = ({ x, y }: { readonly x: number; readonly y: number }): boolean =>
      !indoors({ x, y }) && floor.grounds.some((g) => pointInPolygon([x, y], g.points));
    house = {
      ...floor,
      grounds: [],
      // A fence stands on the edge of the garden.
      furniture: floor.furniture.filter((f) => !outside(f) && !(isRun(f) && !indoors(f))),
      devices: floor.devices.filter((d) => !outside(d) && !free.has(d)),
      wiring: floor.wiring.filter((w) => !outside(w)),
    };
    inner.set(floor, house);
  }
  return house;
}
