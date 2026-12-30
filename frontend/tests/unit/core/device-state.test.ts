import { describe, expect, test } from "vitest";
import {
  coverPosition,
  defaultTap,
  deviceState,
  hasTwoStates,
  entitiesOf,
  isRisky,
  kelvinToRgb,
  lightPasses,
  lightState,
  needsConfirmation,
  openingState,
  statesChanged,
  watchedEntities,
  type States,
} from "../../../src/core/device-state.ts";
import type { EntityState } from "../../../src/core/entity-state.ts";
import type { Device } from "../../../src/core/types.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { lampsOf } from "../../../src/core/lamps.ts";
import { door, floor, wall } from "./helpers.ts";

const state = (
  entity_id: string,
  value: string,
  attributes: Record<string, unknown> = {},
): EntityState => ({ entity_id, state: value, attributes });

const states = (...list: EntityState[]): States =>
  Object.fromEntries(list.map((s) => [s.entity_id, s]));

const device = (entity_id: string): Device => ({
  id: "d1",
  entity_id,
  x: 0,
  y: 0,
  z: 1,
  display: "auto",
  label: null,
  tap_action: null,
  hold_action: null,
  thresholds: null,
  color_on: null,
  color_off: null,
  outline_on: null,
  outline_off: null,
  period: null,
  light: null,
  camera: null,
});

describe("problems are never shown as off", () => {
  test.each([
    ["missing", states()],
    ["unavailable", states(state("light.a", "unavailable"))],
    ["unknown", states(state("light.a", "unknown"))],
  ] as const)("%s", (problem, s) => {
    expect(deviceState(device("light.a"), s)).toMatchObject({
      problem,
      active: false,
      light: null,
    });
  });

  test("a scene that was never used is fine", () => {
    expect(deviceState(device("scene.a"), states(state("scene.a", "unknown"))).problem).toBeNull();
  });

  test("a door with a broken sensor is not closed", () => {
    const o = { ...door("o", "w", 1), contact_entity: "binary_sensor.d" };
    expect(openingState(o, states(state("binary_sensor.d", "unavailable")))).toMatchObject({
      open: null,
      problem: "unavailable",
    });
  });
});

describe("own colours for on and off", () => {
  const RED = "#e53935";
  const GREEN = "#2e9e4f";
  const colored = (id: string): Device => ({ ...device(id), color_on: GREEN, color_off: RED });
  const tint = (id: string, value: string, attributes = {}): string | null =>
    deviceState(colored(id), states(state(id, value, attributes))).tint;

  test("each state has its colour", () => {
    expect(tint("switch.a", "on")).toBe(GREEN);
    expect(tint("switch.a", "off")).toBe(RED);
    expect(tint("lock.a", "unlocked")).toBe(GREEN);
    expect(tint("lock.a", "locked")).toBe(RED);
    expect(tint("binary_sensor.a", "on", { device_class: "door" })).toBe(GREEN);
    expect(deviceState(device("switch.a"), states(state("switch.a", "on"))).tint).toBeNull();
  });

  test("a switch that does not answer never looks like off", () => {
    expect(tint("switch.a", "unavailable")).toBeNull();
    expect(tint("switch.a", "unknown")).toBeNull();
    expect(deviceState(colored("switch.a"), states()).tint).toBeNull();
  });

  test("an alert stays red, and a value has its own colours", () => {
    expect(tint("binary_sensor.a", "on", { device_class: "smoke" })).toBeNull();
    expect(tint("binary_sensor.a", "off", { device_class: "smoke" })).toBe(RED);
    expect(tint("alarm_control_panel.a", "triggered")).toBeNull();
    // What is never on has one colour.
    expect(tint("sensor.a", "21")).toBe(RED);
    expect(tint("climate.a", "heat")).toBe(RED);
    expect(hasTwoStates("sensor.a")).toBe(false);
    expect(hasTwoStates("switch.a")).toBe(true);
  });
});

