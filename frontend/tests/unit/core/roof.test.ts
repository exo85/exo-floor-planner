import { describe, expect, test } from "vitest";
import { area } from "../../../src/core/geometry/polygon.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { PLAIN_ROOF, roofAreas, roofFaces, type RoofFace } from "../../../src/core/roof.ts";
import { parsePlan } from "../../../src/core/schema.ts";
import type { Floor, Point, Roof } from "../../../src/core/types.ts";

function floorOf(outlines: readonly Point[][], id = "a"): Floor {
  const result = parsePlan({
    schema: 22,
    name: "",
    floors: [
      { id, name: id, height: 2.5, rooms: outlines.map((points, i) => ({ id: `r${i}`, points })) },
    ],
  });
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result.plan.floors[0]!;
}
const box = (x: number, y: number, w: number, d: number): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + d],
  [x, y + d],
];
const areas = (outlines: readonly Point[][], above?: readonly Point[][]) =>
  roofAreas(floorGeometry(floorOf(outlines)), above ? floorGeometry(floorOf(above)) : null);
const top = (faces: readonly RoofFace[]): number =>
  Math.max(...faces.flatMap((f) => f.points.map((p) => p[2])));
const faces = (outlines: readonly Point[][], roof: Partial<Roof>, above?: readonly Point[][]) =>
  roofFaces(
    floorGeometry(floorOf(outlines)),
    { ...PLAIN_ROOF, ...roof },
    above ? floorGeometry(floorOf(above)) : null,
  );

describe("where the roof is", () => {
  test("one rectangle for a simple house, also with several rooms", () => {
    const found = areas([box(0, 0, 4, 6), box(4, 0, 6, 6)]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ w: 10, d: 6 });
  });

  test("two that cross for a house like an L", () => {
    const found = areas([box(0, 0, 10, 5), box(0, 5, 4, 6)]);
    expect(found).toHaveLength(2);
    // Each goes through the whole house, so that their roofs meet.
    expect(found.map(({ w, d }) => [w, d])).toEqual([
      [10, 5],
      [4, 11],
    ]);
  });

  test("only what has no floor above it", () => {
    const found = areas([box(0, 0, 10, 6)], [box(0, 0, 7, 6)]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ w: 3, d: 6 });
    // Nothing hangs out into the wall of the floor above.
    expect(found[0]!.open).toEqual([true, true, true, false]);
    expect(areas([box(0, 0, 7, 6)], [box(0, 0, 7, 6)])).toEqual([]);
  });

  test("a turned house has a turned roof", () => {
    const turn = (p: Point): Point => {
      const a = (30 * Math.PI) / 180;
      return [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
    };
    const found = areas([box(0, 0, 9, 5).map(turn)]);
    expect(found).toHaveLength(1);
    expect(found[0]!.w * found[0]!.d).toBeCloseTo(45, 1);
  });

  test("a small bay does not get a roof of its own, and an empty floor none", () => {
    expect(areas([box(0, 0, 10, 6), box(4, 6, 1, 0.5)])).toHaveLength(1);
    expect(areas([])).toEqual([]);
  });
});

describe("shapes", () => {
  const house = [box(0, 0, 10, 6)];

  test("a gable roof is as high as its slope, and has two walls", () => {
    const found = faces(house, { style: "gable", pitch: 45, overhang: 0.5 });
    expect(top(found)).toBeCloseTo(2.5 + 3, 0);
    expect(found.filter((f) => f.tone === "wall")).toHaveLength(2);
    // Lower at its edge than on the wall.
    const low = Math.min(...found.flatMap((f) => f.points.map((p) => p[2])));
    expect(low).toBeLessThan(2.1);
  });

  test("turned by a quarter, the ridge goes the short way", () => {
    const long = top(faces(house, { style: "gable", pitch: 45, turn: 0 }));
    const short = top(faces(house, { style: "gable", pitch: 45, turn: 90 }));
    expect(short - long).toBeCloseTo(2, 1);
  });

  test("a hip roof has no wall, a flat one no slope", () => {
    expect(faces(house, { style: "hip" }).some((f) => f.tone === "wall")).toBe(false);
    const flat = faces(house, { style: "flat", pitch: 45 });
    expect(top(flat)).toBeLessThan(2.9);
  });

  test("a lean-to roof goes up over the whole house", () => {
    const found = faces(house, { style: "shed", pitch: 10 });
    expect(top(found)).toBeGreaterThan(2.5 + 6 * Math.tan((10 * Math.PI) / 180) - 0.01);
    expect(found.filter((f) => f.tone === "wall")).toHaveLength(3);
  });

  test("it can start lower than the ceiling, as in an attic", () => {
    const usual = top(faces(house, { style: "gable" }));
    expect(top(faces(house, { style: "gable", eaves: 1 }))).toBeCloseTo(usual - 1.5, 5);
  });

  test("every face looks outwards, and is flat", () => {
    for (const style of ["flat", "gable", "hip", "shed"] as const) {
      for (const turn of [0, 90, 180, 270] as const) {
        for (const { points, normal, tone } of faces(house, { style, turn })) {
          expect(Math.hypot(...normal)).toBeCloseTo(1, 5);
          const at = (i: number): number =>
            points[i]!.reduce((sum, v, k) => sum + v * normal[k]!, 0);
          for (let i = 1; i < points.length; i++) expect(at(i)).toBeCloseTo(at(0), 4);
          if (tone === "roof") expect(normal[2]).toBeGreaterThan(0.3);
        }
      }
    }
  });

  test("the roof covers the whole house from above", () => {
    for (const style of ["flat", "gable", "hip", "shed"] as const) {
      const sum = faces(house, { style, overhang: 0 })
        .filter((f) => f.tone === "roof")
        .reduce((s, f) => s + area(f.points.map(([x, y]): Point => [x, y])), 0);
      expect(sum, style).toBeCloseTo(60, 0);
    }
  });
});
