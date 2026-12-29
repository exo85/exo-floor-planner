import { expect, test } from "vitest";
import { entitiesOnPlan, locate, placedEntities } from "../../../src/core/locate.ts";
import { buildDemoPlan } from "../../../../preview/demo/build-plan.ts";

const plan = buildDemoPlan();
const where = (id: string, area?: string): [string, number, number] | null => {
  const spot = locate(plan, id, area);
  return spot && [plan.floors.find((f) => f.id === spot.floorId)!.name, ...spot.at];
};

test("devices, doors, furniture and cameras are found on every floor", () => {
  expect(where("light.kitchen_ceiling")).toEqual(["Ground floor", 8.6, 2.5]);
  const [floor, x, y] = where("binary_sensor.front_door")!;
  expect([floor, Math.round(x * 10), Math.round(y * 10)]).toEqual(["Ground floor", 72, 84]);
  expect(where("binary_sensor.wardrobe_door")![0]).toBe("First floor");
  expect(where("binary_sensor.porch_motion")).toEqual(["Ground floor", 8.5, 8.75]);
});

test("a sensor that is not on the plan is somewhere in its area", () => {
  expect(where("binary_sensor.under_the_bed", "bedroom")![0]).toBe("First floor");
  expect(where("binary_sensor.gnome", "garden")![0]).toBe("Ground floor");
  expect(where("binary_sensor.under_the_bed")).toBeNull();
  expect(where("binary_sensor.elsewhere", "holiday_home")).toBeNull();
});

test("everything on the plan that can notice something, once", () => {
  const ids = placedEntities(plan);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toEqual(
    expect.arrayContaining([
      "binary_sensor.front_door",
      "binary_sensor.wardrobe_door",
      "binary_sensor.porch_motion",
      "binary_sensor.hall_motion",
    ]),
  );
  for (const id of ids) expect(locate(plan, id)).not.toBeNull();
});

test("everything that the plan shows, also blinds and what furniture is linked to", () => {
  const ids = entitiesOnPlan(plan);
  for (const id of placedEntities(plan)) expect(ids).toContain(id);
  const openings = plan.floors.flatMap((f) => f.openings);
  const linked = [
    ...openings.flatMap((o) => [o.contact_entity, o.cover_entity, o.lock_entity]),
    ...plan.floors.flatMap((f) => f.furniture.map((piece) => piece.entity)),
    plan.alarm_entity,
  ].filter((id) => id !== null);
  expect(linked.length).toBeGreaterThan(5);
  for (const id of linked) expect(ids).toContain(id);
});
