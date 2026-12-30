/** What counters of Home Assistant have counted in some days. */
import type { HomeAssistant } from "./hass.ts";

export const PERIODS = ["day", "week", "month"] as const;
export type Period = (typeof PERIODS)[number];
const DAYS: Readonly<Record<Period, number>> = { day: 1, week: 7, month: 30 };
/** Home Assistant counts together every five minutes. */
export const COUNT_AGAIN_MS = 5 * 60_000;

/** The first moment of a period. The last day is always today. */
export function startOf(period: Period): number {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - (DAYS[period] - 1));
  return day.getTime();
}

/** Kilowatt hours by how much each counter went up since then. */
export async function countUp(
  hass: HomeAssistant,
  counters: readonly string[],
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
  return new Map(await Promise.all(counters.map(ask)));
}
