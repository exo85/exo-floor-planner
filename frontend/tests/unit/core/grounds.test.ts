import { describe, expect, test } from "vitest";
import { freeSpot } from "../../../src/core/arrange.ts";
import {
  findPlace,
  floorGeometry,
  groundAt,
  placeAt,
  roomAt,
  standingOutside,
} from "../../../src/core/floor-geometry.ts";
import { area } from "../../../src/core/geometry/polygon.ts";
import { hitTest } from "../../../src/core/hit-test.ts";
import { moveFloor } from "../../../src/core/import/place.ts";
import { lampsOf } from "../../../src/core/lamps.ts";
import {
  addDevice,
  addFloor,
  addFurniture,
  addGround,
  addRoom,
  copyItems,
  deleteItems,
  emptyPlan,
  moveAreaCorner,
  moveItems,
  pasteItems,
  stripAlong,
  tidyAreas,
  updateItem,
} from "../../../src/core/ops.ts";
import { entitiesInRoom, onlyRooms, withoutSurroundings } from "../../../src/core/part.ts";
import { snapPoint } from "../../../src/core/snap.ts";
import type { Device, Floor, Point } from "../../../src/core/types.ts";
import { door, floor } from "./helpers.ts";

const LAWN: Point[] = [
  [-10, -10],
  [15, -10],
  [15, 14],
  [-10, 14],
];
const TERRACE: Point[] = [
  [0, 4],
  [5, 4],
  [5, 7],
  [0, 7],
];

const lamp = (id: string, x: number, y: number): Device => ({
  id,
  entity_id: `light.${id}`,
  x,
  y,
  z: 2,
  display: "auto",
  label: null,
  tap_action: null,
  hold_action: null,
  thresholds: null,
  color_on: null,
  color_off: null,
  outline_on: null,
  outline_off: null,
  period: null,
  light: null,
  camera: null,
});

/** A house of 5 by 4 metres with a terrace below it, on a large lawn. */
function garden(): Floor {
  const { floor: house } = addRoom(floor(), [
    [0, 0],
    [5, 0],
    [5, 4],
    [0, 4],
  ]);
  const { floor: withTerrace } = addGround(house, TERRACE, {
    name: "Terrace",
    material: "decking",
  });
  // Drawn later, but it is larger, so it lies below the terrace.
  const { floor: all } = addGround(withTerrace, LAWN);
  return { ...all, devices: [lamp("room", 2.5, 2), lamp("terrace", 2.5, 6), lamp("lawn", -5, -5)] };
}

describe("areas around the house", () => {
  test("small ones lie on large ones, and the house on all of them", () => {
    const f = garden();
    const g = floorGeometry(f);
    expect(g.grounds.map(({ ground }) => ground.id)).toEqual(["g2", "g1"]);
    expect(hitTest(f, [2.5, 6.5], 0.1)).toEqual({ kind: "ground", id: "g1" });
    expect(hitTest(f, [-8, 10], 0.1)).toEqual({ kind: "ground", id: "g2" });
    expect(hitTest(f, [1, 1], 0.1)).toEqual({ kind: "room", id: "r1" });
    expect(groundAt(g, [30, 30])).toBeNull();
  });

  test("one can tap the terrace, but a lawn without a name is only a lawn", () => {
    const f = garden();
    const g = floorGeometry(f);
    expect(placeAt(g, [2, 2])?.id).toBe("r1");
    expect(placeAt(g, [2, 6])?.name).toBe("Terrace");
    expect(placeAt(g, [-8, 10])).toBeNull();
    expect(findPlace(f, "g1")?.name).toBe("Terrace");
    expect(findPlace(f, "r1")?.id).toBe("r1");
    expect(findPlace(f, null)).toBeUndefined();
  });

  test("the view starts at the house, not with the whole garden", () => {
    const { house, bounds } = floorGeometry(garden());
    expect(bounds).toEqual({ minX: -10, minY: -10, maxX: 15, maxY: 14 });
    expect(house!.minX).toBeGreaterThan(-1.2);
    expect(house!.maxY).toBeLessThan(5.2);
    const plain = floorGeometry({ ...garden(), grounds: [] });
    expect(plain.house).toBe(plain.bounds);
  });

  test("devices belong to the room or to the terrace they are in", () => {
    const f = garden();
    expect(entitiesInRoom(f, findPlace(f, "r1")!)).toEqual(["light.room"]);
    expect(entitiesInRoom(f, findPlace(f, "g1")!)).toEqual(["light.terrace"]);
    // The lawn is also below the house, but what is in the house is not in the garden.
    expect(entitiesInRoom(f, findPlace(f, "g2")!)).toEqual(["light.terrace", "light.lawn"]);
  });

  test("light falls out to a terrace through an open door, but not where nothing is", () => {
    const states = { "light.room": { entity_id: "light.room", state: "on", attributes: {} } };
    const f = garden();
    const wall = f.walls.find((w) => w.a[1] === 4 && w.b[1] === 4)!;
    const open: Floor = { ...f, openings: [{ ...door("o1", wall.id, 2.5), type: "opening" }] };
    const reach = (on: Floor): number =>
      Math.max(...lampsOf(floorGeometry(on), states)[0]!.area.map((p) => p[1]));
    expect(reach(open)).toBeGreaterThan(4.5);
    expect(reach({ ...open, grounds: [] })).toBeLessThan(4.1);
  });
});

