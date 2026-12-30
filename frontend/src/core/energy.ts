/**
 * What the energy settings of Home Assistant mean for a plan: where the energy comes from,
 * what uses it, and how much that is right now or was in some days.
 */
import { problemOf, type States } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";

/** `button` shows the energy when somebody asks for it, `always` without asking. */
export const ENERGY_OPTIONS = ["button", "always", "hidden"] as const;
export type EnergyOption = (typeof ENERGY_OPTIONS)[number];

export const SOURCE_KINDS = ["solar", "battery", "grid"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export interface EnergySource {
  readonly id: string;
  readonly kind: SourceKind;
  /** Somebody gave it a name in Home Assistant. */
  readonly name: string | null;
  /** The sensor for right now. Above 0, energy comes into the home. */
  readonly power: string | null;
  /** Counters of what came into the home from here, and of what went back. */
  readonly from: readonly string[];
  readonly to: readonly string[];
  /** The sensor that tells how full the battery is. */
  readonly level: string | null;
}

export interface EnergyDevice {
  /** Its counter. */
  readonly id: string;
  readonly name: string | null;
  readonly power: string | null;
  /** Another device that counts this one as well. */
  readonly partOf: string | null;
}

export interface EnergySetup {
  readonly sources: readonly EnergySource[];
  readonly devices: readonly EnergyDevice[];
  /** One meter for everything that the home uses. Few people have one. */
  readonly meter: { readonly id: string; readonly power: string | null } | null;
}

export const NO_ENERGY: EnergySetup = { sources: [], devices: [], meter: null };

type Json = Record<string, unknown>;

/** Reads `energy/get_prefs`. What it does not know, for example gas, is left out. */
export function readSetup(raw: unknown): EnergySetup {
  const id = (value: unknown): string | null =>
    typeof value === "string" && value !== "" ? value : null;
  const ids = (...values: unknown[]): string[] => values.flatMap((v) => id(v) ?? []);
  const list = (value: unknown): Json[] =>
    Array.isArray(value)
      ? value.filter((v): v is Json => typeof v === "object" && v !== null && !Array.isArray(v))
      : [];
  const prefs = (typeof raw === "object" && raw !== null ? raw : {}) as Json;
  let meter: EnergySetup["meter"] = null;

  const sources = list(prefs["energy_sources"]).flatMap((s): EnergySource[] => {
    const kind = SOURCE_KINDS.find((k) => k === s["type"]);
    const power = id(s["stat_rate"]);
    if (!kind) {
      const counter = s["type"] === "home" ? id(s["stat_energy_to"]) : null;
      if (counter) meter ??= { id: counter, power };
      return [];
    }
    // A battery can have one counter for each direction. They are named as the battery sees it.
    const from = ids(s["stat_energy_from"]);
    const to = kind === "solar" ? [] : ids(s["stat_energy_to"]);
    if (kind === "battery" && from.length === 0) {
      from.push(...ids(s["stat_energy_to_home"], s["stat_energy_to_grid"]));
    }
    if (kind === "battery" && to.length === 0) {
      to.push(...ids(s["stat_energy_from_grid"], s["stat_energy_from_solar"]));
    }
    const first = from[0] ?? to[0] ?? power;
    if (!first) return [];
    return [{ id: first, kind, name: id(s["name"]), power, from, to, level: id(s["stat_soc"]) }];
  });

  const devices = list(prefs["device_consumption"]).flatMap((d): EnergyDevice[] => {
    const counter = id(d["stat_consumption"]);
    if (!counter) return [];
    const partOf = id(d["included_in_stat"]);
    return [
      {
        id: counter,
        name: id(d["name"]),
        power: id(d["stat_rate"]),
        partOf: partOf === counter ? null : partOf,
      },
    ];
  });
  return { sources, devices, meter };
}

// ---------------------------------------------------------------------------------------
// Right now

const WATTS: Readonly<Record<string, number>> = {
  mW: 0.001,
  W: 1,
  kW: 1000,
  MW: 1e6,
  GW: 1e9,
  "BTU/h": 0.29307,
};

/** Null when the sensor does not tell it. That is not the same as 0. */
export function wattsOf(state: EntityState | undefined): number | null {
  if (!state || problemOf(state)) return null;
  const value = Number(state.state);
  const unit = WATTS[String(state.attributes["unit_of_measurement"])];
  return state.state.trim() !== "" && Number.isFinite(value) && unit ? value * unit : null;
}

/** Less than this is a device that waits, or a meter that is not exact. Nothing flows. */
export const FLOWS_FROM = 5;

/** What comes from where, as parts of 1. Empty when nothing is known. */
export type Mix = readonly { readonly kind: SourceKind; readonly part: number }[];

export interface SourceNow {
  readonly source: EnergySource;
  readonly watts: number | null;
  /** Percent. */
  readonly level: number | null;
}

export interface DeviceNow {
  readonly device: EnergyDevice;
  readonly watts: number | null;
  /** Without the devices that it counts as well. */
  readonly own: number | null;
}

export interface EnergyNow {
  readonly sources: readonly SourceNow[];
  readonly devices: readonly DeviceNow[];
  /** What the home uses. Null when nobody measures that. */
  readonly used: number | null;
  /** What all known devices use. Null when none of them tells it. */
  readonly known: number | null;
  /** Used by what nobody measures on its own. */
  readonly rest: number | null;
  readonly mix: Mix;
}

/** Null if one of them is not known, because then the sum is wrong. */
const sumOf = (values: readonly (number | null)[]): number | null =>
  values.length === 0 || values.includes(null)
    ? null
    : values.reduce<number>((sum, v) => sum + v!, 0);

/** Without `parts` that this device counts as well, so that nothing is counted twice. */
function ownOf(
  { id }: EnergyDevice,
  value: number | null,
  all: readonly { readonly device: EnergyDevice; readonly value: number | null }[],
): number | null {
  if (value === null) return null;
  const parts = all.filter((d) => d.device.partOf === id);
  return Math.max(
    0,
    parts.reduce((rest, d) => rest - (d.value ?? 0), value),
  );
}

/** Only what no other device counts as well. */
function knownOf(
  all: readonly { readonly device: EnergyDevice; readonly value: number | null }[],
): number | null {
  const ids = new Set(all.map((d) => d.device.id));
  const values = all.flatMap(({ device, value }) =>
    value === null || (device.partOf && ids.has(device.partOf)) ? [] : [value],
  );
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) : null;
}

