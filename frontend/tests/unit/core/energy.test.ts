import { describe, expect, test } from "vitest";
import type { States } from "../../../src/core/device-state.ts";
import {
  countersOf,
  energyNow,
  energyText,
  energyUsed,
  powerText,
  readSetup,
  sensorsOf,
  wattsOf,
} from "../../../src/core/energy.ts";

/** Like Home Assistant 2026.12 sends it. */
const PREFS = {
  energy_sources: [
    {
      type: "grid",
      stat_energy_from: "sensor.grid_in",
      stat_energy_to: "sensor.grid_out",
      stat_cost: null,
      stat_rate: "sensor.grid_power",
    },
    { type: "solar", stat_energy_from: "sensor.sun", stat_rate: "sensor.sun_power", name: "Roof" },
    {
      type: "battery",
      stat_energy_from: "sensor.battery_out",
      stat_energy_to: "sensor.battery_in",
      stat_rate: "sensor.battery_power",
      stat_soc: "sensor.battery_level",
    },
    { type: "gas", stat_energy_from: "sensor.gas" },
  ],
  device_consumption: [
    { stat_consumption: "sensor.kitchen", stat_rate: "sensor.kitchen_power", name: "Kitchen" },
    {
      stat_consumption: "sensor.oven",
      stat_rate: "sensor.oven_power",
      included_in_stat: "sensor.kitchen",
    },
    { stat_consumption: "sensor.washer" },
  ],
  device_consumption_water: [{ stat_consumption: "sensor.water" }],
};
const setup = readSetup(PREFS);

const power = (values: Record<string, number | string>): States =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      `sensor.${name}`,
      {
        entity_id: `sensor.${name}`,
        state: String(value),
        attributes: { unit_of_measurement: name.endsWith("level") ? "%" : "W" },
      },
    ]),
  );

describe("the energy settings of Home Assistant", () => {
  test("sources and devices, without gas and water", () => {
    expect(setup.sources.map((s) => [s.kind, s.id, s.name, s.level])).toEqual([
      ["grid", "sensor.grid_in", null, null],
      ["solar", "sensor.sun", "Roof", null],
      ["battery", "sensor.battery_out", null, "sensor.battery_level"],
    ]);
    expect(setup.sources[0]).toMatchObject({ from: ["sensor.grid_in"], to: ["sensor.grid_out"] });
    expect(setup.devices.map((d) => [d.id, d.power, d.partOf])).toEqual([
      ["sensor.kitchen", "sensor.kitchen_power", null],
      ["sensor.oven", "sensor.oven_power", "sensor.kitchen"],
      ["sensor.washer", null, null],
    ]);
    expect(setup.meter).toBeNull();
    expect(countersOf(setup)).toHaveLength(8);
    expect(sensorsOf(setup)).toHaveLength(6);
  });

  test("a battery with a counter for each direction, as the battery sees it", () => {
    const { sources } = readSetup({
      energy_sources: [
        {
          type: "battery",
          stat_energy_from_grid: "a:charged_from_grid",
          stat_energy_from_solar: "a:charged_from_sun",
          stat_energy_to_home: "a:to_home",
          stat_energy_to_grid: "a:to_grid",
        },
      ],
    });
    expect(sources).toMatchObject([
      { from: ["a:to_home", "a:to_grid"], to: ["a:charged_from_grid", "a:charged_from_sun"] },
    ]);
  });

  test("a meter for the whole home", () => {
    const { meter, sources } = readSetup({
      energy_sources: [{ type: "home", stat_energy_to: "sensor.all", stat_rate: "sensor.all_w" }],
    });
    expect(meter).toEqual({ id: "sensor.all", power: "sensor.all_w" });
    expect(sources).toEqual([]);
  });

  test.each([
    null,
    undefined,
    5,
    "x",
    [],
    {},
    { energy_sources: 5 },
    { energy_sources: [null, 5] },
  ])("nothing useful: %j", (raw) => {
    expect(readSetup(raw)).toEqual({ sources: [], devices: [], meter: null });
  });

  test("a source without anything to measure is left out", () => {
    const { sources } = readSetup({ energy_sources: [{ type: "grid", stat_energy_from: null }] });
    expect(sources).toEqual([]);
  });
});

