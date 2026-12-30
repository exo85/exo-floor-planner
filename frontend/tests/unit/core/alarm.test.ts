import { describe, expect, test } from "vitest";
import {
  alarmEvents,
  alarmOf,
  armService,
  couldNotArm,
  modeOf,
  stepsOf,
  timeOfWay,
  type AlarmEvent,
  type PastState,
  withLive,
} from "../../../src/core/alarm.ts";
import type { States } from "../../../src/core/device-state.ts";

const ID = "alarm_control_panel.home";
const NOW = Date.parse("2026-01-10T12:00:00Z");
const states = (state: string, attributes: Record<string, unknown> = {}): States => ({
  [ID]: { entity_id: ID, state, attributes, last_changed: "2026-01-10T12:00:00Z" },
});

describe("an alarm right now", () => {
  test("modes, code, and what it is doing", () => {
    const alarm = alarmOf(
      ID,
      states("armed_night", {
        supported_features: 1 + 2 + 4,
        code_format: "number",
        code_arm_required: false,
        changed_by: "Anna",
        bypassed_sensors: ["binary_sensor.window"],
      }),
    );
    expect(alarm).toMatchObject({
      phase: "armed",
      mode: "night",
      modes: ["away", "home", "night"],
      code: "number",
      codeToArm: false,
      changedBy: "Anna",
      bypassed: ["binary_sensor.window"],
      since: NOW,
      until: null,
      problem: null,
    });
  });

  test("the time to leave and to disarm, from Alarmo", () => {
    const arming = alarmOf(ID, states("arming", { arm_mode: "armed_away", delay: 30 }));
    expect(arming).toMatchObject({ phase: "arming", mode: "away", until: NOW + 30_000 });
    const pending = alarmOf(
      ID,
      states("pending", { delay: 45, open_sensors: { "binary_sensor.door": "on" } }),
    );
    expect(pending).toMatchObject({ until: NOW + 45_000, sensors: ["binary_sensor.door"] });
    // Other alarms do not tell how long it takes.
    expect(alarmOf(ID, states("arming", { next_state: "armed_home" }))).toMatchObject({
      mode: "home",
      until: null,
    });
  });

  test("it did not arm, because something is open", () => {
    const open_sensors = { "binary_sensor.window": "on" };
    expect(couldNotArm(alarmOf(ID, states("disarmed", { open_sensors })))).toBe(true);
    expect(couldNotArm(alarmOf(ID, states("disarmed", { open_sensors: null })))).toBe(false);
    expect(couldNotArm(alarmOf(ID, states("triggered", { open_sensors })))).toBe(false);
  });

  test("a broken or missing alarm never looks disarmed", () => {
    expect(alarmOf(ID, {})).toMatchObject({ phase: null, problem: "missing", modes: [] });
    expect(alarmOf(ID, states("unavailable"))).toMatchObject({
      phase: null,
      problem: "unavailable",
    });
    expect(alarmOf(ID, states("something_new"))).toMatchObject({ phase: null, problem: "unknown" });
  });

  test("strange attributes do no harm", () => {
    const alarm = alarmOf(
      ID,
      states("triggered", { open_sensors: ["binary_sensor.a", 5, "<img>"], bypassed_sensors: "x" }),
    );
    expect(alarm.sensors).toEqual(["binary_sensor.a"]);
    expect(alarm.bypassed).toEqual([]);
  });

  test("the actions of Home Assistant", () => {
    expect(modeOf("armed_custom_bypass")).toBe("custom");
    expect(modeOf("disarmed")).toBeNull();
    expect(armService("custom")).toBe("alarm_arm_custom_bypass");
    expect(armService("away")).toBe("alarm_arm_away");
  });
});

describe("what happened", () => {
  const door = { open_sensors: { "binary_sensor.door": "on" } };
  const past = (...rows: [number, string, Record<string, unknown>?][]): PastState[] =>
    rows.map(([at, state, attributes = {}]) => ({ at, state, attributes }));

  test("armed, came home, disarmed: the newest first", () => {
    const events = alarmEvents(
      past(
        [0, "disarmed"],
        [10, "arming", { arm_mode: "armed_away", changed_by: "Anna" }],
        [40, "armed_away", { arm_mode: "armed_away" }],
        [500, "pending", { arm_mode: "armed_away", ...door }],
        [512, "disarmed", { changed_by: "Ben" }],
      ),
    );
    expect(events).toEqual([
      {
        kind: "entered",
        at: 500,
        end: 512,
        mode: "away",
        sensors: ["binary_sensor.door"],
        by: "Ben",
      },
      { kind: "armed", at: 40, end: null, mode: "away", sensors: [], by: "Anna" },
    ]);
  });

  test("an alarm, from the first sensor until it is over", () => {
    const events = alarmEvents(
      past(
        [0, "armed_night"],
        [100, "pending", door],
        [130, "triggered", { open_sensors: { "binary_sensor.motion": "on" } }],
        [400, "armed_night"],
      ),
    );
    expect(events).toEqual([
      {
        kind: "alarm",
        at: 100,
        end: 400,
        mode: "night",
        sensors: ["binary_sensor.door", "binary_sensor.motion"],
        by: null,
      },
    ]);
  });

  test("an alarm that still goes on has no end", () => {
    const [event] = alarmEvents(past([0, "armed_away"], [100, "triggered", door]));
    expect(event).toMatchObject({ kind: "alarm", end: null });
  });

  test("a try that failed, once for each new reason", () => {
    const window = { open_sensors: { "binary_sensor.window": "on" } };
    const events = alarmEvents(
      past(
        [0, "disarmed"],
        [10, "disarmed", window],
        // Something else changed, but that is no new try.
        [20, "disarmed", { ...window, friendly_name: "New name" }],
        [30, "arming", { arm_mode: "armed_home" }],
        [60, "disarmed", window],
      ),
    );
    expect(events.map((e) => [e.kind, e.at, e.mode])).toEqual([
      ["failed", 60, "home"],
      ["failed", 10, null],
    ]);
    expect(events[0]!.sensors).toEqual(["binary_sensor.window"]);
  });

  test("somebody forgot the keys, and changed the mode", () => {
    const events = alarmEvents(
      past(
        [0, "disarmed"],
        [10, "arming"],
        [15, "disarmed"],
        [20, "armed_home"],
        [30, "armed_night"],
        [40, "disarmed"],
      ),
    );
    expect(events.map((e) => [e.kind, e.mode])).toEqual([
      ["disarmed", null],
      ["armed", "night"],
      ["armed", "home"],
      ["stopped", null],
    ]);
  });

  test("a restart of Home Assistant is nothing that happened", () => {
    const events = alarmEvents(
      past(
        [0, "armed_away"],
        [10, "unavailable"],
        [20, "unknown"],
        [30, "armed_away"],
        [40, "disarmed"],
      ),
    );
    expect(events.map((e) => e.kind)).toEqual(["disarmed"]);
  });

  test("without a code, the logbook knows who it was", () => {
    const [event] = alarmEvents(past([0, "armed_away"], [100, "disarmed"]), (at) =>
      at === 100 ? "Cleo" : null,
    );
    expect(event!.by).toBe("Cleo");
  });
});

