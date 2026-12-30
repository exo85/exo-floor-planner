/** Invented people, the rooms where they are, and where somebody was in the last 24 hours. */
import type { EntityState } from "../../frontend/src/core/entity-state.ts";
import type { DeviceRegistryEntry, EntityRegistryEntry } from "../../frontend/src/data/hass.ts";

const START = Date.now();
const before = (minutes: number): string => new Date(START - minutes * 60_000).toISOString();

const PEOPLE = [
  { id: "anna", name: "Anna", state: "home", room: "Living room", home: 140, moved: 25 },
  { id: "ben", name: "Ben", state: "home", room: "Study", home: 420, moved: 52 },
  { id: "mia", name: "Mia", state: "School", room: "unknown", home: 190, moved: 190 },
] as const;

/** Minutes ago: from and to. Without an end, somebody is there now. */
type Visit = readonly [from: number, to?: number];

const SENSORS: Readonly<Record<string, { name: string; area: string; visits: readonly Visit[] }>> =
  {
    living_room_presence: {
      name: "Living room presence",
      area: "living_room",
      visits: [[1310, 1150], [1080, 1050], [300, 215], [140, 96], [92]],
    },
    kitchen_motion: {
      name: "Kitchen motion",
      area: "kitchen",
      visits: [
        [1400, 1360],
        [1180, 1174],
        [760, 712],
        [450, 440],
        [310, 262],
        [131, 118],
        [31, 26],
      ],
    },
    study_presence: {
      name: "Study presence",
      area: "study",
      visits: [[640, 530], [505, 320], [205, 110], [52]],
    },
    bedroom_motion: {
      name: "Bedroom motion",
      area: "bedroom",
      visits: [
        [1130, 1105],
        [770, 742],
        [214, 208],
      ],
    },
    bathroom_presence: {
      name: "Bathroom presence",
      area: "bathroom",
      visits: [
        [1148, 1131],
        [742, 700],
        [208, 196],
      ],
    },
  };

export interface PastRow {
  readonly s: string;
  readonly a: Record<string, unknown>;
  readonly lu: number;
}

export function pastPresence(id: string): PastRow[] | null {
  const sensor = SENSORS[id.replace("binary_sensor.", "")];
  if (!sensor) return null;
  const row = (s: string, minutes: number): PastRow => ({
    s,
    a: {},
    lu: (START - minutes * 60_000) / 1000,
  });
  return [
    row("off", 3000),
    ...sensor.visits.flatMap(([from, to]) => [
      row("on", from),
      ...(to === undefined ? [] : [row("off", to)]),
    ]),
  ];
}

export function installPeople(
  states: Record<string, EntityState>,
  entities: Record<string, EntityRegistryEntry>,
  devices: Record<string, DeviceRegistryEntry>,
): void {
  const add = (
    entity_id: string,
    state: string,
    minutes: number,
    attributes: Record<string, unknown>,
    entry: Partial<EntityRegistryEntry> = {},
  ): void => {
    const time = before(minutes);
    states[entity_id] = { entity_id, state, attributes, last_changed: time, last_updated: time };
    entities[entity_id] = { entity_id, ...entry };
  };
  for (const { id, name, state, room, home, moved } of PEOPLE) {
    const device_id = `${id}_phone`;
    const tracker = `device_tracker.${id}_phone`;
    devices[device_id] = { id: device_id, name: `${name} phone`, area_id: null };
    add(
      tracker,
      state === "home" ? "home" : "not_home",
      home,
      { friendly_name: `${name} phone` },
      { device_id },
    );
    add(
      `sensor.${id}_phone_area`,
      room,
      moved,
      { friendly_name: `${name} phone area` },
      { device_id },
    );
    add(`person.${id}`, state, home, { friendly_name: name, device_trackers: [tracker] });
  }
  // For presets: what somebody starts by hand, and what Home Assistant knows about the day.
  add("scene.good_night", "unknown", 900, {
    friendly_name: "Good night",
    entity_id: ["light.living_room_ceiling", "light.kitchen_ceiling", "lock.front_door_lock"],
  });
  add("script.leave_home", "off", 900, { friendly_name: "Leave home" });
  add("input_select.house_mode", "Normal", 900, {
    friendly_name: "House mode",
    options: ["Normal", "Guests", "Holiday"],
  });
  add("device_tracker.rocky", "home", 900, { friendly_name: "Rocky" });
  for (const [id, { name, area, visits }] of Object.entries(SENSORS)) {
    const [from, to] = visits[visits.length - 1]!;
    add(
      `binary_sensor.${id}`,
      to === undefined ? "on" : "off",
      to ?? from,
      { friendly_name: name, device_class: id.endsWith("motion") ? "motion" : "occupancy" },
      { area_id: area },
    );
  }
}
