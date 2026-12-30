import { describe, expect, test } from "vitest";
import { readSetup, type EnergySetup } from "../../src/core/energy.ts";
import { addDevice, emptyPlan, updateFloor } from "../../src/core/ops.ts";
import type { Plan } from "../../src/core/types.ts";
import { completeSetup, loadSetup, powerSensorOf } from "../../src/data/energy.ts";
import type { HomeAssistant } from "../../src/data/hass.ts";
import {
  findSpots,
  loadAverages,
  loadCounted,
  loadOutsideNames,
  nameOf,
  sharedWords,
} from "../../src/energy/questions.ts";

type Sensor = readonly [id: string, deviceClass: string, device?: string];

function home(
  sensors: readonly Sensor[],
  answer: (message: Record<string, unknown>) => unknown = () => {
    throw new Error("unknown command");
  },
): HomeAssistant {
  return {
    states: Object.fromEntries(
      sensors.map(([id, device_class]) => [
        id,
        { entity_id: id, state: "1", attributes: { device_class, friendly_name: `Name of ${id}` } },
      ]),
    ),
    entities: Object.fromEntries(
      sensors.map(([id, , device_id]) => [id, { entity_id: id, device_id: device_id ?? null }]),
    ),
    devices: {
      washer: {
        id: "washer",
        name: "WM 3000",
        name_by_user: "Washing machine",
        area_id: "utility",
      },
      strip: { id: "strip", name: "Power strip" },
    },
    callWS: async (message: Record<string, unknown>) => answer(message),
  } as unknown as HomeAssistant;
}

const setupOf = (...devices: string[]): EnergySetup =>
  readSetup({ device_consumption: devices.map((stat_consumption) => ({ stat_consumption })) });

describe("sensors that nobody chose in Home Assistant", () => {
  const strip = home([
    ["sensor.strip_1_energy", "energy", "strip"],
    ["sensor.strip_1_power", "power", "strip"],
    ["sensor.strip_2_energy", "energy", "strip"],
    ["sensor.strip_2_power", "power", "strip"],
    ["sensor.strip_all", "energy", "strip"],
    ["sensor.washer_total", "energy", "washer"],
    ["sensor.washer_w", "power", "washer"],
    ["sensor.washer_factor", "power_factor", "washer"],
    ["sensor.alone", "energy"],
  ]);

  test("the power next to the counter, or with the most similar name", () => {
    expect(powerSensorOf(strip, "sensor.washer_total")).toBe("sensor.washer_w");
    expect(powerSensorOf(strip, "sensor.strip_2_energy")).toBe("sensor.strip_2_power");
    expect(powerSensorOf(strip, "sensor.strip_all")).toBeNull();
    expect(powerSensorOf(strip, "sensor.alone")).toBeNull();
  });

  test("never guessed for the grid and a battery: which direction is above 0?", () => {
    const hass = home([
      ["sensor.box_in", "energy", "box"],
      ["sensor.box_power", "power", "box"],
      ["sensor.box_level", "battery", "box"],
      ["sensor.sun_total", "energy", "roof"],
      ["sensor.sun_power", "power", "roof"],
    ]);
    const { sources } = completeSetup(
      hass,
      readSetup({
        energy_sources: [
          { type: "battery", stat_energy_from: "sensor.box_in" },
          { type: "solar", stat_energy_from: "sensor.sun_total" },
        ],
      }),
    );
    expect(sources.map((s) => [s.kind, s.power, s.level])).toEqual([
      ["battery", null, "sensor.box_level"],
      ["solar", "sensor.sun_power", null],
    ]);
  });

  test("a Home Assistant without energy settings", async () => {
    expect(await loadSetup(home([]))).toEqual({ sources: [], devices: [], meter: null });
  });
});

describe("the average of the last minutes", () => {
  const setup = readSetup({
    energy_sources: [
      { type: "grid", stat_energy_from: "sensor.in", stat_energy_to: "sensor.out" },
      { type: "solar", stat_energy_from: "sensor.sun", stat_rate: "sensor.sun_w" },
    ],
    device_consumption: [{ stat_consumption: "sensor.fridge" }, { stat_consumption: "sensor.new" }],
  });

  test("only for what has no sensor for right now", async () => {
    let asked: unknown;
    const hass = home([], (message) => {
      asked = message["statistic_ids"];
      return {
        "sensor.in": [
          { start: 0, change: 0.5 },
          { start: 1, change: 0.01 },
        ],
        "sensor.out": [{ start: 1, change: 0.05 }],
        "sensor.fridge": [{ start: 1, change: 0.005 }],
        "sensor.new": [{ start: 1, change: null }],
      };
    });
    const averages = await loadAverages(hass, setup);
    expect(asked).toEqual(["sensor.in", "sensor.out", "sensor.fridge", "sensor.new"]);
    expect([...averages].map(([id, w]) => [id, Math.round(w)])).toEqual([
      ["sensor.in", -480],
      ["sensor.fridge", 60],
    ]);
  });

  test("one direction is missing: nobody knows, instead of a wrong number", async () => {
    const hass = home([], () => ({ "sensor.in": [{ start: 1, change: 0.01 }] }));
    expect((await loadAverages(hass, setup)).size).toBe(0);
    expect((await loadAverages(home([]), setup)).size).toBe(0);
  });
});

