/**
 * Which sensors tell something about a room. Most people have never set this up, so it is
 * found by itself. What somebody chose for a room always wins.
 */
import { domainOf } from "../core/device-state.ts";
import { roomKey, type EnergySetup } from "../core/energy.ts";
import { measureOf } from "../core/heat.ts";
import { entitiesInRoom } from "../core/part.ts";
import { MEASURES, type Measure, type Plan } from "../core/types.ts";
import { areaOf } from "./entities.ts";
import type { HomeAssistant } from "./hass.ts";

export type SensorsOfRoom = Readonly<Record<Measure, readonly string[]>>;
/** Sensors, and what is inside of their numbers and belongs to another sensor. */
export type Parts = ReadonlyMap<string, readonly string[]>;

export interface RoomSensors {
  /** By `roomKey`. */
  readonly rooms: ReadonlyMap<string, SensorsOfRoom>;
  readonly parts: Parts;
}

type Climate = Exclude<Measure, "power" | "energy">;
const CLIMATE = MEASURES.filter((m): m is Climate => m !== "power" && m !== "energy");

/** They get warm themselves, so their own temperature says nothing about the room. */
const WARM_DOMAINS = new Set(["switch", "light", "media_player", "vacuum", "camera", "lock"]);

interface Candidate {
  readonly id: string;
  readonly measure: Measure;
  readonly area: string | null;
  readonly device: string | null;
}

export function findRoomSensors(hass: HomeAssistant, plan: Plan, setup: EnergySetup): RoomSensors {
  const deviceOf = (id: string): string | null => hass.entities?.[id]?.device_id ?? null;
  const all = Object.values(hass.states).flatMap((state): Candidate[] => {
    const measure = measureOf(state);
    const entry = hass.entities?.[state.entity_id];
    if (!measure || entry?.hidden || entry?.entity_category) return [];
    const id = state.entity_id;
    return [{ id, measure, area: areaOf(hass, id), device: deviceOf(id) }];
  });

  const rooms = plan.floors.flatMap((floor) =>
    floor.rooms.map((room) => ({
      key: roomKey(floor.id, room.id),
      room,
      placed: entitiesInRoom(floor, room),
    })),
  );
  /** The room where something stands on the plan. */
  const placedIn = new Map<string, string>();
  for (const { key, placed } of rooms) {
    for (const id of placed) if (!placedIn.has(id)) placedIn.set(id, key);
  }

  const warm = new Set(
    Object.values(hass.entities ?? {}).flatMap((e) =>
      e.device_id && !e.entity_category && WARM_DOMAINS.has(domainOf(e.entity_id))
        ? [e.device_id]
        : [],
    ),
  );
  for (const { measure, device } of all) if (measure === "power" && device) warm.add(device);

  const inArea = (key: string, area: string | null, measure: Climate): string[] => {
    if (!area) return [];
    const found = all.filter(
      (c) =>
        c.measure === measure &&
        c.area === area &&
        (placedIn.get(c.id) ?? key) === key &&
        !(measure === "temperature" && c.device !== null && warm.has(c.device)),
    );
    if (measure !== "temperature") return found.map((c) => c.id);
    const sensors = found.filter((c) => domainOf(c.id) === "sensor");
    // What also knows the humidity hangs in the room, and not in a fridge.
    const climate = sensors.filter(
      (c) => c.device && all.some((o) => o.device === c.device && o.measure === "humidity"),
    );
    const best = [climate, sensors, found].find((list) => list.length > 0) ?? [];
    return best.map((c) => c.id);
  };

  const { used, parts } = consumers(all, setup, deviceOf);
  const chosen = new Set(rooms.flatMap(({ room }) => Object.values(room.sensors).flat()));
  const byArea = new Map<string, string>();
  for (const { key, room } of rooms) {
    if (room.area_id && !byArea.has(room.area_id)) byArea.set(room.area_id, key);
  }
  /** A device stands in one room only, or it would be counted twice. */
  const roomOf = (id: string): string | null => {
    const own = placedIn.get(id);
    if (own) return own;
    const device = deviceOf(id);
    if (device) {
      for (const [other, key] of placedIn) if (deviceOf(other) === device) return key;
    }
    return byArea.get(areaOf(hass, id) ?? "") ?? null;
  };
  const usedIn = used
    .filter(({ id }) => !chosen.has(id))
    .map(({ id, measure }) => ({ id, measure, key: roomOf(id) }));

  return {
    parts,
    rooms: new Map(
      rooms.map(({ key, room, placed }) => {
        const climate = (measure: Climate): readonly string[] => {
          const area = room.area_id ? hass.areas?.[room.area_id] : undefined;
          const preferred =
            measure === "temperature" || measure === "humidity"
              ? area?.[`${measure}_entity_id`]
              : null;
          if (preferred && hass.states[preferred]) return [preferred];
          const here = placed.filter((id) => measureOf(hass.states[id]) === measure);
          // A thermostat often hangs on the radiator, where it is warmer than in the room.
          const sensors = here.filter((id) => domainOf(id) === "sensor");
          if (sensors.length > 0) return sensors;
          return here.length > 0 ? here : inArea(key, room.area_id, measure);
        };
        const using = (measure: "power" | "energy"): readonly string[] =>
          usedIn.filter((u) => u.key === key && u.measure === measure).map((u) => u.id);
        const found: SensorsOfRoom = {
          ...(Object.fromEntries(
            CLIMATE.map((m) => [m, room.sensors[m] ?? climate(m)] as const),
          ) as Record<Climate, readonly string[]>),
          power: room.sensors.power ?? using("power"),
          energy: room.sensors.energy ?? using("energy"),
        };
        return [key, found];
      }),
    ),
  };
}

