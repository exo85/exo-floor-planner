import { describe, expect, test } from "vitest";
import { waysIn } from "../../../src/core/coverage.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { furnitureParts, furnitureType } from "../../../src/core/furniture.ts";
import { area, pointInPolygon } from "../../../src/core/geometry/polygon.ts";
import { rotate } from "../../../src/core/geometry/vec.ts";
import { doorMotion, doorsOf, sensorDoors } from "../../../src/core/piece-doors.ts";
import { floorUnder, roofFaces, type RoofFace } from "../../../src/core/roof.ts";
import { isRoofWindow, leanOf } from "../../../src/core/leaning.ts";
import { cutRoofWindows, layRoofWindows, slopeAt } from "../../../src/core/roof-windows.ts";
import { parsePlan } from "../../../src/core/schema.ts";
import type { Floor, Furniture, Plan, Point } from "../../../src/core/types.ts";
import { sharedArea } from "../../../src/core/geometry/cut.ts";
import { roofPanesOf } from "../../../src/core/solar.ts";
import { walk } from "../../../src/core/walk.ts";
import { openWays } from "../../../src/core/warnings.ts";

/** 8 by 6 metres. The ridge goes along x at y = 3. */
function planOf(roof: object | null, furniture: readonly object[], more: object = {}): Plan {
  const points = [
    [0, 0],
    [8, 0],
    [8, 6],
    [0, 6],
  ];
  const result = parsePlan({
    schema: 31,
    name: "",
    floors: [
      {
        id: "a",
        name: "Attic",
        height: 2.5,
        roof,
        rooms: [{ id: "r", name: "Studio", points }],
        walls: points.map((a, i) => ({ id: `w${i}`, a, b: points[(i + 1) % 4], thickness: 0.2 })),
        furniture,
        ...more,
      },
    ],
  });
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result.plan;
}
const GABLE = { style: "gable", pitch: 45, eaves: 1 };
const pane = (more: object = {}) => ({
  id: "v",
  type: "roof_window",
  x: 4,
  y: 4.5,
  w: 0.8,
  d: 1,
  h: 0.25,
  z: 2,
  ...more,
});
const facesOf = (floor: Floor): RoofFace[] =>
  floor.roof ? roofFaces(floorGeometry(floor), floor.roof, null) : [];
const first = (plan: Plan): Furniture => plan.floors[0]!.furniture[0]!;
const over = (faces: readonly RoofFace[], at: Point): RoofFace[] =>
  faces.filter((f) =>
    pointInPolygon(
      at,
      f.points.map(([x, y]): Point => [x, y]),
    ),
  );
const roofArea = (faces: readonly RoofFace[]): number =>
  faces
    .filter((f) => f.tone === "roof")
    .reduce((sum, f) => sum + area(f.points.map(([x, y]): Point => [x, y])), 0);

describe("a roof window lies in the roof", () => {
  test("it leans like the slope, and looks down along it", () => {
    const floor = planOf(GABLE, [pane()]).floors[0]!;
    const south = slopeAt(facesOf(floor), [4, 4.5])!;
    const north = slopeAt(facesOf(floor), [4, 1.5])!;
    expect(south.tilt).toBeCloseTo(45, 1);
    expect(rotate([0, 1], south.rotation!)[1]).toBeCloseTo(1);
    expect(rotate([0, 1], north.rotation!)[1]).toBeCloseTo(-1);
    expect(north.z).toBeCloseTo(south.z);
    expect(slopeAt(facesOf(floor), [40, 40])).toBeNull();
  });

  test("the plan keeps it there when it or the roof changes", () => {
    const south = first(layRoofWindows(planOf(GABLE, [pane()])));
    expect(south.tilt).toBeCloseTo(45, 1);
    // The walls end at 1 m, and the roof rises by 1.6 m until here.
    expect(south.z).toBeGreaterThan(2.4);
    expect(south.z).toBeLessThan(2.8);
    const north = first(layRoofWindows(planOf(GABLE, [pane({ y: 1.5 })])));
    expect(Math.abs(north.rotation)).toBeCloseTo(180);
    const flatter = first(layRoofWindows(planOf({ ...GABLE, pitch: 20 }, [pane()])));
    expect(flatter.tilt).toBeCloseTo(20, 1);
    expect(flatter.z).toBeLessThan(south.z);
  });

  test("on a flat roof it lies flat, and keeps its direction", () => {
    const flat = first(layRoofWindows(planOf({ style: "flat" }, [pane({ rotation: 30 })])));
    expect(flat.tilt).toBe(0);
    expect(flat.rotation).toBe(30);
    expect(flat.z).toBeGreaterThan(2.4);
  });

  test("a plan where nothing has to move stays the same", () => {
    const laid = layRoofWindows(planOf(GABLE, [pane()]));
    expect(layRoofWindows(laid)).toBe(laid);
    const without = planOf(null, [pane()]);
    expect(layRoofWindows(without)).toBe(without);
    const chair = planOf(GABLE, [pane({ type: "chair" })]);
    expect(layRoofWindows(chair)).toBe(chair);
  });

  test("below a new floor it stays where it was, and it finds the roof again", () => {
    const plan = layRoofWindows(planOf(GABLE, [pane()]));
    const [attic] = plan.floors;
    const above = { ...attic!, id: "b", elevation: 2.5, roof: null, furniture: [] };
    const covered = layRoofWindows({ ...plan, floors: [attic!, above] });
    expect(first(covered)).toEqual(first(plan));
    const { rotation, tilt, z } = first(plan);
    const moved = { ...attic!, furniture: [{ ...first(plan), rotation: 90, tilt: 5, z: 1 }] };
    expect(first(layRoofWindows({ ...plan, floors: [moved] }))).toMatchObject({
      rotation,
      tilt,
      z,
    });
  });

  test("its upper end is higher than its lower end by the slope", () => {
    const f = first(layRoofWindows(planOf(GABLE, [pane()])));
    const lean = leanOf(f)!;
    expect(lean([4, 4, 0])[2] - lean([4, 5, 0])[2]).toBeCloseTo(1, 2);
    expect(lean([3.6, 4.5, 1])).toEqual([3.6, 4.5, 1]);
    expect(leanOf({ ...f, tilt: 0 })).toBeNull();
  });
});

