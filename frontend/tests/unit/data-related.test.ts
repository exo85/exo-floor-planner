import { expect, test } from "vitest";
import { relatedValues } from "../../src/data/entities.ts";
import type { HomeAssistant } from "../../src/data/hass.ts";

const home = (
  ...all: [id: string, device: string | null, more?: object, attributes?: object][]
): HomeAssistant =>
  ({
    states: Object.fromEntries(
      all.map(([id, , , attributes = {}]) => [id, { entity_id: id, state: "1", attributes }]),
    ),
    entities: Object.fromEntries(
      all.map(([id, device_id, more = {}]) => [id, { entity_id: id, device_id, ...more }]),
    ),
  }) as unknown as HomeAssistant;

test("what else a plug measures: the power first, and nothing that only helps to set it up", () => {
  const hass = home(
    ["switch.plug", "plug"],
    ["sensor.plug_voltage", "plug", {}, { device_class: "voltage" }],
    ["sensor.plug_energy", "plug", {}, { device_class: "energy" }],
    ["sensor.plug_power", "plug", {}, { device_class: "power" }],
    ["sensor.plug_signal", "plug", { entity_category: "diagnostic" }],
    ["sensor.plug_hidden", "plug", { hidden: true }, { device_class: "power" }],
    ["button.plug_find", "plug"],
    ["sensor.other_power", "other", {}, { device_class: "power" }],
  );
  expect(relatedValues(hass, "switch.plug")).toEqual([
    "sensor.plug_power",
    "sensor.plug_energy",
    "sensor.plug_voltage",
  ]);
  expect(relatedValues(hass, "sensor.plug_power")).toEqual([
    "sensor.plug_energy",
    "sensor.plug_voltage",
  ]);
});

test("an entity without a device has no others", () => {
  const hass = home(["switch.a", null], ["sensor.b", null]);
  expect(relatedValues(hass, "switch.a")).toEqual([]);
  expect(relatedValues(hass, "switch.gone")).toEqual([]);
});
