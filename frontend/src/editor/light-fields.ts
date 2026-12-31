/** How bright a lamp is on the plan, and what a tap does: for one thing or for several. */
import { html, nothing, type TemplateResult } from "lit";
import { ACTIONS, LIGHT_RANGE, type ActionType, type DeviceAction } from "../core/types.ts";
import { t } from "../i18n/editor.ts";
import { button, rangeField, selectField, textField } from "./fields.ts";

/** In the middle of the slider is the usual light, on the left nearly none, on the right a lot. */
const [LEAST, MOST] = LIGHT_RANGE;
const toSlider = (light: number): number =>
  light <= 100 ? ((light - LEAST) / (100 - LEAST)) * 50 : 50 + ((light - 100) / (MOST - 100)) * 50;
const fromSlider = (at: number): number => {
  const light =
    at <= 50 ? LEAST + (at / 50) * (100 - LEAST) : 100 + ((at - 50) / 50) * (MOST - 100);
  return Math.round(light / 5) * 5;
};

/** How bright a light is drawn. */
export const lightField = (
  /** Undefined for several lamps that are different. */
  light: number | null | undefined,
  change: (light: number | null) => void,
): TemplateResult => {
  const value = light ?? 100;
  return html`${rangeField({
      label: t("light.brightness"),
      value: toSlider(value),
      min: 0,
      max: 100,
      step: 1,
      shown: light === undefined ? t("rooms.different") : t("light.value", { value }),
      change: (at) => {
        const next = fromSlider(at);
        change(next === 100 ? null : next);
      },
    })}
    <p class="help">${t("light.help")}</p>
    ${
      value === 100 && light !== undefined
        ? nothing
        : html`<div class="buttons">${button(t("light.usual"), () => change(null))}</div>`
    }`;
};

export const actionField = (
  label: string,
  /** Undefined for several things that are different. */
  now: DeviceAction | null | undefined,
  change: (action: DeviceAction | null) => void,
): TemplateResult =>
  html`${selectField<ActionType | "default">({
    label,
    value: now === undefined ? null : (now?.action ?? "default"),
    options: [
      { value: "default", label: t("action.default") },
      ...ACTIONS.map((value) => ({ value, label: t(`action.${value}`) })),
    ],
    change: (action) => change(action === "default" ? null : { action }),
  })}
  ${now ? renderActionDetails(now, change) : nothing}`;

function renderActionDetails(
  now: DeviceAction,
  change: (action: DeviceAction) => void,
): TemplateResult | typeof nothing {
  if (now.action === "navigate") {
    return textField({
      label: t("action.page"),
      value: now.navigation_path ?? "",
      placeholder: "/lovelace/0",
      change: (navigation_path) => change({ ...now, navigation_path }),
    });
  }
  if (now.action === "perform-action") {
    // Only complete names are stored. The server refuses others.
    return textField({
      label: t("action.name"),
      value: now.perform_action ?? "",
      placeholder: "light.turn_on",
      change: (text) => {
        const name = text.trim();
        if (/^[a-z0-9_]+\.[a-z0-9_]+$/.test(name)) change({ ...now, perform_action: name });
      },
    });
  }
  return nothing;
}
