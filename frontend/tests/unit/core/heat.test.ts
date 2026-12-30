import { describe, expect, test } from "vitest";
import { luminance, parseHex } from "../../../src/core/colors.ts";
import type { EntityState } from "../../../src/core/entity-state.ts";
import {
  changeRange,
  HEAT_KINDS,
  heatColor,
  heatMap,
  heatStops,
  measured,
  measureOf,
  rangeAtHome,
  roomReading,
  type HeatKind,
  type RoomIn,
} from "../../../src/core/heat.ts";

const sensor = (
  state: string,
  device_class: string,
  unit_of_measurement?: string,
): EntityState => ({
  entity_id: "sensor.test",
  state,
  attributes: { device_class, unit_of_measurement },
});
const states = (...all: EntityState[]): Record<string, EntityState> =>
  Object.fromEntries(all.map((s, i) => [`sensor.s${i}`, s]));
const ids = (n: number): string[] => Array.from({ length: n }, (_, i) => `sensor.s${i}`);

const rooms = (values: Record<string, number | null>, area = 10): RoomIn[] =>
  Object.entries(values).map(([key, value]) => ({
    key,
    area,
    reading: { value, problem: null, silent: 0 },
  }));
const at = (kind: HeatKind, values: Record<string, number | null>, key: string): number | null =>
  heatMap(kind, rooms(values)).rooms.get(key)!.t;

describe("what a sensor measures", () => {
  test.each([
    ["temperature", "temperature"],
    ["humidity", "humidity"],
    ["carbon_dioxide", "co2"],
    ["pm25", "air"],
    ["volatile_organic_compounds_parts", "air"],
    ["aqi", "air"],
    ["power", "power"],
    ["energy", "energy"],
    ["battery", null],
    ["power_factor", null],
  ])("%s is %s", (device_class, measure) => {
    expect(measureOf(sensor("1", device_class))).toBe(measure);
  });

  test("units become the ones of the plan", () => {
    expect(measured("temperature", sensor("68", "temperature", "°F"))).toBeCloseTo(20);
    expect(measured("temperature", sensor("20", "temperature", "°C"))).toBe(20);
    expect(measured("power", sensor("1.2", "power", "kW"))).toBeCloseTo(1200);
    expect(measured("humidity", sensor("46", "humidity", "%"))).toBe(46);
  });

  test("a thermostat measures in the unit of the home", () => {
    const thermostat: EntityState = {
      entity_id: "climate.test",
      state: "heat",
      attributes: { current_temperature: 68 },
    };
    expect(measureOf(thermostat)).toBe("temperature");
    expect(measured("temperature", thermostat, "°F")).toBeCloseTo(20);
    expect(measured("temperature", { ...thermostat, state: "unavailable" }, "°F")).toBeNull();
    expect(measureOf({ ...thermostat, attributes: {} })).toBeNull();
  });

  test("air becomes a level from 0, good, to 3, bad", () => {
    const pm = (v: string): number | null => measured("air", sensor(v, "pm25", "µg/m³"));
    expect(["5", "20", "40", "80"].map(pm)).toEqual([0, 1, 2, 3]);
    const voc = (v: string, unit: string): number | null =>
      measured("air", sensor(v, "volatile_organic_compounds_parts", unit));
    expect([voc("300", "ppb"), voc("0.3", "ppm")]).toEqual([1, 1]);
    // The other way to write micro, and milligrams.
    expect(measured("air", sensor("20", "pm25", "μg/m³"))).toBe(1);
    expect(measured("air", sensor("0.02", "pm25", "mg/m³"))).toBe(1);
  });

  test("a value or unit that nobody understands is not 0", () => {
    expect(measured("temperature", sensor("", "temperature", "°C"))).toBeNull();
    expect(measured("temperature", sensor("unavailable", "temperature", "°C"))).toBeNull();
    expect(measured("power", sensor("5", "power", "parsec"))).toBeNull();
    expect(measured("air", sensor("5", "pm25", "parsec"))).toBeNull();
  });
});

describe("one value for a room", () => {
  const temperature = (v: string): EntityState => sensor(v, "temperature", "°C");

  test("temperatures and humidity are averages", () => {
    const all = states(temperature("20"), temperature("23"));
    expect(roomReading("temperature", ids(2), all)).toEqual({
      value: 21.5,
      problem: null,
      silent: 0,
    });
  });

  test("of CO2 and air, the worst one counts", () => {
    const co2 = states(
      sensor("600", "carbon_dioxide", "ppm"),
      sensor("1400", "carbon_dioxide", "ppm"),
    );
    expect(roomReading("co2", ids(2), co2).value).toBe(1400);
    const air = states(sensor("5", "pm25", "µg/m³"), sensor("160", "aqi"));
    expect(roomReading("air", ids(2), air).value).toBe(3);
  });

  test("power is the sum, and a sensor that is named twice counts once", () => {
    const all = states(sensor("100", "power", "W"), sensor("0.5", "power", "kW"));
    expect(roomReading("power", [...ids(2), "sensor.s0"], all).value).toBe(600);
  });

  test("a sensor that says nothing is not 0, and is told", () => {
    const all = states(temperature("20"), temperature("unavailable"));
    expect(roomReading("temperature", ids(2), all)).toEqual({
      value: 20,
      problem: null,
      silent: 1,
    });
    expect(roomReading("temperature", ["sensor.s1"], all)).toEqual({
      value: null,
      problem: "unavailable",
      silent: 1,
    });
    expect(roomReading("temperature", ["sensor.gone"], all).problem).toBe("missing");
  });

  test("a room without sensors has no value and no problem", () => {
    expect(roomReading("co2", [], {})).toEqual({ value: null, problem: null, silent: 0 });
  });
});

