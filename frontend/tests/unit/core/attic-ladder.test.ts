import { describe, expect, test } from "vitest";
import { pieceDoorState } from "../../../src/core/device-state.ts";
import { furnitureParts, furnitureType } from "../../../src/core/furniture.ts";
import { hasStairsBuild, isStairs } from "../../../src/core/furniture/stairs.ts";
import { area, boundsOf } from "../../../src/core/geometry/polygon.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { addFloor, addFurniture, addRoom, emptyPlan, updateFloor } from "../../../src/core/ops.ts";
import {
  doorMotion,
  doorOutline,
  doorsOf,
  sensorDoors,
  stillParts,
} from "../../../src/core/piece-doors.ts";
import { isOpen, openAbove, stairwell } from "../../../src/core/stairwell.ts";
import type { Furniture, Plan } from "../../../src/core/types.ts";
import { groundHeight, isAtStairs } from "../../../src/core/walk.ts";

const LADDER = "attic_ladder";
function home(rotation = 0): { plan: Plan; ladder: Furniture } {
  let plan = emptyPlan("Home", "Ground floor");
  plan = addFloor(plan, "Attic", { above: plan.floors[0]!.id }).plan;
  for (const { id } of plan.floors) {
    plan = updateFloor(plan, id, (f) => {
      const points = [
        [0, 0],
        [6, 0],
        [6, 5],
        [0, 5],
      ] as const;
      return addRoom(f, points).floor;
    });
  }
  const ground = plan.floors[0]!;
  plan = updateFloor(plan, ground.id, (f) => addFurniture(f, LADDER, [3, 2.5], rotation).floor);
  return { plan, ladder: plan.floors[0]!.furniture[0]! };
}
const linked = (f: Furniture): Furniture => ({ ...f, door_entities: ["binary_sensor.hatch"] });

describe("an attic ladder is a way to the next floor", () => {
  test("it reaches the ceiling, also of a high room", () => {
    const { plan } = home();
    const high = { ...plan.floors[0]!, height: 3.1 };
    expect(addFurniture(high, LADDER, [1, 1]).floor.furniture[1]!.h).toBe(3.1);
  });

  test("the hole above it is as large as the hatch, and not as the unfolded ladder", () => {
    const { plan, ladder } = home();
    const opened = openAbove(plan, plan.floors[0]!.id, ladder)!;
    const [hole] = opened.floor.holes;
    expect(area(hole!.points)).toBeLessThan(ladder.w * ladder.d * 0.75);
    expect(boundsOf(hole!.points)!.minY).toBeCloseTo(ladder.y - ladder.d / 2, 2);
    expect(isOpen(opened.floor, stairwell(ladder))).toBe(true);
    expect(openAbove(opened.plan, plan.floors[0]!.id, ladder)).toBeNull();
  });

  test("somebody who walks can go up there, stands on the floor, and nothing is in the way", () => {
    const { plan } = home(90);
    const g = floorGeometry(plan.floors[0]!);
    expect(isAtStairs(g, [3, 2.5])).toBe(true);
    expect(groundHeight(g, [3, 2.5])).toBe(0);
  });

  test("it has no number of steps and no railing to choose", () => {
    expect(isStairs({ type: LADDER })).toBe(true);
    expect(hasStairsBuild({ type: LADDER })).toBe(false);
    expect(hasStairsBuild({ type: "stairs" })).toBe(true);
  });
});

describe("the ladder is there when the hatch is open", () => {
  const { ladder } = home();
  const low = (parts: readonly { z: number }[]): number => Math.min(...parts.map((p) => p.z));

  test("without a sensor, one chooses it by hand", () => {
    expect(low(furnitureParts(ladder))).toBeLessThan(0.3);
    const closed = furnitureParts({ ...ladder, out: 0 });
    expect(closed.length).toBeGreaterThan(0);
    expect(low(closed)).toBeGreaterThan(ladder.h - 0.15);
  });

  test("with a sensor, the hatch and the ladder move together", () => {
    const f = linked(ladder);
    const doors = doorsOf(furnitureParts(f));
    expect(doors.map((d) => d.kind)).toEqual(["hatch"]);
    expect(low(stillParts(f))).toBeGreaterThan(f.h - 0.15);
    const [door] = doors;
    const corners = door!.parts.flatMap(({ x, y, z, w, d, h, rise }) =>
      [-1, 1].flatMap((i) =>
        [-1, 1].flatMap((j) =>
          [0, h].map(
            (up) => [x + (i * w) / 2, y + (j * d) / 2, z + up + (j < 0 ? rise : 0)] as const,
          ),
        ),
      ),
    );
    const at = (open: number) => corners.map(doorMotion(door!, f.d, open));
    for (const [i, p] of at(1).entries()) {
      p.forEach((v, axis) => expect(v).toBeCloseTo(corners[i]![axis]!, 6));
    }
    // Closed, all of it lies above the lid, within the hole.
    const hole = stairwell({ ...f, x: 0, y: 0 });
    const { maxY } = boundsOf(hole)!;
    for (const [, y, z] of at(0)) {
      expect(z).toBeGreaterThan(f.h - 0.1);
      expect(z).toBeLessThan(f.h + 0.25);
      expect(y).toBeLessThan(maxY + 0.05);
    }
    // On its way, it never goes through the floor.
    for (const open of [0.2, 0.5, 0.8]) {
      expect(Math.min(...at(open).map(([, , z]) => z))).toBeGreaterThan(-0.05);
    }
    expect(area(doorOutline(door!, f.d, 1))).toBeGreaterThan(
      area(doorOutline(door!, f.d, 0)) * 1.2,
    );
  });

  test("when nothing is known, the hatch is closed", () => {
    const { plan } = home();
    const [at] = sensorDoors({ ...plan.floors[0]!, furniture: [linked(ladder)] });
    expect(pieceDoorState(at!, null).open).toBe(0);
    expect(furnitureType(LADDER)!.group).toBe("building");
  });
});
