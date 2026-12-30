/** Making a lamp darker or brighter by moving the finger from side to side. */
import { domainOf, problemOf } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";

/** From off to full light, in pixels. */
const FULL_SWIPE = 200;

export function canDim(entity: EntityState | undefined): entity is EntityState {
  if (!entity || domainOf(entity.entity_id) !== "light" || problemOf(entity)) return false;
  const modes = entity.attributes["supported_color_modes"];
  return Array.isArray(modes) && modes.some((m) => m !== "onoff" && m !== "unknown");
}

/** In percent. */
export function brightnessOf({ state, attributes }: EntityState): number {
  if (state !== "on") return 0;
  const { brightness } = attributes;
  if (typeof brightness !== "number" || !Number.isFinite(brightness)) return 100;
  return Math.min(100, Math.max(1, Math.round(brightness / 2.55)));
}

/** Where the brightness is after moving `pixels` to the right, or to the left when negative. */
export const swipedTo = (from: number, pixels: number): number =>
  Math.round(Math.min(100, Math.max(0, from + (pixels / FULL_SWIPE) * 100)));

/** What Home Assistant should do then. */
export const dimCall = (percent: number): { service: string; data: Record<string, unknown> } =>
  percent <= 0
    ? { service: "turn_off", data: {} }
    : { service: "turn_on", data: { brightness_pct: percent } };
