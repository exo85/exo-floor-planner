import { describe, expect, test } from "vitest";
import { NO_ENERGY, readSetup, roomKey, type EnergySetup } from "../../src/core/energy.ts";
import { addDevice, emptyPlan, updateFloor } from "../../src/core/ops.ts";
import type { Measure, Plan, Room } from "../../src/core/types.ts";
import type { HomeAssistant } from "../../src/data/hass.ts";
import { findRoomSensors, partValues } from "../../src/data/room-sensors.ts";
import { room } from "./core/helpers.ts";

interface Entity {
  readonly area?: string;
  readonly device?: string;
  readonly class?: string;
  readonly hidden?: boolean;
  readonly entity_category?: "diagnostic";
  readonly more?: Record<string, unknown>;
}

function home(
  entities: Record<string, Entity>,
  areas: Record<string, object> = {},
  devices: Record<string, string> = {},
): HomeAssistant {
  return {
    states: Object.fromEntries(
      Object.entries(entities).map(([id, e]) => [
        id,
        { entity_id: id, state: "1", attributes: { device_class: e.class, ...e.more } },
      ]),
    ),
    entities: Object.fromEntries(
      Object.entries(entities).map(([id, e]) => [
        id,
        {
          entity_id: id,
          area_id: e.area ?? null,
          device_id: e.device ?? null,
          hidden: e.hidden,
          entity_category: e.entity_category ?? null,
        },
      ]),
    ),
    areas: Object.fromEntries(
      Object.entries(areas).map(([id, more]) => [id, { area_id: id, name: id, ...more }]),
    ),
    devices: Object.fromEntries(
      Object.entries(devices).map(([id, area_id]) => [id, { id, area_id }]),
    ),
  } as unknown as HomeAssistant;
}

/** A kitchen from 0 to 4 metres, and an office from 4 to 8. */
function planWith(sensors: Partial<Record<"kitchen" | "office", Room["sensors"]>> = {}): Plan {
  const plan = emptyPlan("Home", "Ground floor");
  const square = (id: "kitchen" | "office", x: number): Room => ({
    ...room(id, [
      [x, 0],
      [x + 4, 0],
      [x + 4, 4],
      [x, 4],
    ]),
    area_id: id,
    sensors: sensors[id] ?? {},
  });
  return updateFloor(plan, plan.floors[0]!.id, (f) => ({
    ...f,
    rooms: [square("kitchen", 0), square("office", 4)],
  }));
}
const place = (plan: Plan, entityId: string, x: number): Plan =>
  updateFloor(plan, plan.floors[0]!.id, (f) => addDevice(f, entityId, [x, 2]).floor);

const found = (
  hass: HomeAssistant,
  measure: Measure,
  {
    plan = planWith(),
    setup = NO_ENERGY,
    id = "kitchen",
  }: {
    plan?: Plan;
    setup?: EnergySetup;
    id?: string;
  } = {},
): readonly string[] =>
  findRoomSensors(hass, plan, setup).rooms.get(roomKey(plan.floors[0]!.id, id))![measure];

const setupOf = (...counters: string[]): EnergySetup =>
  readSetup({ device_consumption: counters.map((stat_consumption) => ({ stat_consumption })) });