describe("right now", () => {
  const sunny = power({
    grid_power: -1500,
    sun_power: 4000,
    battery_power: -1000,
    battery_level: 78,
    kitchen_power: 900,
    oven_power: 700,
  });

  test("the sun fills the battery, and the rest goes back", () => {
    const now = energyNow(setup, sunny);
    expect(now.used).toBe(1500);
    expect(now.mix).toEqual([{ kind: "solar", part: 1 }]);
    expect(now.sources.map((s) => [s.source.kind, s.watts, s.level])).toEqual([
      ["grid", -1500, null],
      ["solar", 4000, null],
      ["battery", -1000, 78],
    ]);
  });

  test("a device inside of another one is not counted twice", () => {
    const now = energyNow(setup, sunny);
    expect(now.devices.map((d) => [d.device.id, d.watts, d.own])).toEqual([
      ["sensor.kitchen", 900, 200],
      ["sensor.oven", 700, 700],
      ["sensor.washer", null, null],
    ]);
    expect([now.known, now.rest]).toEqual([900, 600]);
  });

  test("in the evening, from the battery and the grid", () => {
    const now = energyNow(
      setup,
      power({ grid_power: 300, sun_power: 0, battery_power: 900, battery_level: 40 }),
    );
    expect(now.used).toBe(1200);
    expect(now.mix).toEqual([
      { kind: "battery", part: 0.75 },
      { kind: "grid", part: 0.25 },
    ]);
    // None of the devices tells anything.
    expect([now.known, now.rest]).toEqual([null, 1200]);
  });

  test("when one source is silent, nobody knows what the home uses", () => {
    const states = power({
      grid_power: "unavailable",
      sun_power: 500,
      battery_power: 0,
      kitchen_power: 90,
    });
    const now = energyNow(setup, states);
    expect([now.used, now.rest, now.known]).toEqual([null, null, 90]);
    expect(now.sources[0]!.watts).toBeNull();
  });

  test("a meter for the home knows better than a sum", () => {
    const withMeter = { ...setup, meter: { id: "sensor.all", power: "sensor.all_power" } };
    expect(energyNow(withMeter, { ...sunny, ...power({ all_power: 1420 }) }).used).toBe(1420);
    // It does not answer: the sum is still there.
    expect(energyNow(withMeter, sunny).used).toBe(1500);
  });

  test("a counter without a sensor for right now uses the average of the last minutes", () => {
    const now = energyNow(setup, sunny, new Map([["sensor.washer", 120]]));
    expect(now.devices[2]).toMatchObject({ watts: 120, own: 120 });
    // A sensor that exists and is silent is not replaced.
    const silent = energyNow(
      setup,
      power({ kitchen_power: "unknown" }),
      new Map([["sensor.kitchen", 5]]),
    );
    expect(silent.devices[0]!.watts).toBeNull();
  });

  test.each([
    ["1.5", "kW", 1500],
    ["250", "W", 250],
    ["-0.2", "kW", -200],
    ["3000", "mW", 3],
    ["unavailable", "W", null],
    ["", "W", null],
    ["12", "kWh", null],
    ["12", undefined, null],
  ])("%s %s", (state, unit_of_measurement, watts) => {
    expect(wattsOf({ entity_id: "sensor.x", state, attributes: { unit_of_measurement } })).toBe(
      watts,
    );
  });
});

describe("some days", () => {
  test("a sunny day: most of it was from the own roof", () => {
    const used = energyUsed(
      setup,
      new Map<string, number | null>([
        ["sensor.grid_in", 2],
        ["sensor.grid_out", 6],
        ["sensor.sun", 20],
        ["sensor.battery_out", 3],
        ["sensor.battery_in", 4],
        ["sensor.kitchen", 5],
        ["sensor.oven", 3],
        ["sensor.washer", null],
      ]),
    );
    expect(used.used).toBe(15);
    expect(used.mix.map((m) => [m.kind, Math.round(m.part * 15)])).toEqual([
      ["solar", 10],
      ["battery", 3],
      ["grid", 2],
    ]);
    expect(used.devices.map((d) => [d.kwh, d.own])).toEqual([
      [5, 2],
      [3, 3],
      [null, null],
    ]);
    expect(used.rest).toBe(10);
    expect([used.from.solar, used.to.solar, used.to.grid]).toEqual([20, null, 6]);
  });

  test("a battery that was filled from the grid", () => {
    const used = energyUsed(
      setup,
      new Map([
        ["sensor.grid_in", 10],
        ["sensor.grid_out", 0],
        ["sensor.battery_in", 4],
        ["sensor.battery_out", 3],
        ["sensor.sun", 1],
      ]),
    );
    expect(used.used).toBe(10);
    expect(used.mix.map((m) => [m.kind, Math.round(m.part * 10)])).toEqual([
      ["battery", 3],
      ["grid", 7],
    ]);
  });

  test("one counter is missing: what is known stays, but there is no wrong sum", () => {
    const used = energyUsed(
      setup,
      new Map<string, number | null>([
        ["sensor.grid_in", null],
        ["sensor.grid_out", 1],
        ["sensor.sun", 9],
        ["sensor.battery_out", 2],
        ["sensor.battery_in", 3],
        ["sensor.kitchen", 4],
      ]),
    );
    expect([used.used, used.rest, used.mix]).toEqual([null, null, []]);
    expect(used.missing.map((s) => s.kind)).toEqual(["grid"]);
    expect([used.from.solar, used.from.grid, used.to.grid]).toEqual([9, null, 1]);
    expect(used.devices[0]!.kwh).toBe(4);
  });

  test("without any counter, nothing is claimed", () => {
    const used = energyUsed(setup, new Map());
    expect([used.used, used.rest, used.mix]).toEqual([null, null, []]);
  });
});

test("numbers that people can read", () => {
  expect([0, 7.6, 640, 999.7, 1240, 9994, 11_500, -1500].map((w) => powerText(w, "en"))).toEqual([
    "0 W",
    "8 W",
    "640 W",
    "1 kW",
    "1.24 kW",
    "9.99 kW",
    "11.5 kW",
    "1.5 kW",
  ]);
  expect([0.351, 12.44, 310.4].map((v) => energyText(v, "en"))).toEqual([
    "0.35 kWh",
    "12.4 kWh",
    "310 kWh",
  ]);
  expect(powerText(1240, "de")).toBe("1,24 kW");
});
