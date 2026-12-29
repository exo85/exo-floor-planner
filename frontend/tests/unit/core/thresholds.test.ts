import { describe, expect, test } from "vitest";
import type { EntityState } from "../../../src/core/entity-state.ts";
import { sortThresholds, usualThresholds, valueColor } from "../../../src/core/thresholds.ts";

const sensor = (value: string, attributes: Record<string, unknown> = {}): EntityState => ({
  entity_id: "sensor.test",
  state: value,
  attributes,
});
const usual = { thresholds: null };

describe("colours of values", () => {
  test("the usual ones depend on the kind of sensor", () => {
    const co2 = { device_class: "carbon_dioxide", unit_of_measurement: "ppm" };
    const colors = ["600", "1100", "1500", "2500"].map((v) => valueColor(usual, sensor(v, co2)));
    expect(new Set(colors).size).toBe(4);
    expect(valueColor(usual, sensor("600", { device_class: "power" }))).toBeNull();
    // Too dry and too wet look the same, in between is fine.
    const humidity = { device_class: "humidity" };
    expect(valueColor(usual, sensor("20", humidity))).toBe(
      valueColor(usual, sensor("70", humidity)),
    );
  });

  test("Fahrenheit is not Celsius", () => {
    const c = { device_class: "temperature", unit_of_measurement: "°C" };
    const f = { device_class: "temperature", unit_of_measurement: "°F" };
    for (const [celsius, fahrenheit] of [
      ["10", "50"],
      ["21", "69.8"],
      ["32", "89.6"],
    ] as const) {
      expect(valueColor(usual, sensor(celsius, c))).toBe(valueColor(usual, sensor(fahrenheit, f)));
    }
    expect(usualThresholds(undefined)).toEqual([]);
  });

  test("own colours win, also none at all", () => {
    const temperature = { device_class: "temperature" };
    const own = {
      thresholds: [
        { from: 0, color: "#111111" },
        { from: 21.5, color: "#222222" },
      ],
    };
    expect(valueColor(own, sensor("21.4", temperature))).toBe("#111111");
    expect(valueColor(own, sensor("21.5", temperature))).toBe("#222222");
    expect(valueColor(own, sensor("-3", temperature))).toBeNull();
    expect(valueColor({ thresholds: [] }, sensor("21", temperature))).toBeNull();
  });

  test("no number, no colour", () => {
    for (const state of ["unavailable", "unknown", "on", ""]) {
      expect(valueColor(usual, sensor(state, { device_class: "temperature" }))).toBeNull();
    }
    expect(valueColor(usual, undefined)).toBeNull();
  });

  test("a thermostat only has colours when somebody wants them", () => {
    const climate = { ...sensor("heat", { current_temperature: 24 }), entity_id: "climate.test" };
    expect(valueColor(usual, climate)).toBeNull();
    expect(valueColor({ thresholds: [{ from: 20, color: "#333333" }] }, climate)).toBe("#333333");
  });

  test("they are kept from the lowest to the highest", () => {
    const a = { from: 5, color: "#111111" };
    const b = { from: -2, color: "#222222" };
    expect(sortThresholds([a, b])).toEqual([b, a]);
  });
});
