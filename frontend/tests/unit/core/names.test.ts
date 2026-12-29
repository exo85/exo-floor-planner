import { describe, expect, test } from "vitest";
import { divideRoom } from "../../../src/core/divide.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { moveFloor } from "../../../src/core/import/place.ts";
import { nameAfter, placeLabels, type LabelRequest } from "../../../src/core/labels.ts";
import {
  addGround,
  addRoom,
  copyItems,
  emptyFloor,
  moveCorners,
  moveItems,
  pasteItems,
  updateItem,
  type ItemRef,
} from "../../../src/core/ops.ts";
import type { Floor, Point } from "../../../src/core/types.ts";

const box = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

/** An invented room next to another one, and a lawn. Two of them have a name that was moved. */
function plan(): { floor: Floor; room: ItemRef; lawn: ItemRef } {
  let { floor, id } = addRoom(emptyFloor("f1", "Test"), box(0, 0, 4, 3), { name: "Office" });
  const room: ItemRef = { kind: "room", id };
  ({ floor } = addRoom(floor, box(4, 0, 7, 3), { name: "Hall" }));
  ({ floor, id } = addGround(floor, box(0, 5, 7, 9), { name: "Lawn" }));
  const lawn: ItemRef = { kind: "ground", id };
  floor = updateItem(floor, room, { name_at: [1, 2.5] });
  floor = updateItem(floor, lawn, { name_at: [6, 8] });
  return { floor, room, lawn };
}
const places = (floor: Floor): (Point | null)[] =>
  [...floor.rooms, ...floor.grounds].map((r) => r.name_at);

describe("a name that was moved", () => {
  test("goes along with its room, also when it is copied, and with the whole floor", () => {
    const { floor, room, lawn } = plan();
    expect(places(moveItems(floor, [room], [10, 1]))).toEqual([[11, 3.5], null, [6, 8]]);
    expect(places(moveItems(floor, [lawn], [0, 2]))).toEqual([[1, 2.5], null, [6, 10]]);
    expect(places(moveFloor(floor, [-1, -1]))).toEqual([[0, 1.5], null, [5, 7]]);
    const pasted = pasteItems(floor, copyItems(floor, [room])!, [20, 1.5]).floor;
    expect(pasted.rooms[2]!.name_at).toEqual([19, 2.5]);
  });

  test("stays when a wall moves, and goes back when the wall was moved over it", () => {
    const { floor } = plan();
    const wallTo = (x: number): Floor =>
      moveCorners(
        floor,
        new Map([
          ["4000,0", [x, 0] as Point],
          ["4000,3000", [x, 3] as Point],
        ]),
      );
    expect(wallTo(2).rooms[0]!.name_at).toEqual([1, 2.5]);
    expect(wallTo(0.5).rooms[0]!.name_at).toBeNull();
    // It can also be next to a small room on purpose. Then nothing brings it back.
    const [office] = floor.rooms;
    expect(nameAfter({ ...office!, name_at: [-1, 1] }, box(0, 0, 0.5, 3))).toEqual([-1, 1]);
  });

  test("says which part keeps the name when the room is divided", () => {
    const { floor, room } = plan();
    const names = (at: Point): string[] => {
      const placed = updateItem(floor, room, { name_at: at });
      const { floor: next } = divideRoom(placed, room.id, [2, 0], [2, 3])!;
      return next.rooms
        .filter((r) => r.points.some((p) => p[0] === 2))
        .sort((a, b) => Math.min(...a.points.map((p) => p[0])) - b.points[0]![0])
        .map((r) => r.name);
    };
    expect(names([1, 1])).toEqual(["Office", ""]);
    expect(names([3, 1])).toEqual(["", "Office"]);
  });

  test("next to a small room, it belongs to what has to fit on the screen", () => {
    const { floor, room } = plan();
    const far = updateItem(floor, room, { name_at: [-2, 1] });
    expect(floorGeometry(far).bounds!.minX).toBe(-2);
  });
});

describe("placing names on the screen", () => {
  const label = (id: string, at: Point, fixed: boolean, size = 200): LabelRequest => ({
    id,
    at,
    fixed,
    w: 60,
    h: 18,
    room: { x: at[0] - size / 2, y: at[1] - size / 2, w: size, h: size },
  });

  test("devices push names away, but not one that somebody has placed", () => {
    const lamp = [{ x: 85, y: 85, w: 30, h: 30 }];
    const free = placeLabels([label("a", [100, 100], false)], lamp).get("a");
    expect(free).not.toEqual([100, 100]);
    expect(placeLabels([label("a", [100, 100], true)], lamp).get("a")).toEqual([100, 100]);
  });

  test("it is shown even where the room is too small, and others make room", () => {
    const both = placeLabels(
      [label("other", [110, 104], false), label("mine", [100, 100], true, 20)],
      [],
    );
    expect(both.get("mine")).toEqual([100, 100]);
    expect(both.get("other")).not.toEqual([110, 104]);
  });

  test("two of them never cover each other: the larger room wins, except while editing", () => {
    const two = [label("small", [100, 100], true, 100), label("large", [120, 105], true, 300)];
    expect([...placeLabels(two, [])]).toEqual([
      ["large", [120, 105]],
      ["small", null],
    ]);
    expect(placeLabels(two, [], true).get("small")).toEqual([100, 100]);
  });
});
