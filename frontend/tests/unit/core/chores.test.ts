import { describe, expect, test } from "vitest";
import { choreKind, choreNotes, sayAll } from "../../../src/core/chores.ts";
import type { EntityState } from "../../../src/core/entity-state.ts";
import { NO_LINKS, USUAL_LOOK, type Chore, type Furniture } from "../../../src/core/types.ts";

/** A Wednesday, at noon where the browser is. */
const NOW = new Date(2026, 11, 30, 12, 0).getTime();
const MINUTE = 60_000;

const piece = (type: string, ...chores: Partial<Chore>[]): Furniture => ({
  id: "f",
  type,
  x: 0,
  y: 0,
  z: 0,
  w: 1,
  d: 1,
  h: 1,
  rotation: 0,
  color: null,
  wood_color: null,
  ...USUAL_LOOK,
  ...NO_LINKS,
  chores: chores.map((c) => ({ entity: "sensor.a", name: null, color: null, limit: null, ...c })),
});
const state = (
  value: string,
  attributes: Record<string, unknown> = {},
  entity_id = "sensor.a",
): Record<string, EntityState> => ({
  [entity_id]: { entity_id, state: value, attributes, last_changed: "", last_updated: "" },
});
const say = (f: Furniture, states: Record<string, EntityState>): unknown[] =>
  choreNotes(f, states, NOW).map((n) => [n.say, n.count]);

test("what a piece can tell depends on what it is", () => {
  expect(choreKind("waste_bins")).toBe("waste");
  expect(choreKind("mailbox")).toBe("mail");
  expect(choreKind("washing_machine")).toBe("machine");
  // Those in the garden and those in the house.
  expect(choreKind("flower_bowl")).toBe("plant");
  expect(choreKind("monstera")).toBe("plant");
  expect(choreKind("sofa")).toBeNull();
  expect(choreKind("from_a_newer_version")).toBeNull();
});

describe("bins", () => {
  const bins = piece("waste_bins", {});
  test.each([
    ["2026-12-30", "today", 0],
    ["2026-12-31", "tomorrow", 1],
    ["0", "today", 0],
    ["1", "tomorrow", 1],
    ["1.0", "tomorrow", 1],
  ])("%s is %s", (value, words, count) => {
    expect(say(bins, state(value))).toEqual([[words, count]]);
  });
  test("a time in another zone counts for the day here", () => {
    const at = new Date(2026, 11, 31, 6, 0).toISOString();
    expect(say(bins, state(at))).toEqual([["tomorrow", 1]]);
  });
  test("some sensors have the days next to a text", () => {
    expect(say(bins, state("Paper tomorrow", { daysTo: 1 }))).toEqual([["tomorrow", 1]]);
  });
  test("what is over, far away or no date says nothing", () => {
    for (const value of ["2026-12-29", "2027-01-01", "-1", "7", "soon", "unknown", ""]) {
      expect(say(bins, state(value))).toEqual([]);
    }
    expect(say(bins, {})).toEqual([]);
  });
  test("somebody can want to know it earlier, or only on that day", () => {
    expect(say(piece("bin", { limit: 7 }), state("2027-01-04"))).toEqual([["days", 5]]);
    expect(say(piece("bin", { limit: 0 }), state("1"))).toEqual([]);
  });
  test("a calendar says when, and what", () => {
    const calendar = "calendar.waste";
    const f = piece("waste_bins", { entity: calendar });
    const next = { message: "Paper", start_time: "2026-12-31 00:00:00" };
    expect(choreNotes(f, state("off", next, calendar), NOW)).toMatchObject([
      { say: "tomorrow", name: "Paper" },
    ]);
    // It began yesterday, and goes on.
    const now = { message: "Paper", start_time: "2026-12-29 00:00:00" };
    expect(say(f, state("on", now, calendar))).toEqual([["today", 0]]);
  });
  test("the next one comes first", () => {
    const f = piece(
      "waste_bins",
      { name: "Paper", color: "#0000ff" },
      { entity: "sensor.b", name: "Glass" },
    );
    const found = choreNotes(f, { ...state("1"), ...state("0", {}, "sensor.b") }, NOW);
    expect(found.map((n) => n.name)).toEqual(["Glass", "Paper"]);
    expect(found[1]!.color).toBe("#0000ff");
  });
});

