import { describe, expect, test } from "vitest";
import { divideRoom, dividingCorners, dividingLine } from "../../../src/core/divide.ts";
import { area } from "../../../src/core/geometry/polygon.ts";
import { distance } from "../../../src/core/geometry/vec.ts";
import { addOpening, addRoom, addWall, emptyFloor } from "../../../src/core/ops.ts";
import { mergeRooms, newRoom } from "../../../src/core/rooms.ts";
import { normalizeFloor } from "../../../src/core/topology.ts";
import type { Floor, OpeningType, Point, Room } from "../../../src/core/types.ts";

/** An invented open room, 9 by 6 metres. A short wall comes from the top, at 5 metres. */
function openRoom(length = 2.5): Floor {
  const { floor } = addRoom(
    emptyFloor("f1", "Test"),
    [
      [0, 0],
      [9, 0],
      [9, 6],
      [0, 6],
    ],
    { name: "Open" },
  );
  return length ? addWall(floor, [5, 0], [5, length]) : floor;
}

const room = (floor: Floor) => floor.rooms[0]!;
const lineOf = (floor: Floor, from: Point, to: Point): readonly Point[] | null => {
  const line = dividingLine(floor, room(floor), from, to);
  // From top to bottom, whatever was tapped first.
  return line && line[0]![1] > line[line.length - 1]![1] ? [...line].reverse() : line;
};
const sizes = (floor: Floor, from: Point, to: Point): number[] | null =>
  divideRoom(floor, room(floor).id, from, to)?.floor.rooms.map((r) => +area(r.points).toFixed(2)) ??
  null;

const along: Point[] = [
  [5, 0],
  [5, 2.5],
  [5, 6],
];

describe("two taps do not have to be exact", () => {
  test.each<[string, Point, Point]>([
    ["exactly the end of the wall and the middle of the other one", [5, 2.5], [5, 6]],
    ["the inner side of the outer wall", [5, 2.5], [5, 5.87]],
    ["well before the outer wall", [5, 2.5], [5, 4.4]],
    ["behind the outer wall", [5, 2.5], [5, 6.7]],
    ["the side of the short wall", [5.05, 1.4], [5, 6]],
    ["where the short wall begins", [5, 0], [5, 6]],
    ["a little below the end of the short wall", [5.03, 2.9], [5.03, 6]],
    ["from the other side", [5, 5.8], [5, 2.5]],
  ])("%s", (_, from, to) => {
    const floor = openRoom();
    const line = lineOf(floor, from, to)!;
    expect(line).toHaveLength(3);
    line.forEach((p, i) => expect(distance(p, along[i]!)).toBeLessThan(0.06));
    const [left, right] = sizes(floor, from, to)!;
    expect(left).toBeCloseTo(30, 0);
    expect(right).toBeCloseTo(24, 0);
  });

  test("a line from wall to wall, both taps in the middle of the room", () => {
    const floor = openRoom(0);
    expect(lineOf(floor, [3, 2], [3, 3])).toEqual([
      [3, 0],
      [3, 6],
    ]);
    expect(sizes(floor, [3, 2], [3, 3])).toEqual([36, 18]);
  });

  test("a line goes on to a wall in the room, not through it", () => {
    // From the left to the side of the short wall, and up along it.
    expect(lineOf(openRoom(), [0, 1.5], [3, 1.5])).toEqual([
      [5, 0],
      [5, 1.5],
      [0, 1.5],
    ]);
  });

  test("a wall that stands free does not stop the line", () => {
    const floor = addWall(openRoom(0), [5, 2], [5, 4]);
    const result = divideRoom(floor, room(floor).id, [5, 4], [5, 6])!;
    expect(result.floor.rooms.map((r) => area(r.points))).toEqual([30, 24]);
    // The wall is part of the border now.
    expect(result.floor.rooms[0]!.points).toContainEqual([5, 2]);
  });

  test("the first tap is caught by ends of walls and by corners that point into the room", () => {
    expect(dividingCorners(openRoom(), room(openRoom()))).toEqual([[5, 2.5]]);
    const { floor } = addRoom(emptyFloor("f1", "Test"), [
      [0, 0],
      [6, 0],
      [6, 2],
      [2, 2],
      [2, 6],
      [0, 6],
    ]);
    expect(dividingCorners(floor, room(floor))).toEqual([[2, 2]]);
  });
});

