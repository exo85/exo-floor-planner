import { describe, expect, test } from "vitest";
import { furnitureParts, furnitureType } from "../../../src/core/furniture.ts";
import { usualSteps } from "../../../src/core/furniture/stairs.ts";
import { addFurniture, swapPiece } from "../../../src/core/ops.ts";
import { stairwell } from "../../../src/core/stairwell.ts";
import { USUAL_STAIRS, type Furniture, type StairsBuild } from "../../../src/core/types.ts";
import { floor } from "./helpers.ts";

const TYPES = ["stairs", "stairs_corner", "stairs_u", "spiral_stairs"] as const;
const piece = (type: string, stairs: Partial<StairsBuild> | null = null): Furniture => ({
  ...addFurniture(floor(), type, [0, 0]).floor.furniture[0]!,
  stairs: stairs && { ...USUAL_STAIRS, ...stairs },
});
const treads = (f: Furniture) => furnitureParts(f).filter((p) => p.tone === "wood");
const rails = (f: Furniture) => furnitureParts(f).filter((p) => p.tone === "metal" && p.h < 0.1);

describe("stairs from parts", () => {
  test.each(TYPES)("%s: the usual choice changes nothing", (type) => {
    expect(furnitureParts(piece(type, {}))).toEqual(furnitureParts(piece(type)));
  });

  test.each(TYPES)("%s: has as many steps as somebody wants", (type) => {
    const f = piece(type);
    expect(treads(f)).toHaveLength(usualSteps(f));
    for (const steps of [6, 11, 20]) {
      expect(treads(piece(type, { steps }))).toHaveLength(steps);
    }
  });

  test.each(TYPES)("%s: the last step ends at the floor above", (type) => {
    const f = piece(type, { steps: 14 });
    const top = Math.max(...treads(f).map((p) => p.z + p.h));
    expect(top).toBeGreaterThan(f.h - f.h / 14 - 0.01);
    expect(top).toBeLessThanOrEqual(f.h + 0.01);
  });

  test("closed stairs reach the ground, open ones do not", () => {
    for (const type of ["stairs", "stairs_corner", "stairs_u"]) {
      expect(treads(piece(type, { closed: true })).every((p) => p.z === 0)).toBe(true);
      expect(treads(piece(type)).some((p) => p.z > 1)).toBe(true);
    }
  });

  test("a railing is on the side where one wants it", () => {
    const { w } = furnitureType("stairs")!;
    expect(rails(piece("stairs"))).toEqual([]);
    const left = rails(piece("stairs", { railing: "left" }));
    expect(left.length).toBeGreaterThan(0);
    expect(left.every((p) => p.x < -w / 4)).toBe(true);
    expect(rails(piece("stairs", { railing: "right" })).every((p) => p.x > w / 4)).toBe(true);
    expect(rails(piece("stairs", { railing: "both" }))).toHaveLength(left.length * 2);
  });

  test("a railing goes up with the steps", () => {
    const f = piece("stairs", { railing: "left" });
    const [rail] = rails(f);
    expect(rail!.rise).toBeCloseTo(f.h, 0);
    expect(rail!.z).toBeGreaterThan(0.8);
  });

  test.each(TYPES)("%s: turned to the left, it is a mirror image", (type) => {
    const [right, left] = [piece(type), piece(type, { turn: "left" })];
    const middles = (f: Furniture, by: number) =>
      treads(f).map((p) => [p.x * by + 0, p.y, p.z].map((v) => +v.toFixed(6) + 0));
    expect(middles(left, -1)).toEqual(middles(right, 1));
    // The railing stays on the side where one wants it.
    const at = (f: Furniture) => rails({ ...f, stairs: { ...f.stairs!, railing: "left" } });
    if (type === "stairs") expect(at(left).every((p) => p.x < 0)).toBe(true);
  });

  test("the hole above corner stairs turns with them", () => {
    const xs = (f: Furniture) => stairwell(f).map(([x]) => x);
    const [right, left] = [piece("stairs_corner"), piece("stairs_corner", { turn: "left" })];
    expect(stairwell(left)).not.toEqual(stairwell(right));
    expect(Math.min(...xs(left))).toBeCloseTo(Math.min(...xs(right)));
    const lower = (f: Furniture) => stairwell(f).filter(([, y]) => y > 1);
    expect(lower(right).every(([x]) => x < 0)).toBe(true);
    expect(lower(left).every(([x]) => x > 0)).toBe(true);
  });

  test("other stairs keep the railing, a sofa does not", () => {
    const added = addFurniture(floor(), "stairs", [0, 0]);
    const stairs = { ...USUAL_STAIRS, railing: "both" } as const;
    const at = { ...added.floor, furniture: [{ ...added.floor.furniture[0]!, stairs }] };
    expect(swapPiece(at, added.id, "stairs_u").furniture[0]!.stairs).toEqual(stairs);
    expect(swapPiece(at, added.id, "sofa").furniture[0]!.stairs).toBeNull();
  });
});
