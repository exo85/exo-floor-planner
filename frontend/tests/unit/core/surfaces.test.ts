import { describe, expect, test } from "vitest";
import { fromHsl, luminance, parseHex, toHsl } from "../../../src/core/colors.ts";
import { pointInPolygon } from "../../../src/core/geometry/polygon.ts";
import {
  canTurn,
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

  test("a texture can be turned", () => {
    const [usual, turned] = [floorFinish("wood", null), floorFinish("wood", null, 90)];
    expect(usual.pattern!.turn).toBe(0);
    expect(turned.pattern!.turn).toBe(90);
    expect(turned.key).not.toBe(usual.key);
    // One picture is enough for both.
    expect(turned.picture).toBe(usual.picture);
    expect(floorFinish("herringbone", null, 30).pattern!.turn).toBe(75);
    // On a wall, up is the other way round.
    expect(wallFinish("brick", null, 90).pattern!.turn).toBe(-90);
    expect(floorFinish("wood", null, 360)).toBe(usual);
  });

  test("what looks the same from everywhere is not turned", () => {
    expect(floorFinish("carpet", null, 90)).toBe(floorFinish("carpet", null));
    expect(wallFinish("paint", null, 90)).toBe(wallFinish("paint", null));
    expect(wallFinish("wainscot", null, 90)).toBe(wallFinish("wainscot", null));
    expect([canTurn("floor", "wood"), canTurn("floor", "grass")]).toEqual([true, false]);
    expect([canTurn("wall", "stripes"), canTurn("wall", "panels")]).toEqual([true, false]);
  });

  test("themes that draw their own floors turn them too", () => {
    const paint = paintOf("neon", null, false);
    expect(paint.floor("wood", null, 0, 90).pattern!.turn).toBe(90);
    expect(paint.floor("wood", null, 0, 90).key).not.toBe(paint.floor("wood", null, 0).key);
  });

  test("acoustic panels are narrow slats of wood on dark felt, in any colour", () => {
    const usual = wallFinish("acoustic", null);
    const { cells, w } = usual.pattern!;
    const [slats, felt] = [cells.filter((c) => !c.alt), cells.filter((c) => c.alt)];
    expect(slats).toHaveLength(felt.length);
    // About 25 in one metre, as in the shop.
    expect(slats.length / w).toBeCloseTo(25);
    const light = (f: typeof usual, c: (typeof cells)[0]) => luminance(parseHex(cellColor(f, c)));
    const own = wallFinish("acoustic", "#4a3b30");
    for (const f of [usual, own]) {
      expect(light(f, slats[0]!)).toBeGreaterThan(light(f, felt[0]!) + 0.05);
    }
    expect(cellColor(own, slats[0]!)).not.toBe(cellColor(usual, slats[0]!));
    expect(canTurn("wall", "acoustic")).toBe(true);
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
      const onPaper = paint.paperFloor(floor.base);
      expect(contrast(paint.top, onPaper)).toBeGreaterThan(0.2);
      if (paint.lines) expect(contrast(paint.lines.walls, paint.cap)).toBeGreaterThan(0.2);
      if (paint.stage) {
        const { surface, text, quiet, accent, onAccent } = paint.stage;
        expect(contrast(text, surface)).toBeGreaterThan(0.6);
        expect(contrast(quiet, surface)).toBeGreaterThan(0.3);
        expect(contrast(accent, surface)).toBeGreaterThan(0.3);
        expect(contrast(accent, onAccent)).toBeGreaterThan(0.35);
      }
      expect(paintOf(theme, null, darkHome)).toBe(paint);
    }
  });

  test("recoloured themes use the formula and the colours of NeonPlan 3D", () => {
    // Read from pictures of its demo: a terrace and a lawn in the same light.
    const near = (color: string, expected: string): void => {
      parseHex(color).forEach((v, i) => {
        expect(Math.abs(v - parseHex(expected)[i]!), `${color} ${expected}`).toBeLessThan(14);
      });
    };
    for (const [theme, terrace, lawn] of [
      ["neon", "#1d1c30", "#0d2620"],
      ["blueprint", "#406c9c", "#406c9c"],
      ["day", "#8e8e9b", "#8a9c96"],
      ["focus", "#383e48", "#383e48"],
      ["synthwave", "#4c2869", "#4a2b66"],
      ["model", "#e9e7e9", "#e7ece7"],
      ["pastel", "#c2c2f2", "#b2e9e2"],
      ["paper", "#d9ccc4", "#d5d5c1"],
    ] as const) {
      const { ground } = paintOf(theme, null, false);
      near(ground("paving", null, 0).base, terrace);
      near(ground("grass", null, 0).base, lawn);
    }
  });

  test("own colours stay in homely themes", () => {
    for (const theme of ["home", "cozy", "evening", "winter", "night"] as const) {
      const paint = paintOf(theme, null, true);
      expect(paint.piece("main", "#aa3344", null)).toBe("#aa3344");
      expect(paint.floor("wood", "#884422", 0).base).toBe("#884422");
    }
    const { piece } = paintOf("neon", null, true);
    expect(piece("main", "#aa3344", null)).toBe(piece("main", null, null));
  });

  test("one can read text on every accent", () => {
    for (const accent of ["#1a237e", "#ff0088", "#ffee58", "#808080"]) {
      const { stage } = paintOf("neon", accent, false);
      expect(contrast(accent, stage!.onAccent)).toBeGreaterThan(0.35);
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
