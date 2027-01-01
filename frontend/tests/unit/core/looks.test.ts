import { describe, expect, test } from "vitest";
import { deviceState, entitiesOf, type States } from "../../../src/core/device-state.ts";
import { lookNow } from "../../../src/core/looks.ts";
import { addDevice, addFurniture, findItem, updateItem } from "../../../src/core/ops.ts";
import { shownDevices } from "../../../src/core/plates.ts";
import type { Device, LookRule } from "../../../src/core/types.ts";
import { floor } from "./helpers.ts";

const states = (all: Record<string, string>, attributes = {}): States =>
  Object.fromEntries(
    Object.entries(all).map(([entity_id, state]) => [
      entity_id,
      { entity_id, state, attributes, last_changed: "", last_updated: "" },
    ]),
  ) as unknown as States;
const rule = (more: Partial<LookRule>): LookRule => ({
  entity: null,
  test: "is",
  value: "off",
  color: null,
  outline: "on",
  outline_color: "#e53935",
  ...more,
});
const device = (entity: string, looks: LookRule[], more: Partial<Device> = {}): Device => {
  const added = addDevice(floor(), entity, [1, 1]);
  return { ...findItem(added.floor, { kind: "device", id: added.id })!, looks, ...more };
};

describe("conditions", () => {
  test.each([
    ["is", "off", "off", true],
    ["is", "Off", " off ", true],
    ["is", "on", "off", false],
    ["is", "5.0", "5", true],
    ["is", "unavailable", "unavailable", true],
    ["is_not", "on", "off", true],
    ["is_not", "on", "on", false],
    ["is_not", "unavailable", "on", true],
    ["above", "5.1", "5", true],
    ["above", "5", "5", false],
    ["below", "-3", "0", true],
    ["below", "unavailable", "5", false],
    ["below", "3", "", false],
  ] as const)("%s: %s and %s", (kind, state, value, expected) => {
    const found = lookNow([rule({ test: kind, value })], "sensor.a", states({ "sensor.a": state }));
    expect(found !== null).toBe(expected);
  });

  test("the first one that is true counts", () => {
    const rules = [
      rule({ entity: "sensor.gone", test: "is_not", color: "#111111" }),
      rule({ test: "above", value: "30", color: "#222222" }),
      rule({ test: "above", value: "20", color: "#333333" }),
    ];
    const colorAt = (state: string): string | null | undefined =>
      lookNow(rules, "sensor.a", states({ "sensor.a": state }))?.color;
    expect([colorAt("35"), colorAt("25"), colorAt("15")]).toEqual([
      "#222222",
      "#333333",
      undefined,
    ]);
    expect(lookNow([rule({})], null, states({}))).toBeNull();
  });

  test("a button gets its background and its outline from them", () => {
    const own = { color_off: "#00ff00", outline_off: "#0000ff" };
    const looks = [rule({ entity: "sensor.b", color: "#ffebee" })];
    const plug = device("switch.a", looks, own);
    const look = (b: string, a = "off"): unknown => {
      const { tint, outline } = deviceState(plug, states({ "switch.a": a, "sensor.b": b }));
      return [tint, outline];
    };
    expect(look("on")).toEqual(["#00ff00", "#0000ff"]);
    expect(look("off")).toEqual(["#ffebee", "#e53935"]);
    // Also when the device itself does not answer: that is what one wants to see.
    expect(look("off", "unavailable")).toEqual(["#ffebee", "#e53935"]);
    const hides = device("switch.a", [rule({ outline: "off" })], own);
    expect(deviceState(hides, states({ "switch.a": "off" }))).toMatchObject({
      tint: "#00ff00",
      outline: null,
    });
  });

  test("nobody can hide an alert with them", () => {
    const smoke = device("binary_sensor.smoke", [rule({ value: "on", color: "#ffffff" })]);
    const now = states({ "binary_sensor.smoke": "on" }, { device_class: "smoke" });
    expect(deviceState(smoke, now)).toMatchObject({ alert: true, tint: null, outline: null });
  });

  test("the plan follows every entity of a condition, and a plate has its background", () => {
    const added = addFurniture(floor(), "fridge", [1, 1]);
    const ref = { kind: "furniture", id: added.id } as const;
    const looks = [rule({ entity: "sensor.x", color: "#ffebee" })];
    const more = { entity: "sensor.power", show_state: true, looks };
    const plan = updateItem(added.floor, ref, more);
    expect([...entitiesOf(plan)]).toEqual(expect.arrayContaining(["sensor.x", "sensor.power"]));
    const [plate] = shownDevices(plan);
    const now = states({ "sensor.x": "off", "sensor.power": "0" });
    // The line is around the piece.
    expect(deviceState(plate!, now)).toMatchObject({ tint: "#ffebee", outline: null });
    const bare = updateItem(added.floor, ref, { looks });
    expect(entitiesOf(bare).has("sensor.x")).toBe(true);
  });
});
