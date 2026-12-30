import { describe, expect, test } from "vitest";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import {
  commonParts,
  cutOut,
  edgeInside,
  sharedArea,
  triangles,
} from "../../../src/core/geometry/cut.ts";
import { area, pointInPolygon } from "../../../src/core/geometry/polygon.ts";
import { hitTest, itemsInside } from "../../../src/core/hit-test.ts";
import { placeFloors } from "../../../src/core/import/place.ts";
import {
  addFloor,
  addFurniture,
  addHole,
  addRoom,
  copyItems,
  deleteItems,
  emptyFloor,
  emptyPlan,
  moveAreaCorner,
  moveItems,
  pasteItems,
  sendToFloor,
  tidyAreas,
  updateFloor,
  updateItem,
} from "../../../src/core/ops.ts";
import { onlyRooms } from "../../../src/core/part.ts";
import { isOpen, openAbove, stairsFromBelow, stairwell } from "../../../src/core/stairwell.ts";
import type { Floor, Plan, Point } from "../../../src/core/types.ts";

const box = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const L: Point[] = [
  [0, 0],
  [6, 0],
  [6, 2],
  [2, 2],
  [2, 5],
  [0, 5],
];
const sum = (parts: readonly (readonly Point[])[]): number =>
  parts.reduce((total, p) => total + area(p), 0);

describe("cutting", () => {
  test("triangles fill a shape, whichever way round it is drawn", () => {
    for (const shape of [L, [...L].reverse()]) {
      const parts = triangles(shape);
      expect(parts).toHaveLength(4);
      expect(sum(parts)).toBeCloseTo(area(L));
    }
    // A corner in a straight line changes nothing.
    expect(
      sum(
        triangles([
          [0, 0],
          [1, 0],
          [2, 0],
          [2, 2],
          [1, 2],
          [0, 2],
        ]),
      ),
    ).toBeCloseTo(4);
  });

  test("a hole takes away its size, and nothing else", () => {
    const hole = box(1, 1, 1.8, 2.5);
    const parts = cutOut(L, [hole]);
    expect(sum(parts)).toBeCloseTo(area(L) - area(hole));
    const isLeft = (p: Point): boolean => parts.some((part) => pointInPolygon(p, part));
    expect(isLeft([1.4, 1.7])).toBe(false);
    expect(isLeft([0.6, 1.7])).toBe(true);
    expect(isLeft([5, 1])).toBe(true);
    // Outside of the shape, there was no floor before.
    expect(isLeft([4, 4])).toBe(false);
  });

  test("holes that reach over the edge, lie on each other, or have dents", () => {
    expect(sum(cutOut(L, [box(-1, -1, 1, 1)]))).toBeCloseTo(area(L) - 1);
    expect(sum(cutOut(L, [box(1, 0, 3, 1), box(2, 0, 4, 1)]))).toBeCloseTo(area(L) - 3);
    expect(sum(cutOut(box(-1, -1, 7, 6), [L]))).toBeCloseTo(8 * 7 - area(L));
    expect(cutOut(L, [box(10, 10, 12, 12)])).toEqual([L]);
    expect(cutOut(box(1, 1, 2, 2), [box(0, 0, 3, 3)])).toEqual([]);
  });

  test("what two shapes share", () => {
    expect(sharedArea(L, box(1, 1, 3, 3))).toBeCloseTo(3);
    expect(sum(commonParts(L, box(1, 1, 3, 3)))).toBeCloseTo(3);
    expect(sharedArea(L, box(3, 3, 5, 5))).toBeCloseTo(0);
  });

  test("the part of an edge that is in a room", () => {
    expect(edgeInside([-1, 1], [3, 1], [box(0, 0, 2, 2)])).toEqual([
      [
        [0, 1],
        [2, 1],
      ],
    ]);
    expect(edgeInside([-1, 3], [3, 3], [box(0, 0, 2, 2)])).toEqual([]);
  });
});

const upper = (): { floor: Floor; room: string; hole: string } => {
  const { floor, id: room } = addRoom(emptyFloor("floor2", "First floor"), box(0, 0, 6, 5), {
    name: "Landing",
  });
  const added = addHole(floor, box(1, 1, 2, 3));
  return { floor: added.floor, room, hole: added.id };
};

