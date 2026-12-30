/** Values of a heat map the way people write them. */
import { energyText, powerText } from "../core/energy.ts";
import type { HeatKind, HeatMap, HeatRoom } from "../core/heat.ts";
import { t, type HeatTextKey } from "../i18n/heat.ts";

export interface Words {
  readonly language?: string | undefined;
  /** The home uses °F. Everything is still calculated in °C. */
  readonly fahrenheit?: boolean;
}

const number = (value: number, digits: number, { language }: Words): string =>
  value.toLocaleString(language, { maximumFractionDigits: digits });

export function degreesText(celsius: number, words: Words, digits = 1): string {
  const value = words.fahrenheit ? celsius * 1.8 + 32 : celsius;
  return `${number(value, digits, words)} ${words.fahrenheit ? "°F" : "°C"}`;
}

function differenceText(kelvin: number, words: Words): string {
  const value = Math.round((words.fahrenheit ? kelvin * 1.8 : kelvin) * 10) / 10;
  const sign = value > 0 ? "+" : value < 0 ? "−" : "±";
  return `${sign}${number(Math.abs(value), 1, words)} ${words.fahrenheit ? "°F" : "°C"}`;
}

/** How many times the average: "2.4×", "14×". */
export const timesText = (times: number, words: Words): string =>
  `${number(times, times < 9.95 ? 1 : 0, words)}×`;

function sayValue(kind: HeatKind, value: number, shown: number, words: Words): string {
  switch (kind) {
    case "temperature":
      return degreesText(shown, words);
    case "difference":
      return differenceText(shown, words);
    case "humidity":
      return `${number(shown, 0, words)} %`;
    case "co2":
      return `${number(shown, 0, words)} ppm`;
    case "air":
      return t(`air.${Math.round(shown)}` as HeatTextKey);
    case "power":
      return powerText(shown, words.language);
    case "efficiency":
      return `${energyText(value, words.language)} · ${timesText(shown, words)}`;
  }
}

/** Null when nothing measures it here, or when there is nothing to compare it with. */
export function heatText(
  kind: HeatKind,
  { value, shown, problem }: HeatRoom,
  words: Words,
): string | null {
  if (problem) return t(problem);
  // A home that used nothing at all has no average.
  if (kind === "efficiency" && value !== null && shown === null) {
    return energyText(value, words.language);
  }
  return value === null || shown === null ? null : sayValue(kind, value, shown, words);
}

/** Below the colours of the legend, from the beginning to the end. */
export function scaleWords({ kind, scale: { from, to } }: HeatMap, words: Words): string[] {
  if (kind === "air") return [0, 1, 2, 3].map((level) => t(`air.${level}` as HeatTextKey));
  if (kind === "efficiency") return [t("scale.less"), t("scale.average"), t("scale.more")];
  return [from, (from + to) / 2, to].map((value) =>
    kind === "temperature"
      ? degreesText(value, words, words.fahrenheit ? 0 : 1)
      : sayValue(kind, value, value, words),
  );
}
