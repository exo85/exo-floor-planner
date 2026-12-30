import { describe, expect, test } from "vitest";
import { FURNITURE, PART_ROLES, furnitureParts, rolesOf } from "../../../src/core/furniture.ts";
import { pieceColor } from "../../../src/core/themes.ts";
import { paintOf } from "../../../src/core/themes.ts";
import texts from "../../../src/i18n/editor.en.json" with { type: "json" };

const roles = (type: string): string[] => rolesOf(furnitureParts({ ...sizeOf(type) }));
const sizeOf = (type: string): (typeof FURNITURE)[number] =>
  FURNITURE.find((f) => f.type === type)!;

describe("own colours for parts of furniture", () => {
  test("a kitchen counter has a top, sides, fronts", () => {
    expect(roles("kitchen_counter")).toEqual(["top", "body", "front"]);
    expect(roles("drawer_counter")).toEqual(["top", "body", "front", "handle"]);
  });

  test.each([
    ["kitchen_row", ["top", "body", "front", "handle"]],
    ["kitchen_l", ["top", "body", "front"]],
    ["kitchen_u", ["top", "body", "front"]],
    ["island_with_sink", ["top", "body", "front"]],
    ["wardrobe", ["body", "front"]],
    ["dining_table", ["top", "legs"]],
    ["sofa", ["cushion"]],
    ["double_bed", ["cushion"]],
    ["tree", []],
    ["car", []],
  ] as const)("%s: %j", (type, wanted) => {
    expect(roles(type)).toEqual(wanted);
  });

  test("every counter in the kitchen has a top", () => {
    const counters = FURNITURE.filter((f) =>
      /counter|island(?!_hood)|kitchen_[lu]$|_sink$/.test(f.type),
    );
    expect(counters.length).toBeGreaterThan(12);
    for (const { type } of counters) expect([type, roles(type)[0]]).toEqual([type, "top"]);
  });

  test("a part has its own colour, or the one of the piece", () => {
    const paint = paintOf("home", null, false);
    const [top, body, front] = ["top", "body", "front"].map((role) =>
      furnitureParts(sizeOf("kitchen_counter")).find((p) => p.role === role)!,
    );
    const look = { color: "#112233", wood_color: null, part_colors: { top: "#aabbcc" } };
    expect(pieceColor(paint, top!, look)).toBe("#aabbcc");
    expect(pieceColor(paint, body!, look)).toBe("#112233");
    const other = { ...look, part_colors: { front: "#ff0000" } };
    expect(pieceColor(paint, front!, other)).toBe("#ff0000");
    expect(pieceColor(paint, body!, other)).toBe("#112233");
  });

  test("a theme with its own colours keeps them", () => {
    const paint = paintOf("neon", null, false);
    const top = furnitureParts(sizeOf("kitchen_counter")).find((p) => p.role === "top")!;
    const plain = { color: null, wood_color: null, part_colors: {} };
    expect(pieceColor(paint, top, { ...plain, part_colors: { top: "#aabbcc" } })).toBe(
      pieceColor(paint, top, plain),
    );
  });

  test("every part has a name", () => {
    for (const role of PART_ROLES) expect(texts).toHaveProperty([`part_color.${role}`]);
  });
});
