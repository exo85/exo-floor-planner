import { describe, expect, test } from "vitest";
import {
  backgroundCenter,
  commonThickness,
  freeSpot,
  resizeRoom,
  resizeWall,
  roomSize,
  rotateBackground,
  scaleBackground,
  setThickness,
  shiftWall,
  snapMove,
  wallRun,
} from "../../../src/core/arrange.ts";
import { distance } from "../../../src/core/geometry/vec.ts";
import { addDevice, addRoom, moveCorners } from "../../../src/core/ops.ts";
import { normalizeFloor } from "../../../src/core/topology.ts";
import { EMPTY_BACKGROUND, type Floor, type Point } from "../../../src/core/types.ts";
import { floor } from "./helpers.ts";

const rect = (x: number, y: number, w: number, h: number): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

/** One wide room above, two rooms below it. */
function house(): Floor {
  const a = addRoom(floor(), rect(0, 0, 6, 3), { name: "Top" }).floor;
  const b = addRoom(a, rect(0, 3, 2, 3), { name: "Left" }).floor;
  return addRoom(b, rect(2, 3, 4, 3), { name: "Right" }).floor;
}
const named = (f: Floor, name: string) => f.rooms.find((r) => r.name === name)!;
const wallAt = (f: Floor, p: Point) =>
  f.walls.find((w) => distance([(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], p) < 0.01)!;

describe("walls in one line", () => {
  test("a wall that is split by others is still one line", () => {
    const f = house();
    expect(wallRun(f, wallAt(f, [1, 3]).id)).toHaveLength(2);
    expect(wallRun(f, wallAt(f, [2, 4.5]).id)).toHaveLength(1);
  });

  test("moving it keeps all rooms rectangular", () => {
    const f = house();
    const moved = normalizeFloor(moveCorners(f, shiftWall(f, wallAt(f, [1, 3]).id, [0.3, 1])));
    expect(roomSize(moved, named(moved, "Top"))?.depth).toBeCloseTo(4 - 0.12);
    expect(roomSize(moved, named(moved, "Left"))?.depth).toBeCloseTo(2 - 0.12);
    expect(roomSize(moved, named(moved, "Right"))?.width).toBeCloseTo(4 - 0.12);
  });
});

describe("snapMove", () => {
  test("several corners move together to the nearest line", () => {
    const f = house();
    const corners = rect(10, 0.03, 2, 2);
    const { by } = snapMove(f, corners, [0.02, 0], { tolerance: 0.1, grid: 0.1 });
    expect(by[1]).toBeCloseTo(-0.03);
  });

  test("what lines up already does not stop the other direction", () => {
    // The corners are level with the top of the house, but not near anything sideways.
    const { by } = snapMove(house(), rect(10, 0, 2, 2), [0.43, 0.02], {
      tolerance: 0.1,
      grid: 0.1,
    });
    expect(by).toEqual([0.4, 0]);
  });

  test("a wall only moves sideways, in steps of the grid", () => {
    const f = house();
    const wall = wallAt(f, [2, 4.5]);
    const { by } = snapMove(f, [wall.a, wall.b], [0.43, 1], { tolerance: 0.05, grid: 0.1 }, [1, 0]);
    expect(by).toEqual([0.4, 0]);
  });
});

describe("sizes", () => {
  test("a room gets the exact size that was typed, measured between the walls", () => {
    const f = house();
    const wide = normalizeFloor(resizeRoom(f, named(f, "Left"), { width: 2.5, depth: 3.25 }));
    const size = roomSize(wide, named(wide, "Left"))!;
    expect(size.width).toBeCloseTo(2.5);
    expect(size.depth).toBeCloseTo(3.25);
    // The neighbour gives way and stays a rectangle.
    expect(roomSize(wide, named(wide, "Right"))?.width).toBeCloseTo(3.88 - 0.62);
    expect(roomSize(wide, named(wide, "Right"))?.depth).toBeCloseTo(3.25);
  });

  test("other shapes have no single width", () => {
    const l = addRoom(floor(), [
      [0, 0],
      [4, 0],
      [4, 1],
      [2, 1],
      [2, 3],
      [0, 3],
    ]).floor;
    expect(roomSize(l, l.rooms[0]!)).toBeNull();
  });

  test("a wall gets the length that was typed", () => {
    const f = floor({
      walls: [
        {
          id: "w1",
          a: [0, 0],
          b: [3, 0],
          thickness: 0.1,
          height: null,
          color: null,
          material: null,
          turn: 0,
        },
      ],
    });
    expect(resizeWall(f, f.walls[0]!, 4.2).walls[0]!.b).toEqual([4.2, 0]);
  });
});

test("devices are placed next to each other, not on top of each other", () => {
  let f = house();
  const { id } = named(f, "Right");
  for (let i = 0; i < 5; i++) f = addDevice(f, `light.a${i}`, freeSpot(f, id)!).floor;
  for (const a of f.devices) {
    expect(a.x).toBeGreaterThan(2);
    expect(a.y).toBeGreaterThan(3);
    for (const b of f.devices) {
      if (a !== b) expect(distance([a.x, a.y], [b.x, b.y])).toBeGreaterThan(0.5);
    }
  }
});

test("outer walls get another thickness in one step", () => {
  const f = setThickness(house(), "outer", 0.3);
  expect(commonThickness(f, "outer")).toBe(0.3);
  expect(commonThickness(f, "inner")).toBe(0.12);
  // Between the rooms: two pieces under the top room, and one between the lower rooms.
  expect(f.walls.filter((w) => w.thickness === 0.12)).toHaveLength(3);
  expect(commonThickness(floor(), "outer")).toBeNull();
});

describe("background picture", () => {
  const picture = { ...EMPTY_BACKGROUND, image_id: "a", scale: 0.01, x: -1, y: -2 };

  test("two points and a distance give the scale, and the first point stays", () => {
    // These points are 2 m apart now, and are 5 m apart in the real home.
    const result = scaleBackground(picture, [1, 1], [3, 1], 5);
    expect(result.scale).toBeCloseTo(0.025);
    const pixel = [(1 - picture.x) / picture.scale, (1 - picture.y) / picture.scale] as const;
    expect(result.x + pixel[0] * result.scale).toBeCloseTo(1);
    expect(result.y + pixel[1] * result.scale).toBeCloseTo(1);
  });

  test("nonsense does not change anything", () => {
    expect(scaleBackground(picture, [1, 1], [1, 1], 5)).toBe(picture);
    expect(scaleBackground(picture, [1, 1], [2, 1], Number.NaN)).toBe(picture);
  });

  test("turning keeps the middle in place", () => {
    const before = backgroundCenter(picture, 400, 300);
    const after = backgroundCenter(rotateBackground(picture, 90, before), 400, 300);
    expect(distance(before, after)).toBeLessThan(0.002);
  });
});
