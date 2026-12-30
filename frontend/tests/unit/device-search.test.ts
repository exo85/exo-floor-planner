import { describe, expect, test } from "vitest";
import { deviceKind } from "../../src/core/device-kinds.ts";
import { SEARCH_ALL, hasFilter, searchDevices } from "../../src/data/device-search.ts";
import { placeableEntities } from "../../src/data/entities.ts";
import type { HomeAssistant } from "../../src/data/hass.ts";

type Row = readonly [id: string, name: string, area: string | null, deviceClass?: string];

/** An invented home with two floors, and a garden that belongs to no floor. */
const ROWS: readonly Row[] = [
  ["light.sofa", "Sofa lamp", "living"],
  ["light.cooker", "Cooker light", "kitchen"],
  ["binary_sensor.pane", "Window", "kitchen", "window"],
  ["sensor.oven", "Oven", "kitchen", "power"],
  ["light.bed", "Bed lamp", "bedroom"],
  ["light.path", "Path", "garden"],
  ["switch.pump", "Pump", null],
  ["light.old", "Old lamp", "deleted_area"],
];

function home(rows: readonly Row[] = ROWS, floors = true): HomeAssistant {
  const area = (area_id: string, name: string, floor_id: string | null) => ({
    [area_id]: { area_id, name, floor_id: floors ? floor_id : null },
  });
  return {
    states: Object.fromEntries(
      rows.map(([entity_id, friendly_name, , device_class]) => [
        entity_id,
        { entity_id, state: "on", attributes: { friendly_name, device_class } },
      ]),
    ),
    entities: Object.fromEntries(
      rows.map(([entity_id, , area_id]) => [entity_id, { entity_id, area_id }]),
    ),
    areas: {
      ...area("living", "Living room", "ground"),
      ...area("kitchen", "Kitchen", "ground"),
      ...area("bedroom", "Bedroom", "upper"),
      ...area("garden", "Garden", null),
      // Nothing is in there, so it is not worth a choice.
      ...area("attic", "Attic", "upper"),
    },
    floors: floors
      ? {
          upper: { floor_id: "upper", name: "Upstairs", level: 1 },
          ground: { floor_id: "ground", name: "Downstairs", level: 0 },
        }
      : {},
  } as unknown as HomeAssistant;
}

const NONE: ReadonlySet<string> = new Set();
const search = (change: Partial<typeof SEARCH_ALL> = {}, placed = NONE, hass = home()) => {
  const found = searchDevices(
    hass,
    placeableEntities(hass),
    { ...SEARCH_ALL, ...change },
    new Set(placed),
  );
  const short = (list: readonly { name: string; count: number }[]): string[] =>
    list.map((c) => `${c.name} ${c.count}`);
  return {
    ids: found.options.map((o) => o.id).sort(),
    floors: found.floors.map((f) => [`${f.name} ${f.count}`, ...short(f.areas)]),
    areas: short(found.areas),
    without: found.withoutArea?.count,
    kinds: Object.fromEntries(found.kinds.map((k) => [k.value, k.count])),
    missing: found.missing,
  };
};

describe("kinds of devices", () => {
  test.each([
    ["light.a", undefined, "light"],
    ["input_boolean.a", undefined, "switch"],
    ["cover.a", "garage", "cover"],
    ["fan.a", undefined, "climate"],
    ["alarm_control_panel.a", undefined, "lock"],
    ["binary_sensor.a", "window", "contact"],
    ["binary_sensor.a", "occupancy", "motion"],
    ["sensor.a", "temperature", "air"],
    ["sensor.a", "energy", "energy"],
    ["sensor.a", undefined, "sensor"],
    ["binary_sensor.a", undefined, "sensor"],
    ["valve.a", "water", "other"],
    ["something_new.a", undefined, "other"],
    // The same word: a meter, and an alarm.
    ["sensor.a", "gas", "energy"],
    ["binary_sensor.a", "gas", "danger"],
    ["sensor.a", "moisture", "air"],
    ["binary_sensor.a", "moisture", "danger"],
  ])("%s with the class %s", (id, device_class, kind) => {
    const state = { entity_id: id, state: "on", attributes: { device_class } };
    expect(deviceKind(id, state as never)).toBe(kind);
  });
});

describe("the list of devices", () => {
  test("shows everything, with areas by floor from the lowest one", () => {
    const all = search();
    expect(all.ids).toHaveLength(ROWS.length);
    expect(all.floors).toEqual([
      ["Downstairs 4", "Kitchen 3", "Living room 1"],
      ["Upstairs 1", "Bedroom 1"],
    ]);
    expect(all.areas).toEqual(["Garden 1"]);
    // One has no area, and the area of the other one is gone.
    expect(all.without).toBe(2);
    expect(all.kinds).toEqual({ light: 5, switch: 1, contact: 1, energy: 1 });
    expect(hasFilter(SEARCH_ALL)).toBe(false);
  });

  test("one floor, or none: just the areas", () => {
    const { floors, areas } = search({}, NONE, home(ROWS, false));
    expect(floors).toEqual([]);
    expect(areas).toEqual(["Bedroom 1", "Garden 1", "Kitchen 3", "Living room 1"]);
  });

  test("by area, by floor and by kind", () => {
    expect(search({ place: "area:kitchen" }).ids).toEqual([
      "binary_sensor.pane",
      "light.cooker",
      "sensor.oven",
    ]);
    expect(search({ place: "floor:ground", kind: "light" }).ids).toEqual([
      "light.cooker",
      "light.sofa",
    ]);
    expect(search({ place: "none" }).ids).toEqual(["light.old", "switch.pump"]);
    expect(search({ words: "kitchen light" }).ids).toEqual(["light.cooker"]);
  });

  test("the numbers say what one would find with another choice", () => {
    const lights = search({ kind: "light", place: "area:kitchen" });
    expect(lights.floors[0]).toEqual(["Downstairs 2", "Kitchen 1", "Living room 1"]);
    expect(lights.kinds).toEqual({ light: 1, switch: 0, contact: 1, energy: 1 });
  });

  test("only what is not on the plan yet", () => {
    const placed = new Set(["light.cooker", "light.sofa", "binary_sensor.pane"]);
    expect(search({}, placed).missing).toBe(5);
    const open = search({ missing: true }, placed);
    expect(open.ids).toHaveLength(5);
    // The living room is done, and still there to choose.
    expect(open.floors[0]).toEqual(["Downstairs 1", "Kitchen 1", "Living room 0"]);
    expect(search({ missing: true, place: "area:living" }, placed).ids).toEqual([]);
  });
});

test("a tracker is not for the plan, but one can choose it for a person", () => {
  const hass = home([
    ["light.sofa", "Sofa lamp", "living"],
    ["device_tracker.cat", "Cat", null],
  ]);
  const ids = (everything: boolean): string[] =>
    placeableEntities(hass, everything).map((o) => o.id);
  expect(ids(false)).toEqual(["light.sofa"]);
  expect(ids(true)).toEqual(["light.sofa", "device_tracker.cat"]);
});