describe("own outlines", () => {
  const WHITE = "#ffffff";
  const BLACK = "#111111";
  const lined = (id: string): Device => ({ ...device(id), outline_on: WHITE, outline_off: BLACK });
  const outline = (id: string, value: string, attributes = {}): string | null =>
    deviceState(lined(id), states(state(id, value, attributes))).outline;

  test("work like the background, and without it", () => {
    expect(outline("light.a", "on")).toBe(WHITE);
    expect(outline("light.a", "off")).toBe(BLACK);
    expect(outline("sensor.a", "21")).toBe(BLACK);
    expect(deviceState(lined("light.a"), states(state("light.a", "on"))).tint).toBeNull();
    expect(deviceState(device("light.a"), states(state("light.a", "on"))).outline).toBeNull();
  });

  test("never hide that something is wrong", () => {
    expect(outline("switch.a", "unavailable")).toBeNull();
    expect(outline("binary_sensor.a", "on", { device_class: "smoke" })).toBeNull();
  });
});

describe("lights", () => {
  test("uses the colour of the lamp and its brightness", () => {
    const s = state("light.a", "on", { rgb_color: [255, 0, 0], color_mode: "hs", brightness: 51 });
    expect(lightState(s)).toEqual({ on: true, color: [255, 0, 0], brightness: 0.2 });
  });

  test("uses the colour temperature in white mode", () => {
    const s = state("light.a", "on", {
      rgb_color: [255, 0, 0],
      color_mode: "color_temp",
      color_temp_kelvin: 6500,
    });
    expect(lightState(s).color).toEqual(kelvinToRgb(6500));
  });

  test("a simple lamp is warm white and fully on", () => {
    expect(lightState(state("light.a", "on"))).toMatchObject({ brightness: 1 });
  });

  test("bad attributes do not break anything", () => {
    const s = state("light.a", "on", { rgb_color: ["x", null], brightness: "much" });
    expect(lightState(s)).toEqual(lightState(state("light.a", "on")));
  });

  test("warm light is more orange than cold light", () => {
    expect(kelvinToRgb(2200)[2]).toBeLessThan(kelvinToRgb(4500)[2]);
    expect(kelvinToRgb(100)).toEqual(kelvinToRgb(1800));
    expect(kelvinToRgb(99999)).toEqual(kelvinToRgb(12000));
  });
});

describe("doors and covers", () => {
  test("reads the position, or the state when there is none", () => {
    expect(coverPosition(state("cover.a", "open", { current_position: 40 }))).toBe(0.4);
    expect(coverPosition(state("cover.a", "open"))).toBe(1);
    expect(coverPosition(state("cover.a", "closed"))).toBe(0);
  });

  test("a cover on a window is a blind, a cover on a garage door is the door", () => {
    const s = states(state("cover.a", "open", { current_position: 25 }));
    const o = { ...door("o", "w", 1), cover_entity: "cover.a" };
    expect(openingState({ ...o, type: "window" }, s)).toMatchObject({ open: null, shade: 0.25 });
    expect(openingState({ ...o, type: "garage_door" }, s)).toMatchObject({
      open: 0.25,
      shade: null,
    });
  });

  test("light passes an open door, but not a closed one or a window", () => {
    const o = { ...door("o", "w", 1), contact_entity: "binary_sensor.d" };
    expect(lightPasses(o, states(state("binary_sensor.d", "on")))).toBe(true);
    expect(lightPasses(o, states(state("binary_sensor.d", "off")))).toBe(false);
    expect(lightPasses({ ...o, type: "window" }, states(state("binary_sensor.d", "on")))).toBe(
      false,
    );
    expect(lightPasses({ ...door("o", "w", 1), type: "opening" }, states())).toBe(true);
  });
});

