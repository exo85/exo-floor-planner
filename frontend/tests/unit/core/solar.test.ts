import { describe, expect, test } from "vitest";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { PLAIN_ROOF, roofFaces } from "../../../src/core/roof.ts";
import { parsePlan } from "../../../src/core/schema.ts";
import {
  piecePanes,
  roofPanes,
  solarPart,
  solarSpot,
  solarWatts,
  type SolarPane,
} from "../../../src/core/solar.ts";
import type { Plan, Point, Roof, RoofSide } from "../../../src/core/types.ts";

const box = (x: number, y: number, w: number, d: number): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + d],
  [x, y + d],
];
function planOf(
  outlines: readonly Point[][],
  roof: Partial<Roof> | null = null,
  furniture: readonly object[] = [],
): Plan {
  const result = parsePlan({
    schema: 26,
    name: "",
    floors: [
      {
        id: "a",
        name: "a",
        height: 2.5,
        rooms: outlines.map((points, i) => ({ id: `r${i}`, points })),
        walls: outlines.flatMap((points, i) =>
          points.map((a, k) => ({
            id: `w${i}-${k}`,
            a,
            b: points[(k + 1) % points.length],
            thickness: 0.01,
          })),
        ),
        roof: roof && { ...PLAIN_ROOF, ...roof },
        furniture: furniture.map((f, i) => ({ id: `f${i}`, ...f })),
      },
    ],
  });
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result.plan;
}
const panesOf = (outlines: readonly Point[][], roof: Partial<Roof>): SolarPane[] => {
  const floor = planOf(outlines, roof).floors[0]!;
  return roofPanes(roofFaces(floorGeometry(floor), floor.roof!, null), floor.roof!.solar);
};
const middle = ({ corners }: SolarPane): number[] =>
  [0, 1, 2].map((k) => corners.reduce((sum, c) => sum + c[k]!, 0) / 4);
const house = [box(0, 0, 10, 6)];

describe("modules on a roof", () => {
  test("none without a side", () => {
    expect(panesOf(house, { solar: [] })).toEqual([]);
  });

  test("only on the chosen side, all of the same size", () => {
    const found = panesOf(house, { solar: ["bottom"] });
    expect(found.length).toBeGreaterThan(8);
    for (const pane of found) {
      expect(middle(pane)[1]).toBeGreaterThan(3);
      expect(pane.normal[1]).toBeGreaterThan(0.4);
      const [a, b, c] = pane.corners;
      expect(Math.hypot(...a!.map((v, k) => v - b![k]!))).toBeCloseTo(1.05, 5);
      expect(Math.hypot(...b!.map((v, k) => v - c![k]!))).toBeCloseTo(1.7, 5);
    }
    const both = panesOf(house, { solar: ["bottom", "top"] });
    expect(both).toHaveLength(found.length * 2);
  });

  test.each<[Partial<Roof>, RoofSide, number]>([
    [{ style: "hip" }, "left", 0],
    [{ style: "gable", turn: 90 }, "right", 0],
    [{ style: "shed" }, "bottom", 1],
  ])("%j has a side at the %s", (roof, side, axis) => {
    const found = panesOf([box(0, 0, 10, 9)], { ...roof, solar: [side] });
    expect(found.length).toBeGreaterThan(0);
    const sign = side === "left" ? -1 : 1;
    for (const { normal } of found) expect(normal[axis]! * sign).toBeGreaterThan(0.4);
  });

  test("a gable has no modules on its walls, and a flat roof takes any side", () => {
    expect(panesOf(house, { solar: ["left", "right"] })).toEqual([]);
    const flat = panesOf(house, { style: "flat", solar: ["left"] });
    expect(flat.length).toBeGreaterThan(15);
    expect(flat[0]!.normal[2]).toBeCloseTo(1);
  });

  test("every module is on the roof, also on the corner of a hip roof", () => {
    const found = panesOf(house, { style: "hip", overhang: 0, solar: ["left", "bottom"] });
    for (const { corners } of found) {
      for (const [x, y] of corners) {
        expect(x).toBeGreaterThan(-0.3);
        expect(x).toBeLessThan(10.3);
        expect(y).toBeLessThan(6.3);
      }
    }
    const left = found.filter((p) => p.normal[0] < -0.4);
    // The side is a triangle: above the lower row there is less space.
    for (const pane of left) {
      for (const [x, y] of pane.corners) {
        expect(Math.min(y, 6 - y)).toBeGreaterThan(x - 0.35);
      }
    }
  });

  test("none below a roof that crosses", () => {
    const single = panesOf([box(0, 0, 12, 5)], { solar: ["bottom"] });
    const crossed = panesOf([box(0, 0, 12, 5), box(4, 5, 4, 6)], { solar: ["bottom"] });
    expect(crossed.length).toBeLessThan(single.length);
    expect(crossed.length).toBeGreaterThan(0);
  });
});

