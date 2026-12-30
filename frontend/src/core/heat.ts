/**
 * Heat maps: what is measured in each room, and which colour that is. The same for 2D, 3D,
 * the legend and the list.
 */
import { mixRgb, parseHex, toHex } from "./colors.ts";
import { domainOf, problemOf, type Problem, type States } from "./device-state.ts";
import { wattsOf } from "./energy.ts";
import type { EntityState } from "./entity-state.ts";
import type { HeatRange, HeatScaleKind, Measure } from "./types.ts";

export const HEAT_KINDS = [
  "temperature",
  "difference",
  "humidity",
  "co2",
  "air",
  "power",
  "efficiency",
] as const;
export type HeatKind = (typeof HEAT_KINDS)[number];

/** `button` shows a map when somebody asks for it. A kind: the plan starts with that one. */
export const HEAT_OPTIONS = ["button", "hidden", ...HEAT_KINDS] as const;
export type HeatOption = (typeof HEAT_OPTIONS)[number];

export const isHeatKind = (value: unknown): value is HeatKind =>
  HEAT_KINDS.includes(value as HeatKind);

/** What has to be measured for a map. */
export const MEASURE_OF: Readonly<Record<HeatKind, Measure>> = {
  temperature: "temperature",
  difference: "temperature",
  humidity: "humidity",
  co2: "co2",
  air: "air",
  power: "power",
  efficiency: "energy",
};

// ---------------------------------------------------------------------------------------
// One sensor

/** From here on, air is fair, poor and bad. */
interface AirLimits {
  readonly from: readonly [fair: number, poor: number, bad: number];
  /** What a value in this unit has to be multiplied with. */
  readonly units: Readonly<Record<string, number>>;
}

const PARTICLES = { "µg/m³": 1, "mg/m³": 1000 };
const PARTS = { ppb: 1, ppm: 1000 };

/**
 * By device class. The first limit is what the World Health Organization recommends for a day
 * where it has one, the others follow the usual air quality indexes.
 */
const AIR: Readonly<Record<string, AirLimits>> = {
  pm1: { from: [15, 35, 55], units: PARTICLES },
  pm25: { from: [15, 35, 55], units: PARTICLES },
  pm4: { from: [25, 55, 90], units: PARTICLES },
  pm10: { from: [45, 100, 150], units: PARTICLES },
  volatile_organic_compounds: { from: [300, 1000, 3000], units: PARTICLES },
  volatile_organic_compounds_parts: { from: [250, 650, 2200], units: PARTS },
  nitrogen_dioxide: { from: [40, 120, 230], units: { ...PARTICLES, ppb: 1.88, ppm: 1880 } },
  ozone: { from: [100, 130, 240], units: { ...PARTICLES, ppb: 2, ppm: 2000 } },
  carbon_monoxide: { from: [4, 9, 35], units: { ppm: 1, ppb: 0.001, "mg/m³": 0.86 } },
  aqi: { from: [50, 100, 150], units: { "": 1 } },
};

const MEASURE_OF_CLASS: Readonly<Record<string, Measure>> = {
  temperature: "temperature",
  humidity: "humidity",
  carbon_dioxide: "co2",
  power: "power",
  energy: "energy",
  ...Object.fromEntries(Object.keys(AIR).map((name) => [name, "air"] as const)),
};

const classOf = (state: EntityState): string => String(state.attributes["device_class"] ?? "");

const isThermostat = (state: EntityState): boolean => domainOf(state.entity_id) === "climate";

export function measureOf(state: EntityState | undefined): Measure | null {
  if (!state) return null;
  if (isThermostat(state)) {
    return typeof state.attributes["current_temperature"] === "number" ? "temperature" : null;
  }
  return MEASURE_OF_CLASS[classOf(state)] ?? null;
}

/**
 * In °C, %, ppm, W, or as a level of air from 0, good, to 3, bad. Null when nobody knows.
 * `degrees` is the unit of the home: a thermostat does not tell its own.
 */
export function measured(
  measure: Measure,
  state: EntityState | undefined,
  degrees = "°C",
): number | null {
  if (!state || problemOf(state)) return null;
  const thermostat = isThermostat(state);
  const text = String((thermostat ? state.attributes["current_temperature"] : state.state) ?? "");
  const value = Number(text);
  if (text.trim() === "" || !Number.isFinite(value)) return null;
  // Two letters look the same: the sign for micro, and the Greek one.
  const unit = thermostat
    ? degrees
    : String(state.attributes["unit_of_measurement"] ?? "").replace("μ", "µ");
  switch (measure) {
    case "temperature":
      if (unit === "°F") return (value - 32) / 1.8;
      return unit === "K" ? value - 273.15 : value;
    case "power":
      return wattsOf(state);
    case "air": {
      const limits = AIR[classOf(state)];
      const factor = limits?.units[unit];
      return limits && factor ? limits.from.filter((from) => value * factor >= from).length : null;
    }
    default:
      return value;
  }
}