describe("changing areas", () => {
  test("moving a terrace does not pull the corners of the house along", () => {
    const f = garden();
    const moved = moveItems(f, [{ kind: "ground", id: "g1" }], [1, 1]);
    expect(moved.rooms).toEqual(f.rooms);
    expect(moved.walls).toEqual(f.walls);
    expect(moved.grounds[0]!.points[0]).toEqual([1, 5]);
    // The lawn is under the house. Moving it must not take the whole house with it.
    const lawn = moveItems(f, [{ kind: "ground", id: "g2" }], [1, 1]);
    expect(lawn.devices).toEqual(f.devices);
  });

  test("corners are moved, added in the middle of a side, and removed again", () => {
    const f = garden();
    const added = moveAreaCorner(f, { kind: "ground", id: "g1" }, 1, [6, 5.5], true);
    expect(added.grounds[0]!.points).toHaveLength(5);
    expect(added.grounds[0]!.points[2]).toEqual([6, 5.5]);
    // Dragged back into the line between its neighbours.
    const back = tidyAreas(moveAreaCorner(added, { kind: "ground", id: "g1" }, 2, [5, 5.5]));
    expect(back.grounds[0]!.points).toEqual(TERRACE);
    expect(tidyAreas(f)).toBe(f);
  });

  test("they are copied, pasted and deleted like everything else", () => {
    const f = garden();
    const clip = copyItems(f, [{ kind: "ground", id: "g1" }])!;
    const { floor: next, refs } = pasteItems(f, clip, [10, 10]);
    expect(refs).toEqual([{ kind: "ground", id: "g3" }]);
    expect(area(next.grounds[2]!.points)).toBeCloseTo(15);
    expect(deleteItems(next, refs).grounds.map((g) => g.id)).toEqual(["g1", "g2"]);
  });

  test("a path is as wide as it should be, also around a corner", () => {
    const straight = stripAlong(
      [
        [0, 0],
        [10, 0],
      ],
      1.2,
    );
    expect(area(straight)).toBeCloseTo(12);
    const corner = stripAlong(
      [
        [0, 0],
        [10, 0],
        [10, 10],
      ],
      1,
    );
    expect(corner).toHaveLength(6);
    expect(area(corner)).toBeCloseTo(20);
    expect(stripAlong([[1, 1]], 1)).toEqual([]);
  });

  test("new points snap to the corners of an area", () => {
    const snapped = snapPoint(garden(), [4.95, 7.04], { tolerance: 0.2, grid: 0 });
    expect(snapped).toMatchObject({ kind: "corner", point: [5, 7] });
  });
});

