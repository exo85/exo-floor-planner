import { describe, expect, test } from "vitest";
import { cameraAxes, project } from "../../../src/core/camera.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import type { Floor, Furniture, Opening, Point } from "../../../src/core/types.ts";
import {
  EYE,
  bestLook,
  canSee,
  groundHeight,
  isAtStairs,
  lookAt,
  standAt,
  startPlace,
  turnWalker,
  walk,
  walkCamera,
  walkTo,
  type Walker,
} from "../../../src/core/walk.ts";
import { door, floor, room, wall } from "./helpers.ts";

const PIECE = { rotation: 0, z: 0, color: null } as const;
const piece = (type: string, x: number, y: number, w: number, d: number, h: number): Furniture =>
  ({ ...PIECE, id: type, type, x, y, w, d, h }) as unknown as Furniture;

/** Two rooms next to each other, 4 by 4 metres each, with a door at y = 2. */
const home = (parts: Partial<Floor> = {}, openings: Opening[] = [door("d", "m", 2)]) =>
  floorGeometry(
    floor({
      rooms: [
        room("left", [
          [0, 0],
          [4, 0],
          [4, 4],
          [0, 4],
        ]),
        room("right", [
          [4, 0],
          [8, 0],
          [8, 4],
          [4, 4],
        ]),
      ],
      walls: [
        wall("n", [0, 0], [8, 0]),
        wall("e", [8, 0], [8, 4]),
        wall("s", [8, 4], [0, 4]),
        wall("w", [0, 4], [0, 0]),
        wall("m", [4, 0], [4, 4]),
      ],
      openings,
      ...parts,
    }),
  );

const at = (x: number, y: number, azimuth = 270): Walker => ({ at: [x, y], azimuth, polar: 90 });
const near = (p: Point, q: Point): void => {
  expect(p[0]).toBeCloseTo(q[0], 1);
  expect(p[1]).toBeCloseTo(q[1], 1);
};

