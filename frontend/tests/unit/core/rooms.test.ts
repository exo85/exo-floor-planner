import { describe, expect, test } from "vitest";
import { area } from "../../../src/core/geometry/polygon.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { addRoom, addWall, deleteItems, emptyFloor } from "../../../src/core/ops.ts";
import { divideRoom } from "../../../src/core/divide.ts";
import { findFaces, mergeRooms, roomsFromWalls } from "../../../src/core/rooms.ts";
import type { Floor, Point } from "../../../src/core/types.ts";

const box = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

function floorWith(rooms: Record<string, Point[]>): Floor {
  let floor = emptyFloor("floor1", "Test");
  for (const [name, points] of Object.entries(rooms)) {
    ({ floor } = addRoom(floor, points, { name }));
  }
  return floor;
}

const areas = (floor: Floor): Record<string, number> =>
  Object.fromEntries(floor.rooms.map((r) => [r.name, +area(r.points).toFixed(3)]));

describe("rooms from walls", () => {
  test("finds every closed area, and ignores walls with a free end", () => {
    let floor = floorWith({ a: box(0, 0, 4, 3), b: box(4, 0, 7, 3) });
    floor = addWall({ ...floor, rooms: [] }, [2, 0], [2, 1.5]);
    const { rooms, small } = findFaces(floor.walls);
    expect(rooms.map((r) => area(r)).sort((a, b) => a - b)).toEqual([9, 12]);
    expect(small).toEqual([]);
  });

  test("tiny spaces are not rooms", () => {
    const floor = floorWith({ a: box(0, 0, 4, 3), shaft: box(4, 0, 4.4, 3) });
    const { rooms, small } = findFaces(floor.walls);
    expect(rooms.map((r) => area(r))).toEqual([12]);
    expect(small).toHaveLength(1);
  });

  test("a new wall makes two rooms, and the old one keeps its name", () => {
    const floor = addWall(floorWith({ hall: box(0, 0, 6, 3) }), [2, 0], [2, 3]);
    const { floor: next, added } = roomsFromWalls(floor);
    expect(added).toHaveLength(1);
    expect(areas(next)).toEqual({ hall: 12, "": 6 });
  });

  test("an open space that was divided on purpose stays divided", () => {
    const floor = floorWith({ all: box(0, 0, 6, 3) });
    const divided = divideRoom(floor, floor.rooms[0]!.id, [2, 0], [2, 3])!.floor;
    expect(roomsFromWalls(divided)).toEqual({ floor: divided, added: [] });
  });
});

describe("dividing a room", () => {
  test("from edge to edge, without a new wall", () => {
    const floor = floorWith({ living: box(0, 0, 6, 4) });
    const result = divideRoom(floor, floor.rooms[0]!.id, [2, 0], [2, 4])!;
    expect(areas(result.floor)).toEqual({ living: 16, "": 8 });
    // The outer walls are split at the new corners, but there is no wall between.
    expect(result.floor.walls).toHaveLength(6);
    const g = floorGeometry(result.floor);
    const sum = g.rooms.reduce((s, r) => s + r.area, 0);
    // Together exactly as large as before: nothing is lost for a wall that is not there.
    expect(sum).toBeCloseTo(floorGeometry(floor).rooms[0]!.area, 6);
  });

  test("from the free end of a wall: the line follows the wall to the edge", () => {
    const floor = addWall(floorWith({ open: box(0, 0, 6, 4) }), [3, 0], [3, 2]);
    const result = divideRoom(floor, floor.rooms[0]!.id, [3, 2], [3, 4])!;
    expect(result.floor.rooms.map((r) => area(r.points))).toEqual([12, 12]);
    // Around a corner as well.
    const bent = divideRoom(floor, floor.rooms[0]!.id, [6, 3], [3, 2])!;
    expect(bent.floor.rooms.map((r) => area(r.points)).reduce((a, b) => a + b)).toBeCloseTo(24);
  });

  test("lines that do not work are refused", () => {
    const floor = floorWith({
      l: [
        [0, 0],
        [6, 0],
        [6, 2],
        [2, 2],
        [2, 6],
        [0, 6],
      ],
    });
    const { id } = floor.rooms[0]!;
    // Out of the room and in again, along an edge, and two taps at the same place.
    expect(divideRoom(floor, id, [6, 1], [1, 6])).toBeNull();
    expect(divideRoom(floor, id, [1, 0], [5, 0])).toBeNull();
    expect(divideRoom(floor, id, [1, 1], [1, 1.01])).toBeNull();
    expect(divideRoom(floor, id, [2, 2], [0, 2])).not.toBeNull();
  });
});

describe("merging rooms", () => {
  test("removes the wall between them", () => {
    const floor = floorWith({ a: box(0, 0, 4, 3), b: box(4, 0, 7, 3), c: box(0, 3, 7, 5) });
    const merged = mergeRooms(floor, [floor.rooms[0]!.id, floor.rooms[1]!.id])!;
    expect(areas(merged)).toEqual({ a: 21, c: 14 });
    // The corner between them is gone too: four walls around, and three for the other room.
    expect(merged.walls).toHaveLength(7);
    expect(merged.rooms[0]!.points).toHaveLength(4);
  });

  test("brings a divided room back", () => {
    const floor = floorWith({ living: box(0, 0, 6, 4) });
    const { floor: divided } = divideRoom(floor, floor.rooms[0]!.id, [2, 0], [2, 4])!;
    const merged = mergeRooms(
      divided,
      divided.rooms.map((r) => r.id),
    )!;
    expect(areas(merged)).toEqual({ living: 24 });
  });

  test("rooms that only touch at a corner, or around a hole, can not be merged", () => {
    const corner = floorWith({ a: box(0, 0, 2, 2), b: box(2, 2, 4, 4) });
    expect(
      mergeRooms(
        corner,
        corner.rooms.map((r) => r.id),
      ),
    ).toBeNull();
    const ring = floorWith({
      a: box(0, 0, 6, 2),
      b: box(0, 4, 6, 6),
      c: box(0, 2, 2, 4),
      d: box(4, 2, 6, 4),
      middle: box(2, 2, 4, 4),
    });
    expect(
      mergeRooms(
        ring,
        ring.rooms.filter((r) => r.name !== "middle").map((r) => r.id),
      ),
    ).toBeNull();
    expect(
      areas(
        mergeRooms(
          ring,
          ring.rooms.map((r) => r.id),
        )!,
      ),
    ).toEqual({ a: 36 });
  });

  test("after a wall was deleted", () => {
    const floor = floorWith({ a: box(0, 0, 4, 3), b: box(4, 0, 7, 3) });
    const wall = floor.walls.find((w) => w.a[0] === 4 && w.b[0] === 4)!;
    const open = deleteItems(floor, [{ kind: "wall", id: wall.id }]);
    expect(open.rooms).toHaveLength(2);
    const merged = mergeRooms(
      open,
      open.rooms.map((r) => r.id),
    )!;
    expect(areas(merged)).toEqual({ a: 21 });
  });
});