describe("which sensors belong to a room", () => {
  test("the ones in its area, from the entity or from its device", () => {
    const hass = home(
      {
        "sensor.a_temperature": { area: "kitchen", class: "temperature" },
        "sensor.b_temperature": { device: "b", class: "temperature" },
        "sensor.c_temperature": { area: "office", class: "temperature" },
        "sensor.a_co2": { area: "kitchen", class: "carbon_dioxide" },
        "sensor.a_dust": { area: "kitchen", class: "pm25" },
        "light.a": { area: "kitchen" },
      },
      {},
      { b: "kitchen" },
    );
    expect(found(hass, "temperature")).toEqual(["sensor.a_temperature", "sensor.b_temperature"]);
    expect(found(hass, "temperature", { id: "office" })).toEqual(["sensor.c_temperature"]);
    expect(found(hass, "co2")).toEqual(["sensor.a_co2"]);
    expect(found(hass, "air")).toEqual(["sensor.a_dust"]);
    expect(found(hass, "humidity")).toEqual([]);
  });

  test("hidden ones and settings of devices do not count", () => {
    const hass = home({
      "sensor.hidden": { area: "kitchen", class: "temperature", hidden: true },
      "sensor.chip": { area: "kitchen", class: "temperature", entity_category: "diagnostic" },
    });
    expect(found(hass, "temperature")).toEqual([]);
  });

  test("what people chose wins, also when they chose none", () => {
    const hass = home({
      "sensor.a": { area: "kitchen", class: "temperature" },
      "sensor.b": { area: "office", class: "temperature" },
    });
    const plan = planWith({ kitchen: { temperature: ["sensor.b"] }, office: { temperature: [] } });
    expect(found(hass, "temperature", { plan })).toEqual(["sensor.b"]);
    expect(found(hass, "temperature", { plan, id: "office" })).toEqual([]);
  });

  test("then the sensor that Home Assistant has for the area", () => {
    const hass = home(
      {
        "sensor.a": { area: "kitchen", class: "temperature" },
        "sensor.b": { area: "kitchen", class: "temperature" },
        "sensor.gone_away": { class: "temperature" },
      },
      {
        kitchen: { temperature_entity_id: "sensor.b" },
        office: { temperature_entity_id: "sensor.deleted" },
      },
    );
    expect(found(hass, "temperature")).toEqual(["sensor.b"]);
    expect(found(hass, "temperature", { id: "office" })).toEqual([]);
  });

  test("then the ones that somebody placed in this room, no matter in which area they are", () => {
    const hass = home({
      "sensor.a": { area: "kitchen", class: "temperature" },
      "sensor.b": { area: "kitchen", class: "temperature" },
    });
    const plan = place(planWith(), "sensor.b", 6);
    expect(found(hass, "temperature", { plan, id: "office" })).toEqual(["sensor.b"]);
    // It is in the office, so it says nothing about the kitchen.
    expect(found(hass, "temperature", { plan })).toEqual(["sensor.a"]);
  });

  test("a plug that is warm says nothing about the room", () => {
    const hass = home(
      {
        "sensor.plug_temperature": { device: "plug", class: "temperature" },
        "sensor.plug_power": { device: "plug", class: "power" },
        "switch.plug": { device: "plug" },
      },
      {},
      { plug: "kitchen" },
    );
    expect(found(hass, "temperature")).toEqual([]);
  });

  test("a fridge is not the room when another sensor also measures humidity", () => {
    const hass = home(
      {
        "sensor.fridge": { area: "kitchen", class: "temperature" },
        "sensor.climate_temperature": { device: "climate", class: "temperature" },
        "sensor.climate_humidity": { device: "climate", class: "humidity" },
      },
      {},
      { climate: "kitchen" },
    );
    expect(found(hass, "temperature")).toEqual(["sensor.climate_temperature"]);
  });

  test("a thermostat only when there is no sensor", () => {
    const thermostat = { area: "kitchen", more: { current_temperature: 21 } };
    expect(found(home({ "climate.a": thermostat }), "temperature")).toEqual(["climate.a"]);
    const both = home({
      "climate.a": thermostat,
      "sensor.a": { area: "kitchen", class: "temperature" },
    });
    expect(found(both, "temperature")).toEqual(["sensor.a"]);
  });
});