describe("colours of a map", () => {
  test("a comfortable temperature is in the middle, and nothing goes past the ends", () => {
    const values = { cold: 5, cool: 18.5, good: 21, hot: 40, none: null };
    expect(at("temperature", values, "good")).toBeCloseTo(0);
    expect(at("temperature", values, "cool")).toBeCloseTo(-0.5);
    expect(at("temperature", values, "cold")).toBe(-1);
    expect(at("temperature", values, "hot")).toBe(1);
    expect(at("temperature", values, "none")).toBeNull();
  });

  test("own scales replace the usual ones", () => {
    const map = heatMap("temperature", rooms({ a: 24 }), { from: 20, to: 24 });
    expect(map.scale).toMatchObject({ from: 20, to: 24 });
    expect(map.rooms.get("a")!.t).toBe(1);
  });

  test("differences are to the middle one of all rooms, so a cold garage changes little", () => {
    const map = heatMap("difference", rooms({ garage: 5, a: 20, b: 21, c: 22, d: 23 }));
    expect(map.typical).toBe(21);
    expect(map.rooms.get("c")).toMatchObject({ value: 22, shown: 1, t: 0.25 });
    expect(map.rooms.get("garage")!.t).toBe(-1);
  });

  test("one room alone has no difference", () => {
    const map = heatMap("difference", rooms({ a: 20, b: null }));
    expect(map.rooms.get("a")!.t).toBeNull();
    expect(map.typical).toBeNull();
  });

  test("dry and damp are the two ends of humidity", () => {
    const values = { dry: 30, good: 50, damp: 70 };
    expect(["dry", "good", "damp"].map((k) => at("humidity", values, k))).toEqual([-1, 0, 1]);
  });

  test("the scale of power ends at a round number above the room that needs most", () => {
    const top = (watts: number): number => heatMap("power", rooms({ a: watts, b: 0 })).scale.to;
    expect([0, 3, 100, 101, 640, 1930, 12000].map(top)).toEqual([
      100, 100, 100, 150, 750, 2000, 15000,
    ]);
    // Solar cells on a roof do not make a scale upside down.
    expect(at("power", { a: -500, b: 50 }, "a")).toBe(0);
  });

  test("a room that needs much energy for its size stands out", () => {
    const small: RoomIn = {
      key: "small",
      area: 5,
      reading: { value: 20, problem: null, silent: 0 },
    };
    const large: RoomIn = {
      key: "large",
      area: 45,
      reading: { value: 30, problem: null, silent: 0 },
    };
    const map = heatMap("efficiency", [small, large]);
    // 50 kWh on 50 square metres
    expect(map.typical).toBe(1);
    expect(map.rooms.get("small")).toMatchObject({ value: 20, shown: 4, t: 1 });
    expect(map.rooms.get("large")!.shown).toBeCloseTo(0.667, 2);
    expect(map.rooms.get("large")!.t).toBeLessThan(0);
  });

  test("a home that used nothing has no rooms that use too much", () => {
    const map = heatMap("efficiency", rooms({ a: 0, b: 0 }));
    expect(map.rooms.get("a")).toMatchObject({ value: 0, t: null });
  });

  test("from one end to the other, colours only get lighter or only darker", () => {
    for (const dark of [false, true]) {
      for (const kind of HEAT_KINDS) {
        if (kind === "air") continue;
        const brightness = (t: number): number => luminance(parseHex(heatColor(kind, t, dark)));
        const arms = heatMap(kind, []).scale.shape === "two" ? [1, -1] : [1];
        for (const arm of arms) {
          const row = [0, 0.25, 0.5, 0.75, 1].map((t) => brightness(t * arm));
          const sorted = [...row].sort((a, b) => (dark ? a - b : b - a));
          expect(row, `${kind} ${dark ? "dark" : "light"} ${arm}`).toEqual(sorted);
          expect(new Set(row).size).toBe(row.length);
        }
      }
    }
  });

  test("the legend has the same colours as the rooms", () => {
    const stops = heatStops("temperature", false);
    expect(stops[0]).toBe(heatColor("temperature", -1, false));
    expect(stops[stops.length - 1]).toBe(heatColor("temperature", 1, false));
    expect(heatStops("air", false)).toHaveLength(4);
    expect(heatStops("air", false)[3]).toBe(heatColor("air", 1, false));
  });
});

describe("own colours for a heat map", () => {
  test("are typed in the degrees of the home, and stored in °C", () => {
    expect(rangeAtHome("temperature", { from: 16, to: 26 }, true)).toEqual({
      from: 60.8,
      to: 78.8,
    });
    expect(rangeAtHome("temperature", { from: 16, to: 26 }, false)).toEqual({ from: 16, to: 26 });
    // A difference has no 32 to add.
    expect(rangeAtHome("difference", { from: -5, to: 5 }, true)).toEqual({ from: -9, to: 9 });
    expect(rangeAtHome("co2", { from: 600, to: 2000 }, true)).toEqual({ from: 600, to: 2000 });

    const warm = changeRange("temperature", { from: 16, to: 26 }, "to", 86, true);
    expect(warm.from).toBe(16);
    expect(warm.to).toBeCloseTo(30);
    expect(changeRange("difference", { from: -5, to: 5 }, "from", -18, true).from).toBeCloseTo(-10);
  });

  test("never end before they begin", () => {
    expect(changeRange("humidity", { from: 30, to: 70 }, "from", 40, false)).toEqual({
      from: 40,
      to: 70,
    });
    expect(changeRange("humidity", { from: 30, to: 70 }, "from", 80, false)).toEqual({
      from: 80,
      to: 120,
    });
    expect(changeRange("humidity", { from: 30, to: 70 }, "to", 30, false)).toEqual({
      from: -10,
      to: 30,
    });
  });
});
