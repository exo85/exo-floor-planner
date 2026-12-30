/** Which entities can be on a plan, and where they belong. */
import { deviceKind, type DeviceKind } from "../core/device-kinds.ts";
import { domainOf } from "../core/device-state.ts";
import type { HomeAssistant } from "./hass.ts";
import { entityName } from "./names.ts";

/** In the order in which people look for them. */
export const PLACEABLE_DOMAINS = [
  "light",
  "switch",
  "fan",
  "cover",
  "climate",
  "lock",
  "media_player",
  "camera",
  "vacuum",
  "sensor",
  "binary_sensor",
  "alarm_control_panel",
  "humidifier",
  "valve",
  "lawn_mower",
  "input_boolean",
  "scene",
  "script",
  "button",
  "person",
] as const;

const order = new Map<string, number>(PLACEABLE_DOMAINS.map((d, i) => [d, i]));

export function areaOf(hass: HomeAssistant, entityId: string): string | null {
  const entry = hass.entities?.[entityId];
  if (!entry) return null;
  return (
    entry.area_id ?? (entry.device_id ? hass.devices?.[entry.device_id]?.area_id : null) ?? null
  );
}

const SEES_MOTION = new Set(["motion", "occupancy", "presence", "moving"]);

/** The motion sensor that belongs to a camera: both are parts of the same device. */
export function motionSensorOf(hass: HomeAssistant, cameraId: string): string | null {
  const device = hass.entities?.[cameraId]?.device_id;
  if (!device) return null;
  const found = Object.keys(hass.entities ?? {}).filter(
    (id) =>
      domainOf(id) === "binary_sensor" &&
      hass.entities![id]!.device_id === device &&
      SEES_MOTION.has(String(hass.states[id]?.attributes["device_class"])),
  );
  // Some cameras have one for everything that moves, and others for people, cars and animals.
  return found.find((id) => id.endsWith("_motion")) ?? found[0] ?? null;
}

export interface EntityOption {
  readonly id: string;
  readonly name: string;
  readonly areaId: string | null;
  readonly kind: DeviceKind;
}

/**
 * All entities that make sense on a plan. Without hidden ones and settings of devices.
 * With `everything`, also those that only tell something, such as trackers of phones.
 */
export function placeableEntities(hass: HomeAssistant, everything = false): EntityOption[] {
  const place = (id: string): number => order.get(domainOf(id)) ?? order.size;
  return Object.keys(hass.states)
    .filter((id) => {
      const entry = hass.entities?.[id];
      if (entry?.hidden) return false;
      return everything || (order.has(domainOf(id)) && !entry?.entity_category);
    })
    .map((id) => ({
      id,
      name: entityName(hass, id),
      areaId: areaOf(hass, id),
      kind: deviceKind(id, hass.states[id]),
    }))
    .sort((a, b) => place(a.id) - place(b.id) || a.name.localeCompare(b.name));
}

export const areaName = (hass: HomeAssistant, areaId: string | null): string | null =>
  areaId ? (hass.areas?.[areaId]?.name ?? null) : null;
