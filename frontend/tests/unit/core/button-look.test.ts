import { describe, expect, test } from "vitest";
import { buttonLook } from "../../../src/core/button-look.ts";
import { shownDevices } from "../../../src/core/plates.ts";
import { deviceState, type States } from "../../../src/core/device-state.ts";
import { NO_LINKS, PLAIN_BUTTON, USUAL_BUTTON, USUAL_LOOK } from "../../../src/core/types.ts";
import type { ButtonStyle, Device, Floor, Furniture } from "../../../src/core/types.ts";

const device = (style: Partial<ButtonStyle> | null, more: Partial<Device> = {}): Device => ({
  ...USUAL_BUTTON,
  id: "d",
  entity_id: "switch.boiler",
  x: 0,
  y: 0,
  z: 1,
  ...more,
  style: style && { ...PLAIN_BUTTON, ...style },
});
const states = (state: string): States => ({
  "switch.boiler": { entity_id: "switch.boiler", state, attributes: {} },
});
const look = (d: Device, state = "on"): ReturnType<typeof buttonLook> =>
  buttonLook(d, deviceState(d, states(state)));

describe("the look of a button", () => {
  test("without a choice, there is nothing to change", () => {
    expect(look(device(null))).toEqual({
      lines: [],
      stacked: false,
      size: 1,
      icon: null,
      fill: null,
      ink: null,
      opacity: 1,
    });
  });

  test("own words can have several lines, and empty ones at the end do not count", () => {
    expect(look(device({ text: "Boiler\nupstairs" })).lines).toEqual(["Boiler", "upstairs"]);
    expect(look(device({ text: "\n Boiler \n\n" })).lines).toEqual(["Boiler"]);
    expect(look(device({ text: "a\n\nb" })).lines).toEqual(["a", "", "b"]);
    expect(look(device({ text: "  " })).lines).toEqual([]);
  });

  test("one colour, or from one colour to another, for on and for off", () => {
    const colors = { color_on: "#ff0000", color_off: "#000080" };
    expect(look(device(null, colors))).toMatchObject({ fill: "#ff0000", ink: "#ffffff" });
    const both = device({ fill_on: "#ffff00", turn: 90 }, colors);
    expect(look(both).fill).toBe("linear-gradient(90deg, #ff0000, #ffff00)");
    expect(look(both, "off").fill).toBe("#000080");
    // Without a first colour, there is nothing to start from.
    expect(look(device({ fill_on: "#ffff00" })).fill).toBeNull();
  });

  test("the text can be read on the middle of both colours", () => {
    const from = (color_on: string, fill_on: string): string | null =>
      look(device({ fill_on }, { color_on })).ink;
    expect(from("#ffffff", "#ffff88")).toBe("#1d1d1d");
    expect(from("#000000", "#222244")).toBe("#ffffff");
  });

  test("what needs somebody is never see-through", () => {
    expect(look(device({ opacity: 20 })).opacity).toBe(0.2);
    expect(look(device({ opacity: 0 })).opacity).toBe(0);
    expect(look(device({ opacity: 0 }), "unavailable").opacity).toBe(1);
    // Its words, its icon and its size stay.
    expect(look(device({ text: "Boiler", size: 150 }), "unavailable")).toMatchObject({
      lines: ["Boiler"],
      size: 1.5,
      fill: null,
    });
  });

  test("values on furniture have the same choices", () => {
    const piece: Furniture = {
      ...NO_LINKS,
      ...USUAL_LOOK,
      id: "f",
      type: "washing_machine",
      x: 1,
      y: 1,
      z: 0,
      w: 0.6,
      d: 0.6,
      h: 0.85,
      rotation: 0,
      color: "#eeeeee",
      wood_color: null,
      entity: "switch.boiler",
      show_state: true,
      plate_colors: { color_on: "#224466", outline_off: "#abcdef" },
      style: { ...PLAIN_BUTTON, text: "Laundry" },
    };
    const [plate] = shownDevices({ devices: [], furniture: [piece] } as unknown as Floor);
    expect(plate).toMatchObject({ color_on: "#224466", color_off: null, outline_off: "#abcdef" });
    expect(look(plate!)).toMatchObject({ lines: ["Laundry"], fill: "#224466" });
  });
});