describe("devices outside", () => {
  const lamp = (f: Floor, at: Point): Floor => addDevice(f, `light.l${at.join("_")}`, at).floor;
  const posts = (f: Floor): string[] => standingOutside(floorGeometry(f)).map((d) => d.entity_id);

  test("what stands free outside has a post, but not what hangs on the house", () => {
    const f = [
      [2, 2],
      [-3, 2],
      [2, -0.4],
    ].reduce<Floor>((g, at) => lamp(g, at as unknown as Point), { ...garden(), devices: [] });
    expect(posts(f)).toEqual(["light.l-3_2"]);
    // A parasol holds it, and what lies on the ground needs nothing.
    expect(posts(addFurniture(f, "parasol", [-3, 2]).floor)).toEqual([]);
    expect(posts({ ...f, devices: f.devices.map((d) => ({ ...d, z: 0.1 })) })).toEqual([]);
    // Without rooms, nobody knows what is outside.
    expect(posts({ ...f, rooms: [] })).toEqual([]);
  });

  test("a device of the garden is offered a place there, and not in the house", () => {
    let f = garden();
    const { id } = f.grounds[0]!;
    for (let i = 0; i < 6; i++) {
      const at = freeSpot(f, id)!;
      expect(roomAt(floorGeometry(f), at)).toBeNull();
      f = lamp(f, at);
    }
    expect(freeSpot(f, "nothing")).toBeNull();
  });

  test("next to a big house as well, and nowhere when the house covers all of it", () => {
    const square = (r: number): Point[] => [
      [-r, -r],
      [r, -r],
      [r, r],
      [-r, r],
    ];
    const withLawn = (r: number): Floor =>
      addGround(addRoom(emptyPlan("Home", "Ground").floors[0]!, square(10)).floor, square(r), {
        name: "Lawn",
        material: "grass",
      }).floor;
    const f = withLawn(16);
    const at = freeSpot(f, f.grounds[0]!.id);
    expect(at).not.toBeNull();
    expect(roomAt(floorGeometry(f), at!)).toBeNull();
    const covered = withLawn(9);
    expect(freeSpot(covered, covered.grounds[0]!.id)).toBeNull();
  });

  test("what is outside belongs to the picture, also without a garden", () => {
    const f = lamp({ ...garden(), grounds: [], devices: [] }, [12, 2]);
    expect(floorGeometry(f).house!.maxX).toBe(12);
  });
});

describe("parts of a plan", () => {
  test("without the garden, only the house is left", () => {
    const f = garden();
    const house = withoutSurroundings(f);
    expect(house.grounds).toEqual([]);
    expect(house.devices.map((d) => d.id)).toEqual(["room"]);
    expect(withoutSurroundings(f)).toBe(house);
    expect(withoutSurroundings(house)).toBe(house);
    expect(onlyRooms(f, ["r1"]).grounds).toEqual([]);
    // Next to the lawn is outside too, but a lamp on the wall belongs to the house.
    const far = { ...f, devices: [...f.devices, lamp("far", 40, 2), lamp("wall", 2, -0.2)] };
    const ids = (g: Floor): string[] => withoutSurroundings(g).devices.map((d) => d.id);
    expect(ids(far)).toEqual(["room"]);
    expect(ids({ ...far, grounds: [] })).toContain("wall");
    expect(ids({ ...far, grounds: [] })).not.toContain("far");
  });

  test("the whole floor moves with its garden, and a copy of it has no garden", () => {
    const f = garden();
    expect(moveFloor(f, [2, 0]).grounds[0]!.points[0]).toEqual([2, 4]);
    const plan = { ...emptyPlan("Home", "Ground"), floors: [f] };
    const { plan: two } = addFloor(plan, "First floor", { copyFrom: f.id });
    expect(two.floors[1]!.grounds).toEqual([]);
    expect(two.floors[1]!.rooms).toHaveLength(1);
  });

  test("an area gets another surface", () => {
    const f = updateItem(garden(), { kind: "ground", id: "g1" }, { material: "paving" });
    expect(f.grounds[0]!.material).toBe("paving");
  });
});
