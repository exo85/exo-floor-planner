import { describe, expect, test } from "vitest";
import { entitiesOf } from "../../../src/core/device-state.ts";
import { FURNITURE, furnitureParts } from "../../../src/core/furniture.ts";
import { boundsOf } from "../../../src/core/geometry/polygon.ts";
import { addFurniture, addRoom } from "../../../src/core/ops.ts";
import { entitiesInRoom } from "../../../src/core/part.ts";
import { doorMotion, doorOutline, doorsOf, sensorDoors } from "../../../src/core/piece-doors.ts";
import type { Floor, Furniture } from "../../../src/core/types.ts";
import { floor } from "./helpers.ts";

const doors = (type: string, w?: number): ReturnType<typeof doorsOf> => {
  const size = FURNITURE.find((f) => f.type === type)!;
  return doorsOf(furnitureParts({ ...size, w: w ?? size.w }));
};

function kitchen(...sensors: Furniture["door_entities"]): Floor {
  const { floor: room } = addRoom(floor(), [
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
  ]);
  const { floor: withPiece, id } = addFurniture(room, "wardrobe", [2, 0.5]);
  return {
    ...withPiece,
    furniture: withPiece.furniture.map((f) =>
      f.id === id ? { ...f, rotation: 90, door_entities: sensors } : f,
    ),
  };
}

describe("doors of furniture", () => {
  test("many pieces have some", () => {
    const some = FURNITURE.filter((f) => doorsOf(furnitureParts(f)).length > 0).map((f) => f.type);
    expect(some).toEqual(
      expect.arrayContaining(
        (
          "wardrobe sliding_wardrobe dresser nightstand sideboard fridge fridge_double freezer " +
          "dishwasher stove oven_tower microwave wall_cabinet tall_cabinet kitchen_counter " +
          "washing_machine washer_dryer shower sauna fuse_box shoe_cabinet mailbox waste_bins " +
          "shed bbq bin garden_gate driveway_gate sliding_gate elevator toy_box"
        ).split(" "),
      ),
    );
    expect(some.length).toBeGreaterThan(45);
    expect(some).not.toContain("sofa");
  });

  test("they are in the order in which one reads", () => {
    const wardrobe = doors("wardrobe");
    expect(wardrobe.map((d) => d.kind)).toEqual(["left", "right", "left"]);
    const xs = wardrobe.map((d) => d.parts[0]!.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    // A wider one has more doors.
    expect(doors("wardrobe", 3)).toHaveLength(5);
    const [upper, lower] = doors("fridge");
    expect(upper!.parts[0]!.z).toBeGreaterThan(lower!.parts[0]!.z);
    // Two next to each other, three times.
    expect(doors("dresser").map((d) => Math.sign(d.parts[0]!.x))).toEqual([-1, 1, -1, 1, -1, 1]);
  });

  test.each(FURNITURE.map((f) => [f.type, f] as const))("%s opens to the front", (_name, f) => {
    for (const door of doorsOf(furnitureParts(f))) {
      const closed = doorMotion(door, f.d, 0);
      expect(closed([0.2, 0.3, 0.4])).toEqual([0.2, 0.3, 0.4].map((v) => expect.closeTo(v, 9)));
      const outline = boundsOf(doorOutline(door, f.d, 1))!;
      const before = boundsOf(doorOutline(door, f.d, 0))!;
      if (["left", "right", "flap", "drawer"].includes(door.kind)) {
        expect(outline.maxY).toBeGreaterThan(before.maxY + 0.1);
      }
      if (["left", "right"].includes(door.kind)) {
        // It turns around its side and does not leave the piece there by much.
        const width = before.maxX - before.minX;
        expect(outline.maxX - outline.minX).toBeLessThan(Math.max(0.3, width * 0.5));
      }
      // Nothing gets larger or smaller while it moves.
      const half = doorMotion(door, f.d, 0.5);
      const [a, b] = [half([0, 0, 0]), half([0.3, 0.4, 1.2])];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeCloseTo(1.3, 6);
    }
  });

  test("a lid goes up, and the door of an oven comes down", () => {
    const [lid] = doors("freezer");
    const open = doorMotion(lid!, 0.65, 1);
    expect(open([0, 0.32, 0.8])[2]).toBeGreaterThan(1.2);
    const [flap] = doors("stove");
    const { z, h, y } = flap!.parts[0]!;
    expect(doorMotion(flap!, 0.62, 1)([0, y, z + h])[2]).toBeLessThan(z + 0.05);
  });
});

describe("doors with sensors", () => {
  test("a sensor belongs to one door, at its place on the plan", () => {
    const [left, right] = sensorDoors(kitchen("binary_sensor.left", null, "binary_sensor.right"));
    expect([left!.index, right!.index]).toEqual([0, 2]);
    // The piece is turned by a quarter, so its left door is at the top of the plan.
    expect(left!.center[0]).toBeCloseTo(2 - 0.29, 2);
    expect(left!.center[1]).toBeCloseTo(0.5 - 0.6, 2);
    expect(right!.center[1]).toBeCloseTo(0.5 + 0.6, 2);
    expect(left!.id).not.toBe(right!.id);
  });

  test("sensors of doors that are gone are left out", () => {
    const f = kitchen("binary_sensor.a", null, "binary_sensor.c");
    const small = { ...f, furniture: f.furniture.map((p) => ({ ...p, w: 0.6 })) };
    expect(sensorDoors(small).map((d) => d.sensor)).toEqual(["binary_sensor.a"]);
    expect(sensorDoors(kitchen())).toEqual([]);
  });

  test("the plan follows them, and the room lists them", () => {
    const f = kitchen("binary_sensor.left");
    expect(entitiesOf(f).has("binary_sensor.left")).toBe(true);
    expect(entitiesInRoom(f, f.rooms[0]!)).toEqual(["binary_sensor.left"]);
  });
});
