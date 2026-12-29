/** What the panel of a room shows. */
import { domainOf } from "../core/device-state.ts";
import { entitiesInRoom } from "../core/part.ts";
import type { Floor, Place } from "../core/types.ts";
import { PLACEABLE_DOMAINS, areaOf } from "./entities.ts";
import type { HomeAssistant } from "./hass.ts";
import { entityName } from "./names.ts";

/**
 * From the area of the room, only what one can control. An area can have a hundred sensors,
 * and the interesting ones are on the plan.
 */
const FROM_AREA = new Set([
  "light",
  "switch",
  "fan",
  "cover",
  "climate",
  "lock",
  "media_player",
  "camera",
  "vacuum",
  "humidifier",
  "valve",
  "lawn_mower",
  "scene",
]);

const order = new Map<string, number>(PLACEABLE_DOMAINS.map((d, i) => [d, i]));

interface Known {
  readonly floor: Floor;
  readonly entities: HomeAssistant["entities"];
  readonly devices: HomeAssistant["devices"];
  readonly ids: readonly string[];
}
const cache = new Map<string, Known>();

/** Entity ids, sorted: lights first, then by name. */
export function roomEntities(hass: HomeAssistant, floor: Floor, room: Place): readonly string[] {
  const key = `${floor.id}.${room.id}`;
  const known = cache.get(key);
  if (
    known?.floor === floor &&
    known.entities === hass.entities &&
    known.devices === hass.devices
  ) {
    return known.ids;
  }
  const area = room.area_id;
  const inArea = area
    ? Object.keys(hass.entities ?? {}).filter((id) => {
        const entry = hass.entities![id]!;
        return (
          FROM_AREA.has(domainOf(id)) &&
          !entry.hidden &&
          !entry.entity_category &&
          id in hass.states &&
          areaOf(hass, id) === area
        );
      })
    : [];
  const ids = [...new Set([...entitiesInRoom(floor, room), ...inArea])].sort(
    (a, b) =>
      (order.get(domainOf(a)) ?? 99) - (order.get(domainOf(b)) ?? 99) ||
      entityName(hass, a).localeCompare(entityName(hass, b)),
  );
  cache.set(key, { floor, entities: hass.entities, devices: hass.devices, ids });
  return ids;
}
