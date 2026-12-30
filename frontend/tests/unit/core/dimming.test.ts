import { expect, test } from "vitest";
import { brightnessOf, canDim, dimCall, swipedTo } from "../../../src/core/dimming.ts";

const lamp = (state: string, attributes: Record<string, unknown> = {}, id = "light.a") => ({
  entity_id: id,
  state,
  attributes: { supported_color_modes: ["brightness"], ...attributes },
});

test("only lamps that can have less light", () => {
  expect(canDim(lamp("on"))).toBe(true);
  expect(canDim(lamp("off"))).toBe(true);
  expect(canDim(lamp("on", { supported_color_modes: ["onoff"] }))).toBe(false);
  expect(canDim(lamp("on", { supported_color_modes: undefined }))).toBe(false);
  expect(canDim(lamp("unavailable"))).toBe(false);
  expect(canDim(lamp("on", {}, "switch.a"))).toBe(false);
  expect(canDim(undefined)).toBe(false);
});

test("the brightness in percent: a lamp that is on has at least 1", () => {
  expect(brightnessOf(lamp("on", { brightness: 255 }))).toBe(100);
  expect(brightnessOf(lamp("on", { brightness: 128 }))).toBe(50);
  expect(brightnessOf(lamp("on", { brightness: 1 }))).toBe(1);
  expect(brightnessOf(lamp("off", { brightness: 128 }))).toBe(0);
  // Some lamps do not tell.
  expect(brightnessOf(lamp("on"))).toBe(100);
});

test("a swipe of 200 pixels goes from nothing to everything", () => {
  expect(swipedTo(0, 100)).toBe(50);
  expect(swipedTo(50, -40)).toBe(30);
  expect(swipedTo(50, 500)).toBe(100);
  expect(swipedTo(50, -500)).toBe(0);
});

test("nothing left means off", () => {
  expect(dimCall(0)).toEqual({ service: "turn_off", data: {} });
  expect(dimCall(40)).toEqual({ service: "turn_on", data: { brightness_pct: 40 } });
});
