/** What each room of a plan has on a heat map. */
import { floorGeometry } from "../core/floor-geometry.ts";
import { roomKey } from "../core/energy.ts";
import {
  MEASURE_OF,
  heatMap,
  measured,
  roomReading,
  together,
  type HeatKind,
  type HeatMap,
  type Reading,
} from "../core/heat.ts";
import type { HeatScaleKind, Plan } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { partValues, type RoomSensors } from "../data/room-sensors.ts";

export interface PlanRoom {
  /** As from `roomKey`. */
  readonly key: string;
  readonly floorId: string;
  readonly roomId: string;
  readonly name: string;
  readonly floor: string;
  /** Square metres */
  readonly area: number;
}

export const planRooms = (plan: Plan): PlanRoom[] =>
  plan.floors.flatMap((floor) =>
    floorGeometry(floor).rooms.map(({ room, area }) => ({
      key: roomKey(floor.id, room.id),
      floorId: floor.id,
      roomId: room.id,
      name: room.name,
      floor: floor.name,
      area,
    })),
  );

export const degreesOf = (hass: HomeAssistant | undefined): string =>
  hass?.config?.unit_system?.temperature ?? "°C";

/** `counted` has the kilowatt hours of counters. Null while nobody knows them yet. */
export function readHeat(
  kind: HeatKind,
  plan: Plan,
  hass: HomeAssistant,
  { rooms, parts }: RoomSensors,
  counted: ReadonlyMap<string, number | null> | null,
): HeatMap {
  const measure = MEASURE_OF[kind];
  const chosen = new Set(
    plan.floors.flatMap((f) =>
      f.rooms.flatMap((r) => (r.sensors[measure] ? [roomKey(f.id, r.id)] : [])),
    ),
  );
  const readingOf = (key: string): Reading => {
    const ids = rooms.get(key)?.[measure] ?? [];
    if (measure !== "power" && measure !== "energy") {
      return roomReading(measure, ids, hass.states, degreesOf(hass));
    }
    const read = (id: string): number | null =>
      measure === "energy" ? (counted?.get(id) ?? null) : measured("power", hass.states[id]);
    // Somebody who chooses a whole circuit for a room means all of it.
    const values = partValues(ids, chosen.has(key) ? new Map() : parts, read);
    const reading = together(measure, values);
    return reading.problem && measure === "power"
      ? { ...reading, problem: roomReading("power", ids, hass.states).problem ?? "unknown" }
      : reading;
  };
  const inputs = planRooms(plan).map(({ key, area }) => ({ key, area, reading: readingOf(key) }));
  return heatMap(kind, inputs, plan.heat[kind as HeatScaleKind]);
}