describe("holes on a floor", () => {
  test("the room is smaller, and the hole can be tapped", () => {
    const { floor, room, hole } = upper();
    const whole = floorGeometry({ ...floor, holes: [] }).rooms[0]!.area;
    expect(floorGeometry(floor).rooms[0]!.area).toBeCloseTo(whole - 2);
    expect(hitTest(floor, [1.5, 2], 0.05)).toEqual({ kind: "hole", id: hole });
    expect(hitTest(floor, [4, 2], 0.05)).toEqual({ kind: "room", id: room });
    expect(itemsInside(floor, [0.5, 0.5], [2.5, 3.5])).toEqual([{ kind: "hole", id: hole }]);
  });

  test("it moves alone or with its room, and goes away with the floor", () => {
    const { floor, room, hole } = upper();
    const alone = moveItems(floor, [{ kind: "hole", id: hole }], [1, 0]);
    expect(alone.holes[0]!.points).toEqual(box(2, 1, 3, 3));
    expect(alone.rooms).toEqual(floor.rooms);
    const both = moveItems(floor, [{ kind: "room", id: room }], [1, 1]);
    expect(both.holes[0]!.points).toEqual(box(2, 2, 3, 4));
    expect(deleteItems(floor, [{ kind: "hole", id: hole }]).holes).toEqual([]);
    expect(deleteItems(floor, [{ kind: "room", id: room }]).holes).toEqual([]);
    expect(deleteItems(floor, [{ kind: "wall", id: floor.walls[0]!.id }]).holes).toHaveLength(1);
  });

  test("copies get their own id, also together with the room", () => {
    const { floor, room, hole } = upper();
    const one = pasteItems(floor, copyItems(floor, [{ kind: "hole", id: hole }])!, [4, 2]);
    expect(one.refs).toEqual([{ kind: "hole", id: "h2" }]);
    expect(one.floor.holes[1]!.points).toEqual(box(3.5, 1, 4.5, 3));
    const all = pasteItems(floor, copyItems(floor, [{ kind: "room", id: room }])!, [20, 20]);
    expect(all.floor.holes).toHaveLength(2);
  });

  test("corners are moved, added and tidied up", () => {
    const { floor, hole } = upper();
    const ref = { kind: "hole", id: hole } as const;
    const more = moveAreaCorner(floor, ref, 0, [1.5, 0.5], true);
    expect(more.holes[0]!.points).toHaveLength(5);
    const back = tidyAreas(moveAreaCorner(more, ref, 1, [1.5, 1]));
    expect(back.holes[0]!.points).toEqual(box(1, 1, 2, 3));
    expect(tidyAreas(floor)).toBe(floor);
  });

  test("a card with only some rooms has only their holes", () => {
    const { floor, room } = upper();
    const two = addRoom(floor, box(6, 0, 9, 5), { name: "Study" });
    expect(onlyRooms(two.floor, [room]).holes).toHaveLength(1);
    expect(onlyRooms(two.floor, [two.id]).holes).toEqual([]);
  });
});

/** Two floors of the same shape, with stairs on the lower one. */
function house(type = "stairs", rotation = 0): { plan: Plan; piece: Floor["furniture"][number] } {
  let plan = emptyPlan("Home", "Ground floor");
  ({ plan } = addFloor(plan, "First floor"));
  for (const { id } of plan.floors) {
    plan = updateFloor(plan, id, (f) => addRoom(f, box(0, 0, 8, 8)).floor);
  }
  plan = updateFloor(plan, "floor1", (f) => {
    const added = addFurniture(f, type, [4, 4]);
    return updateItem(added.floor, { kind: "furniture", id: added.id }, { rotation });
  });
  return { plan, piece: plan.floors[0]!.furniture[0]! };
}