describe("walking through the house", () => {
  test("one looks from the height of the eyes, straight ahead", () => {
    const camera = walkCamera(at(1, 2), 3);
    const axes = cameraAxes(camera);
    axes.eye.forEach((v, i) => expect(v).toBeCloseTo([1, 2, 3 + EYE][i]!));
    // 270 degrees: to the right side of the plan.
    axes.forward.forEach((v, i) => expect(v).toBeCloseTo([1, 0, 0][i]!));
    // One sees more to the sides than from far away.
    const size = { width: 600, height: 600 };
    const [x] = project(axes, size, [2, 2.5, 3 + EYE])!;
    expect(x).toBeGreaterThan(500);
    expect(x).toBeLessThan(600);
  });

  test("ahead, back and to the side", () => {
    near(walk(home(), at(1, 2), 1, 0).at, [2, 2]);
    near(walk(home(), at(2, 2), -1, 0).at, [1, 2]);
    // To the right of somebody who looks to the right side of the plan is its lower edge.
    near(walk(home(), at(1, 2), 0, 1).at, [1, 3]);
  });

  test("a wall stops, also when one is fast, and one slides along it", () => {
    const stopped = walk(home(), at(1, 1), 20, 0).at;
    expect(stopped[0]).toBeGreaterThan(3.6);
    expect(stopped[0]).toBeLessThan(3.8);
    const slid = walk(home(), { ...at(3.6, 0.5), azimuth: 225 }, 0.8, 0).at;
    expect(slid[0]).toBeLessThan(3.8);
    expect(slid[1]).toBeGreaterThan(0.9);
  });

  test("one goes through every door, and through a narrow one too", () => {
    expect(walk(home(), at(1, 2), 5, 0).at[0]).toBeGreaterThan(5.5);
    const narrow = [door("d", "m", 2, 0.6)];
    expect(walk(home({}, narrow), at(1, 2), 5, 0).at[0]).toBeGreaterThan(5.5);
  });

  test("not through a window, but through one that begins at the floor", () => {
    const window = { ...door("d", "m", 2), type: "window", sill: 0.9, height: 1.2 } as Opening;
    expect(walk(home({}, [window]), at(1, 2), 5, 0).at[0]).toBeLessThan(4);
    const high = { ...window, sill: 0, height: 2.2 };
    expect(walk(home({}, [high]), at(1, 2), 5, 0).at[0]).toBeGreaterThan(5.5);
  });

  test("around a cupboard, but over a rug and past a table", () => {
    const cupboard = home({ furniture: [piece("wardrobe", 3, 2, 0.6, 1.2, 2.1)] });
    expect(walk(cupboard, at(1, 2), 1.9, 0).at[0]).toBeLessThan(2.6);
    const low = home({
      furniture: [piece("rug", 2, 2, 2, 2, 0.02), piece("table", 3, 2, 1, 1, 0.75)],
    });
    expect(walk(low, at(1, 2), 2, 0).at[0]).toBeCloseTo(3, 1);
  });

  test("nobody gets stuck where a cupboard stands", () => {
    const geometry = home({ furniture: [piece("wardrobe", 2, 2, 2, 1, 2.1)] });
    const start = standAt(geometry, [2, 2])!;
    expect(Math.abs(start[1] - 2)).toBeGreaterThan(0.5);
    expect(standAt(geometry, [1, 3.5])).toEqual([1, 3.5]);
    // From far outside, one comes to the house.
    const inside = standAt(geometry, [50, 50])!;
    expect(inside[0]).toBeGreaterThan(0);
    expect(inside[0]).toBeLessThan(8);
    expect(standAt(floorGeometry(floor()), [0, 0])).toBeNull();
  });

  test("a tap on the floor: one goes there, and stops in front of a wall", () => {
    let now: Walker | null = at(1, 1);
    let last = now;
    let steps = 0;
    while (now && steps++ < 200) {
      last = now;
      now = walkTo(home(), now, [2.5, 3], 0.1);
    }
    near(last.at, [2.5, 3]);
    now = at(1, 1);
    steps = 0;
    while (now && steps++ < 200) {
      last = now;
      now = walkTo(home({}, []), now, [6, 1], 0.1);
    }
    expect(steps).toBeLessThan(100);
    expect(last.at[0]).toBeLessThan(4);
  });

  test("one turns all the way round, but only looks so far up and down", () => {
    expect(turnWalker(at(0, 0, 350), 20, 0).azimuth).toBe(10);
    expect(turnWalker(at(0, 0), 0, 90).polar).toBeLessThan(150);
    expect(turnWalker(at(0, 0), 0, -90).polar).toBeGreaterThan(30);
  });

  test("a wall hides what is behind it, but an open door does not", () => {
    const eye: Point = [1, 2];
    expect(canSee(home(), eye, [6, 2])).toBe(true);
    expect(canSee(home(), eye, [6, 0.5])).toBe(false);
    expect(canSee(home(), eye, [3, 0.5])).toBe(true);
    // What hangs on the wall itself is seen from the front, and not from the other room.
    expect(canSee(home(), eye, [3.95, 1])).toBe(true);
    expect(canSee(home(), eye, [4.05, 0.5])).toBe(false);
  });

  test("one begins with a look into the room, and not at a wall", () => {
    // Close to the left wall, with the door to the next room on the other side.
    expect(bestLook(home(), [0.4, 2])).toBe(270);
    expect(lookAt([1, 1], [2, 1])).toBeCloseTo(270);
    expect(lookAt([1, 1], [1, 0])).toBeCloseTo(0);
    expect(lookAt([1, 1], [0, 1])).toBeCloseTo(90);
    expect(lookAt([1, 1], [1, 3])).toBeCloseTo(180);
  });

  test("one begins in the middle of the largest room, away from tall furniture", () => {
    const geometry = home({ furniture: [piece("wardrobe", 2, 2, 1, 1, 2.1)] });
    const [x] = startPlace(geometry, null)!;
    // Both rooms are equally large, but this one has more space.
    expect(x).toBeGreaterThan(4);
    const [left, y] = startPlace(geometry, "left")!;
    expect(left).toBeLessThan(4);
    expect(Math.hypot(left - 2, y - 2)).toBeGreaterThan(0.9);
    // From there, one does not look at the cupboard.
    const azimuth = bestLook(geometry, [left, y]);
    expect(Math.abs(((azimuth - lookAt([left, y], [2, 2]) + 540) % 360) - 180)).toBeGreaterThan(20);
    expect(startPlace(floorGeometry(floor()), null)).toBeNull();
  });

  test("next to the stairs one can go to the other floor, and arrives beside the hole", () => {
    const geometry = home({ furniture: [piece("stairs", 2, 2, 1, 2, 2.6)] });
    expect(isAtStairs(geometry, [2, 3.4])).toBe(true);
    expect(isAtStairs(geometry, [6, 2])).toBe(false);
    const points: Point[] = [
      [1.5, 1],
      [2.5, 1],
      [2.5, 3],
      [1.5, 3],
    ];
    const upstairs = home({ holes: [{ id: "h", points }] as unknown as Floor["holes"] });
    const [x, y] = standAt(upstairs, [2, 2])!;
    expect(x < 1.5 || x > 2.5 || y < 1 || y > 3).toBe(true);
  });

  test("on the stairs, one gets higher step by step", () => {
    const geometry = home({ furniture: [piece("stairs", 2, 2, 1, 3, 2.6)] });
    const heights = [3.4, 2.7, 2, 1.3, 0.6].map((y) => groundHeight(geometry, [2, y]));
    expect(groundHeight(geometry, [3.5, 2])).toBe(0);
    // The head stays below the ceiling, which is 2.5 metres high.
    expect(Math.max(...heights)).toBeGreaterThan(0.6);
    expect(Math.max(...heights) + EYE).toBeLessThan(2.4);
    const sorted = [...heights].sort((a, b) => a - b);
    expect(heights[0]! < heights[4]! ? heights : [...heights].reverse()).toEqual(sorted);
    // One can go on them.
    expect(walk(geometry, { ...at(2, 3.7), azimuth: 0 }, 1.5, 0).at[1]).toBeLessThan(2.4);
  });
});

test("one goes through the wings that open, and not through a part that is fixed", () => {
  const wing = (kind: "left" | "right" | "fixed") => ({ kind, share: 1, contact_entity: null });
  const wide = { ...door("d", "m", 2, 3), wings: [wing("left"), wing("right"), wing("fixed")] };
  const g = home({}, [wide]);
  // The wall runs from y = 0 to y = 4, and the door from 0.5 to 3.5.
  for (const y of [1, 1.5, 2]) expect(walk(g, at(3, y), 2, 0).at[0]).toBeGreaterThan(4.5);
  expect(walk(g, at(3, 3), 2, 0).at[0]).toBeLessThan(4);
});
