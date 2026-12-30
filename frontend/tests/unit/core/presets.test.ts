import { describe, expect, test } from "vitest";
import { emptyPlan } from "../../../src/core/ops.ts";
import type { States } from "../../../src/core/device-state.ts";
import {
  choosePreset,
  newPreset,
  presetNow,
  riskOfRun,
  toNextTime,
} from "../../../src/core/presets.ts";
import type { Plan, Preset } from "../../../src/core/types.ts";

const states = (values: Record<string, string>): States =>
  Object.fromEntries(
    Object.entries(values).map(([entity_id, state]) => [
      entity_id,
      { entity_id, state, attributes: {} },
    ]),
  ) as States;

const preset = (id: string, change: Partial<Preset> = {}): Preset => ({
  ...newPreset(id, id),
  ...change,
});
const plan = (...presets: Preset[]): Plan => ({
  ...emptyPlan("Home", "Ground floor"),
  alarm_entity: "alarm_control_panel.home",
  presets,
});
const NOON = 12 * 60;

describe("which preset appears by itself", () => {
  const all = plan(
    preset("day", { when: "day" }),
    preset("night", { when: "night" }),
    preset("late", { when: "time", from: "22:00", to: "06:30" }),
    preset("away", { when: "away" }),
    preset("mode", { when: "entity", when_entity: "input_select.mode", when_state: "Holiday" }),
    preset("armed", { when: "armed" }),
    preset("only by hand"),
  );
  const now = (values: Record<string, string>, minutes = NOON, of = all): string | null =>
    presetNow(of, states(values), minutes)?.id ?? null;

  test("follows the sun", () => {
    expect(now({ "sun.sun": "above_horizon" })).toBe("day");
    expect(now({ "sun.sun": "below_horizon" })).toBe("night");
  });

  test("is none when nothing is known", () => {
    expect(now({})).toBeNull();
    expect(presetNow(plan(), states({ "sun.sun": "above_horizon" }), NOON)).toBeNull();
    expect(now({ "sun.sun": "below_horizon" }, NOON, plan(preset("by hand")))).toBeNull();
  });

  test("follows the time, also over midnight", () => {
    const sun = { "sun.sun": "below_horizon" };
    expect(now(sun, 21 * 60 + 59)).toBe("night");
    expect(now(sun, 22 * 60)).toBe("late");
    expect(now(sun, 0)).toBe("late");
    expect(now(sun, 6 * 60 + 29)).toBe("late");
    expect(now(sun, 6 * 60 + 30)).toBe("night");
    const noon = plan(preset("noon", { when: "time", from: "11:00", to: "13:00" }));
    expect(now({}, NOON, noon)).toBe("noon");
    expect(now({}, 13 * 60, noon)).toBeNull();
    const never = plan(preset("never", { when: "time", from: "11:00", to: "11:00" }));
    expect(now({}, 11 * 60, never)).toBeNull();
  });

  test("the more special one wins", () => {
    const values = { "sun.sun": "below_horizon", "person.kim": "not_home" };
    expect(now(values, 23 * 60)).toBe("away");
    expect(now({ ...values, "input_select.mode": "Holiday" })).toBe("mode");
    expect(
      now({
        ...values,
        "input_select.mode": "Holiday",
        "alarm_control_panel.home": "armed_away",
      }),
    ).toBe("armed");
  });

  test("nobody is away while one person is at home, or nobody knows", () => {
    expect(now({ "person.kim": "not_home", "person.robin": "home" })).toBeNull();
    expect(now({ "person.kim": "not_home", "person.robin": "unavailable" })).toBeNull();
    expect(now({ "person.kim": "Work" })).toBe("away");
  });

  test("a triggered alarm is still on, and a broken one is not", () => {
    expect(now({ "alarm_control_panel.home": "triggered" })).toBe("armed");
    expect(now({ "alarm_control_panel.home": "arming" })).toBeNull();
    expect(now({ "alarm_control_panel.home": "unavailable" })).toBeNull();
  });

  test("an entity needs the state that somebody chose", () => {
    expect(now({ "input_select.mode": "Work" })).toBeNull();
    expect(now({ "input_select.mode": "unavailable" })).toBeNull();
    const without = plan(preset("empty", { when: "entity" }));
    expect(now({ "sun.sun": "above_horizon" }, NOON, without)).toBeNull();
  });

  test("the first one on the list wins when two are alike", () => {
    const two = plan(preset("a", { when: "night" }), preset("b", { when: "night" }));
    expect(now({ "sun.sun": "below_horizon" }, NOON, two)).toBe("a");
  });
});

describe("what somebody chose", () => {
  const home = plan(preset("day", { when: "day" }), preset("movie"));
  const sun = states({ "sun.sun": "above_horizon" });
  const id = (choice: string | null): string | null =>
    choosePreset(home, choice, sun, NOON)?.id ?? null;

  test("wins over what appears by itself", () => {
    expect(id("movie")).toBe("movie");
    expect(id("none")).toBeNull();
  });
  test("without a choice, or when the preset is gone, it goes by itself", () => {
    expect(id(null)).toBe("day");
    expect(id("auto")).toBe("day");
    expect(id("deleted")).toBe("day");
  });
});

test("knows when the time changes the next time", () => {
  const home = plan(
    preset("a", { when: "time", from: "22:00", to: "06:30" }),
    preset("b", { when: "time", from: "12:15", to: "13:00" }),
    preset("c", { from: "12:01", to: "12:02" }),
  );
  expect(toNextTime(home, NOON)).toBe(15);
  expect(toNextTime(home, 12 * 60 + 15)).toBe(45);
  expect(toNextTime(home, 23 * 60)).toBe(7 * 60 + 30);
  expect(toNextTime(plan(preset("c")), NOON)).toBeNull();
});

describe("what has to be asked before a scene starts", () => {
  const known: States = {
    "scene.night": {
      entity_id: "scene.night",
      state: "unknown",
      attributes: { entity_id: ["light.hall", "lock.front_door"] },
    },
    "scene.movie": {
      entity_id: "scene.movie",
      state: "unknown",
      attributes: { entity_id: ["light.hall"] },
    },
    "scene.hue": { entity_id: "scene.hue", state: "unknown", attributes: {} },
    "script.leave": { entity_id: "script.leave", state: "off", attributes: {} },
  };
  test("a scene with a lock, and every script", () => {
    expect(riskOfRun("scene.night", known)).toEqual(["lock.front_door"]);
    expect(riskOfRun("scene.movie", known)).toEqual([]);
    expect(riskOfRun("scene.hue", known)).toEqual([]);
    // Nobody can see what a script does.
    expect(riskOfRun("script.leave", known)).toEqual(["script.leave"]);
  });
});
