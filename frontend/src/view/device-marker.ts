/** The round button or value of a device on the plan. */
import { html, nothing, type TemplateResult } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { styleMap } from "lit/directives/style-map.js";
import { buttonLook } from "../core/button-look.ts";
import { luminance, toHex } from "../core/colors.ts";
import { deviceState, type States } from "../core/device-state.ts";
import { isPlaying, mediaNow } from "../core/media.ts";
import { valueColor } from "../core/thresholds.ts";
import { plannedKind } from "../core/planned.ts";
import type { ShownDevice } from "../core/plates.ts";
import type { HomeAssistant } from "../data/hass.ts";
import type { Counted } from "../data/counted-values.ts";
import { countedText, deviceName, problemName, stateText, valueText } from "../data/names.ts";
import { t } from "../i18n/index.ts";
import { ICONS, entityIconPath, iconPath } from "../ui/icons.ts";
import { logoPath } from "./app-logo.ts";
import { ownPicture } from "./camera-picture.ts";
import {
  renderCaption,
  renderExtras,
  renderRows,
  textRows,
  type ExtraLine,
} from "./extra-values.ts";

export function renderDeviceMarker(
  hass: HomeAssistant,
  device: ShownDevice,
  states: States,
  selected = false,
  counted?: Counted | null,
  extras: readonly ExtraLine[] = [],
): TemplateResult {
  const state = states[device.entity_id];
  const view = deviceState(device, states);
  const name = deviceName(hass, device);
  const count =
    state && !view.problem && view.domain === "sensor" ? countedText(hass, state, counted) : null;
  const now = view.problem
    ? problemName(view.problem)
    : count
      ? [`${count.value} ${count.period ?? ""}`.trim(), count.problem].filter(Boolean).join(", ")
      : state
        ? stateText(hass, state)
        : "";
  const isPlayer = view.domain === "media_player" && !view.problem;
  const media = mediaNow(isPlayer ? state : undefined);
  const look = buttonLook(device, view);
  const words = [
    look.lines.join(" "),
    look.rows
      ?.map((row) => row.text)
      .filter(Boolean)
      .join(" "),
    now,
    view.motion ? t("state.motion") : null,
    media.title,
    media.detail,
  ]
    .concat(extras.map((line) => line.words))
    .filter(Boolean)
    .join(", ");
  const playing = isPlayer && isPlaying(state);
  // Many players do not tell what they play. Then one sees at least that they are on.
  const title = media.title ?? (playing ? now : null);
  // Somebody has decided about every line. A picture still covers all of them.
  const rows =
    look.rows && device.display !== "picture"
      ? textRows(hass, device, look.rows, extras, counted)
      : null;
  const showMedia = !rows && title !== null && /^(auto|label)$/.test(device.display);
  const cover = showMedia ? ownPicture(hass, media.picture) : null;
  // An icon that somebody has chosen stays.
  const logo = showMedia && !cover && !look.icon ? logoPath(media.brand) : null;
  const showPicture =
    device.display === "picture" &&
    !view.problem &&
    ownPicture(hass, state?.attributes["entity_picture"]) !== null;
  const showValue = !rows && view.asLabel && !view.problem && !showMedia && state;
  const onlyExtras = rows ? !look.showIcon : device.plate === "values" && !view.problem;
  const caption = showPicture ? [] : look.lines;
  const isRich = (rows !== null || extras.length > 0 || caption.length > 0) && !showPicture;
  // An own icon also stands in front of a value.
  const mark =
    !rows && look.icon && (showValue || onlyExtras)
      ? html`<i class="mark">${renderIcon(hass, device, states, look.icon)}</i>`
      : nothing;
  const level =
    showValue || (rows && view.asLabel && !view.problem)
      ? valueColor(device, count?.state ?? state)
      : null;
  const color = look.fill ? null : (view.light?.color ?? null);
  const isStyled = look.fill?.startsWith("linear") || look.opacity < 1;

  return html`<button
    type="button"
    class=${classMap({
      device: true,
      value: Boolean(showValue),
      picture: showPicture,
      media: showMedia,
      rich: isRich,
      stacked: look.stacked && isRich,
      sized: look.size !== 1,
      styled: isStyled,
      faint: look.opacity < 1,
      clear: look.opacity < 0.5,
      plate: device.plate !== undefined,
      bare: onlyExtras,
      playing: showMedia && playing,
      motion: view.motion,
      on: view.active,
      tinted: view.tint !== null,
      outlined: view.outline !== null,
      problem: view.problem !== null,
      missing: view.problem === "missing",
      unseen: device.display === "hidden",
      planned: plannedKind(device.entity_id) !== null,
      alert: view.alert,
      selected,
    })}
    data-device=${device.id}
    aria-label=${`${name}, ${words}`}
    title=${`${name}: ${words}`}
    style=${styleMap({
      "--on": view.tint
        ? view.tint
        : color
          ? toHex(color)
          : view.motion
            ? "var(--ph-error)"
            : `var(--state-${view.domain}-active-color, var(--ph-on))`,
      ...(look.ink
        ? { "--on-text": look.ink }
        : color
          ? { "--on-text": luminance(color) > 0.55 ? "#1d1d1d" : "#ffffff" }
          : {}),
      ...(isStyled && look.fill ? { "--fill": look.fill } : {}),
      ...(look.opacity < 1 ? { "--fill-opacity": String(look.opacity) } : {}),
      ...(look.size === 1 ? {} : { "--words": String(look.size) }),
      ...(view.outline ? { "--line": view.outline } : {}),
    })}
  >
    ${mark} ${showValue ? renderCaption(caption) : nothing}
    ${level ? html`<i class="level" style=${styleMap({ background: level })}></i>` : nothing}
    ${
      showPicture
        ? html`<exo-floor-planner-camera
            .hass=${hass}
            .entityId=${device.entity_id}
            .pixels=${320}
          ></exo-floor-planner-camera>`
        : showMedia
          ? html`${renderCover(cover, logo ? iconPath(logo) : renderIcon(hass, device, states, look.icon))}<span
                >${title}</span
              >`
          : showValue
            ? html`<span>${count?.value ?? valueText(hass, state)}</span>${
                  count?.period && device.show_period
                    ? html`<small>${count.period}</small>`
                    : nothing
                }`
            : onlyExtras
              ? nothing
              : isRich
                ? html`<i class="core">${renderIcon(hass, device, states, look.icon)}</i>`
                : renderIcon(hass, device, states, look.icon)
    }
    ${rows ? renderRows(rows) : isRich ? renderExtras(extras, showValue ? [] : caption) : nothing}
    ${view.problem ? html`<i class="badge">${iconPath(ICONS.alert)}</i>` : nothing}
  </button>`;
}

