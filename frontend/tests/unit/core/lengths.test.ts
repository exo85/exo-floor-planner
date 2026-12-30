import { describe, expect, test } from "vitest";
import {
  areaText,
  gridSteps,
  lengthText,
  lengthUnit,
  parseLength,
  sizeText,
} from "../../../src/core/lengths.ts";

describe("lengths", () => {
  test("follow Home Assistant, unless somebody decides", () => {
    expect(lengthUnit("auto", "km")).toBe("m");
    expect(lengthUnit("auto", "mi")).toBe("ft");
    expect(lengthUnit("auto", undefined)).toBe("m");
    expect(lengthUnit("metric", "mi")).toBe("m");
    expect(lengthUnit("imperial", "km")).toBe("ft");
  });

  test("are written in metres, or in feet and inches", () => {
    expect(lengthText(3.42, "m")).toBe("3.42 m");
    expect(lengthText(3.4, "m")).toBe("3.4 m");
    expect(lengthText(3.048, "ft")).toBe(`10' 0"`);
    expect(lengthText(1.6002, "ft")).toBe(`5' 3"`);
    expect(lengthText(0.1, "ft")).toBe(`3.9"`);
    expect(lengthText(-0.3048, "ft")).toBe(`-1' 0"`);
    // Never 12 inches.
    expect(lengthText(0.3047, "ft")).toBe(`1' 0"`);
    expect(sizeText([1, 2.5], "m")).toBe("1 × 2.5 m");
    expect(sizeText([0.3048, 0.6096], "ft")).toBe(`1' 0" × 2' 0"`);
    expect(areaText(10, "m")).toBe("10.0 m²");
    expect(areaText(10, "ft")).toBe("108 ft²");
  });

  test.each([
    ["5'3\"", 1.6002],
    ["5' 3 1/2\"", 1.6129],
    ["5 3", 1.6002],
    ["5ft 3in", 1.6002],
    ["5 feet 3 inches", 1.6002],
    ["5′ 3″", 1.6002],
    ["5’3”", 1.6002],
    ["5''", 0.127],
    ["5.5", 1.6764],
    ["5,5", 1.6764],
    ['63"', 1.6002],
    ['1/2"', 0.0127],
    ["-2'", -0.6096],
    ["-2' 6\"", -0.762],
    ["1.6 m", 1.6],
    ["160 cm", 1.6],
  ])("reads %s", (text, metres) => {
    expect(parseLength(text, "ft")).toBeCloseTo(metres, 6);
  });

  test("a short length without a unit is in inches", () => {
    expect(parseLength("4 1/2", "in")).toBeCloseTo(0.1143, 6);
    expect(parseLength("4.5", "in")).toBeCloseTo(0.1143, 6);
    expect(parseLength("1'", "in")).toBeCloseTo(0.3048, 6);
  });

  test("metric numbers can have a unit, also the other one", () => {
    expect(parseLength("3,5", "m")).toBe(3.5);
    expect(parseLength("35", "cm")).toBeCloseTo(0.35);
    expect(parseLength("35 cm", "m")).toBeCloseTo(0.35);
    expect(parseLength("3.5m", "cm")).toBe(3.5);
    expect(parseLength("6'", "m")).toBeCloseTo(1.8288);
  });

  test.each(["", "wide", "5'x", '3 1/0"', "1 2 3 4", "--3", "3 m 2"])(
    "does not read %s",
    (text) => {
      expect(parseLength(text, "ft")).toBeNull();
      expect(parseLength(text, "m")).toBeNull();
    },
  );

  test("the grid has whole inches where one counts in inches", () => {
    expect(gridSteps("m")).toContainEqual({ value: 0.05, label: "5 cm" });
    expect(gridSteps("ft")).toContainEqual({ value: 0.0254, label: `1"` });
    expect(gridSteps("ft")).toContainEqual({ value: 0.3048, label: `1' 0"` });
  });
});
