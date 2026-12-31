import { describe, expect, test } from "vitest";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import type { States } from "../../../src/core/device-state.ts";
import { FURNITURE, furnitureParts } from "../../../src/core/furniture.ts";
import { lampsOf } from "../../../src/core/lamps.ts";
import { addFurniture, addRoom, emptyPlan, updateItem } from "../../../src/core/ops.ts";
import { glowsOf, isLampPiece, litParts, pieceButtons } from "../../../src/core/piece-buttons.ts";
import type { Floor } from "../../../src/core/types.ts";
import texts from "../../../src/i18n/editor.en.json" with { type: "json" };

const LAMPS = FURNITURE.filter((f) => f.group === "lamps" || f.group === "outdoor_lamps");
const empty = addRoom(emptyPlan("Home", "Ground").floors[0]!, [
  [0, 0],
  [9, 0],
  [9, 9],
  [0, 9],
]).floor;
const states = { "light.a": { state: "on", attributes: {} } } as unknown as States;
const withLamp = (type: string, entity = "light.a"): Floor => {
  const { floor, id } = addFurniture(empty, type, [4, 4]);
  return updateItem(floor, { kind: "furniture", id }, { entity });
};

describe("lamps to choose from", () => {
  test("there are many, inside and outside, in groups of their own", () => {
    expect(LAMPS.filter((f) => f.group === "lamps").length).toBeGreaterThan(50);
    expect(LAMPS.filter((f) => f.group === "outdoor_lamps").length).toBeGreaterThan(20);
    // One finds every lamp there, also the ones that had another group before.
    const elsewhere = FURNITURE.filter((f) => !LAMPS.includes(f) && f.group !== "building");
    expect(elsewhere.filter((f) => /_lamps?$|light|chandelier|lantern|torch/.test(f.type))).toEqual(
      [],
    );
    for (const type of ["floor_lamp", "candles", "garden_lamp", "stone_lantern"]) {
      expect(LAMPS.map((f) => f.type)).toContain(type);
    }
  });

  test.each(LAMPS.map((f) => [f.type, f] as const))("%s shines and is a button", (type, f) => {
    expect(isLampPiece(type)).toBe(true);
    const lit = litParts({ ...empty.furniture[0]!, ...f, id: "f", x: 0, y: 0 } as never);
    expect(lit.length).toBeGreaterThan(0);
    // Also on a smart plug.
    for (const entity of ["light.a", "switch.a"]) {
      const floor = withLamp(type, entity);
      const on = { [entity]: states["light.a"] } as States;
      expect(pieceButtons(floor)).toHaveLength(1);
      expect(glowsOf(floor, on).map((g) => g.isRim)).toEqual([false]);
      expect(lampsOf(floorGeometry(floor), on)).toHaveLength(1);
    }
    // Not too much to draw on an old tablet.
    expect(furnitureParts(f).length).toBeLessThan(130);
  });

  test("hang from a usual ceiling, or stand on the floor", () => {
    for (const f of LAMPS) {
      expect([f.type, f.z + f.h <= 2.52 || f.z === 0]).toEqual([f.type, true]);
    }
  });

  test("a strip or a night light does not light up a whole room", () => {
    const radius = (type: string): number =>
      lampsOf(floorGeometry(withLamp(type)), states)[0]!.radius;
    expect(radius("ceiling_lamp")).toBeGreaterThan(6);
    expect(radius("floor_lamp")).toBe(5);
    for (const type of ["night_light", "salt_lamp", "candles", "under_bed_light", "solar_light"]) {
      expect([type, radius(type) <= 2.5]).toEqual([type, true]);
    }
  });

  test("the group and every lamp has a name", () => {
    const names = texts as Record<string, string>;
    expect([names["group.lamps"], names["group.outdoor_lamps"]]).toEqual([
      "Lamps",
      "Outdoor lights",
    ]);
    for (const { type } of LAMPS) {
      expect([type, names[`piece.${type}`]]).toEqual([type, expect.any(String)]);
      expect([type, names[`words.${type}`]]).toEqual([type, expect.any(String)]);
    }
  });
});
