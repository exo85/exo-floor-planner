import { expect, test } from "vitest";
import type { Room } from "../../src/core/types.ts";
import type { HomeAssistant } from "../../src/data/hass.ts";
import { climateEntities } from "../../src/data/room-climate.ts";

const room = (sensors: Room["sensors"] = {}, area_id: string | null = "bath"): Room =>
  ({ id: "r1", name: "Bath", area_id, points: [], sensors }) as unknown as Room;

type Thing = [
  id: string,
  device_class: string | null,
  area?: string,
  device?: string,
  state?: string,
];
const home = (things: Thing[], area: object = {}): HomeAssistant =>
  ({
    states: Object.fromEntries(
      things.map(([id, device_class, , , state = "21"]) => [
        id,
        {
          entity_id: id,
          state,
          attributes: device_class ? { device_class } : { current_temperature: 20 },
        },
      ]),
    ),
    entities: Object.fromEntries(
      things.map(([entity_id, , area_id = null, device_id = null]) => [
        entity_id,
        { entity_id, area_id, device_id },
      ]),
    ),
    areas: { bath: { area_id: "bath", name: "Bath", ...area } },
  }) as unknown as HomeAssistant;

const T = "temperature";
const H = "humidity";

test("the sensors on the plan, and a thermostat only without them", () => {
  const hass = home([
    ["climate.bath", null],
    ["sensor.t", T],
    ["sensor.h", H],
  ]);
  expect(climateEntities(hass, room(), ["climate.bath", "sensor.t", "sensor.h"])).toEqual([
    "sensor.t",
    "sensor.h",
  ]);
  expect(climateEntities(hass, room(), ["climate.bath"])).toEqual(["climate.bath"]);
  expect(climateEntities(hass, room(), [])).toEqual([]);
});

test("what somebody chose wins, also when it is nothing", () => {
  const hass = home(
    [
      ["sensor.t", T],
      ["sensor.mine", T],
      ["sensor.area", T],
    ],
    {
      temperature_entity_id: "sensor.area",
    },
  );
  expect(climateEntities(hass, room(), ["sensor.t"])).toEqual(["sensor.area"]);
  expect(climateEntities(hass, room({ temperature: ["sensor.mine"] }), ["sensor.t"])).toEqual([
    "sensor.mine",
  ]);
  expect(climateEntities(hass, room({ temperature: [] }), ["sensor.t"])).toEqual([]);
});

test("a sensor of the area counts when it hangs in the room, and not in a fridge", () => {
  const hass = home([
    ["sensor.fridge", T, "bath", "fridge"],
    ["sensor.wall_t", T, "bath", "wall"],
    ["sensor.wall_h", H, "bath", "wall"],
    ["sensor.other_h", H, "kitchen", "other"],
  ]);
  expect(climateEntities(hass, room(), [])).toEqual(["sensor.wall_t", "sensor.wall_h"]);
  expect(climateEntities(hass, room({}, null), [])).toEqual([]);
});

test("a broken sensor is not shown", () => {
  const hass = home([["sensor.t", T, "x", "x", "unavailable"]]);
  expect(climateEntities(hass, room(), ["sensor.t"])).toEqual([]);
});