describe("doors and windows stay where they are", () => {
  /** With an opening in the lower wall. Its middle is 3 metres from the left. */
  function withOpening(type: OpeningType, width: number): Floor {
    const floor = openRoom(0);
    const wall = floor.walls.find((w) => w.a[1] === 6 && w.b[1] === 6)!;
    const added = addOpening(floor, wall.id, Math.abs(wall.a[0] - 3), type)!.floor;
    return {
      ...added,
      openings: added.openings.map((o) => ({ ...o, width, contact_entity: "binary_sensor.demo" })),
    };
  }
  const places = (floor: Floor): number[][] =>
    floor.openings
      .map((o) => {
        const w = floor.walls.find((x) => x.id === o.wall_id)!;
        const x = w.a[0] + ((w.b[0] - w.a[0]) * o.offset) / distance(w.a, w.b);
        return [+(x - o.width / 2).toFixed(2), +(x + o.width / 2).toFixed(2)];
      })
      .sort((a, b) => a[0]! - b[0]!);
  const divided = (floor: Floor, x: number): Floor =>
    divideRoom(floor, room(floor).id, [x, 0], [x, 6])!.floor;

  test("a wide window gets a part in both rooms, each with the sensor", () => {
    const floor = divided(withOpening("window", 3), 3.5);
    expect(places(floor)).toEqual([
      [1.5, 3.48],
      [3.52, 4.5],
    ]);
    expect(new Set(floor.openings.map((o) => o.id)).size).toBe(2);
    expect(floor.openings.map((o) => o.contact_entity)).toEqual([
      "binary_sensor.demo",
      "binary_sensor.demo",
    ]);
  });

  test("a line ends beside a door, and beside a window that would get a tiny part", () => {
    const door = divided(withOpening("door", 1), 3.2);
    expect(places(door)).toEqual([[2.5, 3.5]]);
    expect(door.rooms[0]!.points).toContainEqual([3.52, 6]);
    const window = divided(withOpening("window", 3), 4.4);
    expect(places(window)).toEqual([[1.5, 4.5]]);
    expect(window.rooms[0]!.points).toContainEqual([4.52, 6]);
  });
});

describe("who sees the parts", () => {
  const square = (id: string, x: number, seen_by: readonly string[] | null): Room => ({
    ...newRoom(id, [
      [x, 0],
      [x + 4, 0],
      [x + 4, 4],
      [x, 4],
    ]),
    seen_by,
  });

  test("both halves of a private room are private", () => {
    const divided = divideRoom(
      { ...emptyFloor("a", ""), rooms: [square("a", 0, ["anna"])] },
      "a",
      [2, 0],
      [2, 4],
    )!;
    expect(divided.floor.rooms.map((r) => r.seen_by)).toEqual([["anna"], ["anna"]]);
  });

  test("only who has seen all of the rooms sees the merged one", () => {
    const merged = (...seen: (readonly string[] | null)[]) =>
      mergeRooms(
        normalizeFloor({
          ...emptyFloor("a", ""),
          rooms: seen.map((s, i) => square(`r${i}`, i * 4, s)),
        }),
        seen.map((_, i) => `r${i}`),
      )!.rooms[0]!.seen_by;
    expect(merged(null, null)).toBe(null);
    expect(merged(null, ["anna"])).toEqual(["anna"]);
    expect(merged(["anna"], ["ben"], null)).toEqual([]);
  });
});
