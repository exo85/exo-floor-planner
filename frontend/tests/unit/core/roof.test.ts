import { describe, expect, test } from "vitest";
import { area } from "../../../src/core/geometry/polygon.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import {
  PLAIN_ROOF,
  eavesOf,
  floorUnder,
  roofAreas,
  roofFaces,
  type RoofFace,
} from "../../../src/core/roof.ts";
import { parsePlan } from "../../../src/core/schema.ts";
import type { Floor, Point, Roof } from "../../../src/core/types.ts";

function floorOf(
  outlines: readonly Point[][],
  id = "a",
  more: object = {},
  walls: readonly object[] = outlines.flatMap((points, i) =>
    points.map((a, k) => ({
      id: `w${i}-${k}`,
      a,
      b: points[(k + 1) % points.length],
      thickness: 0.01,
    })),
  ),
): Floor {
  const result = parsePlan({
    schema: 22,
    name: "",
    floors: [
      {
        id,
        name: id,
        height: 2.5,
        rooms: outlines.map((points, i) => ({ id: `r${i}`, points })),
        walls,
        ...more,
      },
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

describe("an attic", () => {
  const home = [box(0, 0, 10, 6)];
  const lowest = (all: readonly RoofFace[]): number =>
    Math.min(...all.filter((f) => f.tone === "wall").flatMap((f) => f.points.map((p) => p[2])));
  const roof = { ...PLAIN_ROOF, overhang: 0 };

  test("without outer walls, the roof stands on the floor", () => {
    const attic = floorGeometry(floorOf(home, "a", {}, []));
    expect(eavesOf(attic, roof)).toBe(0);
    expect(lowest(roofFaces(attic, roof, null))).toBe(0);
    // Also when somebody has chosen a height before.
    expect(eavesOf(attic, { ...roof, eaves: 1 })).toBe(0);
  });
  test("a wall between two rooms does not carry it, and one in the garden does not either", () => {
    const walls = [
      { id: "w", a: [4, 0], b: [4, 6], thickness: 0.1 },
      { id: "g", a: [20, 0], b: [20, 6], thickness: 0.1 },
    ];
    const rooms = [box(0, 0, 4, 6), box(4, 0, 6, 6)];
    expect(eavesOf(floorGeometry(floorOf(rooms, "a", {}, walls)), roof)).toBe(0);
  });
  test("low outer walls have a low roof", () => {
    const low = home[0]!.map((a, k) => ({
      id: `w${k}`,
      a,
      b: home[0]![(k + 1) % 4],
      thickness: 0.1,
      height: 0.4,
    }));
    expect(eavesOf(floorGeometry(floorOf(home, "a", {}, low)), roof)).toBe(0.4);
  });
  test("one can also choose that it is on the floor", () => {
    expect(eavesOf(floorGeometry(floorOf(home)), { ...roof, eaves: 0 })).toBe(0);
    expect(eavesOf(floorGeometry(floorOf(home)), roof)).toBe(2.5);
  });
  test("a floor where nothing is drawn has the roof of the house below it", () => {
    const below = floorGeometry(floorOf(home));
    const attic = floorGeometry(floorOf([], "b", { elevation: 2.8 }));
    const found = roofFaces(attic, roof, null, below);
    expect(found).not.toEqual([]);
    // It starts where the walls below end, not where this floor begins.
    expect(lowest(found)).toBeCloseTo(-0.3);
    expect(roofFaces(attic, roof, null)).toEqual([]);
  });
  test("without own walls, its gable is above the walls of the floor below", () => {
    const below = floorGeometry(floorOf(home));
    const attic = floorGeometry(floorOf(home, "b", { elevation: 2.8 }, []));
    const right = (all: readonly RoofFace[]): number =>
      Math.max(...all.filter((f) => f.tone === "wall").flatMap((f) => f.points.map((p) => p[0])));
    expect(right(roofFaces(attic, roof, null))).toBeCloseTo(10);
    expect(right(roofFaces(attic, roof, null, below))).toBeCloseTo(
      right(roofFaces(below, roof, null)),
    );
  });
  test("without own walls, the ones below go on up to it, on all sides", () => {
    const below = floorGeometry(floorOf(home));
    const attic = floorGeometry(floorOf(home, "b", { elevation: 2.8 }, []));
    const found = roofFaces(attic, roof, null, below);
    const strips = found.filter(
      ({ tone, points }) => tone === "wall" && Math.min(...points.map((p) => p[2])) < -0.29,
    );
    const sides = strips.map((f) => f.normal.map(Math.round).join()).sort();
    expect(sides).toEqual(["-1,0,0", "0,-1,0", "0,1,0", "1,0,0"]);
    // The roof itself stays above the floor.
    expect(
      Math.min(...found.flatMap((f) => (f.tone === "roof" ? f.points : [])).map((p) => p[2])),
    ).toBeGreaterThan(0);
  });
  test("what is higher than the roof does not stick out of it", () => {
    const piece = (id: string, x: number, y: number, z: number, h: number): object => ({
      id,
      type: "bookshelf",
      x,
      y,
      z,
      h,
      w: 0.4,
      d: 0.4,
      rotation: 0,
    });
    // The roof is 0.7 m higher for each metre from the wall.
    const furniture = [
      piece("low", 5, 1, 0, 0.4),
      piece("high", 5, 1, 0, 2),
      piece("middle", 5, 3, 0, 1.8),
      piece("on_top", 5, 3, 2.3, 1),
      piece("garden", 20, 3, 0, 4),
    ];
    const lamp = (id: string, y: number, entity_id: string): object => ({
      id,
      entity_id,
      x: 5,
      y,
      z: 2,
      display: "icon",
    });
    const devices = [
      lamp("under", 3, "light.a"),
      lamp("touches", 2.7, "light.d"),
      lamp("out", 0.5, "light.b"),
      lamp("station", 0.5, "sensor.c"),
    ];
    const attic = floorOf(home, "a", { furniture, devices }, []);
    const shown = floorUnder(attic, roofFaces(floorGeometry(attic), roof, null));
    expect(shown.furniture.map((f) => f.id)).toEqual(["low", "middle", "on_top", "garden"]);
    expect(shown.devices.map((d) => d.id)).toEqual(["under", "station"]);
  });
  test("a floor where nothing sticks out stays the same object", () => {
    const plain = floorOf(home);
    expect(floorUnder(plain, roofFaces(floorGeometry(plain), roof, null))).toBe(plain);
  });
});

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
