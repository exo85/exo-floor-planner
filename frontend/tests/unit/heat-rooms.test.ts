import { describe, expect, test } from "vitest";
import { roomKey } from "../../src/core/energy.ts";
import { HEAT_KINDS, heatMap, type HeatKind, type HeatRoom } from "../../src/core/heat.ts";
import { emptyPlan, updateFloor } from "../../src/core/ops.ts";
import { MEASURES, type Measure, type Plan } from "../../src/core/types.ts";
import type { HomeAssistant } from "../../src/data/hass.ts";
import type { RoomSensors } from "../../src/data/room-sensors.ts";
import { planRooms, readHeat } from "../../src/heat/rooms.ts";
import { heatText, scaleWords } from "../../src/heat/text.ts";
import { room } from "./core/helpers.ts";

const plan: Plan = (() => {
  const empty = emptyPlan("Home", "Ground floor");
  return updateFloor(empty, empty.floors[0]!.id, (f) => ({
    ...f,
    rooms: [
      room("kitchen", [
        [0, 0],
        [4, 0],
        [4, 5],
        [0, 5],
      ]),
      {
        ...room("closet", [
          [4, 0],
          [6, 0],
          [6, 2],
          [4, 2],
        ]),
        name: "",
      },
    ],
  }));
})();
const key = (id: string): string => roomKey(plan.floors[0]!.id, id);

const hassWith = (states: Record<string, [string, string, string]>): HomeAssistant =>
  ({
    states: Object.fromEntries(
      Object.entries(states).map(([id, [state, device_class, unit_of_measurement]]) => [
        id,
        { entity_id: id, state, attributes: { device_class, unit_of_measurement } },
      ]),
    ),
  }) as unknown as HomeAssistant;

const sensorsWith = (measure: Measure, ids: Record<string, string[]>): RoomSensors => ({
  parts: new Map([["sensor.circuit", ["sensor.oven"]]]),
  rooms: new Map(
    ["kitchen", "closet"].map((id) => [
      key(id),
      Object.fromEntries(MEASURES.map((m) => [m, m === measure ? (ids[id] ?? []) : []])) as Record<
        Measure,
        string[]
      >,
    ]),
  ),
});

describe("the rooms of a plan", () => {
  test("have a size and the name of their floor", () => {
    expect(planRooms(plan)).toEqual([
      {
        key: key("kitchen"),
        floorId: plan.floors[0]!.id,
        roomId: "kitchen",
        name: "kitchen",
        floor: "Ground floor",
        area: 20,
      },
      {
        key: key("closet"),
        floorId: plan.floors[0]!.id,
        roomId: "closet",
        name: "",
        floor: "Ground floor",
        area: 4,
      },
    ]);
  });

  test("get their colours from their sensors", () => {
    const hass = hassWith({ "sensor.a": ["26", "temperature", "°C"] });
    const map = readHeat(
      "temperature",
      plan,
      hass,
      sensorsWith("temperature", { kitchen: ["sensor.a"] }),
      null,
    );
    expect(map.rooms.get(key("kitchen"))).toMatchObject({ value: 26, t: 1 });
    expect(map.rooms.get(key("closet"))).toMatchObject({ value: null, problem: null, t: null });
  });

  test("use the scale of the plan", () => {
    const hass = hassWith({ "sensor.a": ["26", "temperature", "°C"] });
    const own = { ...plan, heat: { temperature: { from: 20, to: 32 } } };
    const map = readHeat(
      "temperature",
      own,
      hass,
      sensorsWith("temperature", { kitchen: ["sensor.a"] }),
      null,
    );
    expect(map.rooms.get(key("kitchen"))!.t).toBe(0);
  });

  test("do not count a device twice when its circuit is measured as well", () => {
    const hass = hassWith({
      "sensor.circuit": ["900", "power", "W"],
      "sensor.oven": ["0.8", "power", "kW"],
    });
    const sensors = sensorsWith("power", { kitchen: ["sensor.circuit"], closet: ["sensor.oven"] });
    const map = readHeat("power", plan, hass, sensors, null);
    expect(map.rooms.get(key("kitchen"))!.value).toBe(100);
    expect(map.rooms.get(key("closet"))!.value).toBe(800);
  });

  test("a chosen circuit counts as it is", () => {
    const hass = hassWith({
      "sensor.circuit": ["900", "power", "W"],
      "sensor.oven": ["800", "power", "W"],
    });
    const chosen = updateFloor(plan, plan.floors[0]!.id, (f) => ({
      ...f,
      rooms: f.rooms.map((r) =>
        r.id === "kitchen" ? { ...r, sensors: { power: ["sensor.circuit"] } } : r,
      ),
    }));
    const sensors = sensorsWith("power", { kitchen: ["sensor.circuit"] });
    expect(readHeat("power", chosen, hass, sensors, null).rooms.get(key("kitchen"))!.value).toBe(
      900,
    );
  });

  test("energy comes from what was counted, and until then nobody knows", () => {
    const sensors = sensorsWith("energy", { kitchen: ["sensor.oven"], closet: ["sensor.new"] });
    const hass = hassWith({});
    const before = readHeat("efficiency", plan, hass, sensors, null);
    expect(before.rooms.get(key("kitchen"))!.value).toBeNull();
    const counted = new Map([
      ["sensor.oven", 40],
      ["sensor.new", null],
    ]);
    const map = readHeat("efficiency", plan, hass, sensors, counted);
    expect(map.typical).toBe(2);
    expect(map.rooms.get(key("kitchen"))).toMatchObject({ value: 40, shown: 1, t: 0 });
    expect(map.rooms.get(key("closet"))).toMatchObject({ value: null, silent: 1, t: null });
  });
});

