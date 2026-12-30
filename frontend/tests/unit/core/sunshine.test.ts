import { describe, expect, test } from "vitest";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { boundsOf } from "../../../src/core/geometry/polygon.ts";
import { parsePlan } from "../../../src/core/schema.ts";
import type { Daylight } from "../../../src/core/sun.ts";
import { shadows, sunPatches } from "../../../src/core/sunshine.ts";

const ROOT = Math.SQRT1_2;
/** The sun is below on the plan, 45 degrees high. */
const SUN: Daylight = { direction: [0, ROOT, ROOT], day: 1, sun: 1, color: [255, 255, 255] };

function house(cover: string | null = null) {
  const at = [
    [0, 0],
    [6, 0],
    [6, 5],
    [0, 5],
  ];
  const result = parsePlan({
    schema: 22,
    name: "",
    floors: [
      {
        id: "a",
        name: "a",
        height: 2.5,
        rooms: [{ id: "r", points: at }],
        walls: at.map((a, i) => ({ id: `w${i}`, a, b: at[(i + 1) % 4], thickness: 0.2 })),
        openings: [
          // Below, to the sun, and above, away from it.
          {
            id: "south",
            wall_id: "w2",
            type: "window",
            offset: 2,
            width: 2,
            height: 1,
            sill: 1,
            cover_entity: cover,
          },
          { id: "north", wall_id: "w0", type: "window", offset: 2, width: 2, height: 1, sill: 1 },
          { id: "door", wall_id: "w2", type: "door", offset: 0.3, width: 0.9 },
        ],
        furniture: [
          { id: "t", type: "tree", x: 10, y: 2, w: 2, d: 2, h: 4 },
          { id: "s", type: "sofa", x: 2, y: 2, w: 2, d: 1, h: 0.8 },
        ],
      },
    ],
  });
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return floorGeometry(result.plan.floors[0]!);
}

describe("sun through windows", () => {
  test("only through the one that the sun shines on, as far in as it is high", () => {
    const found = sunPatches(house(), {}, SUN);
    expect(found).toHaveLength(1);
    const box = boundsOf(found[0]!)!;
    // The lower edge is 1 m high and the upper one 2 m: from 1 to 2 m behind the wall at y = 5.
    expect(box.maxY).toBeCloseTo(4, 1);
    expect(box.minY).toBeCloseTo(3, 1);
    expect(box.maxX - box.minX).toBeCloseTo(2, 1);
  });

  test("not when it is cloudy, at night, or right above", () => {
    expect(sunPatches(house(), {}, { ...SUN, sun: 0 })).toEqual([]);
    expect(sunPatches(house(), {}, { ...SUN, direction: [0, 0, 1] })).toEqual([]);
  });

  test("a blind keeps the sun out", () => {
    const blind = (position: number) => ({
      "cover.a": {
        entity_id: "cover.a",
        state: position ? "open" : "closed",
        attributes: { current_position: position },
      },
    });
    const g = house("cover.a");
    expect(sunPatches(g, blind(0), SUN)).toEqual([]);
    const half = boundsOf(sunPatches(g, blind(50), SUN)[0]!)!;
    expect(half.maxY - half.minY).toBeCloseTo(0.5, 1);
  });

  test("it stays in the room", () => {
    const low: Daylight = { ...SUN, direction: [0, 0.97, 0.24] };
    for (const [, y] of sunPatches(house(), {}, low).flat()) {
      expect(y).toBeGreaterThanOrEqual(0.09);
      expect(y).toBeLessThanOrEqual(4.91);
    }
  });
});

describe("shadows outside", () => {
  test("walls and trees throw them away from the sun, a sofa in a room does not", () => {
    const found = shadows(house(), SUN);
    expect(found).toHaveLength(5);
    const box = boundsOf(found.flat())!;
    expect(box.minY).toBeCloseTo(-3, 0);
    expect(box.maxY).toBeLessThan(5.2);
    expect(shadows(house(), { ...SUN, sun: 0 })).toEqual([]);
  });
});