// ---------------------------------------------------------------------------------------
// One room

export interface Reading {
  readonly value: number | null;
  /** Why there is no value. Null as well when nothing measures it here. */
  readonly problem: Problem | null;
  /** How many sensors say nothing. */
  readonly silent: number;
}

export const NOTHING: Reading = { value: null, problem: null, silent: 0 };

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

/** What several sensors in a room mean together. */
const TOGETHER: Readonly<Record<Measure, (values: readonly number[]) => number>> = {
  temperature: (values) => sum(values) / values.length,
  humidity: (values) => sum(values) / values.length,
  co2: (values) => Math.max(...values),
  air: (values) => Math.max(...values),
  power: sum,
  energy: sum,
};

export function together(measure: Measure, values: readonly (number | null)[]): Reading {
  if (values.length === 0) return NOTHING;
  const known = values.filter((v) => v !== null);
  return {
    value: known.length > 0 ? TOGETHER[measure](known) : null,
    problem: known.length > 0 ? null : "unknown",
    silent: values.length - known.length,
  };
}

export function roomReading(
  measure: Measure,
  sensors: readonly string[],
  states: States,
  degrees?: string,
): Reading {
  const ids = [...new Set(sensors)];
  const reading = together(
    measure,
    ids.map((id) => measured(measure, states[id], degrees)),
  );
  if (!reading.problem) return reading;
  return { ...reading, problem: problemOf(states[ids[0]!]) ?? "unknown" };
}

// ---------------------------------------------------------------------------------------
// The map

export interface RoomIn {
  readonly key: string;
  /** Square metres */
  readonly area: number;
  readonly reading: Reading;
}

export interface HeatRoom extends Reading {
  /** The value on the scale: the difference in K, or how many times the average. */
  readonly shown: number | null;
  /** Where it is on the scale: 0 to 1, or -1 to 1 when the good values are in the middle. */
  readonly t: number | null;
}

export interface HeatScale extends HeatRange {
  /** `two`: the middle is fine, and both ends are not. `steps`: a few words, no numbers. */
  readonly shape: "one" | "two" | "steps";
}

export interface HeatMap {
  readonly kind: HeatKind;
  readonly scale: HeatScale;
  /** What rooms are compared with: a temperature, or kilowatt hours for a square metre. */
  readonly typical: number | null;
  readonly rooms: ReadonlyMap<string, HeatRoom>;
}

export const USUAL_RANGE: Readonly<Record<Exclude<HeatScaleKind, "power">, HeatRange>> = {
  temperature: { from: 16, to: 26 },
  difference: { from: -4, to: 4 },
  humidity: { from: 30, to: 70 },
  co2: { from: 600, to: 2000 },
};
const AIR_RANGE: HeatRange = { from: 0, to: 3 };
/** A quarter of the average, and four times as much. */
const EFFICIENCY_RANGE: HeatRange = { from: 1 / 4, to: 4 };
/** A few lamps are not a hot spot. */
const LEAST_WATTS = 100;
const ROUND = [1, 1.5, 2, 3, 5, 7.5, 10] as const;

function roundAbove(value: number): number {
  const size = 10 ** Math.floor(Math.log10(value));
  return (ROUND.find((r) => r * size >= value - 1e-9) ?? 10) * size;
}

const SHAPES: Readonly<Record<HeatKind, HeatScale["shape"]>> = {
  temperature: "two",
  difference: "two",
  humidity: "two",
  co2: "one",
  air: "steps",
  power: "one",
  efficiency: "two",
};

function middleOf(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length / 2;
  return sorted.length % 2 === 1
    ? sorted[Math.floor(half)]!
    : (sorted[half - 1]! + sorted[half]!) / 2;
}

const limit = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** `own` is the scale that somebody chose for this plan. */
export function heatMap(kind: HeatKind, rooms: readonly RoomIn[], own?: HeatRange): HeatMap {
  const known = rooms.flatMap(({ area, reading: { value } }) =>
    value === null ? [] : [{ area, value }],
  );
  const values = known.map((r) => r.value);

  let typical: number | null = null;
  if (kind === "difference" && known.length > 1) typical = middleOf(values);
  if (kind === "efficiency") {
    const area = sum(known.map((r) => r.area));
    if (area > 0) typical = sum(values) / area;
  }

  const range =
    kind === "air"
      ? AIR_RANGE
      : kind === "efficiency"
        ? EFFICIENCY_RANGE
        : (own ??
          (kind === "power"
            ? { from: 0, to: roundAbove(Math.max(LEAST_WATTS, ...values)) }
            : USUAL_RANGE[kind]));
  const scale: HeatScale = { ...range, shape: SHAPES[kind] };

  const shownOf = (value: number, area: number): number | null => {
    if (kind === "difference") return typical === null ? null : value - typical;
    if (kind === "efficiency") return typical && area > 0 ? value / area / typical : null;
    return value;
  };
  const placeOf = (shown: number): number => {
    if (kind === "efficiency") return limit(Math.log2(shown) / 2, -1, 1);
    const part = (shown - scale.from) / (scale.to - scale.from);
    return scale.shape === "two" ? limit(part * 2 - 1, -1, 1) : limit(part, 0, 1);
  };
  return {
    kind,
    scale,
    typical,
    rooms: new Map(
      rooms.map(({ key, area, reading }) => {
        const shown = reading.value === null ? null : shownOf(reading.value, area);
        return [key, { ...reading, shown, t: shown === null ? null : placeOf(shown) }];
      }),
    ),
  };
}

