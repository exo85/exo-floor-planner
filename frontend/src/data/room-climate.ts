/** How warm and how humid it is in a room, for the head of its window. */
import { domainOf, problemOf } from "../core/device-state.ts";
import { measureOf } from "../core/heat.ts";
import type { Place, Room } from "../core/types.ts";
import { areaOf } from "./entities.ts";
import type { HomeAssistant } from "./hass.ts";

/** Sensors of the area that hang in the room: what knows the humidity, and its temperature. */
function hanging(hass: HomeAssistant, area: string): string[] {
  const sensors = Object.keys(hass.entities ?? {}).filter((id) => {
    const entry = hass.entities![id]!;
    return domainOf(id) === "sensor" && !entry.hidden && areaOf(hass, id) === area;
  });
  const humid = sensors.filter((id) => measureOf(hass.states[id]) === "humidity");
  const devices = new Set(humid.map((id) => hass.entities![id]!.device_id).filter(Boolean));
  // A temperature alone can also be the one of a fridge.
  const warm = sensors.filter((id) => devices.has(hass.entities![id]!.device_id));
  return [...humid, ...warm];
}

/** What somebody chose for the room, then for its area, and then what is found in the room. */
export function climateEntities(
  hass: HomeAssistant,
  room: Place,
  ids: readonly string[],
): readonly string[] {
  const { area_id } = room;
  const area = area_id ? hass.areas?.[area_id] : undefined;
  const { sensors } = room as Partial<Room>;
  return (["temperature", "humidity"] as const).flatMap((measure) => {
    const works = (id: string | null | undefined): boolean =>
      Boolean(id && hass.states[id] && !problemOf(hass.states[id]));
    const fits = (id: string): boolean => works(id) && measureOf(hass.states[id]) === measure;
    const chosen = sensors?.[measure];
    if (chosen) return chosen.find(works) ?? [];
    const ofArea = area?.[`${measure}_entity_id`];
    if (ofArea && works(ofArea)) return ofArea;
    return (
      ids.find((id) => domainOf(id) === "sensor" && fits(id)) ??
      (area_id ? hanging(hass, area_id).find(fits) : undefined) ??
      // A thermostat is often on the radiator, so it comes last.
      ids.find(fits) ??
      []
    );
  });
}
