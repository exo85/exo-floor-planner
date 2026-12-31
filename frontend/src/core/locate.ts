/** Where an entity is on the plan. */
import { floorGeometry } from "./floor-geometry.ts";
import { labelPoint } from "./geometry/polygon.ts";
import { sensorDoors } from "./piece-doors.ts";
import { contactPlaces, contactsOf } from "./wings.ts";
import type { Floor, Plan, Point } from "./types.ts";

export interface Spot {
  readonly floorId: string;
  readonly at: Point;
  /** Height above the floor. */
  readonly z: number;
}

function onFloor(floor: Floor, entityId: string): Spot | null {
  const spot = (at: Point, z: number): Spot => ({ floorId: floor.id, at, z });
  const device = floor.devices.find((d) => d.entity_id === entityId);
  if (device) return spot([device.x, device.y], device.z);
  const { openings } = floorGeometry(floor);
  for (const g of openings) {
    const z = g.opening.sill + g.opening.height / 2;
    const contact = contactPlaces(g).find((c) => c.entity === entityId);
    if (contact) return spot(contact.at, z);
    if ([g.opening.cover_entity, g.opening.lock_entity].includes(entityId))
      return spot(g.center, z);
  }
  const door = sensorDoors(floor).find((d) => d.sensor === entityId);
  if (door) return spot(door.center, door.z);
  const camera = floor.devices.find((d) => d.camera?.motion_entity === entityId);
  if (camera) return spot([camera.x, camera.y], camera.z);
  const piece = floor.furniture.find((f) => f.entity === entityId);
  return piece ? spot([piece.x, piece.y], piece.z + piece.h) : null;
}

/** The middle of the room or the ground that is this area. */
export function locateArea(
  plan: Plan,
  areaId: string,
): (Spot & { readonly placeId: string }) | null {
  for (const floor of plan.floors) {
    const place =
      floor.rooms.find((r) => r.area_id === areaId) ??
      floor.grounds.find((g) => g.area_id === areaId);
    if (place) {
      return { floorId: floor.id, at: labelPoint(place.points), z: 1, placeId: place.id };
    }
  }
  return null;
}

/** Everything on the plan that can notice something: devices, doors, furniture, cameras. */
export const placedEntities = (plan: Plan): string[] => [
  ...new Set(
    plan.floors.flatMap((floor) => [
      ...floor.devices.flatMap((d) => [d.entity_id, d.camera?.motion_entity ?? []].flat()),
      ...floor.openings.flatMap(contactsOf),
      ...sensorDoors(floor).map((d) => d.sensor),
    ]),
  ),
];

/** Everything the plan shows in some way: also blinds, locks, and what furniture is linked to. */
export const entitiesOnPlan = (plan: Plan): ReadonlySet<string> =>
  new Set(
    [
      ...placedEntities(plan),
      ...plan.floors.flatMap((floor) => [
        ...floor.openings.flatMap((o) => [o.cover_entity, o.lock_entity]),
        ...floor.furniture.flatMap((f) => [f.entity, ...f.door_entities]),
      ]),
      plan.alarm_entity,
    ].filter((id) => id !== null),
  );

/**
 * The device, door, window or piece of furniture with this entity. A sensor that is not on
 * the plan is at least somewhere in its area. Null when nobody knows.
 */
export function locate(plan: Plan, entityId: string, areaId: string | null = null): Spot | null {
  for (const floor of plan.floors) {
    const spot = onFloor(floor, entityId);
    if (spot) return spot;
  }
  const place = areaId ? locateArea(plan, areaId) : null;
  return place && { floorId: place.floorId, at: place.at, z: place.z };
}
