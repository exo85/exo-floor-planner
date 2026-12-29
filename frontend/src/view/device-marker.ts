/** The round button or value of a device on the plan. */
import { html, nothing, type TemplateResult } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { styleMap } from "lit/directives/style-map.js";
import { luminance } from "../core/colors.ts";
import { deviceState, type States } from "../core/device-state.ts";
import { valueColor } from "../core/thresholds.ts";
import type { Device } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { deviceName, problemName, stateText, valueText } from "../data/names.ts";
import { ICONS, entityIconPath, iconPath } from "../ui/icons.ts";

export function renderDeviceMarker(
  hass: HomeAssistant,
  device: Device,
  states: States,
  selected = false,
): TemplateResult {
  const state = states[device.entity_id];
  const view = deviceState(device, states);
  const name = deviceName(hass, device);
  const words = view.problem ? problemName(view.problem) : state ? stateText(hass, state) : "";
  const showValue = view.asLabel && !view.problem && state;
  const level = showValue ? valueColor(device, state) : null;
  const color = view.light ? `rgb(${view.light.color.join(",")})` : null;

  return html`<button
    type="button"
    class=${classMap({
      device: true,
      value: Boolean(showValue),
      on: view.active,
      problem: view.problem !== null,
      missing: view.problem === "missing",
      alert: view.alert,
      selected,
    })}
    data-device=${device.id}
    aria-label=${`${name}, ${words}`}
    title=${`${name}: ${words}`}
    style=${styleMap(
      color
        ? {
            "--on": color,
            "--on-text": luminance(view.light!.color) > 0.55 ? "#1d1d1d" : "#ffffff",
          }
        : { "--on": `var(--state-${view.domain}-active-color, var(--ph-on))` },
    )}
  >
    ${level ? html`<i class="level" style=${styleMap({ background: level })}></i>` : nothing}
    ${showValue ? html`<span>${valueText(hass, state)}</span>` : renderIcon(hass, device, states)}
    ${view.problem ? html`<i class="badge">${iconPath(ICONS.alert)}</i>` : nothing}
  </button>`;
}

function renderIcon(hass: HomeAssistant, device: Device, states: States): TemplateResult {
  const state = states[device.entity_id];
  if (!state) return html`${iconPath(ICONS.missing)}`;
  const picture = state.attributes["entity_picture"];
  if (state.entity_id.startsWith("person.") && typeof picture === "string") {
    // Only from Home Assistant itself. Nothing is loaded from the internet.
    if (/^\/(?!\/)/.test(picture)) {
      return html`<img src=${hass.hassUrl?.(picture) ?? picture} alt="" draggable="false" />`;
    }
  }
  // Home Assistant's own element also knows icons that the user chose.
  return customElements.get("ha-state-icon")
    ? html`<ha-state-icon .hass=${hass} .stateObj=${state}></ha-state-icon>`
    : html`${iconPath(entityIconPath(device.entity_id, state))}`;
}
