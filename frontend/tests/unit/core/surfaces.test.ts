import { describe, expect, test } from "vitest";
import { fromHsl, luminance, parseHex, toHsl } from "../../../src/core/colors.ts";
import { pointInPolygon } from "../../../src/core/geometry/polygon.ts";
import {
  cellColor,
  floorFinish,
  randomNumbers,
  wallFinish,
  wrapped,
} from "../../../src/core/surfaces.ts";
import { paintOf, themeNow } from "../../../src/core/themes.ts";
import { FLOOR_MATERIALS, THEMES, WALL_MATERIALS } from "../../../src/core/types.ts";
import texts from "../../../src/i18n/editor.en.json" with { type: "json" };

const finishes = [
  ...FLOOR_MATERIALS.map((m) => [`floor ${m}`, floorFinish(m, null)] as const),
  ...WALL_MATERIALS.map((m) => [`wall ${m}`, wallFinish(m, null)] as const),
];

describe("surfaces", () => {
  test.each(finishes)("%s: the pieces fit together without gaps", (name, { pattern }) => {
    if (!pattern || pattern.cells.length === 0) return;
    // These have pieces on top of a plain wall.
    if (/wall (dots|panels|wainscot)/.test(name)) return;
    const cells = wrapped(pattern);
    const random = randomNumbers(99);
    for (let i = 0; i < 300; i++) {
      const at = [random() * pattern.w, random() * pattern.h] as const;
      expect(cells.filter((c) => pointInPolygon(at, c.points))).toHaveLength(1);
    }
  });

  test("another colour changes the pieces, but not the mortar", () => {
    const [usual, blue] = [wallFinish("brick", null), wallFinish("brick", "#3355aa")];
    expect(blue.base).toBe("#3355aa");
    expect(blue.line).toBe(usual.line);
    expect(blue.key).not.toBe(usual.key);
    const cell = blue.pattern!.cells[0]!;
    expect(cellColor(blue, cell)).not.toBe(cellColor(usual, cell));
    expect(wallFinish("brick", "#3355aa")).toBe(blue);
  });

  test("every surface has a name", () => {
    for (const m of FLOOR_MATERIALS) expect(texts).toHaveProperty([`material.${m}`]);
    for (const m of WALL_MATERIALS) expect(texts).toHaveProperty([`wall_material.${m}`]);
  });
});

test("colours survive the way through the sliders", () => {
  for (const color of ["#000000", "#ffffff", "#808080", "#ff0000", "#3f7c86", "#a1b2c3"]) {
    expect(fromHsl(toHsl(color))).toBe(color);
  }
});

describe("themes", () => {
  const contrast = (a: string, b: string): number =>
    Math.abs(luminance(parseHex(a)) - luminance(parseHex(b)));

  test.each(THEMES)("%s: one can see walls, floors and names", (theme) => {
    expect(texts).toHaveProperty([`theme.${theme}`]);
    // In the standard theme, a dark Home Assistant has its own wall colour (ui/theme.ts).
    for (const darkHome of theme === "home" ? [false] : [false, true]) {
      const paint = paintOf(theme, null, darkHome);
      const floor = paint.floor("wood", null, 0);
      // The architect's model is white on purpose. There, lines and shadows show the walls.
      const onPaper = paint.paperFloor(floor.base);
      if (!paint.lines) expect(contrast(paint.top, onPaper)).toBeGreaterThan(0.12);
      else expect(contrast(paint.lines.walls, floor.base)).toBeGreaterThan(0.25);
      if (paint.stage) expect(contrast(paint.stage.text, onPaper)).toBeGreaterThan(0.4);
      expect(paintOf(theme, null, darkHome)).toBe(paint);
    }
  });

  test("the accent only changes themes with glowing lines", () => {
    expect(paintOf("neon", "#ff0088", false).top).toBe("#ff0088");
    expect(paintOf("home", "#ff0088", false).top).toBe(paintOf("home", null, false).top);
  });

  test("the night has its own theme, but only when Home Assistant knows the sun", () => {
    expect(themeNow("home", "neon", true)).toBe("neon");
    expect(themeNow("home", "neon", false)).toBe("home");
    expect(themeNow("home", "neon", null)).toBe("home");
    expect(themeNow("home", null, true)).toBe("home");
  });
});
