import { describe, expect, test } from "vitest";
import {
  addBalcony,
  addBalconyDoor,
  addBalconyPosts,
  doorPlace,
  followBalconies,
  isUpper,
  railingOf,
  setRailing,
} from "../../../src/core/balcony.ts";
import { endsOf } from "../../../src/core/fences.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { distance } from "../../../src/core/geometry/vec.ts";
import { parsePlan } from "../../../src/core/schema.ts";
import type { Floor, Plan, Point } from "../../../src/core/types.ts";
import { walk } from "../../../src/core/walk.ts";

/** Two floors of 8 by 6 metres. The walls are 0.3 m thick, around the middle line. */
function home(): Plan {
  const points = [
    [0, 0],
    [8, 0],
    [8, 6],
    [0, 6],
  ];
  const floor = (id: string, elevation: number) => ({
    id,
    name: id,
    elevation,
    height: 2.5,
    rooms: [{ id: "r", name: "Room", points }],
    walls: points.map((a, i) => ({ id: `w${i}`, a, b: points[(i + 1) % 4], thickness: 0.3 })),
  });
  const result = parsePlan({
    schema: 31,
    name: "",
    floors: [floor("ground", 0), floor("up", 2.8)],
  });
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result.plan;
}
const upper = (): Floor => home().floors[1]!;
const box = (x1: number, y1: number, x2: number, y2: number): Point[] => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
];
const long = (floor: Floor, id: string): number =>
  railingOf(floor, id).reduce((sum, f) => {
    const [a, b] = endsOf(f);
    return sum + distance(a, b);
  }, 0);

describe("a balcony gets a railing on all sides without the house", () => {
  test("drawn from the outer side of the wall, from its middle, or a little away from it", () => {
    for (const y of [6, 6.15, 6.2]) {
      const { floor, id } = addBalcony(upper(), box(2, y, 6, 7.6), "railing");
      const rails = railingOf(floor, id);
      expect(rails).toHaveLength(3);
      expect(rails.every((f) => f.type === "railing")).toBe(true);
      expect(long(floor, id)).toBeCloseTo(4 + 2 * (7.6 - y), 1);
    }
  });

  test("around a corner of the house", () => {
    const corner: Point[] = [
      [6, 6],
      [8, 6],
      [8, 4],
      [9.5, 4],
      [9.5, 7.5],
      [6, 7.5],
    ];
    const { floor, id } = addBalcony(upper(), corner, "glass_railing");
    expect(long(floor, id)).toBeCloseTo(1.5 + 3.5 + 3.5 + 1.5, 1);
  });

  test("one that is wider than the house has it there too", () => {
    const { floor, id } = addBalcony(upper(), box(-1, 6, 9, 7.5), "railing");
    expect(long(floor, id)).toBeCloseTo(10 + 1.5 * 2 + 1 * 2, 0);
  });

  test("another kind of railing, and none", () => {
    const drawn = addBalcony(upper(), box(2, 6, 6, 7.6), "railing");
    const glass = setRailing(drawn.floor, drawn.id, "glass_railing");
    expect(railingOf(glass, drawn.id).map((f) => f.type)).toEqual(Array(3).fill("glass_railing"));
    expect(glass.furniture).toHaveLength(3);
    expect(setRailing(glass, drawn.id, null).furniture).toHaveLength(0);
  });
});

describe("what one changes later", () => {
  const drawn = () => {
    const plan = home();
    const { floor, id } = addBalcony(plan.floors[1]!, box(2, 6, 6, 7.6), "railing");
    return { id, plan: { ...plan, floors: [plan.floors[0]!, floor] } };
  };
  const change = (plan: Plan, edit: (floor: Floor) => Floor): Plan => ({
    ...plan,
    floors: [plan.floors[0]!, edit(plan.floors[1]!)],
  });

  test("the railing goes along when a balcony becomes larger, with its colour", () => {
    const { id, plan } = drawn();
    const red = change(plan, (f) => ({
      ...f,
      furniture: f.furniture.map((p) => ({ ...p, color: "#aa0000", h: 1.2 })),
    }));
    const next = change(red, (f) => ({
      ...f,
      grounds: f.grounds.map((g) => ({ ...g, points: box(1, 6, 7, 8.5) })),
    }));
    const floor = followBalconies(red, next).floors[1]!;
    expect(long(floor, id)).toBeCloseTo(6 + 5, 1);
    expect(floor.furniture).toHaveLength(3);
    expect(floor.furniture.every((f) => f.color === "#aa0000" && f.h === 1.2)).toBe(true);
  });

  test("it goes away with the balcony, and other furniture stays", () => {
    const { plan } = drawn();
    const chair = { ...plan.floors[1]!.furniture[0]!, id: "chair", type: "chair", x: 4, y: 7 };
    const seated = change(plan, (f) => ({ ...f, furniture: [...f.furniture, chair] }));
    const next = change(seated, (f) => ({ ...f, grounds: [] }));
    expect(followBalconies(seated, next).floors[1]!.furniture).toEqual([chair]);
  });

  test("somebody who moves or removes a railing is left alone", () => {
    const { plan } = drawn();
    const without = change(plan, (f) => ({ ...f, furniture: f.furniture.slice(1) }));
    expect(followBalconies(plan, without)).toBe(without);
    const both = change(plan, (f) => ({
      ...f,
      grounds: f.grounds.map((g) => ({ ...g, points: box(3, 6, 7, 7.6) })),
      furniture: f.furniture.map((p) => ({ ...p, x: p.x + 1 })),
    }));
    expect(followBalconies(plan, both)).toBe(both);
  });

  test("fences of the garden do not move by themselves", () => {
    const plan = home();
    const { floor } = addBalcony(plan.floors[0]!, box(2, 6, 6, 9), "railing");
    const before = { ...plan, floors: [floor, plan.floors[1]!] };
    const next = { ...before, floors: [{ ...floor, grounds: [] }, plan.floors[1]!] };
    expect(followBalconies(before, next)).toBe(next);
    expect(isUpper(plan, "ground")).toBe(false);
    expect(isUpper(plan, "up")).toBe(true);
  });
});

