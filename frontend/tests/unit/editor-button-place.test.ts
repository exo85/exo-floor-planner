import { describe, expect, test } from "vitest";
import type { Point } from "../../src/core/types.ts";
import { buttonPlaces } from "../../src/editor/button-place.ts";

const area = { minX: 8, minY: 56, maxX: 792, maxY: 520 };
const box = (x: number, y: number, w = 30, h = 30) => ({
  minX: x,
  minY: y,
  maxX: x + w,
  maxY: y + h,
});

describe("the place of the delete button", () => {
  test("it is above and to the right, outside of the selected thing", () => {
    const [[x, y]] = buttonPlaces(box(300, 300), area, 20, 1) as [Point];
    expect(x - 330).toBeGreaterThan(20);
    expect(300 - y).toBeGreaterThan(20);
  });

  test("at the edges it goes to another side, and never covers the thing", () => {
    for (const at of [box(760, 300), box(300, 58), box(765, 58), box(9, 58), box(765, 488)]) {
      const [[x, y]] = buttonPlaces(at, area, 20, 1) as [Point];
      expect(x - 20).toBeGreaterThanOrEqual(area.minX);
      expect(x + 20).toBeLessThanOrEqual(area.maxX);
      expect(y - 20).toBeGreaterThanOrEqual(area.minY);
      expect(y + 20).toBeLessThanOrEqual(area.maxY);
      const covers = x + 20 > at.minX && x - 20 < at.maxX && y + 20 > at.minY && y - 20 < at.maxY;
      expect(covers).toBe(false);
    }
  });

  test("something larger than the screen has it in the corner of the screen", () => {
    expect(buttonPlaces(box(-500, -500, 3000, 3000), area, 20, 1)).toEqual([[772, 76]]);
  });

  test("what one can not see has no button", () => {
    expect(buttonPlaces(box(-200, 300), area, 20, 1)).toEqual([]);
    expect(buttonPlaces(box(300, 900), area, 20, 1)).toEqual([]);
  });

  test("two buttons are side by side, on the plan, and neither covers the thing", () => {
    const everywhere = [box(300, 300), box(700, 300), box(760, 300), box(300, 58), box(9, 488)];
    for (const at of [...everywhere, box(-500, -500, 3000, 3000)]) {
      const [first, last] = buttonPlaces(at, area, 20, 2) as [Point, Point];
      expect(last[0] - first[0]).toBeGreaterThanOrEqual(40);
      expect(last[1]).toBe(first[1]);
      expect(first[0] - 20).toBeGreaterThanOrEqual(area.minX);
      expect(last[0] + 20).toBeLessThanOrEqual(area.maxX);
      if (at.minX < 0) continue;
      const y = first[1];
      const beside = first[0] - 20 >= at.maxX || last[0] + 20 <= at.minX;
      expect(beside || y + 20 <= at.minY || y - 20 >= at.maxY).toBe(true);
    }
  });
});
