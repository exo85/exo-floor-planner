/** Colours for sensor values: too cold, just right, too much CO2. */
import type { EntityState } from "./entity-state.ts";
import type { Device, Threshold } from "./types.ts";

const BLUE = "#1e88e5";
const GREEN = "#43a047";
const YELLOW = "#fbc02d";
const ORANGE = "#fb8c00";
const RED = "#e53935";
/** To choose from in the editor. */
export const THRESHOLD_COLORS = [BLUE, GREEN, YELLOW, ORANGE, RED] as const;

const list = (...pairs: readonly (readonly [from: number, color: string])[]): Threshold[] =>
  pairs.map(([from, color]) => ({ from, color }));

/** Colder than any home. */
const FAR_BELOW = -50;
const CELSIUS = list([FAR_BELOW, BLUE], [18, GREEN], [25, ORANGE], [29, RED]);

/** For rooms, by the device class of the sensor. Other sensors have no colours. */
const USUAL: Readonly<Record<string, readonly Threshold[]>> = {
  temperature: CELSIUS,
  humidity: list([0, ORANGE], [35, GREEN], [62, ORANGE], [75, RED]),
  carbon_dioxide: list([0, GREEN], [1000, YELLOW], [1400, ORANGE], [2000, RED]),
  battery: list([0, RED], [15, ORANGE], [30, GREEN]),
  pm25: list([0, GREEN], [15, YELLOW], [35, ORANGE], [55, RED]),
  volatile_organic_compounds_parts: list([0, GREEN], [250, YELLOW], [650, ORANGE], [2200, RED]),
};

const toFahrenheit = ({ from, color }: Threshold): Threshold => ({
  from: from === FAR_BELOW ? from : from * 1.8 + 32,
  color,
});

const NONE: readonly Threshold[] = [];

export function usualThresholds(state: EntityState | undefined): readonly Threshold[] {
  const { device_class, unit_of_measurement } = state?.attributes ?? {};
  const usual = USUAL[String(device_class ?? "")] ?? NONE;
  return device_class === "temperature" && unit_of_measurement === "°F"
    ? usual.map(toFahrenheit)
    : usual;
}

/** Null when there is no number, or no colour for it. */
export function valueColor(
  device: Pick<Device, "thresholds">,
  state: EntityState | undefined,
): string | null {
  if (!state) return null;
  // The measured temperature of a thermostat is what its label shows.
  const measured = state.attributes["current_temperature"];
  const isThermostat = typeof measured === "number";
  const value = isThermostat ? measured : Number.parseFloat(state.state);
  if (!Number.isFinite(value)) return null;
  // The usual ones are for sensors. A thermostat has its own colour while it heats.
  const thresholds = device.thresholds ?? (isThermostat ? NONE : usualThresholds(state));
  let color: string | null = null;
  for (const t of thresholds) if (value >= t.from) color = t.color;
  return color;
}

export const sortThresholds = (thresholds: readonly Threshold[]): Threshold[] =>
  [...thresholds].sort((a, b) => a.from - b.from);