describe("power and energy of a room", () => {
  test("devices from the energy settings, with their power sensors", () => {
    const hass = home(
      {
        "sensor.oven_energy": { device: "oven", class: "energy" },
        "sensor.oven_power": { device: "oven", class: "power" },
      },
      {},
      { oven: "kitchen" },
    );
    const setup: EnergySetup = {
      ...setupOf("sensor.oven_energy"),
      devices: [{ id: "sensor.oven_energy", name: null, power: "sensor.oven_power", partOf: null }],
    };
    expect(found(hass, "power", { setup })).toEqual(["sensor.oven_power"]);
    expect(found(hass, "energy", { setup })).toEqual(["sensor.oven_energy"]);
  });

  test("and other plugs that are not in the energy settings, each of them once", () => {
    const hass = home(
      {
        "sensor.kettle_power": { device: "kettle", class: "power" },
        "sensor.kettle_power_phase_a": { device: "kettle", class: "power" },
        "sensor.kettle_energy": { device: "kettle", class: "energy" },
        "sensor.kettle_energy_today": { device: "kettle", class: "energy" },
        "sensor.strip_1_power": { device: "strip", class: "power" },
        "sensor.strip_2_power": { device: "strip", class: "power" },
        "sensor.strip_total_power": { device: "strip", class: "power" },
        "sensor.fan_today_energy": { device: "fan", class: "energy" },
        "sensor.fan_total_energy": { device: "fan", class: "energy" },
      },
      {},
      { kettle: "kitchen", strip: "office", fan: "office" },
    );
    expect(found(hass, "power")).toEqual(["sensor.kettle_power"]);
    expect(found(hass, "energy")).toEqual(["sensor.kettle_energy"]);
    expect(found(hass, "power", { id: "office" })).toEqual([
      "sensor.strip_1_power",
      "sensor.strip_2_power",
    ]);
    expect(found(hass, "energy", { id: "office" })).toEqual(["sensor.fan_today_energy"]);
  });

  test("the meter of the home and the solar cells are not used by a room", () => {
    const hass = home(
      {
        "sensor.grid_in": { device: "meter", class: "energy" },
        "sensor.grid_power": { device: "meter", class: "power" },
      },
      {},
      { meter: "kitchen" },
    );
    const setup = readSetup({
      energy_sources: [{ type: "grid", stat_energy_from: "sensor.grid_in" }],
    });
    expect(found(hass, "power", { setup })).toEqual([]);
    expect(found(hass, "energy", { setup })).toEqual([]);
  });

  test("two rooms in the same area do not both count the same plug", () => {
    const hass = home({ "sensor.tv_power": { area: "kitchen", class: "power" } });
    const plan = planWith();
    const shared = updateFloor(plan, plan.floors[0]!.id, (f) => ({
      ...f,
      rooms: f.rooms.map((r) => ({ ...r, area_id: "kitchen" })),
    }));
    const both = ["kitchen", "office"].flatMap((id) => found(hass, "power", { plan: shared, id }));
    expect(both).toEqual(["sensor.tv_power"]);
  });

  test("a sensor that was chosen for one room is not counted in another one as well", () => {
    const hass = home({ "sensor.tv_power": { area: "kitchen", class: "power" } });
    const plan = planWith({ office: { power: ["sensor.tv_power"] } });
    expect(found(hass, "power", { plan })).toEqual([]);
  });

  test("a circuit is counted without the devices that are in it", () => {
    const hass = home({
      "sensor.circuit_energy": { area: "kitchen", class: "energy" },
      "sensor.oven_energy": { area: "office", class: "energy" },
    });
    const setup: EnergySetup = {
      ...NO_ENERGY,
      devices: [
        { id: "sensor.circuit_energy", name: null, power: "sensor.circuit_w", partOf: null },
        {
          id: "sensor.oven_energy",
          name: null,
          power: "sensor.oven_w",
          partOf: "sensor.circuit_energy",
        },
      ],
    };
    const { parts } = findRoomSensors(hass, planWith(), setup);
    expect(parts.get("sensor.circuit_energy")).toEqual(["sensor.oven_energy"]);
    expect(parts.get("sensor.circuit_w")).toEqual(["sensor.oven_w"]);
    const values = new Map<string, number | null>([
      ["sensor.circuit_energy", 10],
      ["sensor.oven_energy", 4],
    ]);
    const read = (id: string): number | null => values.get(id) ?? null;
    expect(partValues(["sensor.circuit_energy"], parts, read)).toEqual([6]);
    values.set("sensor.oven_energy", 12);
    expect(partValues(["sensor.circuit_energy"], parts, read)).toEqual([0]);
    values.set("sensor.oven_energy", null);
    expect(partValues(["sensor.circuit_energy"], parts, read)).toEqual([10]);
  });
});

test("a thermostat on the plan only counts when no sensor stands next to it", () => {
  const hass = home({
    "climate.kitchen": { more: { current_temperature: 24 } },
    "sensor.kitchen": { class: "temperature" },
  });
  const read = (plan: Plan): readonly string[] =>
    findRoomSensors(hass, plan, NO_ENERGY).rooms.get(roomKey(plan.floors[0]!.id, "kitchen"))!
      .temperature;
  const alone = place(planWith(), "climate.kitchen", 1);
  expect(read(alone)).toEqual(["climate.kitchen"]);
  expect(read(place(alone, "sensor.kitchen", 2))).toEqual(["sensor.kitchen"]);
});
