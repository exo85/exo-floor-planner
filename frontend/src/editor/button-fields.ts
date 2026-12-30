/** What a button on the plan looks like: words, icon, size, colours. For devices and for furniture. */
import { css, html, nothing, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import { deviceKind, type DeviceKind } from "../core/device-kinds.ts";
import { domainOf, hasTwoStates } from "../core/device-state.ts";
import {
  BUTTON_COLORS,
  MOST_LINES,
  PLAIN_BUTTON,
  TEXT_RANGE,
  type ButtonColor,
  type ButtonStyle,
  type Device,
  type Plan,
} from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { twoStates } from "../data/names.ts";
import { t } from "../i18n/editor.ts";
import { button, checkField, rangeField, selectField } from "./fields.ts";
import { colorField, SIGNALS, usedColors } from "./finish-fields.ts";
import type { InspectorHost } from "./inspector.ts";
import { section } from "./section.ts";

type Colors = Readonly<Record<ButtonColor, string | null>>;

/** A device, or what a piece of furniture tells about its device. */
export interface StyledButton {
  /** Null for furniture. */
  readonly device: Device | null;
  readonly entity: string;
  readonly style: ButtonStyle | null;
  readonly colors: Colors;
  readonly change: (patch: { colors?: Partial<Colors>; style?: ButtonStyle | null }) => void;
}

const isPlain = (style: ButtonStyle): boolean =>
  (Object.keys(PLAIN_BUTTON) as (keyof ButtonStyle)[]).every(
    (name) => style[name] === PLAIN_BUTTON[name],
  );

const withStyle = (now: ButtonStyle | null, patch: Partial<ButtonStyle>): ButtonStyle | null => {
  const next = { ...(now ?? PLAIN_BUTTON), ...patch };
  return isPlain(next) ? null : next;
};

const ICON_NAME = /^[a-z][a-z0-9-]{0,40}:[a-z0-9_-]{1,80}$/;
const ICON_SELECTOR = { icon: {} };

/** With the search of Home Assistant. Where it is missing, one can write the name. */
function iconField(
  hass: HomeAssistant,
  value: string | null,
  change: (icon: string | null) => void,
): TemplateResult {
  const take = (name: unknown): boolean => {
    const icon = typeof name === "string" ? name.trim() : "";
    if (icon && !ICON_NAME.test(icon)) return false;
    if ((icon || null) !== value) change(icon || null);
    return true;
  };
  if (customElements.get("ha-selector")) {
    return html`<div class="field">
      <ha-selector
        .hass=${hass}
        .selector=${ICON_SELECTOR}
        .label=${t("button.icon")}
        .value=${value ?? ""}
        .required=${false}
        @value-changed=${(event: CustomEvent<{ value?: unknown }>) => {
          event.stopPropagation();
          take(event.detail.value);
        }}
      ></ha-selector>
    </div>`;
  }
  return html`<label class="field">
    <span>${t("button.icon")}</span>
    <input
      type="text"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      placeholder="mdi:water-boiler"
      .value=${live(value ?? "")}
      @change=${(event: Event) => {
        const input = event.target as HTMLInputElement;
        // What is not a name goes back to the old one.
        if (!take(input.value)) input.value = value ?? "";
      }}
    />
  </label>`;
}

const linesField = (value: string, change: (text: string) => void): TemplateResult =>
  html`<label class="field">
    <span>${t("button.text")}</span>
    <textarea
      rows="2"
      maxlength="200"
      placeholder=${t("button.no_text")}
      .value=${live(value)}
      @input=${(event: Event) => {
        const area = event.target as HTMLTextAreaElement;
        const lines = area.value.split("\n");
        if (lines.length > MOST_LINES) area.value = lines.slice(0, MOST_LINES).join("\n");
        change(area.value);
      }}
    ></textarea>
  </label>`;

/** Words, icon and size. */
export function buttonTextSection(host: InspectorHost, b: StyledButton): TemplateResult {
  const style = b.style ?? PLAIN_BUTTON;
  const change = (patch: Partial<ButtonStyle>): void =>
    b.change({ style: withStyle(b.style, patch) });
  const isPicture = b.device?.display === "picture";
  const hint = [style.text?.replace(/\s*\n\s*/g, " "), style.size === 100 ? "" : `${style.size} %`]
    .filter(Boolean)
    .join(", ");
  const content = isPicture
    ? html`<p class="help">${t("button.picture_help")}</p>`
    : html`${linesField(style.text ?? "", (text) => change({ text: text || null }))}
        <p class="help">${t("button.text_help", { count: MOST_LINES })}</p>
        ${iconField(host.hass, style.icon, (icon) => change({ icon }))}
        ${rangeField({
          label: t("button.size"),
          value: style.size,
          min: TEXT_RANGE[0],
          max: TEXT_RANGE[1],
          step: 5,
          shown: `${style.size} %`,
          change: (size) => change({ size }),
        })}
        ${checkField({
          label: t("button.stacked"),
          value: style.stacked,
          change: (stacked) => change({ stacked }),
        })}
        ${sameForAll(host, b, ["size", "stacked"], [])}`;
  return section("button_text", t("button.title"), content, { icon: "text", hint });
}

const TURNS = [180, 90, 135, 45] as const;

/** The background, for each of its two states, and the line around it. */
export function buttonColorSection(host: InspectorHost, b: StyledButton): TemplateResult {
  const { hass, state } = host;
  const { entity, colors } = b;
  const style = b.style ?? PLAIN_BUTTON;
  const used = usedColors(state.plan);
  const isPicture = b.device?.display === "picture";
  const change = (patch: Partial<ButtonStyle>): void =>
    b.change({ style: withStyle(b.style, patch) });
  const fields = (when: "on" | "off", word: string | null): TemplateResult => {
    const [back, line, fill] = [`color_${when}`, `outline_${when}`, `fill_${when}`] as const;
    const label = (name: "background" | "outline" | "gradient"): string =>
      word ? t(`device.${name}_when`, { state: word }) : t(`device.${name}`);
    return html`${
      // A picture covers all of its button.
      isPicture
        ? nothing
        : html`${colorField({
            label: label("background"),
            value: colors[back],
            standard: when === "on" ? "#ffc107" : "#ffffff",
            standardPaint:
              when === "on"
                ? `var(--state-${domainOf(entity)}-active-color, var(--ph-on))`
                : "var(--ph-surface)",
            palette: SIGNALS,
            used,
            change: (color) =>
              b.change({
                colors: { [back]: color },
                // Without the first colour, there is nothing to start from.
                ...(color || !style[fill] ? {} : { style: withStyle(b.style, { [fill]: null }) }),
              }),
          })}
          ${
            colors[back]
              ? colorField({
                  label: label("gradient"),
                  value: style[fill],
                  standard: colors[back],
                  standardLabel: t("device.no_gradient"),
                  palette: SIGNALS,
                  used,
                  change: (color) => change({ [fill]: color }),
                })
              : nothing
          }`
    }
    ${colorField({
      label: label("outline"),
      value: colors[line],
      standard: "#ffffff",
      standardPaint: "var(--ph-surface)",
      palette: SIGNALS,
      used,
      change: (color) => b.change({ colors: { [line]: color } }),
    })}`;
  };
  const [on, off] = twoStates(hass, entity);
  const hasFill = Boolean(style.fill_on || style.fill_off);
  const turns = new Set<number>([...TURNS, style.turn]);
  const content = html`${
    hasTwoStates(entity) ? html`${fields("on", on)} ${fields("off", off)}` : fields("off", null)
  }
  ${
    isPicture
      ? nothing
      : html`${
          hasFill
            ? selectField({
                label: t("button.turn"),
                value: String(style.turn),
                options: [...turns].map((turn) => ({
                  value: String(turn),
                  label: TURNS.some((v) => v === turn)
                    ? t(`button.turn_${turn as (typeof TURNS)[number]}`)
                    : `${turn}°`,
                })),
                change: (turn) => change({ turn: Number(turn) }),
              })
            : colors.color_on || colors.color_off
              ? nothing
              : html`<p class="help">${t("button.gradient_help")}</p>`
        }
        ${rangeField({
          label: t("button.clear"),
          value: 100 - style.opacity,
          min: 0,
          max: 100,
          step: 5,
          shown: `${100 - style.opacity} %`,
          change: (clear) => change({ opacity: 100 - clear }),
        })}`
  }
  ${sameForAll(host, b, ["fill_on", "fill_off", "turn", "opacity"], BUTTON_COLORS)}`;
  return section("button_colors", t("device.button_colors"), content, { icon: "palette" });
}

const devicesOf = (plan: Plan): Device[] => plan.floors.flatMap((f) => f.devices);

/** Gives other devices of the same kind the same look. Their own words and icons stay. */
function sameForAll(
  { hass, state }: InspectorHost,
  { device, style, colors }: StyledButton,
  parts: readonly (keyof ButtonStyle)[],
  names: readonly ButtonColor[],
): TemplateResult | typeof nothing {
  if (!device) return nothing;
  const from = style ?? PLAIN_BUTTON;
  const isChosen =
    names.some((name) => colors[name] !== null) ||
    parts.some((part) => from[part] !== PLAIN_BUTTON[part]);
  if (!isChosen) return nothing;
  const kindOf = (id: string): DeviceKind => deviceKind(id, hass.states[id]);
  const kind = kindOf(device.entity_id);
  const others = new Set(
    devicesOf(state.plan).filter(
      (o) =>
        kindOf(o.entity_id) === kind &&
        hasTwoStates(o.entity_id) === hasTwoStates(device.entity_id) &&
        (names.some((name) => o[name] !== device[name]) ||
          parts.some((part) => (o.style ?? PLAIN_BUTTON)[part] !== from[part])),
    ),
  );
  if (others.size === 0) return nothing;
  const newColors = Object.fromEntries(names.map((name) => [name, colors[name]]));
  const newStyle = Object.fromEntries(parts.map((part) => [part, from[part]]));
  const copy = (): void =>
    state.commit({
      ...state.plan,
      floors: state.plan.floors.map((f) => ({
        ...f,
        devices: f.devices.map((o) =>
          others.has(o) ? { ...o, ...newColors, style: withStyle(o.style, newStyle) } : o,
        ),
      })),
    });
  return html`<div class="buttons">
    ${button(t("device.colors_all", { kind: t(`kind.${kind}`), count: others.size }), copy, {
      icon: "copy",
    })}
  </div>`;
}

export const buttonFieldStyles = css`
  .field textarea {
    box-sizing: border-box;
    width: 100%;
    min-height: 60px;
    padding: 9px 10px;
    border: 1px solid var(--ph-line);
    border-radius: 8px;
    background: var(--ph-surface);
    color: var(--ph-text);
    font: inherit;
    line-height: 1.35;
    resize: vertical;
  }
  :host([modern]) .field textarea {
    border-radius: 12px;
  }
`;
