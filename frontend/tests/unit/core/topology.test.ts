import { describe, expect, test } from "vitest";
import { floorGeometry, lightBlockers, roomAt } from "../../../src/core/floor-geometry.ts";
import { pointOnWall, wallGeometry } from "../../../src/core/geometry/walls.ts";
import { distance } from "../../../src/core/geometry/vec.ts";
import { edgeKey, mergeStraightWalls, normalizeFloor } from "../../../src/core/topology.ts";
import type { Floor, Point } from "../../../src/core/types.ts";
import { door, floor, room, wall } from "./helpers.ts";

/** Where the middle of an opening is on the plan. */
function positionOf(f: Floor, id: string): Point {
  const o = f.openings.find((x) => x.id === id)!;
  const w = wallGeometry(f.walls).walls.find((x) => x.wall.id === o.wall_id)!;
  return pointOnWall(w, o.offset);
}

/** Every room edge must have exactly one wall with the same ends. */
function expectSharedWalls(f: Floor): void {
  const keys = f.walls.map((w) => edgeKey(w.a, w.b));
  expect(new Set(keys).size).toBe(keys.length);
  for (const r of f.rooms) {
    r.points.forEach((p, i) => {
      expect(keys).toContain(edgeKey(p, r.points[(i + 1) % r.points.length]!));
    });
  }
}

describe("normalizeFloor", () => {
  test("nothing to do keeps the walls as they are", () => {
    const walls = [wall("w1", [0, 0], [4, 0]), wall("w2", [4, 0], [4, 3])];
    expect(normalizeFloor(floor({ walls })).walls).toEqual(walls);
  });

  test("the same wall twice becomes one, and keeps both openings", () => {
    const result = normalizeFloor(
      floor({
        walls: [wall("w1", [0, 0], [4, 0]), wall("w2", [4, 0], [0, 0])],
        openings: [door("o1", "w1", 1), door("o2", "w2", 1)],
      }),
    );
    expect(result.walls).toHaveLength(1);
    expect(result.openings.map((o) => [o.wall_id, o.offset])).toEqual([
      ["w1", 1],
      ["w1", 3],
    ]);
    // The second door is described from the other side now, but it is the same door.
    expect(result.openings[1]).toMatchObject({ hinge: "right", swing: "out" });
  });

  test("a wall is split where another one touches it, and a door stays in place", () => {
    const result = normalizeFloor(
      floor({
        walls: [wall("w1", [0, 0], [6, 0]), wall("w2", [2, 0], [2, 3])],
        openings: [door("o1", "w1", 1), door("o2", "w1", 4.5)],
      }),
    );
    expect(result.walls).toHaveLength(3);
    expect(positionOf(result, "o1")).toEqual([1, 0]);
    expect(positionOf(result, "o2")).toEqual([4.5, 0]);
  });

  test("two crossing walls become four", () => {
    const result = normalizeFloor(
      floor({ walls: [wall("w1", [0, 1], [4, 1]), wall("w2", [2, 0], [2, 3])] }),
    );
    expect(result.walls).toHaveLength(4);
    expect(new Set(result.walls.map((w) => w.id)).size).toBe(4);
  });

  test("walls that partly lie on top of each other", () => {
    const result = normalizeFloor(
      floor({ walls: [wall("w1", [0, 0], [5, 0]), wall("w2", [3, 0], [7, 0])] }),
    );
    expect(result.walls.map((w) => distance(w.a, w.b)).sort()).toEqual([2, 2, 3]);
  });

  test("a small room next to a big one shares the wall in between", () => {
    const outline = (points: Point[], id: string) =>
      points.map((p, i) => wall(`${id}${i}`, p, points[(i + 1) % points.length]!));
    const big: Point[] = [
      [0, 0],
      [5, 0],
      [5, 6],
      [0, 6],
    ];
    const small: Point[] = [
      [5, 1],
      [8, 1],
      [8, 4],
      [5, 4],
    ];
    const result = normalizeFloor(
      floor({
        rooms: [room("big", big), room("small", small)],
        walls: [...outline(big, "a"), ...outline(small, "b")],
      }),
    );
    expectSharedWalls(result);
    // Three pieces on the shared side, three other walls of each room.
    expect(result.walls).toHaveLength(9);
    expect(result.rooms[0]!.points).toHaveLength(6);
  });

  test("corners a few millimetres apart become one", () => {
    const result = normalizeFloor(
      floor({ walls: [wall("w1", [0, 0], [4, 0]), wall("w2", [4.003, 0.002], [4, 3])] }),
    );
    expect(result.walls[1]!.a).toEqual([4, 0]);
  });

  test("an opening that does not fit any more gets smaller and stays on the wall", () => {
    const result = normalizeFloor(
      floor({ walls: [wall("w1", [0, 0], [0.7, 0])], openings: [door("o1", "w1", 0.1)] }),
    );
    const [o] = result.openings;
    expect(o!.offset - o!.width / 2).toBeGreaterThan(0);
    expect(o!.offset + o!.width / 2).toBeLessThan(0.7);
  });

  test("openings without a wall and rooms without a size are dropped", () => {
    const result = normalizeFloor(
      floor({
        rooms: [
          room("r", [
            [0, 0],
            [1, 0],
            [0, 0.001],
          ]),
        ],
        openings: [door("o1", "gone", 1)],
      }),
    );
    expect(result.rooms).toEqual([]);
    expect(result.openings).toEqual([]);
  });
});

