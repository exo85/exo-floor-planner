/** When a tablet on the wall is darker. */
import type { States } from "./device-state.ts";
import { sunIsDown } from "./sun.ts";

/** In percent. Not 100: nobody should think that the tablet is broken. */
export const MOST_DIMMING = 95;

const DAY = 24 * 60;

/** Minutes since midnight. YAML reads 22:30 without quotes as the number 1350, which is the same. */
export function clockOf(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 0 && value < DAY ? value : null;
  }
  const found = typeof value === "string" && /^(\d{1,2}):([0-5]\d)(:[0-5]\d)?$/.exec(value);
  if (!found || Number(found[1]) > 23) return null;
  return Number(found[1]) * 60 + Number(found[2]);
}

export interface NightTimes {
  readonly from?: string | number | undefined;
  readonly to?: string | number | undefined;
}

/** Between two times, or while the sun is down. `now` is in minutes since midnight. */
export function isNight(times: NightTimes, now: number, states: States | null): boolean {
  const [from, to] = [clockOf(times.from), clockOf(times.to)];
  if (from === null || to === null) return sunIsDown(states) ?? false;
  return from <= to ? now >= from && now < to : now >= from || now < to;
}
