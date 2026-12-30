/** Runs taps on devices. Uses `callService`, so the rights of the user apply. */
import {
  actionTargets,
  defaultTap,
  domainOf,
  isRisky,
  needsConfirmation,
} from "../core/device-state.ts";
import type { Device, DeviceAction } from "../core/types.ts";
import { t } from "../i18n/index.ts";
import { confirm } from "../ui/confirm.ts";
import type { HomeAssistant } from "./hass.ts";
import { deviceName, entityName } from "./names.ts";

export function fireEvent(target: EventTarget, type: string, detail?: unknown): void {
  target.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
}

/** Opens the dialog of Home Assistant for an entity. */
export const showMoreInfo = (target: EventTarget, entityId: string): void =>
  fireEvent(target, "hass-more-info", { entityId });

/** A player has our own window. Everything else has the dialog of Home Assistant. */
export function openEntity(target: EventTarget, entityId: string): void {
  if (domainOf(entityId) === "media_player") fireEvent(target, "media-opened", { entityId });
  else showMoreInfo(target, entityId);
}

function toggle(hass: HomeAssistant, entityId: string): Promise<unknown> {
  const domain = domainOf(entityId);
  const target = { entity_id: entityId };
  const state = hass.states[entityId]?.state;
  switch (domain) {
    case "lock":
      return hass.callService("lock", state === "locked" ? "unlock" : "lock", {}, target);
    case "scene":
    case "script":
      return hass.callService(domain, "turn_on", {}, target);
    case "button":
    case "input_button":
      return hass.callService(domain, "press", {}, target);
    default:
      return hass.callService("homeassistant", "toggle", {}, target);
  }
}

/** Asks before something that can open the home. Returns whether to go on. */
function askFirst(names: string): Promise<boolean> {
  return confirm({
    title: t("confirm.title"),
    text: t("confirm.text", { name: names }),
    confirm: t("confirm.yes"),
    careful: true,
  });
}

/** For the controls of a room. Locks, gates, garage doors and alarms always ask first. */
export async function callEntity(
  hass: HomeAssistant,
  entityId: string,
  service: string,
  data: Record<string, unknown> = {},
): Promise<void> {
  if (isRisky(entityId, hass.states) && !(await askFirst(entityName(hass, entityId)))) return;
  await hass.callService(domainOf(entityId), service, data, { entity_id: entityId });
}

/**
 * Arms or disarms. Whoever types a code has thought about it. Without a code, it asks first.
 * Returns whether something was sent.
 */
export async function callAlarm(
  hass: HomeAssistant,
  entityId: string,
  what: { readonly domain: string; readonly service: string; readonly data: object },
  question: { readonly title: string; readonly text: string; readonly confirm: string } | null,
): Promise<boolean> {
  if (question && !(await confirm({ ...question, careful: true }))) return false;
  await hass.callService(what.domain, what.service, { ...what.data, entity_id: entityId });
  return true;
}

/** Runs the tap or hold action of a device. Risky things ask first, whatever is set. */
export async function runDeviceAction(
  host: HTMLElement,
  hass: HomeAssistant,
  device: Device,
  gesture: "tap" | "hold",
): Promise<void> {
  const chosen = gesture === "tap" ? device.tap_action : device.hold_action;
  const action: DeviceAction = chosen ?? {
    action: gesture === "tap" ? defaultTap(device.entity_id) : "more-info",
  };
  if (action.action === "none") return;
  if (!chosen && gesture === "tap" && domainOf(device.entity_id) === "alarm_control_panel") {
    // Our own window for alarms. It also has the history.
    fireEvent(host, "alarm-opened", { entityId: device.entity_id });
    return;
  }
  if (!chosen && gesture === "tap" && hass.states[device.entity_id]) {
    if (domainOf(device.entity_id) === "media_player") {
      openEntity(host, device.entity_id);
      return;
    }
  }
  // A dialog can explain what is wrong with the entity. A switch can not.
  if (action.action === "more-info" || !hass.states[device.entity_id]) {
    if (hass.states[device.entity_id]) showMoreInfo(host, device.entity_id);
    return;
  }
  if (needsConfirmation(device, action, hass.states)) {
    const risky = actionTargets(device, action).filter((id) => isRisky(id, hass.states));
    const names = risky.length
      ? risky.map((id) => entityName(hass, id)).join(", ")
      : deviceName(hass, device);
    if (!(await askFirst(names))) return;
  }
  switch (action.action) {
    case "toggle":
      await toggle(hass, device.entity_id);
      break;
    case "navigate":
      if (action.navigation_path) {
        history.pushState(null, "", action.navigation_path);
        fireEvent(window, "location-changed", { replace: false });
      }
      break;
    case "perform-action": {
      const [domain, service] = (action.perform_action ?? "").split(".", 2);
      if (domain && service) {
        await hass.callService(domain, service, { ...action.data }, { ...action.target });
      }
      break;
    }
  }
}
