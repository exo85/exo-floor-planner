import { describe, expect, test } from "vitest";
import { clockOf, isNight, MOST_DIMMING } from "../../../src/core/night.ts";

const sun = (state: string) => ({ "sun.sun": { entity_id: "sun.sun", state, attributes: {} } });
const at = (hours: number, minutes = 0): number => hours * 60 + minutes;

test("a time is text, or the minutes that YAML makes of it", () => {
  expect(clockOf("22:30")).toBe(at(22, 30));
  expect(clockOf("06:05")).toBe(at(6, 5));
  expect(clockOf("6:05")).toBe(at(6, 5));
  expect(clockOf("22:30:00")).toBe(at(22, 30));
  // YAML reads 22:30 without quotes as a number.
  expect(clockOf(1350)).toBe(at(22, 30));
  for (const wrong of ["24:00", "7", "12:60", "late", "", 1440, -1, 2.5, null, undefined]) {
    expect(clockOf(wrong), String(wrong)).toBeNull();
  }
});

describe("when it is night", () => {
  test("between two times, also over midnight", () => {
    const late = { from: "22:00", to: "06:30" };
    const night = [at(22), at(23, 59), 0, at(6, 29)];
    for (const now of night) expect(isNight(late, now, null)).toBe(true);
    for (const now of [at(6, 30), at(12), at(21, 59)]) expect(isNight(late, now, null)).toBe(false);
    const early = { from: "01:00", to: "05:00" };
    expect(isNight(early, at(3), null)).toBe(true);
    expect(isNight(early, at(23), null)).toBe(false);
  });
  test("times win over the sun", () => {
    expect(isNight({ from: "22:00", to: "06:00" }, at(18), sun("below_horizon"))).toBe(false);
  });
  test("without times, the sun decides", () => {
    expect(isNight({}, at(18), sun("below_horizon"))).toBe(true);
    expect(isNight({}, at(18), sun("above_horizon"))).toBe(false);
    // Without a sun, nobody knows. Then it stays bright.
    expect(isNight({}, at(23), {})).toBe(false);
    expect(isNight({}, at(23), sun("unavailable"))).toBe(false);
  });
  test("the same time twice is no night", () => {
    expect(isNight({ from: "08:00", to: "08:00" }, at(8), null)).toBe(false);
  });
});

test("it is never completely black", () => {
  expect(MOST_DIMMING).toBeLessThan(100);
});