describe("post", () => {
  const box = piece("mailbox", {});
  test("a sensor or a helper that is on, or a counter", () => {
    expect(say(box, state("on"))).toEqual([["mail", 1]]);
    expect(say(box, state("3"))).toEqual([["mail", 3]]);
    for (const value of ["off", "0", "unavailable"]) expect(say(box, state(value))).toEqual([]);
  });
});

describe("plants", () => {
  test("below its limit, a plant is thirsty", () => {
    expect(say(piece("palm", {}), state("19.5"))).toEqual([["dry", 20]]);
    expect(say(piece("palm", {}), state("20"))).toEqual([]);
    expect(say(piece("palm", { limit: 35 }), state("30"))).toEqual([["dry", 30]]);
  });
  test("a moisture sensor that is off means dry, any other sensor means a problem", () => {
    const id = "binary_sensor.a";
    const f = piece("palm", { entity: id });
    expect(say(f, state("off", { device_class: "moisture" }, id))).toHaveLength(1);
    expect(say(f, state("on", { device_class: "moisture" }, id))).toEqual([]);
    expect(say(f, state("on", { device_class: "problem" }, id))).toHaveLength(1);
  });
  test("the plants of Home Assistant say why they are not well", () => {
    const f = piece("palm", { entity: "plant.a" });
    const says = (problem: string): number =>
      say(f, state("problem", { problem }, "plant.a")).length;
    expect(says("moisture low")).toBe(1);
    expect(says("battery low")).toBe(0);
  });
});

describe("machines", () => {
  const washer = piece("washing_machine", {});
  const at = (minutes: number): string => new Date(NOW + minutes * MINUTE).toISOString();
  test("the time when it is ready", () => {
    expect(say(washer, state(at(41.2)))).toEqual([["left", 42]]);
    expect(say(washer, state(at(-5)))).toEqual([["done", 0]]);
    // Nobody wants to read this the next day, and a clock from next week is no machine.
    expect(say(washer, state(at(-90)))).toEqual([]);
    expect(say(washer, state(at(3000)))).toEqual([]);
  });
  test("a number with a unit", () => {
    expect(say(washer, state("42", { unit_of_measurement: "min" }))).toEqual([["left", 42]]);
    expect(say(washer, state("1.5", { unit_of_measurement: "h" }))).toEqual([["left", 90]]);
    expect(say(washer, state("90", { unit_of_measurement: "s" }))).toEqual([["left", 2]]);
    expect(say(washer, state("0", { unit_of_measurement: "min" }))).toEqual([]);
    // That is a price, or the power.
    expect(say(washer, state("42", { unit_of_measurement: "W" }))).toEqual([]);
  });
  test("a text with hours and minutes", () => {
    expect(say(washer, state("1:05"))).toEqual([["left", 65]]);
    expect(say(washer, state("0:41:30"))).toEqual([["left", 42]]);
    expect(say(washer, state("0:00:00"))).toEqual([]);
  });
  test("a state that says it", () => {
    for (const value of ["finished", "Done", "completed"]) {
      expect(say(washer, state(value))).toEqual([["done", 0]]);
    }
    expect(say(washer, state("running"))).toEqual([]);
  });
  test("a timer that runs or waits", () => {
    const f = piece("washing_machine", { entity: "timer.a" });
    expect(say(f, state("active", { finishes_at: at(10) }, "timer.a"))).toEqual([["left", 10]]);
    expect(say(f, state("paused", { remaining: "0:12:00" }, "timer.a"))).toEqual([["left", 12]]);
    expect(say(f, state("idle", {}, "timer.a"))).toEqual([]);
  });
});

test("a piece that is not made for it says nothing", () => {
  expect(say(piece("sofa", {}), state("on"))).toEqual([]);
});

test("the same words are the same text, so that nothing is drawn again", () => {
  const f = piece("waste_bins", { name: "Paper" });
  const words = (now: number): string => sayAll(choreNotes(f, state("2026-12-31"), now));
  expect(words(NOW)).toBe(words(NOW + MINUTE));
  expect(words(NOW)).not.toBe(words(NOW + 24 * 60 * MINUTE));
});