function mixOf(values: readonly (readonly [SourceKind, number])[]): Mix {
  const total = values.reduce((sum, [, v]) => sum + v, 0);
  if (total <= 0) return [];
  return SOURCE_KINDS.flatMap((kind) => {
    const part = values.reduce((sum, [k, v]) => sum + (k === kind ? v : 0), 0) / total;
    return part > 0 ? [{ kind, part }] : [];
  });
}

/**
 * `averages` has watts for counters without a sensor for right now. They are from the last
 * minutes, which is better than nothing.
 */
export function energyNow(
  setup: EnergySetup,
  states: States,
  averages: ReadonlyMap<string, number> = new Map(),
): EnergyNow {
  const now = (power: string | null, id: string): number | null =>
    power ? wattsOf(states[power]) : (averages.get(id) ?? null);
  const sources = setup.sources.map((source): SourceNow => {
    const level = source.level ? Number(states[source.level]?.state) : NaN;
    return {
      source,
      watts: now(source.power, source.id),
      level: Number.isFinite(level) ? Math.min(100, Math.max(0, level)) : null,
    };
  });
  const values = setup.devices.map((device) => ({ device, value: now(device.power, device.id) }));
  const devices = values.map(({ device, value }): DeviceNow => ({
    device,
    watts: value,
    own: ownOf(device, value, values),
  }));
  const { meter } = setup;
  const measured = meter ? now(meter.power, meter.id) : null;
  const sum = sumOf(sources.map((s) => s.watts));
  const used = measured ?? (sum === null ? null : Math.max(0, sum));
  const known = knownOf(values);
  return {
    sources,
    devices,
    used,
    known,
    rest: used === null ? null : Math.max(0, used - (known ?? 0)),
    mix: mixOf(sources.map((s) => [s.source.kind, Math.max(0, s.watts ?? 0)])),
  };
}

// ---------------------------------------------------------------------------------------
// Some days

