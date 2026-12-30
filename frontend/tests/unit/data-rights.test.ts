import { describe, expect, test } from "vitest";
import { hassFor, isHidden, NO_LIMITS, withRights } from "../../src/data/rights.ts";
import type { HomeAssistant } from "../../src/data/hass.ts";
import type { Access } from "../../src/data/plan-client.ts";
import type { ShownPlan } from "../../src/view/view-switch.ts";

const hass = {
  states: { "light.a": { state: "on" }, "light.b": { state: "off" } },
  entities: { "light.a": { entity_id: "light.a" }, "light.b": { entity_id: "light.b" } },
  user: { id: "anna", is_admin: false },
} as unknown as HomeAssistant;
const access: Access = { ...NO_LIMITS, hidden_entities: ["light.b", "light.gone"] };

describe("what somebody may not see", () => {
  test("is not in the states and not in the list of entities", () => {
    const seen = hassFor(hass, access)!;
    expect(Object.keys(seen.states)).toEqual(["light.a"]);
    expect(Object.keys(seen.entities!)).toEqual(["light.a"]);
    expect(seen.states["light.a"]).toBe(hass.states["light.a"]);
    expect(isHidden(seen, "light.b")).toBe(true);
    expect(isHidden(seen, "light.a")).toBe(false);
    expect(isHidden(hass, "light.b")).toBe(false);
    // Home Assistant uses the same object.
    expect(Object.keys(hass.states)).toHaveLength(2);
  });

  test("nothing is copied without a reason", () => {
    expect(hassFor(hass, NO_LIMITS)).toBe(hass);
    expect(hassFor(hass, undefined)).toBe(hass);
    expect(hassFor(undefined, access)).toBe(undefined);
    expect(hassFor(hass, access)).toBe(hassFor(hass, access));
    const later = { ...hass, states: { ...hass.states } };
    // Otherwise the plan would be drawn again with every state.
    expect(hassFor(later, access)!.entities).toBe(hassFor(hass, access)!.entities);
  });

  test("other rights count at once", () => {
    hassFor(hass, access);
    const other = hassFor(hass, { ...access, hidden_entities: ["light.a"] })!;
    expect(Object.keys(other.states)).toEqual(["light.b"]);
  });
});

describe("buttons", () => {
  const shown = {
    alarm: "alarm_control_panel.home",
    energy: "button",
    heatmap: "temperature",
    people: "always",
    showWiring: true,
    showSecurity: true,
    showSearch: true,
    preset: "button",
    pinned: "security",
  } as unknown as ShownPlan;

  test("each one can be hidden", () => {
    const hidden = ["alarm", "energy", "heat", "people", "wiring", "security", "presets", "search"];
    expect(withRights(shown, { ...NO_LIMITS, hidden_buttons: hidden })).toEqual({
      alarm: null,
      energy: "hidden",
      heatmap: "hidden",
      people: "hidden",
      showWiring: false,
      showSecurity: false,
      showSearch: false,
      preset: "hidden",
      pinned: null,
    });
  });

  test("the others stay as they are", () => {
    expect(withRights(shown, NO_LIMITS)).toBe(shown);
    expect(withRights(shown, { ...NO_LIMITS, hidden_buttons: ["wiring"] })).toEqual({
      ...shown,
      showWiring: false,
    });
  });
});