// ---------------------------------------------------------------------------------------
// Colours

/** Each row goes from the beginning of the scale to its end, or from the middle outwards. */
interface Colors {
  readonly light: readonly string[];
  readonly dark: readonly string[];
}

const GREY = { light: "#efefef", dark: "#383838" } as const;
const BLUE: Colors = {
  light: ["#b6d5f8", "#6aabf1", "#257de0", "#1757ac"],
  dark: ["#174a8c", "#2370cd", "#519ced", "#9dc8f7"],
};
const ORANGE: Colors = {
  light: ["#fcd9c4", "#f9a878", "#e8641f", "#a8400c"],
  dark: ["#6b2f10", "#b04a12", "#f47230", "#fbc09c"],
};
const COLD: Colors = {
  light: [GREY.light, "#84b9f3", "#1b64be"],
  dark: [GREY.dark, "#2370cd", "#84b9f3"],
};
const WARM: Colors = {
  light: [GREY.light, "#f3a19d", "#c02f33"],
  dark: [GREY.dark, "#b93a3c", "#f39a98"],
};
const DRY: Colors = {
  light: [GREY.light, "#f9b389", "#b8490f"],
  dark: [GREY.dark, "#b04a12", "#f9b389"],
};
/** Good, fair, poor, bad. They always come with the word. */
const AIR_COLORS: Colors = {
  light: ["#0aac23", "#fbb315", "#f18a59", "#dc3c3d"],
  dark: ["#0aac23", "#fbb315", "#f18a59", "#dc3c3d"],
};

const COLORS: Readonly<Record<HeatKind, readonly [low: Colors, high: Colors]>> = {
  temperature: [COLD, WARM],
  difference: [COLD, WARM],
  humidity: [DRY, COLD],
  co2: [BLUE, BLUE],
  air: [AIR_COLORS, AIR_COLORS],
  power: [ORANGE, ORANGE],
  efficiency: [COLD, WARM],
};

/** `t` as in `HeatRoom`. */
export function heatColor(kind: HeatKind, t: number, dark: boolean): string {
  const row = COLORS[kind][t < 0 ? 0 : 1][dark ? "dark" : "light"];
  const at = Math.min(1, Math.abs(t)) * (row.length - 1);
  if (kind === "air") return row[Math.round(at)]!;
  const i = Math.min(row.length - 2, Math.floor(at));
  return toHex(mixRgb(parseHex(row[i]!), parseHex(row[i + 1]!), at - i));
}

/** The colours of the legend from left to right. */
export function heatStops(kind: HeatKind, dark: boolean): string[] {
  const steps = SHAPES[kind] === "two" ? [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1] : [];
  const places = steps.length > 0 ? steps : [0, 1 / 3, 2 / 3, 1];
  return places.map((t) => heatColor(kind, t, dark));
}

// ---------------------------------------------------------------------------------------
// Own colours

const toHome = (kind: HeatScaleKind, value: number, fahrenheit: boolean): number =>
  !fahrenheit
    ? value
    : kind === "temperature"
      ? value * 1.8 + 32
      : kind === "difference"
        ? value * 1.8
        : value;
const fromHome = (kind: HeatScaleKind, value: number, fahrenheit: boolean): number =>
  !fahrenheit
    ? value
    : kind === "temperature"
      ? (value - 32) / 1.8
      : kind === "difference"
        ? value / 1.8
        : value;

const tidy = (value: number): number => +value.toFixed(4);

/** Where the colours begin and end, in the degrees that the home uses. */
export const rangeAtHome = (
  kind: HeatScaleKind,
  { from, to }: HeatRange,
  fahrenheit: boolean,
): HeatRange => ({
  from: tidy(toHome(kind, from, fahrenheit)),
  to: tidy(toHome(kind, to, fahrenheit)),
});

/** The other end goes along when the two would meet, so that a scale is never upside down. */
export function changeRange(
  kind: HeatScaleKind,
  range: HeatRange,
  end: "from" | "to",
  typed: number,
  fahrenheit: boolean,
): HeatRange {
  const value = tidy(fromHome(kind, typed, fahrenheit));
  const next = { ...range, [end]: value };
  if (next.from < next.to) return next;
  const span = range.to - range.from;
  return end === "from" ? { from: value, to: value + span } : { from: value - span, to: value };
}
