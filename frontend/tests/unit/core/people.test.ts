import { describe, expect, test } from "vitest";
import type { PastState } from "../../../src/core/alarm.ts";
import type { EntityState } from "../../../src/core/entity-state.ts";
import { readableOn } from "../../../src/core/colors.ts";
import {
  initials,
  isPresence,
  joinSpans,
  lastMovement,
  roomFinder,
  spansOf,
  whereIs,
} from "../../../src/core/people.ts";

const at = (minute: number): string => new Date(Date.UTC(2026, 0, 5, 12, minute)).toISOString();
const state = (entity_id: string, value: string, minute = 0, more = {}): EntityState => ({
  entity_id,
  state: value,
  attributes: more,
  last_changed: at(minute),
});
const rooms = roomFinder([
  { key: "g.kitchen", name: "Kitchen", areaId: "kuche_2", areaName: "Küche" },
  { key: "g.office", name: "Work room", areaId: null, areaName: null },
  { key: "g.bath", name: "Bathroom", areaId: null, areaName: null },
  { key: "f.bath", name: "Bathroom", areaId: "upper_bath", areaName: "Upper bath" },
  { key: "f.none", name: "", areaId: null, areaName: null },
]);

describe("the room behind a word", () => {
  test("names of areas, their ids and names of rooms all count", () => {
    expect(rooms("Küche")).toBe("g.kitchen");
    expect(rooms("kuche_2")).toBe("g.kitchen");
    expect(rooms("kitchen")).toBe("g.kitchen");
    expect(rooms("work_room")).toBe("g.office");
    expect(rooms("Work Room")).toBe("g.office");
    expect(rooms("upper bath")).toBe("f.bath");
  });

  test("nothing is guessed", () => {
    // Two rooms have this name, and nobody knows which one is meant.
    expect(rooms("Bathroom")).toBeNull();
    for (const word of ["Kitch", "", "-", "not_home", "unknown"]) expect(rooms(word)).toBeNull();
  });
});

describe("where somebody is", () => {
  const home = state("person.kim", "home", 3);
  const where = (person: EntityState | undefined, sensor?: EntityState) =>
    whereIs(person, sensor, rooms);

  test("the sensor tells the room, and since when", () => {
    expect(where(home, state("sensor.kim_area", "Kitchen", 20))).toEqual({
      status: "room",
      room: "g.kitchen",
      zone: null,
      since: Date.parse(at(20)),
    });
    // The room was known before the person came home.
    expect(where(home, state("sensor.kim_area", "Kitchen", 1)).since).toBe(Date.parse(at(3)));
  });

  test("at home, but nobody knows where", () => {
    const expected = { status: "home", room: null, zone: null, since: Date.parse(at(3)) };
    expect(where(home)).toEqual(expected);
    for (const value of ["unavailable", "unknown", "Somewhere"]) {
      expect(where(home, state("sensor.kim_area", value))).toEqual(expected);
    }
  });

  test("who is away is not in a room, whatever an old sensor says", () => {
    const sensor = state("sensor.kim_area", "Kitchen");
    expect(where(state("person.kim", "not_home"), sensor)).toMatchObject({
      status: "away",
      room: null,
    });
    expect(where(state("person.kim", "School"), sensor)).toMatchObject({
      status: "zone",
      zone: "School",
      room: null,
    });
  });

  test("no answer is not the same as away", () => {
    expect(where(undefined).status).toBe("missing");
    expect(where(state("person.kim", "unknown")).status).toBe("unknown");
    expect(where(state("person.kim", "unavailable")).status).toBe("unavailable");
    // The phone is silent, but the room sensor hears somebody.
    const sensor = state("sensor.kim_area", "Kitchen");
    expect(where(state("person.kim", "unknown"), sensor).room).toBe("g.kitchen");
  });
});

test("which sensors notice people", () => {
  const sensor = (id: string, device_class: string): boolean =>
    isPresence(state(id, "off", 0, { device_class }));
  for (const c of ["motion", "occupancy", "presence"]) {
    expect(sensor("binary_sensor.a", c)).toBe(true);
  }
  expect(sensor("binary_sensor.a", "door")).toBe(false);
  expect(sensor("sensor.a", "motion")).toBe(false);
  expect(isPresence(undefined)).toBe(false);
});

describe("history of a room", () => {
  const past = (...list: [number, string][]): PastState[] =>
    list.map(([time, value]) => ({ at: time, state: value, attributes: {} }));

  test("one sensor", () => {
    expect(spansOf([past([0, "off"], [10, "on"], [20, "off"], [90, "on"])], 0, 100)).toEqual([
      { from: 10, to: 20, isOn: true },
      { from: 90, to: 100, isOn: true },
    ]);
  });

  test("what was before the beginning is cut off", () => {
    expect(spansOf([past([-50, "on"], [20, "off"])], 0, 100)).toEqual([
      { from: 0, to: 20, isOn: true },
    ]);
  });

  test("several sensors work together", () => {
    const a = past([0, "off"], [10, "on"], [30, "off"]);
    const b = past([0, "off"], [20, "on"], [40, "off"]);
    expect(spansOf([a, b], 0, 100)).toEqual([{ from: 10, to: 40, isOn: true }]);
  });

  test("a silent sensor is not an empty room", () => {
    const silent = past([0, "off"], [10, "unavailable"], [30, "off"]);
    expect(spansOf([silent], 0, 100)).toEqual([{ from: 10, to: 30, isOn: false }]);
    // Another one still looks.
    expect(spansOf([silent, past([0, "off"])], 0, 100)).toEqual([]);
    // Nothing was recorded yet, or at all.
    expect(spansOf([past([60, "off"])], 0, 100)).toEqual([{ from: 0, to: 60, isOn: false }]);
    expect(spansOf([[]], 0, 100)).toEqual([{ from: 0, to: 100, isOn: false }]);
  });

  test("the last movement is when a sensor went quiet, or now", () => {
    const spans = spansOf([past([0, "off"], [10, "on"], [20, "off"], [50, "unknown"])], 0, 100);
    expect(lastMovement(spans)).toBe(20);
    expect(lastMovement([])).toBeNull();
  });

  test("short breaks do not divide a visit", () => {
    const spans = [
      { from: 0, to: 10, isOn: true },
      { from: 12, to: 20, isOn: true },
      { from: 20, to: 30, isOn: false },
      { from: 50, to: 60, isOn: true },
    ];
    expect(joinSpans(spans, 5)).toEqual([
      { from: 0, to: 20, isOn: true },
      { from: 50, to: 60, isOn: true },
    ]);
  });
});

test("letters for somebody without a picture", () => {
  expect(initials("Robin")).toBe("R");
  expect(initials("Kim Example")).toBe("KE");
  expect(initials("  anna  maria  example ")).toBe("AE");
  expect(initials("Łukasz")).toBe("Ł");
  expect(initials("")).toBe("?");
});

test("letters can be read on every colour", () => {
  for (const dark of ["#000000", "#257de0", "#6a4ce2", "#008a17"]) {
    expect(readableOn(dark)).toBe("#ffffff");
  }
  for (const light of ["#ffffff", "#f2a600", "#ee7fac"]) expect(readableOn(light)).toBe("#1a1a1a");
});
