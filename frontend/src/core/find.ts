/** Where everything is, for "Where is…?". */
import { floorGeometry, placeAt } from "./floor-geometry.ts";
import { sensorDoors } from "./piece-doors.ts";
import { contactPlaces } from "./wings.ts";
import { plannedKind } from "./planned.ts";
import { shownDevices } from "./plates.ts";
import { travelEntities, type Floor, type Plan, type Point } from "./types.ts";

export interface PlaceInHome {
  /** An entity, or `room:` and the id of the room. Stays the same when the plan changes. */
  readonly key: string;
  readonly kind: "room" | "device";
  readonly entity: string | null;
  readonly floorId: string;
  /** The room that it is, or that it is in. */
  readonly roomId: string | null;
  readonly at: Point;
  /** Height above the floor. */
  readonly z: number;
  /** What one wants to see of it: a room, or only the place itself. */
  readonly area: readonly Point[];
}

const known = new WeakMap<Plan, readonly PlaceInHome[]>();

/** Rooms and devices of all floors. What is only planned is not there yet. */
export function placesIn(plan: Plan): readonly PlaceInHome[] {
  let all = known.get(plan);
  if (!all) known.set(plan, (all = collect(plan)));
  return all;
}

function collect(plan: Plan): PlaceInHome[] {
  const places = new Map<string, PlaceInHome>();
  for (const floor of plan.floors) {
    for (const place of onFloor(floor)) if (!places.has(place.key)) places.set(place.key, place);
  }
  return [...places.values()];
}

function* onFloor(floor: Floor): Generator<PlaceInHome> {
  const geometry = floorGeometry(floor);
  const floorId = floor.id;
  const rooms = [
    ...geometry.rooms.map(({ room, label }) => ({ room, label })),
    ...geometry.grounds.map(({ ground, label }) => ({ room: ground, label })),
  ];
  for (const { room, label } of rooms) {
    if (!room.name) continue;
    const at = room.name_at ?? label;
    const { id, points: area } = room;
    yield { key: `room:${id}`, kind: "room", entity: null, floorId, roomId: id, at, z: 0, area };
  }
  const device = (entity: string | null, at: Point, z: number): PlaceInHome[] => {
    if (!entity || plannedKind(entity)) return [];
    const roomId = placeAt(geometry, at)?.id ?? null;
    return [{ key: entity, kind: "device", entity, floorId, roomId, at, z, area: [at] }];
  };
  for (const d of shownDevices(floor)) yield* device(d.entity_id, [d.x, d.y], d.z);
  for (const f of floor.furniture) {
    for (const entity of [f.entity, ...f.chores.map((c) => c.entity), ...travelEntities(f)]) {
      yield* device(entity, [f.x, f.y], f.z + f.h);
    }
  }
  for (const g of geometry.openings) {
    const { opening, center } = g;
    const z = opening.sill + opening.height / 2;
    for (const entity of [opening.cover_entity, opening.lock_entity]) {
      yield* device(entity, center, z);
    }
    for (const { entity, at } of contactPlaces(g)) yield* device(entity, at, z);
  }
  for (const { sensor, center, z } of sensorDoors(floor)) yield* device(sensor, center, z);
}

/** Without accents: nobody types them on a phone. */
const plain = (text: string): string =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export interface Findable {
  readonly name: string;
  /** What one can also search for: the room, the floor, the entity. */
  readonly more: string;
}

/** Everything with all of these words, the best first. */
export function findInHome<T extends Findable>(all: readonly T[], words: string): T[] {
  const searched = plain(words).split(/\s+/).filter(Boolean);
  const [first] = searched;
  if (first === undefined) return [];
  const rank = (name: string): number => {
    if (name.startsWith(first)) return 0;
    if (name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(first))) return 1;
    return name.includes(first) ? 2 : 3;
  };
  return all
    .flatMap((item, index) => {
      const name = plain(item.name);
      const text = `${name} ${plain(item.more)}`;
      return searched.every((w) => text.includes(w)) ? [{ item, index, rank: rank(name) }] : [];
    })
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ item }) => item);
}