/** The icon is below the cover, for the case that the cover can not be loaded. */
const renderCover = (url: string | null, under: TemplateResult): TemplateResult =>
  html`<i class="cover"
    >${under}${
      url
        ? html`<img
            src=${url}
            alt=""
            draggable="false"
            @load=${(event: Event) => ((event.target as HTMLElement).hidden = false)}
            @error=${(event: Event) => ((event.target as HTMLElement).hidden = true)}
          />`
        : nothing
    }</i
  >`;

function renderIcon(
  hass: HomeAssistant,
  device: ShownDevice,
  states: States,
  own: string | null,
): TemplateResult {
  const state = states[device.entity_id];
  if (plannedKind(device.entity_id)) return iconPath(entityIconPath(device.entity_id));
  if (!state) return html`${iconPath(ICONS.missing)}`;
  if (own && customElements.get("ha-icon")) return html`<ha-icon .icon=${own}></ha-icon>`;
  if (state.entity_id.startsWith("person.")) {
    const picture = ownPicture(hass, state.attributes["entity_picture"]);
    if (picture) return html`<img src=${picture} alt="" draggable="false" />`;
  }
  // Home Assistant's own element also knows icons that the user chose.
  return customElements.get("ha-state-icon")
    ? html`<ha-state-icon .hass=${hass} .stateObj=${state}></ha-state-icon>`
    : html`${iconPath(entityIconPath(device.entity_id, state))}`;
}
