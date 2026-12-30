import { describe, expect, test } from "vitest";
import type { States } from "../../../src/core/device-state.ts";
import { addDevice, addRoom, emptyPlan } from "../../../src/core/ops.ts";
import type { Floor, Opening, Plan } from "../../../src/core/types.ts";
import { dangersOf, openWays, whyClose } from "../../../src/core/warnings.ts";
import { door, floor } from "./helpers.ts";

const of = (id: string, value: string, attributes = {}): States => ({
  [id]: { entity_id: id, state: value, attributes },
});
const sensor = (id: string, value: string, device_class: string): States =>
  of(id, value, { device_class });

const room = (): Floor =>
  addRoom(floor(), [
    [0, 0],
    [5, 0],
    [5, 4],
    [0, 4],
  ]).floor;
const withOpening = (f: Floor, patch: Partial<Opening>): Floor => ({
  ...f,
  openings: [
    ...f.openings,
    { ...door(`o${f.openings.length}`, f.walls[f.openings.length]!.id, 1), ...patch },
  ],
});
const planOf = (f: Floor): Plan => ({ ...emptyPlan("Home", "Ground floor"), floors: [f] });

describe("smoke, gas and water", () => {
  test("smoke and gas from everywhere, the worst first", () => {
    const states = {
      ...sensor("binary_sensor.w", "on", "moisture"),
      ...sensor("binary_sensor.g", "on", "gas"),
      ...sensor("binary_sensor.co", "on", "carbon_monoxide"),
      ...sensor("binary_sensor.s", "on", "smoke"),
      ...sensor("binary_sensor.s2", "off", "smoke"),
      ...sensor("binary_sensor.s3", "unavailable", "smoke"),
      ...of("sensor.gas", "4", { device_class: "gas" }),
    };
    const plan = planOf(addDevice(room(), "binary_sensor.w", [1, 1]).floor);
    expect(dangersOf(plan, states).map((d) => [d.entityId, d.kind])).toEqual([
      ["binary_sensor.s", "smoke"],
      ["binary_sensor.co", "gas"],
      ["binary_sensor.g", "gas"],
      ["binary_sensor.w", "water"],
    ]);
  });

  test("a rain sensor or a plant is no flood: water only counts in a room on the plan", () => {
    const states = sensor("binary_sensor.w", "on", "moisture");
    expect(dangersOf(planOf(room()), states)).toEqual([]);
    const outside = addDevice(room(), "binary_sensor.w", [20, 20]).floor;
    expect(dangersOf(planOf(outside), states)).toEqual([]);
  });
});

describe("why windows should be closed", () => {
  const person = (name: string, value: string): States => of(`person.${name}`, value);

  test("nobody is at home", () => {
    expect(whyClose({ ...person("a", "not_home"), ...person("b", "Work") }, null)).toBe("away");
    expect(whyClose({ ...person("a", "not_home"), ...person("b", "home") }, null)).toBeNull();
    // Somebody whose phone is off can be at home.
    expect(whyClose({ ...person("a", "not_home"), ...person("b", "unknown") }, null)).toBeNull();
    expect(whyClose({}, null)).toBeNull();
  });

  test("the alarm is on and nobody should be there", () => {
    const alarm = "alarm_control_panel.a";
    expect(whyClose(of(alarm, "armed_away"), alarm)).toBe("armed");
    expect(whyClose(of(alarm, "armed_vacation"), alarm)).toBe("armed");
    expect(whyClose(of(alarm, "armed_home"), alarm)).toBeNull();
    expect(whyClose(of(alarm, "armed_night"), alarm)).toBeNull();
    expect(whyClose(of(alarm, "armed_away"), null)).toBeNull();
  });

  test("it rains", () => {
    for (const w of ["rainy", "pouring", "lightning-rainy", "snowy-rainy", "hail"]) {
      expect(whyClose(of("weather.home", w), null)).toBe("rain");
    }
    expect(whyClose(of("weather.home", "cloudy"), null)).toBeNull();
    expect(whyClose({ ...of("weather.home", "rainy"), ...person("a", "not_home") }, null)).toBe(
      "away",
    );
  });
});

describe("what is open", () => {
  const f = withOpening(
    withOpening(room(), { type: "window", contact_entity: "binary_sensor.w" }),
    { contact_entity: "binary_sensor.d", lock_entity: "lock.d" },
  );
  const open = {
    ...sensor("binary_sensor.w", "on", "window"),
    ...sensor("binary_sensor.d", "off", "door"),
    ...of("lock.d", "unlocked"),
  };

  test("windows, doors, and doors that are not locked", () => {
    expect(openWays(planOf(f), open, "away")).toEqual([
      { entityId: "binary_sensor.w", isOpen: true },
      { entityId: "lock.d", isOpen: false },
    ]);
  });

  test("rain only comes in through windows", () => {
    const all = { ...open, ...sensor("binary_sensor.d", "on", "door") };
    expect(openWays(planOf(f), all, "rain").map((w) => w.entityId)).toEqual(["binary_sensor.w"]);
  });

  test("a window sensor that is only a device counts too, but once", () => {
    const both = addDevice(f, "binary_sensor.w", [1, 1]).floor;
    expect(openWays(planOf(both), open, "rain")).toHaveLength(1);
    const alone = addDevice(room(), "binary_sensor.w", [1, 1]).floor;
    expect(openWays(planOf(alone), open, "rain")).toHaveLength(1);
  });
});