describe("actions", () => {
  test("only lights, switches and fans toggle with a tap", () => {
    expect(["light.a", "switch.a", "fan.a"].map(defaultTap)).toEqual([
      "toggle",
      "toggle",
      "toggle",
    ]);
    expect(["lock.a", "cover.a", "climate.a", "scene.a"].map(defaultTap)).toEqual(
      Array(4).fill("more-info"),
    );
  });

  test("locks, garage doors, gates and alarms always ask", () => {
    const s = states(
      state("cover.garage", "closed", { device_class: "garage" }),
      state("cover.blind", "closed", { device_class: "shutter" }),
    );
    expect(isRisky("lock.a", s)).toBe(true);
    expect(isRisky("alarm_control_panel.a", s)).toBe(true);
    expect(isRisky("cover.garage", s)).toBe(true);
    expect(isRisky("cover.blind", s)).toBe(false);
    expect(needsConfirmation(device("lock.a"), { action: "toggle" }, s)).toBe(true);
    expect(needsConfirmation(device("lock.a"), { action: "more-info" }, s)).toBe(false);
  });

  test("a scene with a lock or a garage door in it asks too", () => {
    const s = states(
      state("cover.garage", "closed", { device_class: "garage" }),
      state("scene.leave", "unknown", { entity_id: ["light.hall", "cover.garage"] }),
      state("scene.movie", "unknown", { entity_id: ["light.hall"] }),
      state("scene.itself", "unknown", { entity_id: ["scene.itself"] }),
    );
    expect(isRisky("scene.leave", s)).toBe(true);
    expect(isRisky("scene.movie", s)).toBe(false);
    expect(isRisky("scene.itself", s)).toBe(false);
    expect(needsConfirmation(device("scene.leave"), { action: "toggle" }, s)).toBe(true);
  });

  test("a lamp that opens the garage door asks too", () => {
    const s = states(state("cover.garage", "closed", { device_class: "garage" }));
    const action = {
      action: "perform-action",
      perform_action: "homeassistant.toggle",
      target: { entity_id: ["light.b", "cover.garage"] },
    } as const;
    expect(needsConfirmation(device("light.a"), action, s)).toBe(true);
    expect(
      needsConfirmation(
        device("light.a"),
        { action: "perform-action", perform_action: "lock.unlock" },
        s,
      ),
    ).toBe(true);
  });
});

test("only entities on this floor cause an update", () => {
  const f = floor({
    devices: [device("light.a")],
    openings: [{ ...door("o", "w", 1), contact_entity: "binary_sensor.d" }],
  });
  const ids = entitiesOf(f);
  const before = states(state("light.a", "on"), state("sensor.other", "1"));
  expect(
    statesChanged(before, { ...before, "sensor.other": state("sensor.other", "2") }, [ids]),
  ).toBe(false);
  expect(statesChanged(before, { ...before, "light.a": state("light.a", "off") }, [ids])).toBe(
    true,
  );
  expect(ids).toBe(entitiesOf(f));
  // In 3D, also the other floors and the sun.
  expect(watchedEntities(f, null)).toEqual([ids]);
  const all = watchedEntities(f, [f, floor({ devices: [device("light.up")] })]);
  expect(all.flatMap((group) => [...group])).toEqual([
    "sun.sun",
    "light.a",
    "binary_sensor.d",
    "light.up",
  ]);
});

test("lamps shine into the next room through an open door, but not outside", () => {
  const f = floor({
    rooms: [
      {
        id: "a",
        name: "",
        name_at: null,
        area_id: null,
        points: [
          [0, 0],
          [3, 0],
          [3, 3],
          [0, 3],
        ],
        floor_material: "wood",
        floor_color: null,
        floor_turn: 0,
        wall_material: "paint",
        wall_color: null,
        wall_turn: 0,
        sensors: {},
      },
      {
        id: "b",
        name: "",
        name_at: null,
        area_id: null,
        points: [
          [3, 0],
          [6, 0],
          [6, 3],
          [3, 3],
        ],
        floor_material: "wood",
        floor_color: null,
        floor_turn: 0,
        wall_material: "paint",
        wall_color: null,
        wall_turn: 0,
        sensors: {},
      },
    ],
    walls: [
      wall("n", [0, 0], [3, 0]),
      wall("n2", [3, 0], [6, 0]),
      wall("e", [6, 0], [6, 3]),
      wall("s", [6, 3], [3, 3]),
      wall("s2", [3, 3], [0, 3]),
      wall("w", [0, 3], [0, 0]),
      wall("m", [3, 0], [3, 3]),
    ],
    openings: [
      { ...door("inside", "m", 1.5), contact_entity: "binary_sensor.inside" },
      { ...door("outside", "w", 1.5), contact_entity: "binary_sensor.outside" },
    ],
    devices: [{ ...device("light.a"), x: 1.5, y: 1.5 }],
  });
  const reach = (inside: string, outside: string): [number, number] => {
    const [lamp] = lampsOf(
      floorGeometry(f),
      states(
        state("light.a", "on"),
        state("binary_sensor.inside", inside),
        state("binary_sensor.outside", outside),
      ),
    );
    const xs = lamp!.area.map((p) => p[0]);
    return [Math.min(...xs), Math.max(...xs)];
  };
  expect(reach("off", "on")).toEqual([expect.closeTo(0, 2), expect.closeTo(3, 2)]);
  expect(reach("on", "on")).toEqual([expect.closeTo(0, 2), expect.closeTo(6, 0)]);
});
