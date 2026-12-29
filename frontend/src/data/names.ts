/** Names and values the way Home Assistant shows them, always as plain text. */
import type { EntityState } from "../core/entity-state.ts";
import { domainOf, type Problem } from "../core/device-state.ts";
import type { Device } from "../core/types.ts";
import { t } from "../i18n/index.ts";
import type { HomeAssistant } from "./hass.ts";

export function entityName(hass: HomeAssistant, entityId: string): string {
  const state = hass.states[entityId];
  if (state) {
    const name = hass.formatEntityName?.(state) ?? state.attributes["friendly_name"];
    if (typeof name === "string" && name) return name;
  }
  return entityId;
}

export const deviceName = (hass: HomeAssistant, device: Device): string =>
  device.label || entityName(hass, device.entity_id);

/**
 * The name without the name of its room: "Living room ceiling" is "Ceiling" in the list of
 * the living room.
 */
export function nameInRoom(name: string, room: string): string {
  if (!room || !name.toLowerCase().startsWith(`${room.toLowerCase()} `)) return name;
  const rest = name.slice(room.length).trim();
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : name;
}

const problemText: Record<Problem, () => string> = {
  missing: () => t("state.missing"),
  unavailable: () => t("state.unavailable"),
  unknown: () => t("state.unknown"),
};

export const problemName = (problem: Problem): string => problemText[problem]();

/** The state in words: "On", "21.4 °C". */
export function stateText(hass: HomeAssistant, state: EntityState): string {
  if (hass.formatEntityState) return hass.formatEntityState(state);
  const unit = state.attributes["unit_of_measurement"];
  return typeof unit === "string" ? `${state.state} ${unit}` : state.state;
}

/** The value for a small label: the measured temperature of a thermostat, not "heat". */
export function valueText(hass: HomeAssistant, state: EntityState): string {
  if (domainOf(state.entity_id) === "climate") {
    const temperature = state.attributes["current_temperature"];
    if (typeof temperature === "number") {
      return hass.formatEntityAttributeValue?.(state, "current_temperature") ?? `${temperature}°`;
    }
  }
  return stateText(hass, state);
}