export interface EnergyUsed {
  /** Kilowatt hours for each kind of source. Null when it has no counter. */
  readonly from: Readonly<Record<SourceKind, number | null>>;
  readonly to: Readonly<Record<SourceKind, number | null>>;
  /** Null when a counter of a source is missing. A sum without it would be wrong. */
  readonly used: number | null;
  /** Sources without a number for this time. */
  readonly missing: readonly EnergySource[];
  readonly mix: Mix;
  readonly devices: readonly {
    readonly device: EnergyDevice;
    readonly kwh: number | null;
    readonly own: number | null;
  }[];
  readonly rest: number | null;
}

/** `counted` tells how much each counter went up. Null for a counter without a history. */
export function energyUsed(
  setup: EnergySetup,
  counted: ReadonlyMap<string, number | null>,
): EnergyUsed {
  const total = (kind: SourceKind, side: "from" | "to"): number | null => {
    const values = setup.sources
      .filter((s) => s.kind === kind)
      .flatMap((s) => s[side])
      .flatMap((id) => counted.get(id) ?? []);
    return values.length > 0 ? values.reduce((a, b) => a + b, 0) : null;
  };
  const both = (side: "from" | "to"): Record<SourceKind, number | null> => ({
    solar: total("solar", side),
    battery: total("battery", side),
    grid: total("grid", side),
  });
  const from = both("from");
  const to = both("to");
  const measured = setup.meter ? (counted.get(setup.meter.id) ?? null) : null;
  const missing = setup.sources.filter((s) =>
    [...s.from, ...s.to].some((id) => (counted.get(id) ?? null) === null),
  );
  const came = SOURCE_KINDS.reduce((sum, k) => sum + (from[k] ?? 0) - (to[k] ?? 0), 0);
  const isKnown = setup.sources.length > 0 && missing.length === 0;
  const used = measured ?? (isKnown ? Math.max(0, came) : null);

  // What went into the battery or back to the grid was from the sun first.
  const away = (to.grid ?? 0) + (to.battery ?? 0);
  const sun = from.solar ?? 0;
  const mix = isKnown
    ? mixOf([
        ["solar", Math.max(0, sun - away)],
        ["battery", from.battery ?? 0],
        ["grid", Math.max(0, (from.grid ?? 0) - Math.max(0, away - sun))],
      ])
    : [];

  const values = setup.devices.map((device) => ({ device, value: counted.get(device.id) ?? null }));
  const devices = values.map(({ device, value }) => ({
    device,
    kwh: value,
    own: ownOf(device, value, values),
  }));
  return {
    from,
    to,
    used,
    missing,
    mix,
    devices,
    rest: used === null ? null : Math.max(0, used - (knownOf(values) ?? 0)),
  };
}

/** Ids of rooms are only different from each other on the same floor. */
export const roomKey = (floorId: string, placeId: string): string => `${floorId}/${placeId}`;

/** Everything that is asked for some days. */
export const countersOf = ({ sources, devices, meter }: EnergySetup): string[] => [
  ...new Set([
    ...sources.flatMap((s) => [...s.from, ...s.to]),
    ...devices.map((d) => d.id),
    ...(meter ? [meter.id] : []),
  ]),
];

/** The entities that change what is shown right now. */
export const sensorsOf = ({ sources, devices, meter }: EnergySetup): string[] => [
  ...new Set(
    [
      ...sources.flatMap((s) => [s.power, s.level]),
      ...devices.map((d) => d.power),
      meter?.power ?? null,
    ].filter((id): id is string => id !== null),
  ),
];

// ---------------------------------------------------------------------------------------
// Numbers for people

const number = (value: number, digits: number, language: string | undefined): string =>
  value.toLocaleString(language, { maximumFractionDigits: digits, minimumFractionDigits: 0 });

/** "8 W", "640 W", "1.24 kW", "11.5 kW" */
export function powerText(watts: number, language?: string): string {
  const w = Math.abs(watts);
  if (w < 999.5) return `${number(w, 0, language)} W`;
  return `${number(w / 1000, w < 9995 ? 2 : 1, language)} kW`;
}

/** 95, 340 or 1250: near enough for a room, and it does not change every second. */
export function roughWatts(watts: number): number {
  const w = Math.abs(watts);
  const step = w < 100 ? 5 : w < 1000 ? 10 : 50;
  return Math.round(watts / step) * step;
}

/** "0.35 kWh", "12.4 kWh", "310 kWh" */
export function energyText(kwh: number, language?: string): string {
  const value = Math.abs(kwh);
  return `${number(value, value < 9.995 ? 2 : value < 99.95 ? 1 : 0, language)} kWh`;
}
