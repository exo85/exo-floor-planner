/** Which sensors notice people in which room, and which people there are. */
import { EIGHT_COLORS } from "../core/colors.ts";
import { domainOf } from "../core/device-state.ts";
import { roomKey } from "../core/energy.ts";
import { entitiesInRoom } from "../core/part.ts";
import { isPresence } from "../core/people.ts";
import type { Person, Plan } from "../core/types.ts";
import { areaOf } from "./entities.ts";
import type { HomeAssistant } from "./hass.ts";

/** By `roomKey`: what somebody chose for a room, or what is on the plan and in its area. */
export function findPresence(
  hass: HomeAssistant,
  plan: Plan,
): ReadonlyMap<string, readonly string[]> {
  // The car in the garage is nobody, even when its sensor has the same kind.
  const things = new Set(
    plan.floors.flatMap((f) => f.furniture.flatMap(({ travel }) => travel?.place ?? [])),
  );
  const notices = (id: string): boolean => isPresence(hass.states[id]) && !things.has(id);
  const rooms = plan.floors.flatMap((floor) =>
    floor.rooms.map((room) => ({
      key: roomKey(floor.id, room.id),
      room,
      placed: entitiesInRoom(floor, room).filter(notices),
    })),
  );
  const onPlan = new Set(rooms.flatMap((r) => r.placed));
  const inAreas = new Map<string, string[]>();
  for (const state of Object.values(hass.states)) {
    const id = state.entity_id;
    const entry = hass.entities?.[id];
    if (!notices(id) || entry?.hidden || entry?.entity_category || onPlan.has(id)) continue;
    const area = areaOf(hass, id);
    if (area) inAreas.set(area, [...(inAreas.get(area) ?? []), id]);
  }
  return new Map(
    rooms.map(({ key, room, placed }) => {
      if (room.sensors.presence) return [key, room.sensors.presence];
      const area = room.area_id ? inAreas.get(room.area_id) : undefined;
      // An area belongs to one room, or everybody would be in several rooms at once.
      if (room.area_id) inAreas.delete(room.area_id);
      return [key, [...placed, ...(area ?? [])]];
    }),
  );
}

export type ShownPerson = Omit<Person, "hidden" | "color"> & { readonly color: string };

/** All people of Home Assistant, then the trackers that somebody added. Without hidden ones. */
export function peopleOf(hass: HomeAssistant, plan: Plan): ShownPerson[] {
  const ids = Object.keys(hass.states)
    .filter((id) => domainOf(id) === "person")
    .sort();
  const added = plan.people.map((p) => p.entity).filter((id) => !ids.includes(id));
  return [...ids, ...added].flatMap((entity, i) => {
    const own = plan.people.find((p) => p.entity === entity);
    if (own?.hidden) return [];
    return [
      {
        entity,
        room_entity: own?.room_entity ?? roomSensorOf(hass, entity),
        color: own?.color ?? EIGHT_COLORS[i % EIGHT_COLORS.length]!,
        icon: own?.icon ?? null,
      },
    ];
  });
}

/**
 * Integrations that find phones by their radio make a sensor with the area, next to the tracker
 * that the person uses: `sensor.phone_area`.
 */
export function roomSensorOf(hass: HomeAssistant, entity: string): string | null {
  const own = hass.states[entity]?.attributes["device_trackers"];
  const trackers = domainOf(entity) === "device_tracker" ? [entity] : Array.isArray(own) ? own : [];
  const devices = new Set(trackers.flatMap((id) => hass.entities?.[String(id)]?.device_id ?? []));
  if (devices.size === 0) return null;
  return (
    Object.values(hass.entities ?? {}).find(
      ({ entity_id: id, device_id }) =>
        device_id && devices.has(device_id) && /^sensor\..*_(area|room)$/.test(id),
    )?.entity_id ?? null
  );
}
