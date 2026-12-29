/** What is only asked while somebody looks at the energy of the home. */
import {
  countersOf,
  type EnergyDevice,
  type EnergySetup,
  type EnergySource,
} from "../core/energy.ts";
import type { EnergySpot } from "../core/energy-map.ts";
import { locate, locateArea } from "../core/locate.ts";
import type { Plan } from "../core/types.ts";
import { isEntity, siblingsOf } from "../data/energy.ts";
import { areaOf } from "../data/entities.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName } from "../data/names.ts";

const MINUTE = 60_000;
/** Home Assistant counts together every five minutes. */
const STEP = 5 * MINUTE;

/**
 * Watts for everything that has a counter, but no sensor for right now: the average of the
 * newest five minutes that Home Assistant has counted.
 */
export async function loadAverages(
  hass: HomeAssistant,
  { sources, devices, meter }: EnergySetup,
): Promise<Map<string, number>> {
  const wanted = [
    ...sources.filter((s) => !s.power),
    ...[...devices, ...(meter ? [meter] : [])]
      .filter((d) => !d.power)
      .map((d) => ({ id: d.id, from: [d.id], to: [] as string[] })),
  ];
  const ids = [...new Set(wanted.flatMap((w) => [...w.from, ...w.to]))];
  if (ids.length === 0) return new Map();
  let rows: Record<string, { start: number; change?: number | null }[]>;
  try {
    rows = await hass.callWS({
      type: "recorder/statistics_during_period",
      start_time: new Date(Date.now() - 4 * STEP).toISOString(),
      statistic_ids: ids,
      period: "5minute",
      units: { energy: "kWh" },
      types: ["change"],
    });
  } catch {
    return new Map();
  }
  const watts = (id: string): number | null => {
    const change = rows[id]?.[rows[id]!.length - 1]?.change;
    return typeof change === "number" ? change * 1000 * (60 / 5) : null;
  };
  return new Map(
    wanted.flatMap(({ id, from, to }) => {
      const values = [...from.map(watts), ...to.map((t) => negative(watts(t)))];
      if (values.length === 0 || values.includes(null)) return [];
      return [[id, values.reduce<number>((a, b) => a + b!, 0)] as const];
    }),
  );
}

const negative = (value: number | null): number | null => (value === null ? null : -value);

/** How much each counter went up since then. */
export async function loadCounted(
  hass: HomeAssistant,
  setup: EnergySetup,
  from: number,
): Promise<Map<string, number | null>> {
  const ask = async (id: string): Promise<readonly [string, number | null]> => {
    try {
      const { change } = await hass.callWS<{ change?: number | null }>({
        type: "recorder/statistic_during_period",
        fixed_period: { start_time: new Date(from).toISOString() },
        statistic_id: id,
        types: ["change"],
        units: { energy: "kWh" },
      });
      // A counter never goes down. If it did, something was wrong in this time, and the number too.
      const isRight = typeof change === "number" && change > -0.01;
      return [id, isRight ? Math.max(0, change) : null];
    } catch {
      return [id, null];
    }
  };
  return new Map(await Promise.all(countersOf(setup).map(ask)));
}

/** Names of statistics that have no entity. */
export async function loadOutsideNames(
  hass: HomeAssistant,
  setup: EnergySetup,
): Promise<Map<string, string>> {
  const ids = countersOf(setup).filter((id) => !isEntity(id));
  if (ids.length === 0) return new Map();
  try {
    const list = await hass.callWS<{ statistic_id: string; name?: string | null }[]>({
      type: "recorder/get_statistics_metadata",
      statistic_ids: ids,
    });
    return new Map(list.flatMap((m) => (m.name ? [[m.statistic_id, m.name] as const] : [])));
  } catch {
    return new Map();
  }
}

/** What people call it: "Washing machine", not "Washing machine energy". */
export function nameOf(
  hass: HomeAssistant,
  { id, name, power }: EnergyDevice | EnergySource,
  setup: EnergySetup,
  outside: ReadonlyMap<string, string>,
): string {
  if (name) return name;
  if (!isEntity(id)) return outside.get(id) ?? id;
  const deviceId = hass.entities?.[id]?.device_id;
  const device = deviceId ? hass.devices?.[deviceId] : undefined;
  // A power strip has many counters. There, the name of the counter says more.
  const sameDevice = [...setup.devices, ...setup.sources].filter(
    (d) => deviceId && hass.entities?.[d.id]?.device_id === deviceId,
  );
  const own = device?.name_by_user ?? device?.name;
  if (own && sameDevice.length === 1) return own;
  const counter = entityName(hass, id);
  return (power && sharedWords(counter, entityName(hass, power))) || counter;
}

/** "Dishwasher energy" and "Dishwasher power" are both the "Dishwasher", in any language. */
export function sharedWords(a: string, b: string): string {
  const [left, right] = [a.split(/\s+/), b.split(/\s+/)];
  let n = 0;
  while (n < left.length && left[n]!.toLowerCase() === right[n]?.toLowerCase()) n++;
  return left
    .slice(0, n)
    .join(" ")
    .replace(/[\s:,–-]+$/, "");
}

/** Furniture that says what it is. */
const TYPICAL: Readonly<Record<EnergySource["kind"], readonly string[]>> = {
  solar: ["solar_panels", "inverter"],
  battery: ["battery"],
  grid: [],
};

/**
 * Where everything is: at its own sensor or switch on the plan, at anything else of the
 * same device, at typical furniture, or at least in the room of its area.
 */
export function findSpots(
  plan: Plan,
  hass: HomeAssistant,
  { sources, devices }: EnergySetup,
): Map<string, EnergySpot> {
  const spots = new Map<string, EnergySpot>();
  const find = (ids: readonly (string | null)[]): EnergySpot | null => {
    const own = ids.filter((id): id is string => id !== null && isEntity(id));
    for (const id of [...own, ...own.flatMap((o) => siblingsOf(hass, o))]) {
      const spot = locate(plan, id);
      if (spot) return { ...spot, placeId: null };
    }
    return null;
  };
  const typical = (kind: EnergySource["kind"]): EnergySpot | null => {
    for (const type of TYPICAL[kind]) {
      for (const floor of plan.floors) {
        const f = floor.furniture.find((piece) => piece.type === type);
        if (f) return { floorId: floor.id, at: [f.x, f.y], z: f.z + f.h, placeId: null };
      }
    }
    return null;
  };
  for (const s of sources) {
    const spot = find([s.power, s.level, ...s.from, ...s.to]) ?? typical(s.kind);
    if (spot) spots.set(s.id, spot);
  }
  for (const d of devices) {
    const ids = [d.power, d.id].filter((id): id is string => id !== null && isEntity(id));
    const area = ids.map((id) => areaOf(hass, id)).find((a) => a !== null);
    const spot = find(ids) ?? (area ? locateArea(plan, area) : null);
    if (spot) spots.set(d.id, spot);
  }
  return spots;
}