/**
 * Everything that uses energy: first the devices from the energy settings of Home Assistant,
 * then other devices that measure what they use.
 */
function consumers(
  all: readonly Candidate[],
  setup: EnergySetup,
  deviceOf: (id: string) => string | null,
): { used: { id: string; measure: "power" | "energy" }[]; parts: Parts } {
  const { sources, devices, meter } = setup;
  const parts = new Map<string, string[]>();
  for (const { id, power, partOf } of devices) {
    const whole = devices.find((d) => d.id === partOf);
    if (!whole) continue;
    parts.set(whole.id, [...(parts.get(whole.id) ?? []), id]);
    if (whole.power && power) {
      parts.set(whole.power, [...(parts.get(whole.power) ?? []), power]);
    }
  }
  const known = new Set(
    [
      ...sources.flatMap((s) => [s.power, s.level, ...s.from, ...s.to]),
      ...devices.flatMap((d) => [d.id, d.power]),
      ...(meter ? [meter.id, meter.power] : []),
    ].filter((id): id is string => id !== null),
  );
  const knownDevices = new Set([...known].flatMap((id) => deviceOf(id) ?? []));

  const others = new Map<string, Candidate[]>();
  for (const c of all) {
    if (c.measure !== "power" && c.measure !== "energy") continue;
    if (known.has(c.id) || (c.device && knownDevices.has(c.device))) continue;
    const key = c.device ?? c.id;
    others.set(key, [...(others.get(key) ?? []), c]);
  }
  return {
    parts,
    used: [
      ...devices.flatMap(({ id, power }) => [
        { id, measure: "energy" as const },
        ...(power ? [{ id: power, measure: "power" as const }] : []),
      ]),
      ...[...others.values()].flatMap((list) => {
        const power = shortest(list, "power");
        const energy = shortest(list, "energy");
        // One counter for each channel. More of them count the same again: today, this month.
        const channels = Math.max(1, power.length);
        return [
          ...power.map((id) => ({ id, measure: "power" as const })),
          ...energy.slice(0, channels).map((id) => ({ id, measure: "energy" as const })),
        ];
      }),
    ],
  };
}

/**
 * Many devices tell the same in several ways: `plug_power`, `plug_power_phase_a`. The short
 * name is the whole device. Several short names are the channels of a power strip.
 */
function shortest(list: readonly Candidate[], measure: Measure): string[] {
  const ids = list.filter((c) => c.measure === measure).map((c) => c.id);
  const least = Math.min(...ids.map((id) => id.length));
  return ids.filter((id) => id.length === least).sort();
}

/** The values of sensors, without what other sensors tell about parts of them. */
export const partValues = (
  ids: readonly string[],
  parts: Parts,
  read: (id: string) => number | null,
): (number | null)[] =>
  [...new Set(ids)].map((id) => {
    const value = read(id);
    if (value === null) return null;
    const inside = (parts.get(id) ?? []).reduce((sum, part) => sum + (read(part) ?? 0), 0);
    return Math.max(0, value - inside);
  });
