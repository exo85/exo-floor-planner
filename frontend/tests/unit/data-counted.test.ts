import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { CountedValues, firstWeekday } from "../../src/data/counted-values.ts";
import type { HomeAssistant } from "../../src/data/hass.ts";
import type { Device } from "../../src/core/types.ts";

const FIVE_MINUTES = 5 * 60_000;
const counter = { entity_id: "sensor.a", state: "115.27" };

const device = (period: Device["period"], entity_id = "sensor.a"): Device =>
  ({ id: "d", entity_id, period }) as Device;

function setUp(answer: () => Promise<unknown>, state_class = "total_increasing") {
  const callWS = vi.fn(answer);
  const hass = {
    states: { "sensor.a": { ...counter, attributes: { state_class } } },
    callWS,
  } as unknown as HomeAssistant;
  const host = { addController: vi.fn(), requestUpdate: vi.fn() };
  return { callWS, hass, host, values: new CountedValues(host as never) };
}
const settle = (): Promise<void> => vi.advanceTimersByTimeAsync(0) as unknown as Promise<void>;

describe("what counters counted in a period", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-30T15:45:00") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("is asked once, from the start of the period, and then every five minutes", async () => {
    let change = 3.2;
    const { callWS, hass, host, values } = setUp(async () => ({ change }));
    values.follow(hass, [device("month")]);
    expect(values.of(device("month"), hass)).toBeNull();
    await settle();
    expect(callWS).toHaveBeenCalledExactlyOnceWith({
      type: "recorder/statistic_during_period",
      fixed_period: { start_time: new Date("2026-12-01T00:00:00").toISOString() },
      statistic_id: "sensor.a",
      types: ["change"],
    });
    expect(values.of(device("month"), hass)).toEqual({ period: "month", value: 3.2 });
    expect(host.requestUpdate).toHaveBeenCalled();
    // Every new state of the home comes here.
    for (let i = 0; i < 5; i++) values.follow(hass, [device("month")]);
    await settle();
    expect(callWS).toHaveBeenCalledTimes(1);
    change = 3.4;
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES + 10);
    values.follow(hass, [device("month")]);
    await settle();
    expect(values.of(device("month"), hass)).toEqual({ period: "month", value: 3.4 });
  });

  test("another period is asked at once", async () => {
    const { callWS, hass, values } = setUp(async () => ({ change: 1 }));
    values.follow(hass, [device("day")]);
    values.follow(hass, [device("year")]);
    await settle();
    expect(callWS).toHaveBeenCalledTimes(2);
    expect(values.of(device("year"), hass)?.value).toBe(1);
  });

  test("without a period, and for what is no counter, nothing is asked", async () => {
    const { callWS, hass, values } = setUp(async () => ({ change: 1 }), "measurement");
    values.follow(hass, [device(null), device("day"), device("day", "sensor.gone")]);
    await settle();
    expect(callWS).not.toHaveBeenCalled();
    expect(values.of(device("day"), hass)).toBeUndefined();
  });

  test("without statistics there is no number, and a short break keeps the last one", async () => {
    let answer: () => Promise<unknown> = async () => ({ change: null });
    const { hass, values } = setUp(() => answer());
    values.follow(hass, [device("day")]);
    await settle();
    expect(values.of(device("day"), hass)).toEqual({ period: "day", value: null });
    answer = async () => ({ change: 2 });
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES + 10);
    expect(values.of(device("day"), hass)?.value).toBe(2);
    answer = async () => Promise.reject(new Error("offline"));
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES + 10);
    expect(values.of(device("day"), hass)?.value).toBe(2);
  });

  test("at midnight, the number of yesterday does not stay", async () => {
    vi.setSystemTime(new Date("2026-12-30T23:58:00"));
    const { callWS, hass, values } = setUp(async () => ({ change: 9 }));
    values.follow(hass, [device("day")]);
    await settle();
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    values.follow(hass, [device("day")]);
    await settle();
    expect(callWS).toHaveBeenCalledTimes(2);
    expect(callWS.mock.lastCall).toMatchObject([
      { fixed_period: { start_time: new Date("2026-12-31T00:00:00").toISOString() } },
    ]);
  });

  test("a counter that only goes up never shows less than nothing", async () => {
    const { hass, values } = setUp(async () => ({ change: -4 }));
    values.follow(hass, [device("day")]);
    await settle();
    expect(values.of(device("day"), hass)?.value).toBeNull();
    // Into the grid and out of it: this one may.
    const both = setUp(async () => ({ change: -4 }), "total");
    both.values.follow(both.hass, [device("day")]);
    await settle();
    expect(both.values.of(device("day"), both.hass)?.value).toBe(-4);
  });

  test("nobody asks any more when the plan is gone", async () => {
    const { callWS, hass, values } = setUp(async () => ({ change: 1 }));
    values.follow(hass, [device("day")]);
    await settle();
    values.hostDisconnected();
    await vi.advanceTimersByTimeAsync(3 * FIVE_MINUTES);
    expect(callWS).toHaveBeenCalledTimes(1);
  });
});

test("a week begins on the day that somebody has set in Home Assistant", () => {
  const first = (locale: HomeAssistant["locale"]): number =>
    firstWeekday({ locale } as HomeAssistant);
  expect(first({ first_weekday: "saturday" })).toBe(6);
  expect(first({ first_weekday: "language", language: "de" })).toBe(1);
  expect(first({ first_weekday: "language", language: "en-US" })).toBe(0);
  // Nobody knows this language.
  expect(first({ language: "no_such-language" })).toBe(1);
});
