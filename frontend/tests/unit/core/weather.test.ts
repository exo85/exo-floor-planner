import { describe, expect, test } from "vitest";
import type { States } from "../../../src/core/device-state.ts";
import { daylight } from "../../../src/core/sun.ts";
import { skyOf, weatherEntity } from "../../../src/core/weather.ts";

const states = (state: string): States => ({
  "sensor.a": { entity_id: "sensor.a", state: "1", attributes: {} },
  "weather.home": { entity_id: "weather.home", state, attributes: { temperature: 7 } },
});

describe("weather", () => {
  test("the first weather of Home Assistant, a chosen one, or none", () => {
    expect(weatherEntity("auto", states("sunny"))).toBe("weather.home");
    expect(weatherEntity("weather.other", states("sunny"))).toBe("weather.other");
    expect(weatherEntity("off", states("sunny"))).toBeNull();
    expect(weatherEntity("auto", {})).toBeNull();
  });

  test("what one sees", () => {
    expect(skyOf("auto", states("sunny"))).toEqual({ sun: 1, falls: null, fog: 0 });
    expect(skyOf("auto", states("pouring"))).toMatchObject({ falls: "rain", heavy: true });
    expect(skyOf("auto", states("snowy"))).toMatchObject({ falls: "snow" });
    expect(skyOf("auto", states("snowy-rainy"))).toMatchObject({ falls: "sleet" });
    expect(skyOf("auto", states("fog")).fog).toBeGreaterThan(0.5);
  });

  test("without an answer, it is like before", () => {
    for (const state of ["unavailable", "unknown", "something new"]) {
      expect(skyOf("auto", states(state))).toEqual({ sun: 1, falls: null, fog: 0 });
    }
    expect(skyOf("off", states("pouring"))).toEqual({ sun: 1, falls: null, fog: 0 });
  });

  test("clouds take the sun, but not the day", () => {
    const clear = daylight(null, 0);
    const cloudy = daylight(null, 0, 0.1);
    expect(cloudy.sun).toBeCloseTo(clear.sun * 0.1, 5);
    expect(cloudy.day).toBeLessThan(clear.day);
    expect(cloudy.day).toBeGreaterThan(0.75);
  });
});
