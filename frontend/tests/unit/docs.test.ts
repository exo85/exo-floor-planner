import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { FURNITURE } from "../../src/core/furniture.ts";
import {
  FLOOR_MATERIALS,
  OPENING_TYPES,
  SCHEMA_VERSION,
  THEMES,
  WALL_MATERIALS,
} from "../../src/core/types.ts";

const read = (path: string): string =>
  readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

test("the description of the plan format knows every name", () => {
  const text = read("docs/PLAN_FORMAT.md");
  const names = [
    ...FURNITURE.map((f) => f.type),
    ...FLOOR_MATERIALS,
    ...WALL_MATERIALS,
    ...THEMES,
    ...OPENING_TYPES,
  ];
  expect(names.filter((name) => !text.includes(`\`${name}\``))).toEqual([]);
  expect(text).toContain(`Now \`${SCHEMA_VERSION}\`.`);
});

test("the README knows every theme, and counts the furniture right", () => {
  const text = read("README.md");
  expect(THEMES.filter((name) => !text.includes(name))).toEqual([]);
  expect(text).toContain(`${FURNITURE.length} pieces of furniture`);
  expect(text).toContain(`${THEMES.length} themes`);
});
