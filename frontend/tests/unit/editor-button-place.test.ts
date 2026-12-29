import { describe, expect, test } from "vitest";
import { buttonPlace } from "../../src/editor/button-place.ts";

const area = { minX: 8, minY: 56, maxX: 792, maxY: 520 };
const box = (x: number, y: number, w = 30, h = 30) => ({
  minX: x,
  minY: y,
  maxX: x + w,
  maxY: y + h,
});

describe("the place of the delete button", () => {
  test("it is above and to the right, outside of the selected thing", () => {
    const [x, y] = buttonPlace(box(300, 300), area, 20)!;
    expect(x - 330).toBeGreaterThan(20);
    expect(300 - y).toBeGreaterThan(20);
  });

  test("at the edges it goes to another side, and never covers the thing", () => {
    for (const at of [box(760, 300), box(300, 58), box(765, 58), box(9, 58), box(765, 488)]) {
      const [x, y] = buttonPlace(at, area, 20)!;
      expect(x - 20).toBeGreaterThanOrEqual(area.minX);
      expect(x + 20).toBeLessThanOrEqual(area.maxX);
      expect(y - 20).toBeGreaterThanOrEqual(area.minY);
      expect(y + 20).toBeLessThanOrEqual(area.maxY);
      const covers = x + 20 > at.minX && x - 20 < at.maxX && y + 20 > at.minY && y - 20 < at.maxY;
      expect(covers).toBe(false);
    }
  });

  test("something larger than the screen has it in the corner of the screen", () => {
    expect(buttonPlace(box(-500, -500, 3000, 3000), area, 20)).toEqual([772, 76]);
  });

  test("what one can not see has no button", () => {
    expect(buttonPlace(box(-200, 300), area, 20)).toBeNull();
    expect(buttonPlace(box(300, 900), area, 20)).toBeNull();
  });
});
