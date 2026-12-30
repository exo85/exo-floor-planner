import { expect, test } from "vitest";
import { roomKey } from "../../src/core/energy.ts";
import { addDevice, addFurniture, emptyPlan, updateFloor } from "../../src/core/ops.ts";
import type { Person, Plan, Room } from "../../src/core/types.ts";
import type { HomeAssistant } from "../../src/data/hass.ts";
import { findPresence, peopleOf } from "../../src/data/room-presence.ts";
import { room } from "./core/helpers.ts";

type Entry = [state: string, more?: object, entry?: object];
const home = (entities: Record<string, Entry>): HomeAssistant =>
  ({
    states: Object.fromEntries(
      Object.entries(entities).map(([id, [state, attributes = {}]]) => [
        id,
        { entity_id: id, state, attributes },
      ]),
    ),
    entities: Object.fromEntries(
      Object.entries(entities).map(([id, [, , entry]]) => [id, { entity_id: id, ...entry }]),
    ),
    areas: { kitchen: { area_id: "kitchen", name: "Kitchen" } },
    devices: {},
  }) as unknown as HomeAssistant;

const plan = (sensors: Room["sensors"] = {}, people: Person[] = []): Plan => {
  const empty = emptyPlan("Home", "Ground floor");
  const square = (id: string, x: number, more: Partial<Room>): Room => ({
    ...room(id, [
      [x, 0],
      [x + 4, 0],
      [x + 4, 4],
      [x, 4],
    ]),
    ...more,
  });
  return {
    ...updateFloor(empty, empty.floors[0]!.id, (f) => ({
      ...f,
      rooms: [square("kitchen", 0, { area_id: "kitchen", sensors }), square("office", 4, {})],
    })),
    people,
  };
};
const key = (p: Plan, id: string): string => roomKey(p.floors[0]!.id, id);
const motion = { device_class: "motion" };
const inKitchen = { area_id: "kitchen" };

test("sensors are found on the plan and in the area", () => {
  const hass = home({
    "binary_sensor.kitchen": ["off", motion, inKitchen],
    "binary_sensor.window": ["off", { device_class: "window" }, inKitchen],
    "binary_sensor.hidden": ["off", motion, { ...inKitchen, hidden: true }],
    "binary_sensor.moved": ["off", motion, inKitchen],
    "binary_sensor.nowhere": ["off", motion],
  });
  let p = plan();
  p = updateFloor(p, p.floors[0]!.id, (f) => addDevice(f, "binary_sensor.moved", [6, 2]).floor);
  const found = findPresence(hass, p);
  expect(found.get(key(p, "kitchen"))).toEqual(["binary_sensor.kitchen"]);
  // On the plan it stands in the other room, and that is what counts.
  expect(found.get(key(p, "office"))).toEqual(["binary_sensor.moved"]);
});

test("a sensor that says whether the car is here is nobody", () => {
  const hass = home({
    "binary_sensor.kitchen": ["off", motion, inKitchen],
    "binary_sensor.car": ["on", { device_class: "presence" }, inKitchen],
  });
  const p = updateFloor(plan(), plan().floors[0]!.id, (f) => {
    const { floor } = addFurniture(f, "car", [2, 2]);
    const travel = { place: "binary_sensor.car", battery: null, charging: null };
    return { ...floor, furniture: floor.furniture.map((c) => ({ ...c, travel })) };
  });
  const found = findPresence(hass, p);
  expect(found.get(key(p, "kitchen"))).toEqual(["binary_sensor.kitchen"]);
});

test("what somebody chose for a room wins, also nothing", () => {
  const hass = home({
    "binary_sensor.kitchen": ["off", motion, inKitchen],
    "input_boolean.guest": ["off"],
  });
  const own = plan({ presence: ["input_boolean.guest"] });
  expect(findPresence(hass, own).get(key(own, "kitchen"))).toEqual(["input_boolean.guest"]);
  const none = plan({ presence: [] });
  expect(findPresence(hass, none).get(key(none, "kitchen"))).toEqual([]);
});

test("everybody is there by themselves, with a room sensor of the same device", () => {
  const hass = home({
    "person.robin": ["home", { device_trackers: ["device_tracker.robin"] }],
    "person.kim": ["home", { device_trackers: ["device_tracker.kim"] }],
    "device_tracker.robin": ["home", {}, { device_id: "d1" }],
    "device_tracker.kim": ["home", {}, { device_id: "d2" }],
    "sensor.robin_area": ["Kitchen", {}, { device_id: "d1" }],
    "sensor.robin_battery": ["80", {}, { device_id: "d1" }],
    "sensor.kim_battery": ["80", {}, { device_id: "d2" }],
    "light.lamp": ["on"],
  });
  const people = peopleOf(hass, plan());
  expect(people.map((p) => [p.entity, p.room_entity])).toEqual([
    ["person.kim", null],
    ["person.robin", "sensor.robin_area"],
  ]);
  // Everybody has another colour, and keeps it.
  expect(new Set(people.map((p) => p.color)).size).toBe(2);
});

test("settings, hidden people, and somebody who is only a tracker", () => {
  const hass = home({
    "person.robin": ["home"],
    "person.kim": ["home"],
    "device_tracker.dog": ["home"],
  });
  const person = (entity: string, more: Partial<Person> = {}): Person => ({
    entity,
    room_entity: null,
    color: null,
    icon: null,
    hidden: false,
    ...more,
  });
  const people = peopleOf(
    hass,
    plan({}, [
      person("person.kim", { hidden: true }),
      person("person.robin", { room_entity: "sensor.x", color: "#112233", icon: "woman" }),
      person("device_tracker.dog", { icon: "dog" }),
    ]),
  );
  expect(people).toEqual([
    { entity: "person.robin", room_entity: "sensor.x", color: "#112233", icon: "woman" },
    { entity: "device_tracker.dog", room_entity: null, color: expect.any(String), icon: "dog" },
  ]);
});
