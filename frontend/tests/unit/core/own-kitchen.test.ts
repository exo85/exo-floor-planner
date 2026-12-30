import { describe, expect, test } from "vitest";
import { furnitureParts } from "../../../src/core/furniture.ts";
import {
  addUnit,
  changeUnits,
  moveUnit,
  removeUnit,
  setUnit,
  START_KITCHEN,
} from "../../../src/core/own-kitchen.ts";
import { addFurniture, swapPiece } from "../../../src/core/ops.ts";
import { doorMotion, doorsOf } from "../../../src/core/piece-doors.ts";
import { rotate } from "../../../src/core/geometry/vec.ts";
import {
  KITCHEN_UNITS,
  type Furniture,
  type KitchenUnit,
  type KitchenUnitKind,
} from "../../../src/core/types.ts";
import { floor } from "./helpers.ts";

const unit = (kind: KitchenUnitKind, w = 0.6, above: KitchenUnit["above"] = "none") => ({
  kind,
  w,
  above,
});
const start = (): Furniture => addFurniture(floor(), "own_kitchen", [0, 0]).floor.furniture[0]!;
const kitchen = (...units: KitchenUnit[]): Furniture => {
  const f = start();
  return { ...f, ...changeUnits(f, units) };
};
const tops = (f: Furniture) => furnitureParts(f).filter((p) => p.role === "top");

/** Everything is inside of the piece. Handles may stand out a little. */
function expectInside(f: Furniture): void {
  for (const p of furnitureParts(f)) {
    const corners = [-1, 1].flatMap((i) =>
      [-1, 1].map((j) => rotate([(i * p.w) / 2, (j * p.d) / 2], p.turn)),
    );
    for (const [x, y] of corners) {
      expect(Math.abs(p.x + x)).toBeLessThanOrEqual(f.w / 2 + 0.05);
      expect(Math.abs(p.y + y)).toBeLessThanOrEqual(f.d / 2 + 0.05);
    }
    expect(p.z + p.h).toBeLessThanOrEqual(f.h + 0.35);
  }
}

describe("a kitchen from parts", () => {
  test("a new one has units to begin with, and their size", () => {
    const f = start();
    expect(f.units).toEqual(START_KITCHEN);
    expect(f.w).toBeCloseTo(START_KITCHEN.reduce((sum, u) => sum + u.w, 0));
  });

  test.each(KITCHEN_UNITS)("%s: is inside of the kitchen, alone and in a row", (kind) => {
    expectInside(kitchen(unit(kind)));
    for (const above of ["none", "cabinet", "shelf", "hood"] as const) {
      expectInside(kitchen(unit("doors"), unit(kind, 0.8, above), unit("drawers")));
    }
  });

  test("is as wide as its units", () => {
    const f = kitchen(unit("doors", 0.45), unit("sink", 0.8), unit("tall"));
    expect(f.w).toBeCloseTo(1.85);
    expect(f.d).toBeCloseTo(0.62);
    expect(f.h).toBeCloseTo(2.15);
  });

  test("without anything high, it is only as high as its worktop", () => {
    expect(kitchen(unit("doors"), unit("drawers")).h).toBeCloseTo(0.9);
  });

  test("goes around a corner, and around two", () => {
    const l = kitchen(unit("doors", 1), unit("sink", 1), unit("corner"), unit("hob", 0.8));
    expect(l.w).toBeCloseTo(2.62);
    expect(l.d).toBeCloseTo(1.42);
    expectInside(l);
    // The hob stands on the right and looks to the left.
    const hob = furnitureParts(l).find((p) => p.tone === "dark" && p.h < 0.02)!;
    expect(hob.x).toBeGreaterThan(0.9);
    expect(hob.turn).toBe(90);

    const u = kitchen(
      unit("doors", 0.9),
      unit("corner"),
      unit("sink", 1.2),
      unit("corner"),
      unit("hob", 0.6),
    );
    expect(u.w).toBeCloseTo(1.2 + 2 * 0.62);
    expect(u.d).toBeCloseTo(0.9 + 0.62);
    expectInside(u);
  });

  test("a kitchen that somebody makes wider has wider units", () => {
    const f = kitchen(unit("doors", 1), unit("drawers", 1));
    const widths = tops({ ...f, w: 3 }).map((p) => p.w);
    expect(widths).toEqual([1.5, 1.5]);
  });

  test("a tall unit has no worktop, and nothing above it", () => {
    const f = kitchen(unit("doors"), unit("fridge", 0.6, "cabinet"));
    expect(tops(f)).toHaveLength(1);
  });

  test("the doors around the corner open into the room", () => {
    const f = kitchen(unit("doors", 1), unit("corner"), unit("drawers", 0.6));
    const drawer = doorsOf(furnitureParts(f)).find((d) => d.kind === "drawer")!;
    const { x, y, z } = drawer.parts[0]!;
    const [to] = [doorMotion(drawer, f.d, 1)([x, y, z])];
    expect(to[0]).toBeLessThan(x - 0.2);
    expect(to[1]).toBeCloseTo(y);
  });

  test("a sensor stays at its door when units are added, moved and removed", () => {
    const f = kitchen(unit("doors", 0.6), unit("sink", 0.6));
    const at = doorsOf(furnitureParts(f)).findIndex((d) => d.unit === 1);
    const linked = { ...f, door_entities: [...Array(at).fill(null), "binary_sensor.sink"] };
    const where = (g: Furniture) =>
      doorsOf(furnitureParts(g))[g.door_entities.indexOf("binary_sensor.sink")]?.unit;
    expect(where(linked)).toBe(1);
    const more = { ...linked, ...addUnit(linked, 0, unit("drawers")) };
    expect(more.units!.map((u) => u.kind)).toEqual(["drawers", "doors", "sink"]);
    expect(where(more)).toBe(2);
    const moved = { ...more, ...moveUnit(more, 2, -1) };
    expect(moved.units!.map((u) => u.kind)).toEqual(["drawers", "sink", "doors"]);
    expect(where(moved)).toBe(1);
    const wide = { ...moved, ...setUnit(moved, 1, { w: 0.8 }) };
    expect(where(wide)).toBe(1);
    expect(where({ ...wide, ...removeUnit(wide, 0) })).toBe(0);
    expect({ ...wide, ...removeUnit(wide, 1) }.door_entities).toEqual([]);
  });

  test("a third corner is not possible, and the last unit stays", () => {
    const f = kitchen(unit("corner"), unit("doors"), unit("corner"));
    expect(addUnit(f, 0, unit("corner"))).toEqual({});
    expect(setUnit(f, 1, { kind: "corner" })).toEqual({});
    expect(removeUnit(kitchen(unit("doors")), 0)).toEqual({});
  });

  test("something else instead of it has no units", () => {
    const added = addFurniture(floor(), "own_kitchen", [0, 0]);
    expect(swapPiece(added.floor, added.id, "sofa").furniture[0]!.units).toBeNull();
    const sofa = addFurniture(floor(), "sofa", [0, 0]);
    expect(swapPiece(sofa.floor, sofa.id, "own_kitchen").furniture[0]).toMatchObject({
      units: START_KITCHEN,
      w: start().w,
    });
  });
});
