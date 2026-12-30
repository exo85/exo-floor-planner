/** Sorts devices into the kinds that people look for: "Lights", "Door and window sensors". */
import { domainOf } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";
import { plannedKind } from "./planned.ts";

/** In the order of a list. */
export const DEVICE_KINDS = [
  "light",
  "switch",
  "cover",
  "climate",
  "media",
  "camera",
  "lock",
  "contact",
  "motion",
  "danger",
  "air",
  "energy",
  "sensor",
  "robot",
  "scene",
  "person",
  "other",
] as const;
export type DeviceKind = (typeof DEVICE_KINDS)[number];

const BY_DOMAIN: Readonly<Record<string, DeviceKind>> = {
  alarm_control_panel: "lock",
  binary_sensor: "sensor",
  button: "scene",
  camera: "camera",
  climate: "climate",
  cover: "cover",
  fan: "climate",
  humidifier: "climate",
  input_boolean: "switch",
  lawn_mower: "robot",
  light: "light",
  lock: "lock",
  media_player: "media",
  person: "person",
  scene: "scene",
  script: "scene",
  sensor: "sensor",
  switch: "switch",
  vacuum: "robot",
};

/**
 * What sensors measure or notice. The same word can mean two things: "gas" is a meter for a
 * sensor, and an alarm for one that is only on or off.
 */
const BY_CLASS: readonly (readonly [domain: string, kind: DeviceKind, classes: string])[] = [
  ["binary_sensor", "contact", "door garage_door opening window"],
  ["binary_sensor", "motion", "motion moving occupancy presence vibration"],
  ["binary_sensor", "danger", "carbon_monoxide gas heat moisture safety smoke"],
  ["binary_sensor", "lock", "lock"],
  ["binary_sensor", "energy", "plug power"],
  ["sensor", "air", "absolute_humidity aqi atmospheric_pressure carbon_dioxide carbon_monoxide"],
  ["sensor", "air", "humidity irradiance moisture nitrogen_dioxide nitrogen_monoxide"],
  ["sensor", "air", "nitrous_oxide ozone pm1 pm10 pm25 pm4 precipitation"],
  ["sensor", "air", "precipitation_intensity sulphur_dioxide temperature temperature_delta"],
  ["sensor", "air", "volatile_organic_compounds volatile_organic_compounds_parts"],
  ["sensor", "air", "wind_direction wind_speed"],
  ["sensor", "energy", "apparent_power current energy energy_storage gas power power_factor"],
  ["sensor", "energy", "reactive_energy reactive_power voltage volume_flow_rate water"],
];

const classes = new Map(
  BY_CLASS.flatMap(([domain, kind, names]) =>
    names.split(" ").map((name) => [`${domain}.${name}`, kind] as const),
  ),
);

export function deviceKind(entityId: string, state?: EntityState): DeviceKind {
  const planned = plannedKind(entityId);
  if (planned) return planned === "camera" || planned === "motion" ? planned : "danger";
  const domain = domainOf(entityId);
  const deviceClass = String(state?.attributes["device_class"] ?? "");
  return classes.get(`${domain}.${deviceClass}`) ?? BY_DOMAIN[domain] ?? "other";
}
