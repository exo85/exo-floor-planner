/** Counters, such as a meter for energy or water, and the time that one wants to know about. */
import { domainOf } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";
import type { CountPeriod } from "./types.ts";

/** Whether Home Assistant keeps the sums of this sensor, so that it knows every period. */
export const isCounter = (state: EntityState | undefined): boolean =>
  state !== undefined &&
  domainOf(state.entity_id) === "sensor" &&
  /^total(_increasing)?$/.test(String(state.attributes["state_class"]));

const METERS = new Set(["energy", "gas", "water"]);

/** Whether it measures something that is used up. Not all of them have statistics. */
export const isMeter = (state: EntityState | undefined): boolean =>
  METERS.has(String(state?.attributes["device_class"]));

/** The first moment of today, of this week and so on. The first day of a week: 0 is Sunday. */
export function periodStart(period: CountPeriod, now: Date, firstDay = 1): Date {
  const [year, month, day] = [now.getFullYear(), now.getMonth(), now.getDate()];
  switch (period) {
    case "day":
      return new Date(year, month, day);
    case "week":
      return new Date(year, month, day - ((now.getDay() - firstDay + 7) % 7));
    case "month":
      return new Date(year, month, 1);
    case "quarter":
      return new Date(year, month - (month % 3), 1);
    case "year":
      return new Date(year, 0, 1);
  }
}
