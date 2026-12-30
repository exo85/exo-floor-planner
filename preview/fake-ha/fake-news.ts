/** Invented: who came and went today, the doors that they used, and two weak batteries. */
import type { EntityState } from "../../frontend/src/core/entity-state.ts";
import type { DeviceRegistryEntry, EntityRegistryEntry } from "../../frontend/src/data/hass.ts";
import type { PastRow } from "./fake-people.ts";

const START = Date.now();
/** Minutes ago. The user of the demo is Anna: away from 500 until 140 minutes ago. */
const PAST: Readonly<Record<string, readonly (readonly [minutes: number, state: string])[]>> = {
  "person.anna": [
    [4000, "home"],
    [500, "not_home"],
    [470, "Work"],
    [165, "not_home"],
    [140, "home"],
  ],
  "person.ben": [
    [4000, "home"],
    [700, "not_home"],
    [420, "home"],
  ],
  "person.mia": [
    [4000, "home"],
    [190, "School"],
  ],
  "lock.front_door_lock": [
    [4000, "locked"],
    [501, "unlocked"],
    [499, "locked"],
    [421, "unlocked"],
    [419, "locked"],
    [192, "unlocked"],
    [189, "locked"],
    [141, "unlocked"],
    [138, "locked"],
  ],
  "binary_sensor.front_door": [
    [500.5, "on"],
    [500, "off"],
    [420.5, "on"],
    [420, "off"],
    [191, "on"],
    [190, "off"],
    [140.5, "on"],
    [140, "off"],
  ],
  "binary_sensor.kitchen_window": [[300, "on"]],
};

export const pastNews = (id: string): PastRow[] =>
  (PAST[id] ?? []).map(([minutes, s]) => ({ s, a: {}, lu: (START - minutes * 60_000) / 1000 }));

export function installNews(
  states: Record<string, EntityState>,
  entities: Record<string, EntityRegistryEntry>,
  devices: Record<string, DeviceRegistryEntry>,
): void {
  const anna = states["person.anna"]!;
  states["person.anna"] = { ...anna, attributes: { ...anna.attributes, user_id: "demo" } };
  for (const [of, name, level] of [
    ["binary_sensor.front_door", "Front door", "8"],
    ["binary_sensor.hall_motion", "Hall motion", "17"],
    ["binary_sensor.terrace_door", "Terrace door", "74"],
  ] as const) {
    const device_id = `${of.split(".")[1]}_sensor`;
    const entity_id = `sensor.${of.split(".")[1]}_battery`;
    devices[device_id] = { id: device_id, name: `${name} sensor`, area_id: null };
    entities[of] = { ...entities[of]!, device_id };
    entities[entity_id] = { entity_id, device_id };
    states[entity_id] = {
      entity_id,
      state: level,
      attributes: {
        friendly_name: `${name} battery`,
        device_class: "battery",
        unit_of_measurement: "%",
      },
      last_changed: new Date(START).toISOString(),
    };
  }
}