describe("modules of furniture", () => {
  test("they stand where the piece stands, and turn with it", () => {
    const at = { type: "solar_panels", x: 20, y: 4, z: 1, w: 3.4, d: 1.8, h: 0.35 };
    const plan = planOf(house, null, [at, { ...at, x: 30, rotation: 90 }]);
    const found = piecePanes(plan.floors[0]!);
    expect(found).toHaveLength(6);
    const [a, b, c] = found.slice(0, 3).map(middle);
    expect(b![0]).toBeCloseTo(20);
    expect(c![0]! - a![0]!).toBeCloseTo((3.4 / 3) * 2);
    expect(b![2]).toBeGreaterThan(1.24);
    const turned = found.slice(3).map(middle);
    expect(Math.abs(turned[2]![1]! - turned[0]![1]!)).toBeCloseTo((3.4 / 3) * 2);
  });

  test("on a terrace they lean, and one looks through", () => {
    const roof = { type: "solar_terrace_roof", x: 5, y: 8, w: 5, d: 3, h: 2.7 };
    const found = piecePanes(planOf(house, null, [roof]).floors[0]!);
    expect(found.length).toBeGreaterThan(4);
    for (const { normal, clear } of found) {
      expect(normal[1]).toBeGreaterThan(0.01);
      expect(Math.hypot(...normal)).toBeCloseTo(1);
      expect(clear).toBe(true);
    }
  });

  test("a TV is no module", () => {
    expect(
      piecePanes(
        planOf(house, null, [{ type: "tv", x: 1, y: 1, w: 1, d: 0.1, h: 0.6 }]).floors[0]!,
      ),
    ).toEqual([]);
  });
});

describe("how much they shine", () => {
  const plan = planOf(house, { solar: ["bottom"] });

  test("as a part of what they can give", () => {
    const most = solarWatts(plan);
    expect(most).toBeGreaterThan(2000);
    expect(solarPart(0, most)).toBe(0);
    expect(solarPart(null, most)).toBe(0);
    expect(solarPart(most * 2, most)).toBe(1);
    expect(solarPart(most / 2, most)).toBeCloseTo(0.5, 1);
    // A little is more than nothing.
    expect(solarPart(20, most)).toBeGreaterThan(0);
    expect(solarPart(500, 0)).toBe(0);
  });

  test("the cable comes from the middle of the roof, or from the panels in the garden", () => {
    const spot = solarSpot(plan)!;
    expect(spot.floorId).toBe("a");
    expect(spot.at[0]).toBeCloseTo(5, 0);
    expect(spot.at[1]).toBeGreaterThan(3);
    expect(spot.z).toBeGreaterThan(2.5);
    const panels = { type: "solar_panels", x: 20, y: 4, w: 3.4, d: 1.8, h: 0.35 };
    expect(solarSpot(planOf(house, { solar: ["bottom"] }, [panels]))!.at[0]).toBeCloseTo(20);
    expect(solarSpot(planOf(house))).toBeNull();
  });
});