describe("mergeStraightWalls", () => {
  const split = floor({
    walls: [wall("w1", [2, 0], [0, 0]), wall("w2", [2, 0], [6, 0])],
    openings: [door("o1", "w1", 0.5), door("o2", "w2", 3)],
  });

  test("joins two walls in one line and keeps the doors in place", () => {
    const result = mergeStraightWalls(split, [[2, 0]]);
    expect(result.walls).toHaveLength(1);
    expect(positionOf(result, "o1")).toEqual([1.5, 0]);
    expect(positionOf(result, "o2")).toEqual([5, 0]);
  });

  test("keeps the corner when another wall starts there", () => {
    const f = floor({ walls: [...split.walls, wall("w3", [2, 0], [2, 2])] });
    expect(mergeStraightWalls(f, [[2, 0]])).toBe(f);
  });

  test("keeps the corner when the thickness differs", () => {
    const f = floor({ walls: [split.walls[0]!, { ...split.walls[1]!, thickness: 0.3 }] });
    expect(mergeStraightWalls(f, [[2, 0]])).toBe(f);
  });
});

describe("floorGeometry", () => {
  const f = normalizeFloor(
    floor({
      rooms: [
        room("left", [
          [0, 0],
          [4, 0],
          [4, 3],
          [0, 3],
        ]),
        room("right", [
          [4, 0],
          [8, 0],
          [8, 3],
          [4, 3],
        ]),
      ],
      walls: [
        wall("n", [0, 0], [8, 0], 0.3),
        wall("e", [8, 0], [8, 3], 0.3),
        wall("s", [8, 3], [0, 3], 0.3),
        wall("w", [0, 3], [0, 0], 0.3),
        wall("m", [4, 0], [4, 3], 0.1),
      ],
      openings: [door("o1", "m", 1.5)],
    }),
  );

  test("calculates the visible floor of each room", () => {
    const [left] = floorGeometry(f).rooms;
    expect(left!.area).toBeCloseTo((4 - 0.15 - 0.05) * (3 - 0.3));
  });

  test("is only calculated once", () => {
    expect(floorGeometry(f)).toBe(floorGeometry(f));
  });

  test("finds the room of a point", () => {
    expect(roomAt(floorGeometry(f), [1, 1])?.room.id).toBe("left");
    expect(roomAt(floorGeometry(f), [5, 1])?.room.id).toBe("right");
    expect(roomAt(floorGeometry(f), [9, 1])).toBeNull();
  });

  test("an open door lets light through", () => {
    const closed = lightBlockers(floorGeometry(f), () => false);
    const open = lightBlockers(floorGeometry(f), () => true);
    expect(closed).toHaveLength(f.walls.length);
    expect(open).toHaveLength(f.walls.length + 1);
  });
});
