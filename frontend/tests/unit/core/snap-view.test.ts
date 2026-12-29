import { describe, expect, test } from "vitest";
import { distance } from "../../../src/core/geometry/vec.ts";
import { nearestWall, snapFurnitureToWall, snapPoint } from "../../../src/core/snap.ts";
import type { Point } from "../../../src/core/types.ts";
import {
  clampView,
  fitView,
  panBy,
  svgTransform,
  toPlan,
  toScreen,
  zoomAt,
  type QuarterTurn,
  type View,
} from "../../../src/core/view.ts";
import { floor, wall } from "./helpers.ts";

const f = floor({ walls: [wall("w1", [0, 0], [6, 0], 0.2), wall("w2", [6, 0], [6, 4], 0.2)] });
const options = { tolerance: 0.2, grid: 0.1 };

describe("snapPoint", () => {
  test("catches a corner", () => {
    expect(snapPoint(f, [5.9, 0.12], options)).toMatchObject({ point: [6, 0], kind: "corner" });
  });

  test("catches a wall and stays on the grid along it", () => {
    expect(snapPoint(f, [2.34, 0.1], options)).toMatchObject({ point: [2.3, 0], kind: "wall" });
  });

  test("lines up with a corner far away and shows why", () => {
    const result = snapPoint(f, [2.03, 4.05], options);
    expect(result).toMatchObject({ point: [2, 4], kind: "line" });
    expect(result.guides).toEqual([{ from: [6, 4], to: [2, 4] }]);
  });

  test("keeps a right angle to the last point", () => {
    expect(snapPoint(f, [2.52, 2.71], { ...options, anchor: [2.45, 1] }).point).toEqual([
      2.45, 2.7,
    ]);
  });

  test("falls back to the grid", () => {
    expect(snapPoint(f, [2.34, 2.27], options)).toMatchObject({ point: [2.3, 2.3], kind: "grid" });
  });

  test("a new wall connects with what it touches on the screen", () => {
    const thick = floor({
      walls: [wall("w1", [0, 0], [6, 0], 0.4), wall("w2", [6, 0], [6, 4], 0.4)],
    });
    const near = { tolerance: 0.1, grid: 0.05 };
    // The side that people see is 20 cm away from the middle of the wall.
    expect(snapPoint(thick, [3, 0.2], near).kind).not.toBe("wall");
    const drawing = { ...near, thick: true };
    expect(snapPoint(thick, [3, 0.24], drawing)).toMatchObject({ point: [3, 0], kind: "wall" });
    expect(snapPoint(thick, [5.8, 0.2], drawing)).toMatchObject({ point: [6, 0], kind: "corner" });
    expect(snapPoint(thick, [3, 0.3], drawing).kind).not.toBe("wall");
    // Without snapping, a point stays where it is.
    const off = { tolerance: 0, grid: 0, thick: true };
    expect(snapPoint(thick, [3.01, 0.2], off).point).toEqual([3.01, 0.2]);
  });

  test("a moving corner does not catch itself", () => {
    const result = snapPoint(f, [5.95, 0.4], {
      ...options,
      tolerance: 0.5,
      grid: 0,
      ignore: (p) => p[0] === 6 && p[1] === 0,
    });
    expect(result.kind).not.toBe("corner");
  });
});

describe("walls as a target", () => {
  test("finds the nearest wall for a door", () => {
    expect(nearestWall(f, [2, 0.15], 0.3)).toMatchObject({ wallId: "w1", offset: 2 });
    expect(nearestWall(f, [2, 2], 0.3)).toBeNull();
  });

  test("puts furniture with its back against the wall, on either side", () => {
    const sofa = { w: 2, d: 0.9 };
    expect(snapFurnitureToWall(f, [3, 0.6], sofa, 0.3)).toEqual({ point: [3, 0.55], rotation: 0 });
    expect(snapFurnitureToWall(f, [3, -0.6], sofa, 0.3)).toEqual({
      point: [3, -0.55],
      rotation: 180,
    });
    expect(snapFurnitureToWall(f, [5.4, 2], sofa, 0.3)).toEqual({ point: [5.45, 2], rotation: 90 });
    expect(snapFurnitureToWall(f, [3, 2], sofa, 0.3)).toBeNull();
  });
});

describe("view", () => {
  const size = { width: 400, height: 300 };
  const turns: QuarterTurn[] = [0, 90, 180, 270];
  const near = (p: Point, q: Point): void => expect(distance(p, q)).toBeLessThan(1e-6);

  test.each(turns)("screen and plan points match when turned by %d degrees", (rotation) => {
    const view: View = { center: [3, 2], zoom: 50, rotation };
    near(toPlan(view, size, toScreen(view, size, [1, 5])), [1, 5]);
    const [a, b, c, d, e, g] = svgTransform(view, size)
      .match(/-?[\d.]+/g)!
      .map(Number);
    const screen = toScreen(view, size, [1, 5]);
    near([a! + c! * 5 + e!, b! + d! * 5 + g!], screen);
  });

  test.each(turns)("everything fits on the screen when turned by %d degrees", (rotation) => {
    const view = fitView({ minX: 0, minY: 0, maxX: 11, maxY: 8.4 }, size, rotation);
    for (const p of [
      [0, 0],
      [11, 0],
      [11, 8.4],
      [0, 8.4],
    ] as Point[]) {
      const [x, y] = toScreen(view, size, p);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(400);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(300);
    }
  });

  test.each(turns)("zoom keeps the point under the finger, turned by %d degrees", (rotation) => {
    const view: View = { center: [3, 2], zoom: 50, rotation };
    const before = toPlan(view, size, [90, 40]);
    near(toPlan(zoomAt(view, size, [90, 40], 120), size, [90, 40]), before);
  });

  test("the plan follows the finger", () => {
    const view: View = { center: [3, 2], zoom: 50, rotation: 90 };
    const p = toPlan(view, size, [100, 100]);
    near(toPlan(panBy(view, 30, -20), size, [130, 80]), p);
  });

  test("the plan can not get lost", () => {
    const bounds = { minX: 0, minY: 0, maxX: 10, maxY: 8 };
    expect(clampView({ center: [50, 4], zoom: 9, rotation: 0 }, bounds).center).toEqual([10, 4]);
  });
});
