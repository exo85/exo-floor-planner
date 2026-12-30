import { describe, expect, test } from "vitest";
import { isCounter, isMeter, periodStart } from "../../../src/core/periods.ts";
import type { CountPeriod } from "../../../src/core/types.ts";

const start = (period: CountPeriod, now: string, firstDay = 1): string => {
  const d = periodStart(period, new Date(now), firstDay);
  const two = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
};

describe("the start of a period", () => {
  // A Wednesday.
  const now = "2026-12-30T15:45:12";

  test("is always midnight here, and never 7 or 30 days ago", () => {
    expect(start("day", now)).toBe("2026-12-30 00:00");
    expect(start("week", now)).toBe("2026-12-28 00:00");
    expect(start("month", now)).toBe("2026-12-01 00:00");
    expect(start("quarter", now)).toBe("2026-10-01 00:00");
    expect(start("year", now)).toBe("2026-01-01 00:00");
  });

  test("a week can begin on another day, also in another month or year", () => {
    expect(start("week", now, 0)).toBe("2026-12-27 00:00");
    expect(start("week", now, 6)).toBe("2026-12-26 00:00");
    expect(start("week", "2027-01-02T08:00:00")).toBe("2026-12-28 00:00");
    expect(start("week", "2026-12-28T00:00:00")).toBe("2026-12-28 00:00");
    expect(start("week", "2026-12-27T23:59:59")).toBe("2026-12-21 00:00");
  });

  test.each([
    ["2026-01-01T00:00:00", "2026-01-01 00:00"],
    ["2026-03-31T23:59:00", "2026-01-01 00:00"],
    ["2026-04-01T00:00:00", "2026-04-01 00:00"],
    ["2026-09-30T12:00:00", "2026-07-01 00:00"],
  ])("the quarter of %s", (at, from) => {
    expect(start("quarter", at)).toBe(from);
  });
});

describe("counters", () => {
  const sensor = (attributes: Record<string, unknown>, entity_id = "sensor.a") => ({
    entity_id,
    state: "115.27",
    attributes,
  });

  test("are sensors that Home Assistant keeps the sums of", () => {
    expect(isCounter(sensor({ state_class: "total_increasing" }))).toBe(true);
    expect(isCounter(sensor({ state_class: "total" }))).toBe(true);
    expect(isCounter(sensor({ state_class: "measurement" }))).toBe(false);
    expect(isCounter(sensor({ device_class: "energy" }))).toBe(false);
    expect(isCounter(undefined)).toBe(false);
  });

  test("a meter without statistics is still a meter, so that somebody can explain it", () => {
    expect(isMeter(sensor({ device_class: "energy" }))).toBe(true);
    expect(isMeter(sensor({ device_class: "temperature" }))).toBe(false);
    expect(isMeter(undefined)).toBe(false);
  });
});