test("how much each counter went up, one question for each", async () => {
  const hass = home([], ({ statistic_id }) => {
    if (statistic_id === "sensor.a") return { change: 1.25 };
    if (statistic_id === "sensor.b") return { change: null };
    if (statistic_id === "sensor.back") return { change: -14.4 };
    if (statistic_id === "sensor.round") return { change: -0.0000001 };
    throw new Error("no such statistic");
  });
  const ids = ["sensor.a", "sensor.b", "sensor.c", "sensor.back", "sensor.round"];
  const counted = await loadCounted(hass, setupOf(...ids), 0);
  expect([...counted]).toEqual([
    ["sensor.a", 1.25],
    ["sensor.b", null],
    ["sensor.c", null],
    // It can not have used less than nothing.
    ["sensor.back", null],
    ["sensor.round", 0],
  ]);
});

test("names that people use", async () => {
  const hass = home(
    [
      ["sensor.washer_total", "energy", "washer"],
      ["sensor.strip_1", "energy", "strip"],
      ["sensor.strip_2", "energy", "strip"],
    ],
    () => [{ statistic_id: "power:company", name: "From my provider" }],
  );
  const setup = setupOf("sensor.washer_total", "sensor.strip_1", "sensor.strip_2", "power:company");
  const outside = await loadOutsideNames(hass, setup);
  const names = setup.devices.map((d) => nameOf(hass, d, setup, outside));
  expect(names).toEqual([
    "Washing machine",
    "Name of sensor.strip_1",
    "Name of sensor.strip_2",
    "From my provider",
  ]);
  expect(nameOf(hass, { ...setup.devices[0]!, name: "Washer" }, setup, outside)).toBe("Washer");
});

test.each([
  ["Dishwasher energy", "Dishwasher power", "Dishwasher"],
  ["Waschmaschine Energie gesamt", "Waschmaschine Leistung", "Waschmaschine"],
  ["Heat pump - Energy", "Heat pump - Power", "Heat pump"],
  ["Energy", "Power", ""],
  ["TV", "TV", "TV"],
])("%s and %s are the same thing", (a, b, name) => {
  expect(sharedWords(a, b)).toBe(name);
});

describe("where everything is", () => {
  const hass = home([
    ["sensor.washer_total", "energy", "washer"],
    ["switch.washer", "outlet", "washer"],
    ["sensor.oven", "energy"],
    ["sensor.dryer", "energy", "dryer"],
    ["sensor.nowhere", "energy"],
  ]);
  hass.entities!["sensor.dryer"]!.area_id = "utility";

  let plan: Plan = emptyPlan("Home", "Ground floor");
  const floorId = plan.floors[0]!.id;
  plan = updateFloor(plan, floorId, (f) => ({
    ...f,
    rooms: [
      {
        id: "r1",
        name: "Utility room",
        name_at: null,
        area_id: "utility",
        points: [
          [0, 0],
          [4, 0],
          [4, 4],
          [0, 4],
        ],
        floor_material: "tile",
        floor_color: null,
        floor_turn: 0,
        wall_material: "paint",
        wall_color: null,
        wall_turn: 0,
        sensors: {},
      },
    ],
    furniture: [
      piece("f1", "oven", 3, 1, "sensor.oven"),
      piece("f2", "battery", 1, 3, null),
      piece("f3", "inverter", 2, 3, null),
    ],
  }));
  plan = updateFloor(plan, floorId, (f) => addDevice(f, "switch.washer", [1, 1], null).floor);

  const setup = readSetup({
    energy_sources: [
      { type: "battery", stat_energy_from: "sensor.battery_out" },
      { type: "solar", stat_energy_from: "sensor.sun" },
      { type: "grid", stat_energy_from: "sensor.grid" },
    ],
    device_consumption: [
      { stat_consumption: "sensor.washer_total" },
      { stat_consumption: "sensor.oven" },
      { stat_consumption: "sensor.dryer" },
      { stat_consumption: "sensor.nowhere" },
    ],
  });
  const spots = findSpots(plan, hass, setup);

  test("the switch of the same device, linked furniture, or the room of its area", () => {
    expect(spots.get("sensor.washer_total")).toMatchObject({ at: [1, 1], placeId: null });
    expect(spots.get("sensor.oven")).toMatchObject({ at: [3, 1], placeId: null });
    expect(spots.get("sensor.dryer")).toMatchObject({ placeId: "r1", floorId });
    expect(spots.has("sensor.nowhere")).toBe(false);
  });

  test("sources are at furniture that says what it is", () => {
    expect(spots.get("sensor.battery_out")).toMatchObject({ at: [1, 3] });
    expect(spots.get("sensor.sun")).toMatchObject({ at: [2, 3] });
    expect(spots.has("sensor.grid")).toBe(false);
  });

  test("the power comes in where somebody has put the connection, whatever a sensor says", () => {
    const connected = updateFloor(plan, floorId, (f) => ({
      ...addDevice(f, "sensor.grid", [0.5, 0.5], null).floor,
      furniture: [...f.furniture, piece("f4", "grid_connection", -2, 5, null)],
    }));
    expect(findSpots(connected, hass, setup).get("sensor.grid")).toMatchObject({ at: [-2, 5] });
  });
});

function piece(id: string, type: string, x: number, y: number, entity: string | null) {
  return {
    id,
    type,
    x,
    y,
    w: 0.6,
    d: 0.6,
    h: 0.9,
    z: 0,
    rotation: 0,
    color: null,
    wood_color: null,
    part_colors: {},
    doors: null,
    drawers: null,
    drawers_at: null,
    door_entities: [],
    light: null,
    entity,
  };
}
