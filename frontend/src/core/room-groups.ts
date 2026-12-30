/** The devices of a room in parts: lights, blinds, heating and so on. */
import { domainOf, isActive } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";
import { canDo, isPlaying } from "./media.ts";

export const ROOM_GROUPS = [
  "lights",
  "covers",
  "climate",
  "media",
  "switches",
  "security",
  "cameras",
  "sensors",
  "more",
] as const;
export type RoomGroup = (typeof ROOM_GROUPS)[number];

const GROUP_OF: Readonly<Record<string, RoomGroup>> = {
  light: "lights",
  cover: "covers",
  valve: "covers",
  climate: "climate",
  fan: "climate",
  humidifier: "climate",
  media_player: "media",
  switch: "switches",
  input_boolean: "switches",
  lock: "security",
  alarm_control_panel: "security",
  camera: "cameras",
  sensor: "sensors",
  binary_sensor: "sensors",
};

export const roomGroup = (entityId: string): RoomGroup => GROUP_OF[domainOf(entityId)] ?? "more";

export function groupsOf(
  ids: readonly string[],
): readonly { readonly group: RoomGroup; readonly ids: readonly string[] }[] {
  return ROOM_GROUPS.map((group) => ({
    group,
    ids: ids.filter((id) => roomGroup(id) === group),
  })).filter((part) => part.ids.length > 0);
}

/**
 * What "Everything off" reaches. A plug is left alone, because nobody sees what hangs on it: it can
 * be a freezer. Locks, doors, gates, alarms and the heating are never part of it.
 */
export function canTurnOff(entity: EntityState | undefined): entity is EntityState {
  if (!entity) return false;
  const domain = domainOf(entity.entity_id);
  if (domain === "media_player") {
    return (isPlaying(entity) || entity.state === "paused") && canDo(entity, "turnOff");
  }
  return (domain === "light" || domain === "fan") && isActive(entity);
}

const colorModes = (entity: EntityState): readonly unknown[] => {
  const modes = entity.attributes["supported_color_modes"];
  return entity.state === "on" && Array.isArray(modes) ? modes : [];
};

const WITH_COLORS = new Set<unknown>(["hs", "xy", "rgb", "rgbw", "rgbww"]);

/** Whether a lamp that is on can show colours. */
export const lampColors = (entity: EntityState): boolean =>
  colorModes(entity).some((mode) => WITH_COLORS.has(mode));

export interface Warmth {
  /** Kelvin. */
  readonly low: number;
  readonly high: number;
  /** Null while it shows a colour. */
  readonly now: number | null;
}

/** How warm the white of a lamp is, and how far it goes. Null: it only has one white. */
export function lampWarmth(entity: EntityState): Warmth | null {
  if (!colorModes(entity).includes("color_temp")) return null;
  const [low, high, now] = ["min_color_temp_kelvin", "max_color_temp_kelvin", "color_temp_kelvin"]
    .map((name) => entity.attributes[name])
    .map((v) => (typeof v === "number" && Number.isFinite(v) ? v : null));
  return low && high && low < high ? { low, high, now: now ?? null } : null;
}
