import { describe, expect, test } from "vitest";
import { buildDemoPlan } from "../../../../preview/demo/build-plan.ts";
import { cablesOf } from "../../../src/core/cables.ts";
import { closestOnSegment, distance } from "../../../src/core/geometry/vec.ts";
import type { Point } from "../../../src/core/types.ts";

/** Two rooms next to each other, 4 x 3 m each. */
const WALLS = (
  [
    [0, 0, 4, 0],
    [4, 0, 8, 0],
    [8, 0, 8, 3],
    [8, 3, 4, 3],
    [4, 3, 0, 3],
    [0, 3, 0, 0],
    [4, 0, 4, 3],
  ] as const
).map(([x1, y1, x2, y2]) => ({ a: [x1, y1] as Point, b: [x2, y2] as Point }));

const lengthOf = (way: readonly Point[]): number =>
  way.slice(1).reduce((sum, p, i) => sum + distance(way[i]!, p), 0);

test("along the walls, and straight to the thing at the end", () => {
  const { ways } = cablesOf(WALLS, [0.2, 1], [{ id: "tv", at: [7.5, 1] }]);
  expect(ways.get("tv")).toEqual([
    [0.2, 1],
    [0, 1],
    [0, 0],
    [4, 0],
    [8, 0],
    [8, 1],
    [7.5, 1],
  ]);
});

test("the shorter way around", () => {
  const { ways } = cablesOf(WALLS, [0.2, 2.5], [{ id: "tv", at: [7.5, 2.4] }]);
  expect(ways.get("tv")).toContainEqual([4, 3]);
  expect(ways.get("tv")).not.toContainEqual([4, 0]);
});

test("what several cables share is one piece", () => {
  const { pieces, ways } = cablesOf(
    WALLS,
    [0.2, 1],
    [
      { id: "lamp", at: [2, 0.3] },
      { id: "tv", at: [7.5, 1] },
    ],
  );
  const piece = (a: Point, b: Point): readonly string[] | undefined =>
    pieces.find((p) => distance(p.a, a) < 0.01 && distance(p.b, b) < 0.01)?.ids;
  expect(piece([0.2, 1], [0, 1])).toEqual(["lamp", "tv"]);
  expect(piece([0, 0], [2, 0])).toEqual(["lamp", "tv"]);
  expect(piece([2, 0], [2, 0.3])).toEqual(["lamp"]);
  expect(piece([2, 0], [4, 0])).toEqual(["tv"]);
  const total = pieces.reduce((sum, p) => sum + distance(p.a, p.b) * p.ids.length, 0);
  expect(total).toBeCloseTo(lengthOf(ways.get("lamp")!) + lengthOf(ways.get("tv")!), 6);
});

test("two things on the same piece of wall, and one at the start", () => {
  const { ways } = cablesOf(
    WALLS,
    [1, 0.5],
    [
      { id: "near", at: [1.5, 0.5] },
      { id: "same", at: [1, 0.5] },
    ],
  );
  expect(ways.get("near")).toEqual([
    [1, 0.5],
    [1, 0],
    [1.5, 0],
    [1.5, 0.5],
  ]);
  expect(ways.get("same")!.length).toBeGreaterThan(0);
});

test("a shed in the garden is reached through the ground", () => {
  const shed = { a: [12, 0] as Point, b: [12, 2] as Point };
  const { ways } = cablesOf([...WALLS, shed], [7.8, 1], [{ id: "saw", at: [12.5, 1] }]);
  expect(ways.get("saw")).toEqual([
    [7.8, 1],
    [8, 1],
    [12, 1],
    [12.5, 1],
  ]);
});

test("without walls, straight there", () => {
  expect(cablesOf([], [0, 0], [{ id: "x", at: [3, 4] }]).ways.get("x")).toEqual([
    [0, 0],
    [3, 4],
  ]);
  expect(cablesOf(WALLS, [1, 1], [])).toEqual({ ways: new Map(), pieces: [] });
});

describe("the demo house", () => {
  test("no cable crosses a room, on any floor", () => {
    for (const floor of buildDemoPlan().floors) {
      const places = floor.devices.map((d) => ({ id: d.id, at: [d.x, d.y] as Point }));
      const start = places[0]!.at;
      const { ways } = cablesOf(floor.walls, start, places.slice(1));
      expect(ways.size).toBe(places.length - 1);
      for (const way of ways.values()) {
        for (const [i, b] of way.slice(2, -1).entries()) {
          const a = way[i + 1]!;
          const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          const gap = Math.min(
            ...floor.walls.map((w) => distance(middle, closestOnSegment(middle, w.a, w.b))),
          );
          expect(gap).toBeLessThan(0.01);
        }
      }
    }
  });
});