describe("the door to it", () => {
  test("is in the middle of the wall that both share", () => {
    const { floor, id } = addBalcony(upper(), box(2, 6, 6, 7.6), "railing");
    const next = addBalconyDoor(floor, id)!;
    const { opening } = floorGeometry(next.floor).openings[0]!;
    const { center } = floorGeometry(next.floor).openings[0]!;
    expect(opening).toMatchObject({ id: next.id, type: "sliding_door", width: 1.8, sill: 0 });
    expect(center[0]).toBeCloseTo(4);
    expect(center[1]).toBeCloseTo(6);
    // One door is enough.
    expect(doorPlace(next.floor, id)).toBeNull();
  });

  test("is smaller where there is less room, and beside a window", () => {
    const { floor, id } = addBalcony(upper(), box(2, 6, 3.3, 7.6), "railing");
    expect(addBalconyDoor(floor, id)!.floor.openings[0]!.width).toBeLessThan(1.3);
    const wide = addBalcony(upper(), box(1, 6, 7, 7.6), "railing");
    const first = addBalconyDoor(wide.floor, wide.id)!;
    const [door] = first.floor.openings;
    const window = { ...door!, type: "window" as const, sill: 0.9, height: 1.2 };
    const second = addBalconyDoor({ ...first.floor, openings: [window] }, wide.id)!;
    const [a, b] = floorGeometry(second.floor).openings;
    expect(Math.abs(a!.center[0] - b!.center[0])).toBeGreaterThanOrEqual(1.8);
  });

  test("there is none without a wall beside the balcony", () => {
    const { floor, id } = addBalcony(upper(), box(2, 9, 6, 11), "railing");
    expect(addBalconyDoor(floor, id)).toBeNull();
  });

  test("one walks out through it, and the railing stops one", () => {
    const { floor, id } = addBalcony(upper(), box(2, 6, 6, 7.6), "railing");
    const g = floorGeometry(addBalconyDoor(floor, id)!.floor);
    const out = walk(g, { at: [4, 5], azimuth: 180, polar: 90 }, 9, 0);
    expect(out.at[1]).toBeGreaterThan(6.8);
    expect(out.at[1]).toBeLessThan(7.6);
  });
});

test("posts stand on the floor below, at the corners away from the house", () => {
  const plan = home();
  const { floor, id } = addBalcony(plan.floors[1]!, box(2, 6, 6, 7.6), "railing");
  const drawn = { ...plan, floors: [plan.floors[0]!, floor] };
  const next = addBalconyPosts(drawn, "up", id)!;
  const posts = next.floors[0]!.furniture;
  expect(posts.map((f) => f.type)).toEqual(["pillar", "pillar"]);
  expect(posts.map((f) => Math.round(f.x * 10) / 10).sort()).toEqual([2.1, 5.9]);
  for (const f of posts) {
    expect(f.y).toBeCloseTo(7.5, 1);
    // They end below the balcony.
    expect(f.h).toBeGreaterThan(2.5);
    expect(f.h).toBeLessThan(2.8);
  }
  // Not twice.
  expect(addBalconyPosts(next, "up", id)).toBeNull();
  expect(addBalconyPosts(plan, "ground", id)).toBeNull();
});

test("one sees a balcony at first, and of a large garden only the house", () => {
  const { floor } = addBalcony(upper(), box(2, 6, 6, 7.6), "railing");
  const g = floorGeometry(floor);
  expect(g.house!.maxY).toBeCloseTo(7.6);
  expect(g.house).toBe(g.bounds);
  const garden = floorGeometry(addBalcony(floor, box(-20, -20, 30, 30), null).floor);
  expect(garden.house!.maxY).toBeLessThan(8);
});
