import { describe, expect, test } from "vitest";
import { daylight, isDark } from "../../../src/core/sun.ts";
import { paintOf } from "../../../src/core/themes.ts";
import { DAYTIMES, THEMES } from "../../../src/core/types.ts";

const sun = (state: string) => ({ "sun.sun": { entity_id: "sun.sun", state, attributes: {} } });
const NIGHT = sun("below_horizon");
const DAY = sun("above_horizon");

test("somebody can choose day or night, whatever the sun does", () => {
  expect(DAYTIMES.map((d) => isDark(d, NIGHT))).toEqual([true, false, true]);
  expect(DAYTIMES.map((d) => isDark(d, DAY))).toEqual([false, false, true]);
  // Home Assistant does not know.
  expect(isDark("auto", {})).toBeNull();
});

describe("the colours of a theme", () => {
  test("follow the sun as long as nobody chooses", () => {
    for (const theme of THEMES) {
      expect(paintOf(theme, null, false, "auto")).toBe(paintOf(theme, null, false));
    }
    expect(paintOf("cozy", null, false).light).toBe("real");
    expect(paintOf("cozy", null, false).stage!.nightBack).toBeDefined();
  });

  test("by day, nothing darkens the rooms, and the sky is bright", () => {
    for (const theme of ["home", "cozy", "evening", "winter", "night", "day"] as const) {
      const paint = paintOf(theme, null, false, "day");
      expect(paint.light).toBe("day");
      expect(paint.shade?.dusk ?? null).toBeNull();
      expect(paint.stage?.nightBack).toBeUndefined();
      // In 2D as well
      expect(paint.paperFloor("#c0a080")).toBe("#c0a080");
    }
    expect(paintOf("cozy", null, false, "day").stage!.back).toBe(
      paintOf("cozy", null, false).stage!.back,
    );
  });

  test("at night, lamps are what one sees", () => {
    for (const theme of ["home", "cozy", "evening", "day", "model"] as const) {
      expect(paintOf(theme, null, false, "night").light).toBe("night");
    }
    const [cozy, always] = [paintOf("cozy", null, false), paintOf("cozy", null, false, "night")];
    expect(always.stage!.back).toBe(cozy.stage!.nightBack);
    expect(always.shade!.dusk).toEqual(cozy.shade!.dusk);
    expect(paintOf("model", null, false, "night").shade!.dusk).not.toBeNull();
  });

  test("have no day and no night in themes with light from everywhere", () => {
    for (const theme of ["neon", "blueprint", "ink"] as const) {
      for (const daytime of DAYTIMES) {
        expect(paintOf(theme, null, false, daytime)).toBe(paintOf(theme, null, false));
      }
    }
  });
});

test("without a sun in Home Assistant, it is a sunny afternoon", () => {
  expect(daylight({}, 0).sun).toBe(1);
});