describe("stairs", () => {
  test("the hole has the shape of the stairs", () => {
    const { piece } = house("stairs", 90);
    expect(area(stairwell(piece))).toBeCloseTo(piece.w * piece.d);
    expect(pointInPolygon([4 + piece.d / 2 - 0.1, 4], stairwell(piece))).toBe(true);
    // Around the corner, there is floor.
    const corner = { ...house("stairs_corner").piece, w: 2.4, d: 2.4 };
    expect(area(stairwell(corner))).toBeCloseTo(2.4 * 2.4 - 1.4 * 1.4);
    expect(pointInPolygon([4.8, 4.8], stairwell(corner))).toBe(false);
    expect(area(stairwell(house("spiral_stairs").piece))).toBeLessThan(1.7 * 1.7 * 0.8);
  });

  test("one hole in the floor above, not two", () => {
    const { plan, piece } = house();
    const opened = openAbove(plan, "floor1", piece)!;
    expect(opened.floor.name).toBe("First floor");
    expect(opened.plan.floors.map((f) => f.holes.length)).toEqual([0, 1]);
    expect(isOpen(opened.plan.floors[1]!, stairwell(piece))).toBe(true);
    expect(openAbove(opened.plan, "floor1", piece)).toBeNull();
    // There is nothing above the top floor, and a sofa needs no hole.
    expect(openAbove(plan, "floor2", piece)).toBeNull();
    expect(openAbove(plan, "floor1", { ...piece, type: "sofa" })).toBeNull();
  });

  test("stairs that a drawing repeats on the next floor become a hole", () => {
    const { plan, piece } = house();
    const repeated = updateFloor(plan, "floor2", (f) => ({
      ...f,
      furniture: [
        { ...piece, id: "f1", d: piece.d - 0.4 },
        { ...piece, id: "f2", x: 7, y: 2 },
      ],
    }));
    const next = stairsFromBelow(repeated, ["floor1", "floor2"]).floors[1]!;
    expect(next.holes).toHaveLength(1);
    // Other stairs stay.
    expect(next.furniture.map((f) => f.id)).toEqual(["f2"]);
    // A floor that was there before is not touched.
    expect(stairsFromBelow(repeated, ["floor1"])).toBe(repeated);

    // They go on to the attic: the stairs stay, and both floors above have a hole.
    const { plan: three } = addFloor(repeated, "Attic");
    const attic = updateFloor(three, three.floors[2]!.id, (f) => ({
      ...addRoom(f, box(0, 0, 8, 8)).floor,
      furniture: [{ ...piece, id: "f1" }],
    }));
    const all = stairsFromBelow(
      attic,
      attic.floors.map((f) => f.id),
    ).floors;
    expect(all.map((f) => f.holes.length)).toEqual([0, 1, 1]);
    expect(all.map((f) => f.furniture.map((i) => i.id))).toEqual([["f1"], ["f1", "f2"], []]);
  });

  test("an import does this by itself", () => {
    const { plan } = house();
    const [ground] = plan.floors as [Floor, Floor];
    const { plan: next } = placeFloors(emptyPlan("Home", "Ground floor"), [
      { floor: ground, name: "Ground floor", target: "floor1" },
      { floor: ground, name: "First floor", target: null },
    ]);
    expect(next.floors.map((f) => [f.holes.length, f.furniture.length])).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });
});

describe("to another floor", () => {
  const sofaOn = (plan: Plan): { plan: Plan; id: string } => {
    let id = "";
    const next = updateFloor(plan, "floor1", (f) => {
      const added = addFurniture(f, "sofa", [2, 6]);
      ({ id } = added);
      return added.floor;
    });
    return { plan: next, id };
  };

  test("a piece keeps its place, and is moved or copied", () => {
    const { plan, id } = sofaOn(house().plan);
    const refs = [{ kind: "furniture", id }] as const;
    const before = plan.floors[0]!.furniture.find((f) => f.id === id)!;
    const moved = sendToFloor(plan, "floor1", refs, "floor2", false)!;
    expect(moved.plan.floors.map((f) => f.furniture.map((i) => i.type))).toEqual([
      ["stairs"],
      ["sofa"],
    ]);
    expect(moved.plan.floors[1]!.furniture[0]).toEqual({ ...before, id: moved.refs[0]!.id });
    const copied = sendToFloor(plan, "floor1", refs, "floor2", true)!;
    expect(copied.plan.floors.map((f) => f.furniture.length)).toEqual([2, 1]);
    expect(copied.plan.floors[0]).toBe(plan.floors[0]);
  });

  test("a room takes along what is in it", () => {
    const { plan } = sofaOn(house().plan);
    const room = plan.floors[0]!.rooms[0]!.id;
    const three = addFloor(plan, "Attic");
    const moved = sendToFloor(three.plan, "floor1", [{ kind: "room", id: room }], three.id, false)!;
    const [ground, , attic] = moved.plan.floors;
    expect([ground!.rooms, ground!.walls, ground!.furniture]).toEqual([[], [], []]);
    expect(attic!.furniture.map((f) => f.type).sort()).toEqual(["sofa", "stairs"]);
    expect(attic!.rooms).toHaveLength(1);
  });

  test("nothing to put there", () => {
    const { plan } = house();
    expect(sendToFloor(plan, "floor1", [], "floor2", false)).toBeNull();
    expect(
      sendToFloor(plan, "floor1", [{ kind: "furniture", id: "f1" }], "floor1", true),
    ).toBeNull();
    expect(sendToFloor(plan, "floor1", [{ kind: "opening", id: "o1" }], "floor2", true)).toBeNull();
  });
});
