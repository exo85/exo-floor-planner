/** Day and night from Home Assistant's sun. */
import type { Point3 } from "./camera.ts";
import type { Rgb, States } from "./device-state.ts";
import { mixRgb } from "./colors.ts";
import type { Daytime } from "./types.ts";

export interface Daylight {
  /** To the sun, in plan coordinates, length 1. */
  readonly direction: Point3;
  /** 0 at night, 1 by day. In between is dawn. */
  readonly day: number;
  /** Strength of direct sunlight: 0 when it is below the horizon. */
  readonly sun: number;
  readonly color: Rgb;
}

const RAD = Math.PI / 180;
const NOON: Rgb = [255, 247, 235];
const LOW: Rgb = [255, 176, 104];

const smooth = (from: number, to: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** For themes where it is always day or always night. */
export const fixedLight = (kind: "day" | "night" | "even", north: number): Daylight =>
  kind === "even"
    ? { direction: [0, 0, 1], day: 0.9, sun: 0, color: NOON }
    : daylight(
        kind === "day"
          ? null
          : {
              "sun.sun": {
                entity_id: "sun.sun",
                state: "below_horizon",
                attributes: { elevation: -20, azimuth: 300 },
              },
            },
        north,
      );

/** Whether the sun is down, or null when Home Assistant has no sun. */
export const sunIsDown = (states: States | null | undefined): boolean | null => {
  const sun = states?.["sun.sun"]?.state;
  return sun === "below_horizon" ? true : sun === "above_horizon" ? false : null;
};

/** Whether the plan shows the night. Null: nobody has chosen, and nobody knows. */
export const isDark = (daytime: Daytime, states: States | null | undefined): boolean | null =>
  daytime === "auto" ? sunIsDown(states) : daytime === "night";

/** Without a sun in Home Assistant, it is a sunny afternoon. */
const PLAIN = { elevation: 48, azimuth: 215 };

/**
 * @param north direction of north in degrees, clockwise from the top of the plan
 * @param clear how much of the sun comes through the clouds, 0 to 1
 */
export function daylight(states: States | null, north: number, clear = 1): Daylight {
  const sun = states?.["sun.sun"];
  const number = (v: unknown): number | null =>
    typeof v === "number" && Number.isFinite(v) ? v : null;
  const known = number(sun?.attributes["elevation"]);
  const elevation =
    known ??
    (sun?.state === "below_horizon" ? -20 : sun?.state === "above_horizon" ? 35 : PLAIN.elevation);
  const azimuth = number(sun?.attributes["azimuth"]) ?? PLAIN.azimuth;

  const bearing = (north + azimuth) * RAD;
  // Very flat light would only make long black stripes.
  const height = Math.max(12, elevation) * RAD;
  return {
    direction: [
      Math.sin(bearing) * Math.cos(height),
      -Math.cos(bearing) * Math.cos(height),
      Math.sin(height),
    ],
    day: smooth(-7, 8, elevation) * (0.8 + 0.2 * clear),
    sun: smooth(-1, 9, elevation) * clear,
    color: mixRgb(LOW, NOON, smooth(2, 25, elevation)),
  };
}
