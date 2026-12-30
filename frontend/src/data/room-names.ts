import type { NamedRoom } from "../core/people.ts";
import type { Floor } from "../core/types.ts";
import type { HomeAssistant } from "./hass.ts";

/** How a sensor can call the rooms and the areas outside of a floor. */
export const roomNames = (hass: HomeAssistant, floor: Floor): NamedRoom[] =>
  [...floor.rooms, ...floor.grounds].map(({ id, name, area_id }) => ({
    key: id,
    name,
    areaId: area_id,
    areaName: (area_id && hass.areas?.[area_id]?.name) || null,
  }));
