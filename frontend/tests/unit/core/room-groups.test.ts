import { describe, expect, it } from "vitest";
import {
  canTurnOff,
  groupsOf,
  lampColors,
  lampWarmth,
  roomGroup,
} from "../../../src/core/room-groups.ts";
import type { EntityState } from "../../../src/core/entity-state.ts";

const state = (
  entity_id: string,
  now: string,
  attributes: Record<string, unknown> = {},
): EntityState => ({ entity_id, state: now, attributes });

describe("the parts of a room", () => {
  it("come in a fixed order, and only when there is something in them", () => {
    const ids = ["sensor.a", "climate.b", "light.c", "light.d", "camera.e", "scene.f"];
    expect(groupsOf(ids)).toEqual([
      { group: "lights", ids: ["light.c", "light.d"] },
      { group: "climate", ids: ["climate.b"] },
      { group: "cameras", ids: ["camera.e"] },
      { group: "sensors", ids: ["sensor.a"] },
      { group: "more", ids: ["scene.f"] },
    ]);
  });

  it("know every kind of device, and have a place for new ones", () => {
    expect(roomGroup("valve.water")).toBe("covers");
    expect(roomGroup("lock.door")).toBe("security");
    expect(roomGroup("alarm_control_panel.home")).toBe("security");
    expect(roomGroup("something_new.x")).toBe("more");
  });
});

describe("everything off", () => {
  it("reaches lights, fans and players that are on", () => {
    expect(canTurnOff(state("light.a", "on"))).toBe(true);
    expect(canTurnOff(state("fan.a", "on"))).toBe(true);
    expect(canTurnOff(state("media_player.a", "playing", { supported_features: 256 }))).toBe(true);
    expect(canTurnOff(state("media_player.a", "paused", { supported_features: 256 }))).toBe(true);
  });

  it("leaves what is off, missing or can not be turned off", () => {
    expect(canTurnOff(undefined)).toBe(false);
    expect(canTurnOff(state("light.a", "off"))).toBe(false);
    expect(canTurnOff(state("light.a", "unavailable"))).toBe(false);
    expect(canTurnOff(state("media_player.a", "playing", { supported_features: 1 }))).toBe(false);
    expect(canTurnOff(state("media_player.a", "standby", { supported_features: 256 }))).toBe(false);
  });

  it("never touches plugs, locks, doors, gates, alarms, heating or valves", () => {
    for (const [id, now] of [
      ["switch.freezer", "on"],
      ["lock.door", "unlocked"],
      ["cover.garage", "open"],
      ["alarm_control_panel.home", "armed_away"],
      ["climate.room", "heat"],
      ["valve.water", "open"],
      ["scene.all", "on"],
      ["input_boolean.party", "on"],
    ] as const) {
      expect(canTurnOff(state(id, now)), id).toBe(false);
    }
  });
});

describe("a lamp", () => {
  const lamp = (modes: unknown, more: Record<string, unknown> = {}): EntityState =>
    state("light.a", "on", { supported_color_modes: modes, ...more });

  it("shows colours only when it has them", () => {
    expect(lampColors(lamp(["hs"]))).toBe(true);
    expect(lampColors(lamp(["color_temp", "xy"]))).toBe(true);
    expect(lampColors(lamp(["brightness"]))).toBe(false);
    expect(lampColors(lamp(undefined))).toBe(false);
    expect(lampColors({ ...lamp(["hs"]), state: "off" })).toBe(false);
  });

  it("knows how warm its white is", () => {
    const limits = { min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 };
    expect(lampWarmth(lamp(["color_temp"], { ...limits, color_temp_kelvin: 2700 }))).toEqual({
      low: 2200,
      high: 6500,
      now: 2700,
    });
    // While it shows a colour, it has no such number.
    expect(lampWarmth(lamp(["color_temp", "hs"], { ...limits, color_temp_kelvin: null }))).toEqual({
      low: 2200,
      high: 6500,
      now: null,
    });
    expect(lampWarmth(lamp(["hs"], limits))).toBeNull();
    expect(lampWarmth(lamp(["color_temp"]))).toBeNull();
    expect(lampWarmth({ ...lamp(["color_temp"], limits), state: "off" })).toBeNull();
  });
});
