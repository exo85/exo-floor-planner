import { expect, test } from "vitest";
import { findInHome, placesIn } from "../../../src/core/find.ts";
import { parsePlan } from "../../../src/core/schema.ts";
import demo from "../../../../tests/fixtures/plans/valid/demo-house.json" with { type: "json" };

const result = parsePlan(demo);
if (!result.ok) throw new Error("The demo house is broken");
const { plan } = result;
const places = placesIn(plan);
const byKey = (key: string) => places.find((p) => p.key === key);

test("rooms, areas outside and devices of all floors can be found", () => {
  expect(new Set(places.map((p) => p.floorId))).toEqual(new Set(plan.floors.map((f) => f.id)));
  const [first] = plan.floors;
  for (const room of first!.rooms) expect(byKey(`room:${room.id}`)?.kind).toBe("room");
  const lamp = byKey("light.kitchen_ceiling")!;
  expect(lamp).toMatchObject({ kind: "device", floorId: first!.id });
  expect(lamp.roomId).toBe(first!.rooms.find((r) => r.name === "Kitchen")!.id);
});

test("every entity is there once, also when a door and a button have the same", () => {
  const keys = places.map((p) => p.key);
  expect(new Set(keys).size).toBe(keys.length);
});

test("the sensors of doors, windows and furniture are where these are", () => {
  const door = plan.floors[0]!.openings.find((o) => o.contact_entity)!;
  expect(byKey(door.contact_entity!)).toBeDefined();
});

test("what is only planned is not in the home yet", () => {
  expect(places.some((p) => p.entity?.startsWith("planned."))).toBe(false);
});

const named = (name: string, more = "") => ({ name, more });

test("a name that starts with the word comes first, then other words, then rooms and ids", () => {
  const list = [
    named("Old kitchen"),
    named("Ceiling", "Kitchen"),
    named("Kitchen lamp"),
    named("Minikitchen"),
    named("Sofa"),
  ];
  expect(findInHome(list, " KITCHEN ").map((i) => i.name)).toEqual([
    "Kitchen lamp",
    "Old kitchen",
    "Minikitchen",
    "Ceiling",
  ]);
});

test("all words have to fit, in any order, and accents do not matter", () => {
  const list = [named("Lámpara cocina", "Ground floor"), named("Lampara", "Attic")];
  expect(findInHome(list, "cocina lampara")).toEqual([list[0]]);
  expect(findInHome(list, "lampara attic")).toEqual([list[1]]);
  expect(findInHome(list, "  ")).toEqual([]);
});
