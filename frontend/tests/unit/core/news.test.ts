import { describe, expect, it } from "vitest";
import type { PastState } from "../../../src/core/alarm.ts";
import type { EntityState } from "../../../src/core/entity-state.ts";
import { isWatched, lastAway, lowBattery, newsOf } from "../../../src/core/news.ts";

const MIN = 60_000;
const NOW = 1_000 * MIN;
const past = (...rows: [minute: number, state: string][]): PastState[] =>
  rows.map(([minute, state]) => ({ state, at: minute * MIN, attributes: {} }));
const entity = (entity_id: string, state: string, attributes = {}): EntityState => ({
  entity_id,
  state,
  attributes,
});
const contact = entity("binary_sensor.door", "off", { device_class: "door" });
const motion = entity("binary_sensor.hall", "off", { device_class: "motion" });
const news = (state: EntityState, rows: PastState[], from = 100, to = 1000): unknown[] =>
  newsOf(state, rows, from * MIN, to * MIN).map((n) => ({
    kind: n.kind,
    at: n.at / MIN,
    end: n.end === null ? null : n.end / MIN,
    count: n.count,
  }));

describe("the last time away", () => {
  it("is from leaving to coming home", () => {
    const rows = past([0, "home"], [100, "not_home"], [130, "Work"], [500, "home"]);
    expect(lastAway(rows)).toEqual({ from: 100 * MIN, to: 500 * MIN });
  });

  it("has no end while somebody is still away", () => {
    expect(lastAway(past([0, "home"], [100, "School"]))).toEqual({ from: 100 * MIN, to: null });
  });

  it("is not a gap in which nobody knew it", () => {
    const rows = past([0, "home"], [10, "unavailable"], [11, "home"], [20, "unknown"]);
    expect(lastAway(rows)).toBeNull();
    const around = past([0, "home"], [50, "unknown"], [60, "Work"], [70, "unknown"], [90, "home"]);
    expect(lastAway(around)).toEqual({ from: 60 * MIN, to: 90 * MIN });
  });

  it("starts with what is known, when somebody left before that", () => {
    expect(lastAway(past([5, "Work"], [90, "home"]))).toEqual({ from: 5 * MIN, to: 90 * MIN });
    expect(lastAway([])).toBeNull();
  });
});

describe("what happened", () => {
  it("tells how long a door was open", () => {
    const rows = past([0, "off"], [200, "on"], [203, "off"], [900, "on"]);
    expect(news(contact, rows)).toEqual([
      { kind: "opened", at: 200, end: 203, count: 1 },
      { kind: "opened", at: 900, end: null, count: 1 },
    ]);
  });

  it("leaves out what was like this before, and what came later", () => {
    const rows = past([0, "on"], [300, "off"], [700, "on"]);
    expect(news(contact, rows, 100, 600)).toEqual([]);
  });

  it("does not take a lost connection for an open or a closed door", () => {
    const rows = past([0, "off"], [200, "unavailable"], [210, "off"], [300, "on"]);
    rows.push(...past([310, "unavailable"], [320, "on"], [330, "off"]));
    expect(news(contact, rows)).toEqual([{ kind: "opened", at: 300, end: 330, count: 1 }]);
  });

  it("puts the same movement together", () => {
    const rows = past([0, "off"], [200, "on"], [201, "off"], [205, "on"], [207, "off"]);
    rows.push(...past([400, "on"], [401, "off"]));
    expect(news(motion, rows)).toEqual([
      { kind: "motion", at: 200, end: 207, count: 2 },
      { kind: "motion", at: 400, end: 401, count: 1 },
    ]);
  });

  it("knows locks, garage doors, water, people and the alarm", () => {
    const only = (state: EntityState, ...rows: [number, string][]): unknown =>
      newsOf(state, past(...rows), 100 * MIN, NOW).map((n) => n.kind);
    const lock = entity("lock.front", "locked");
    expect(
      only(lock, [0, "locked"], [200, "unlocking"], [201, "unlocked"], [300, "locked"]),
    ).toEqual(["unlocked"]);
    expect(only(lock, [0, "locked"], [200, "jammed"])).toEqual(["jammed"]);
    const garage = entity("cover.garage", "closed", { device_class: "garage" });
    expect(only(garage, [0, "closed"], [200, "opening"], [201, "open"], [220, "closed"])).toEqual([
      "opened",
    ]);
    const leak = entity("binary_sensor.leak", "off", { device_class: "moisture" });
    expect(only(leak, [0, "off"], [200, "on"])).toEqual(["danger"]);
    const anna = entity("person.anna", "home");
    expect(only(anna, [0, "home"], [200, "School"], [250, "not_home"], [300, "home"])).toEqual([
      "left",
      "arrived",
    ]);
    const alarm = entity("alarm_control_panel.home", "disarmed");
    expect(
      only(
        alarm,
        [0, "disarmed"],
        [200, "arming"],
        [201, "armed_away"],
        [300, "pending"],
        [301, "triggered"],
        [310, "disarmed"],
      ),
    ).toEqual(["armed", "alarm", "disarmed"]);
  });

  it("does not ask for anything else", () => {
    expect(isWatched(contact)).toBe(true);
    expect(isWatched(entity("light.a", "on"))).toBe(false);
    expect(isWatched(entity("cover.blind", "open", { device_class: "blind" }))).toBe(false);
    expect(isWatched(entity("binary_sensor.rain", "on", { device_class: "sound" }))).toBe(false);
    expect(isWatched(undefined)).toBe(false);
  });
});

describe("a battery", () => {
  const level = (state: string): EntityState =>
    entity("sensor.b", state, { device_class: "battery", unit_of_measurement: "%" });

  it("is low from 20 % on", () => {
    expect(lowBattery(level("20"))).toBe(20);
    expect(lowBattery(level("21"))).toBeNull();
    expect(lowBattery(level("unavailable"))).toBeNull();
    expect(lowBattery(level("0"))).toBe(0);
  });

  it("can only say that it is low, or be a value of something else", () => {
    const low = { device_class: "battery" };
    expect(lowBattery(entity("binary_sensor.b", "on", low))).toBe("low");
    expect(lowBattery(entity("binary_sensor.b", "off", low))).toBeNull();
    expect(lowBattery(entity("vacuum.robot", "docked", { battery_level: 12 }))).toBe(12);
    expect(
      lowBattery(entity("sensor.temperature", "5", { device_class: "temperature" })),
    ).toBeNull();
    expect(lowBattery(undefined)).toBeNull();
  });
});