describe("the roof has a hole for it", () => {
  test("exactly as large as the window, and nothing else is lost", () => {
    const floor = layRoofWindows(planOf(GABLE, [pane()])).floors[0]!;
    const whole = facesOf(floor);
    const cut = cutRoofWindows(whole, floor);
    expect(over(whole, [4.01, 4.52]).length).toBeGreaterThan(1);
    expect(over(cut, [4.01, 4.52])).toHaveLength(0);
    expect(roofArea(whole) - roofArea(cut)).toBeCloseTo(0.8, 2);
    // What is left still lies in the slope.
    const beside = over(cut, [3.51, 4.52]).find((f) => f.tone === "roof")!;
    const z = slopeAt(whole, [beside.points[0]![0], beside.points[0]![1]])!.z;
    expect(beside.points[0]![2]).toBeCloseTo(z, 3);
    for (const { points } of cut) expect(points.length).toBeLessThanOrEqual(4);
  });

  test("without a window the roof is the same", () => {
    const floor = planOf(GABLE, [pane({ type: "chair" })]).floors[0]!;
    const whole = facesOf(floor);
    expect(cutRoofWindows(whole, floor)).toBe(whole);
  });

  test("from outside one sees the window, although it sticks out of the roof", () => {
    const floor = layRoofWindows(planOf(GABLE, [pane()])).floors[0]!;
    expect(floorUnder(floor, facesOf(floor)).furniture).toHaveLength(1);
  });
});

describe("it opens", () => {
  test("its lower end goes up, and not as far as a lid", () => {
    for (const type of ["roof_window", "roof_dome"]) {
      const { w, d, h } = furnitureType(type)!;
      const [door, ...others] = doorsOf(furnitureParts({ type, w, d, h }));
      expect(others).toHaveLength(0);
      const closed = doorMotion(door!, d, 0)([0, d / 2, h]);
      const open = doorMotion(door!, d, 1)([0, d / 2, h]);
      expect(open[2] - closed[2]).toBeGreaterThan(d * 0.3);
      expect(open[1]).toBeGreaterThan(0);
    }
  });

  test("the sign for its sensor is at its height", () => {
    const f = pane({ door_entities: ["binary_sensor.v"] });
    const floor = layRoofWindows(planOf(GABLE, [f])).floors[0]!;
    const [door] = sensorDoors(floor);
    const slope = slopeAt(facesOf(floor), door!.center)!;
    expect(Math.abs(door!.z - slope.z)).toBeLessThan(0.25);
  });

  const sensor = (state: string) => ({
    "binary_sensor.v": { entity_id: "binary_sensor.v", state, attributes: {} },
  });

  test("one is told about it when it rains, like about any other window", () => {
    const plan = planOf(GABLE, [pane({ door_entities: ["binary_sensor.v"] })]);
    const open = [{ entityId: "binary_sensor.v", isOpen: true }];
    for (const why of ["rain", "always", "away", "armed"] as const) {
      expect(openWays(plan, sensor("on") as never, why)).toEqual(open);
      expect(openWays(plan, sensor("off") as never, why)).toEqual([]);
    }
  });

  test("it is in the list of doors and windows, with its room", () => {
    const plan = planOf(GABLE, [pane({ door_entities: ["binary_sensor.v"] })]);
    const [way] = waysIn(floorGeometry(plan.floors[0]!), sensor("on") as never, []);
    expect(way).toMatchObject({ state: "open", roomName: "Studio", at: [4, 4.5] });
    const without = planOf(GABLE, [pane()]);
    const [other] = waysIn(floorGeometry(without.floors[0]!), {}, []);
    expect(other!.state).toBe("no_sensor");
  });
});

test("one can walk below it, even where it is low", () => {
  const plan = planOf(GABLE, [pane({ z: 0.8 })]);
  const g = floorGeometry(plan.floors[0]!);
  const next = walk(g, { at: [2, 4.5], azimuth: 270, polar: 90 }, 4, 0);
  expect(next.at[0]).toBeGreaterThan(5.5);
});

test("only windows for roofs are roof windows", () => {
  expect(isRoofWindow({ type: "roof_window" })).toBe(true);
  expect(isRoofWindow({ type: "roof_dome" })).toBe(true);
  expect(isRoofWindow({ type: "awning" })).toBe(false);
});

test("solar modules leave room for the windows", () => {
  const solar = { ...GABLE, solar: ["bottom"] };
  const floor = layRoofWindows(planOf(solar, [pane()])).floors[0]!;
  const all = roofPanesOf({ ...floor, furniture: [] }, {});
  const left = roofPanesOf(floor, {});
  const hole: Point[] = [
    [3.6, 4],
    [4.4, 4],
    [4.4, 5],
    [3.6, 5],
  ];
  const covers = (panes: typeof all) =>
    panes.filter(
      (p) =>
        sharedArea(
          p.corners.map(([x, y]): Point => [x, y]),
          hole,
        ) > 0.001,
    ).length;
  expect(covers(all)).toBeGreaterThan(0);
  expect(covers(left)).toBe(0);
  expect(left).toHaveLength(all.length - covers(all));
});
