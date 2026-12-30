import { describe, expect, test } from "vitest";
import { luminance, parseHex } from "../../../src/core/colors.ts";
import { paintOf } from "../../../src/core/themes.ts";
import { colorsOf, showsPicture } from "../../../src/view3d/own-models.ts";

const model = { id: "00112233445566778899aabbccddeeff", name: "", color: "#808080", layers: [] };
const palette = ["#303030", "#808080", "#e0e0e0"];
const real = paintOf("home", null, false);

describe("the colours of an own model", () => {
  test("are its own until somebody chooses another one", () => {
    expect(colorsOf({ palette }, { color: null, model }, real)).toEqual(palette);
    expect(showsPicture({ color: null, model }, real)).toBe(true);
  });

  test("another colour keeps what is light and what is dark", () => {
    const colors = colorsOf({ palette }, { color: "#b03020", model }, real);
    const light = colors.map((c) => luminance(parseHex(c)));
    expect(light[0]!).toBeLessThan(light[1]!);
    expect(light[1]!).toBeLessThan(light[2]!);
    expect(colors[1]).toBe("#b03020");
    expect(showsPicture({ color: "#b03020", model }, real)).toBe(false);
  });

  test("a theme with own colours changes them, and hides the picture", () => {
    const neon = paintOf("neon", null, false);
    expect(colorsOf({ palette }, { color: null, model }, neon)).not.toEqual(palette);
    expect(showsPicture({ color: null, model }, neon)).toBe(false);
  });
});
