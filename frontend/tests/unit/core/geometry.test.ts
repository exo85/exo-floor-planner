import { describe, expect, test } from "vitest";
import { lightPolygon, type Segment } from "../../../src/core/geometry/light.ts";
import {
  area,
  insetPolygon,
  isSimplePolygon,
  labelPoint,
  pointInPolygon,
} from "../../../src/core/geometry/polygon.ts";
import { distance } from "../../../src/core/geometry/vec.ts";
import { wallGeometry, wallPieces } from "../../../src/core/geometry/walls.ts";
import type { Point } from "../../../src/core/types.ts";
import { door, wall } from "./helpers.ts";

const square: Point[] = [
  [0, 0],
  [4, 0],
  [4, 3],
  [0, 3],
];
const close = (p: Point, q: Point): void => expect(distance(p, q)).toBeLessThan(1e-6);

describe("polygons", () => {
  test("inset gives the floor between the walls, in both drawing directions", () => {
    const insets = [0.1, 0.1, 0.1, 0.1];
    expect(area(insetPolygon(square, insets))).toBeCloseTo(3.8 * 2.8);
    expect(area(insetPolygon([...square].reverse(), insets))).toBeCloseTo(3.8 * 2.8);
  });

  test("inset works with a different thickness per side and with a side without a wall", () => {
    expect(area(insetPolygon(square, [0.2, 0.05, 0, 0.1]))).toBeCloseTo((4 - 0.15) * (3 - 0.2));
  });

  test("inset keeps a step where the thickness changes in a straight line", () => {
    const points: Point[] = [
      [0, 0],
      [2, 0],
      [4, 0],
      [4, 3],
      [0, 3],
    ];
    const inner = insetPolygon(points, [0.1, 0.3, 0, 0, 0]);
    expect(area(inner)).toBeCloseTo(12 - 2 * 0.1 - 2 * 0.3);
  });

  test("the label of an L-shaped room lies inside the room", () => {
    const l: Point[] = [
      [0, 0],
      [6, 0],
      [6, 1],
      [1, 1],
      [1, 6],
      [0, 6],
    ];
    expect(pointInPolygon(labelPoint(l), l)).toBe(true);
  });

  test("the label of a normal room is in the middle", () => {
    close(labelPoint(square), [2, 1.5]);
  });

  test("finds shapes that cross themselves", () => {
    expect(isSimplePolygon(square)).toBe(true);
    expect(
      isSimplePolygon([
        [0, 0],
        [2, 2],
        [2, 0],
        [0, 2],
      ]),
    ).toBe(false);
    expect(
      isSimplePolygon([
        [0, 0],
        [4, 0],
        [2, 0],
        [2, 2],
      ]),
    ).toBe(false);
  });
});

describe("walls", () => {
  test("two walls meet in a clean corner", () => {
    const { walls } = wallGeometry([
      wall("w1", [0, 0], [4, 0], 0.2),
      wall("w2", [4, 0], [4, 3], 0.2),
    ]);
    close(walls[0]!.corners.bRight, [3.9, 0.1]);
    close(walls[0]!.corners.bLeft, [4.1, -0.1]);
    close(walls[1]!.corners.aRight, [3.9, 0.1]);
    close(walls[1]!.corners.aLeft, [4.1, -0.1]);
  });

  test("the outlines of a closed room cover exactly the wall area", () => {
    const walls = square.map((a, i) => wall(`w${i}`, a, square[(i + 1) % 4]!, 0.2));
    const sum = wallGeometry(walls).walls.reduce((total, w) => total + area(w.outline), 0);
    expect(sum).toBeCloseTo(4.2 * 3.2 - 3.8 * 2.8);
  });

  test("a T-junction and walls of different thickness leave no gap", () => {
    const { walls, joints } = wallGeometry([
      wall("w1", [0, 0], [2, 0], 0.3),
      wall("w2", [2, 0], [4, 0], 0.3),
      wall("w3", [2, 0], [2, 3], 0.1),
    ]);
    expect(joints).toEqual([]);
    const sum = walls.reduce((total, w) => total + area(w.outline), 0);
    expect(sum).toBeCloseTo(4 * 0.3 + (3 - 0.15) * 0.1);
  });

  test("a very sharp corner is cut off instead of growing without end", () => {
    const { walls, joints } = wallGeometry([
      wall("w1", [0, 0], [4, 0], 0.2),
      wall("w2", [0, 0], [4, 0.2], 0.2),
    ]);
    expect(joints.length).toBeGreaterThan(0);
    for (const w of walls) {
      for (const p of w.outline) expect(p[0]).toBeGreaterThan(-1);
    }
  });

  test("a door leaves a piece above it, a window also one below it", () => {
    const { walls } = wallGeometry([wall("w1", [0, 0], [5, 0], 0.1)]);
    const window = { ...door("o2", "w1", 3.5, 1), type: "window" as const, sill: 0.9, height: 1.2 };
    const pieces = wallPieces(walls[0]!, [window, door("o1", "w1", 1)], 2.5).map(
      ({ from, to, z0, z1 }) => [from, to, z0, z1].map((v) => Math.round(v * 100) / 100),
    );
    expect(pieces).toEqual([
      [0, 0.55, 0, 2.5],
      [0.55, 1.45, 2.05, 2.5],
      [1.45, 3, 0, 2.5],
      [3, 4, 0, 0.9],
      [3, 4, 2.1, 2.5],
      [4, 5, 0, 2.5],
    ]);
  });
});

describe("light", () => {
  const box = (points: Point[]): Segment[] =>
    points.map((p, i) => [p, points[(i + 1) % points.length]!]);

  test("without walls it is a circle", () => {
    expect(area(lightPolygon([1, 1], 2, []))).toBeCloseTo(Math.PI * 4, 0);
  });

  test("a closed room keeps all light inside and is lit completely", () => {
    const light = lightPolygon([1, 1], 10, box(square));
    expect(area(light)).toBeCloseTo(12, 2);
    for (const p of light) {
      expect(p[0]).toBeGreaterThan(-1e-3);
      expect(p[0]).toBeLessThan(4 + 1e-3);
    }
  });

  test("light goes through a gap but not around the corner", () => {
    const walls: Segment[] = [
      [
        [2, -5],
        [2, 0.5],
      ],
      [
        [2, 1.5],
        [2, 5],
      ],
    ];
    const light = lightPolygon([0, 1], 4, walls);
    expect(pointInPolygon([3, 1], light)).toBe(true);
    expect(pointInPolygon([3, 2.5], light)).toBe(false);
  });

  test("a wall that only touches the edge of the circle is handled", () => {
    const light = lightPolygon([0, 0], 2, [
      [
        [1, -10],
        [1, 10],
      ],
    ]);
    const segment = 4 * Math.acos(0.5) - Math.sqrt(3);
    expect(area(light)).toBeCloseTo(Math.PI * 4 - segment, 0);
  });
});