describe("values in words", () => {
  const say = (kind: HeatKind, value: number, shown = value, fahrenheit = false): string | null =>
    heatText(
      kind,
      { value, shown, t: 0, problem: null, silent: 0 },
      { language: "en", fahrenheit },
    );

  test("each kind has its unit", () => {
    expect(say("temperature", 21.44)).toBe("21.4 °C");
    expect(say("temperature", 20, 20, true)).toBe("68 °F");
    expect(say("difference", 22, 1.23)).toBe("+1.2 °C");
    expect(say("difference", 19, -2)).toBe("−2 °C");
    expect(say("difference", 21, 0.01)).toBe("±0 °C");
    expect(say("difference", 21, 1, true)).toBe("+1.8 °F");
    expect(say("humidity", 46.4)).toBe("46 %");
    expect(say("co2", 1240)).toBe("1,240 ppm");
    expect(say("air", 2)).toBe("poor");
    expect(say("power", 1240)).toBe("1.24 kW");
    expect(say("efficiency", 38, 2.44)).toBe("38 kWh · 2.4×");
    expect(say("efficiency", 380, 14.2)).toBe("380 kWh · 14×");
  });

  test("without a value, one reads why", () => {
    const none: HeatRoom = { value: null, shown: null, t: null, problem: null, silent: 0 };
    expect(heatText("co2", none, {})).toBeNull();
    expect(heatText("co2", { ...none, problem: "unavailable" }, {})).toBe("not available");
    expect(heatText("efficiency", { ...none, value: 0 }, { language: "en" })).toBe("0 kWh");
    // It has a temperature, but nothing to compare it with.
    expect(heatText("difference", { ...none, value: 21 }, {})).toBeNull();
  });

  test("every legend has words for its ends", () => {
    for (const kind of HEAT_KINDS) {
      const words = scaleWords(heatMap(kind, []), { language: "en" });
      expect(words.length, kind).toBeGreaterThan(1);
      expect(words.join(), kind).not.toMatch(/NaN|undefined|null/);
    }
    const words = (kind: HeatKind, fahrenheit = false): string[] =>
      scaleWords(heatMap(kind, []), { language: "en", fahrenheit });
    expect(words("temperature")).toEqual(["16 °C", "21 °C", "26 °C"]);
    expect(words("temperature", true)).toEqual(["61 °F", "70 °F", "79 °F"]);
    expect(words("difference")).toEqual(["−4 °C", "±0 °C", "+4 °C"]);
    expect(words("co2")).toEqual(["600 ppm", "1,300 ppm", "2,000 ppm"]);
    expect(words("power")).toEqual(["0 W", "50 W", "100 W"]);
    expect(words("air")).toEqual(["good", "fair", "poor", "bad"]);
    expect(words("efficiency")).toEqual(["less", "average", "more"]);
  });
});
