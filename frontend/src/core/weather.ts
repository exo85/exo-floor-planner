/** What the weather of Home Assistant looks like on the plan. */
import { domainOf, problemOf, type States } from "./device-state.ts";

/** `auto`: the first one that Home Assistant has. Everything else is an entity. */
export type WeatherChoice = "auto" | "off" | (string & {});

export interface Sky {
  /** How much of the sun comes through the clouds, 0 to 1. */
  readonly sun: number;
  readonly falls: "rain" | "snow" | "sleet" | null;
  readonly heavy?: boolean;
  /** How thick the fog is, 0 to 1. */
  readonly fog: number;
}

const CLEAR: Sky = { sun: 1, falls: null, fog: 0 };

/** The conditions of Home Assistant. What is not here is like a clear sky. */
const SKIES: Readonly<Record<string, Sky>> = {
  partlycloudy: { sun: 0.75, falls: null, fog: 0 },
  "windy-variant": { sun: 0.75, falls: null, fog: 0 },
  cloudy: { sun: 0.12, falls: null, fog: 0 },
  lightning: { sun: 0.05, falls: null, fog: 0 },
  fog: { sun: 0.05, falls: null, fog: 0.8 },
  rainy: { sun: 0.05, falls: "rain", fog: 0 },
  pouring: { sun: 0, falls: "rain", heavy: true, fog: 0.15 },
  "lightning-rainy": { sun: 0, falls: "rain", heavy: true, fog: 0 },
  hail: { sun: 0.05, falls: "sleet", heavy: true, fog: 0 },
  snowy: { sun: 0.1, falls: "snow", fog: 0 },
  "snowy-rainy": { sun: 0.05, falls: "sleet", fog: 0 },
};

export function weatherEntity(choice: WeatherChoice, states: States | null): string | null {
  if (choice === "off") return null;
  if (choice !== "auto") return choice;
  for (const id in states) if (domainOf(id) === "weather") return id;
  return null;
}

export function skyOf(choice: WeatherChoice, states: States | null): Sky {
  const id = weatherEntity(choice, states);
  const state = id ? states?.[id] : undefined;
  return (state && !problemOf(state) && SKIES[state.state]) || CLEAR;
}
