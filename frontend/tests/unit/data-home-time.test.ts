import { expect, test } from "vitest";
import type { HomeAssistant } from "../../src/data/hass.ts";
import { minutesAtHome } from "../../src/data/home-time.ts";

const at = (time_zone?: string): HomeAssistant =>
  ({ config: time_zone ? { time_zone } : {} }) as unknown as HomeAssistant;
const NOW = new Date("2026-05-05T21:58:59Z");

test("the clock at home counts, not the one of the phone", () => {
  expect(minutesAtHome(at("UTC"), NOW)).toBe(21 * 60 + 58);
  expect(minutesAtHome(at("Asia/Tokyo"), NOW)).toBe(6 * 60 + 58);
  expect(minutesAtHome(at("UTC"), new Date("2026-05-05T00:01:00Z"))).toBe(1);
});

test("without a known place, it is the clock of this device", () => {
  const own = NOW.getHours() * 60 + NOW.getMinutes();
  expect(minutesAtHome(at(), NOW)).toBe(own);
  expect(minutesAtHome(at("Moon/Crater"), NOW)).toBe(own);
  expect(minutesAtHome(undefined, NOW)).toBe(own);
});