describe("the way through the home", () => {
  const seen = (...times: number[]): PastState[] =>
    [{ at: 0, state: "off", attributes: {} }].concat(
      times.flatMap((at) => [
        { at, state: "on", attributes: {} },
        { at: at + 5000, state: "off", attributes: {} },
      ]),
    );

  test("in the order in which the sensors noticed something", () => {
    const steps = stepsOf(
      {
        "binary_sensor.hall": seen(30_000, 120_000),
        "binary_sensor.door": seen(10_000),
        "binary_sensor.quiet": seen(),
        "binary_sensor.later": seen(900_000),
      },
      5000,
      600_000,
    );
    expect(steps.map((s) => [s.number, s.entityId, s.at])).toEqual([
      [1, "binary_sensor.door", 10_000],
      [2, "binary_sensor.hall", 30_000],
      [2, "binary_sensor.hall", 120_000],
    ]);
  });

  test("a motion sensor that flickers is one step", () => {
    const steps = stepsOf({ "binary_sensor.hall": seen(10_000, 18_000, 27_000) }, 0, 100_000);
    expect(steps).toHaveLength(1);
  });

  test("what was open before is no step", () => {
    // Home Assistant sends the state at the start with exactly that time, or almost.
    for (const at of [10_000, 10_000.4]) {
      const open: PastState[] = [
        { at, state: "on", attributes: {} },
        { at: 20_000, state: "on", attributes: { battery: 5 } },
      ];
      expect(stepsOf({ "binary_sensor.window": open }, 10_000, 100_000)).toEqual([]);
    }
  });

  test("live states continue the history, and nothing is there twice", () => {
    const state = (at: number, name: string): PastState => ({ at, state: name, attributes: {} });
    const recorded = [state(1000, "off"), state(2000, "on")];
    // The same moment can differ by a rounded digit.
    const live = [state(2001, "on"), state(2400, "off"), state(3000, "on")];
    expect(withLive(recorded, live).map((p) => p.at)).toEqual([1000, 2000, 2400, 3000]);
    expect(withLive([], live)).toEqual(live);
    expect(withLive(recorded)).toEqual(recorded);
  });

  test("a door that was closed a moment ago: the disk comes too late, and what one saw is right", () => {
    const state = (at: number, name: string): PastState => ({ at, state: name, attributes: {} });
    const live = [state(900, "on"), state(970, "off"), state(1200, "on")];
    // Home Assistant tells the last state that it has written, with the time one asks for.
    const late = withLive([state(1000, "on")], live, 1000);
    expect(late.map((p) => [p.at, p.state])).toEqual([
      [1000, "off"],
      [1200, "on"],
    ]);
    expect(stepsOf({ "binary_sensor.door": late }, 1000, 5000)).toHaveLength(1);
    // Nobody saw anything before, or it is a real record: then it stays as it is.
    expect(withLive([state(1000, "on")], live.slice(2), 1000)[0]!.state).toBe("on");
    expect(withLive([state(1100, "on")], live.slice(0, 2), 1000)[0]!.state).toBe("on");
  });

  test("only what happened while it was armed belongs to an alarm", () => {
    const event = (
      kind: AlarmEvent["kind"],
      at: number,
      end: number | null = null,
    ): AlarmEvent => ({
      kind,
      at,
      end,
      mode: null,
      sensors: [],
      by: null,
    });
    const alarm = event("alarm", 500_000, 620_000);
    // Armed a moment ago: who opened a window before that lives there.
    expect(timeOfWay(alarm, [alarm, event("armed", 480_000)], 9e9)).toEqual({
      from: 480_000,
      to: 620_000,
    });
    // Armed for a long time.
    expect(timeOfWay(alarm, [alarm, event("armed", 1000)], 9e9).from).toBe(440_000);
    expect(timeOfWay(alarm, [alarm], 9e9).from).toBe(440_000);
    // Directly after another one, and it still goes on.
    const second = event("alarm", 640_000);
    expect(timeOfWay(second, [second, alarm], 700_000)).toEqual({ from: 620_000, to: 700_000 });
    // Nobody ended it for days.
    expect(timeOfWay(second, [second], 9e9).to).toBe(640_000 + 3_600_000);
  });
});
