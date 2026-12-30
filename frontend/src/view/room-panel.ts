import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { repeat } from "lit/directives/repeat.js";
import { luminance, parseHex } from "../core/colors.ts";
import { deviceState, domainOf, isActive, problemOf } from "../core/device-state.ts";
import type { EntityState } from "../core/entity-state.ts";
import { canDo, mediaNow, mediaVolume } from "../core/media.ts";
import { shownDevices } from "../core/plates.ts";
import { valueColor } from "../core/thresholds.ts";
import { findPlace } from "../core/floor-geometry.ts";
import { USUAL_BUTTON, type Floor, type Place } from "../core/types.ts";
import { callEntity, openEntity, showMoreInfo } from "../data/actions.ts";
import { CountedValues } from "../data/counted-values.ts";
import type { HomeAssistant } from "../data/hass.ts";
import {
  countedText,
  entityName,
  nameInRoom,
  problemName,
  stateText,
  valueText,
} from "../data/names.ts";
import { roomEntities } from "../data/room-entities.ts";
import { t } from "../i18n/index.ts";
import { ICONS, entityIconPath, icon, iconPath, type IconName } from "../ui/icons.ts";
import { sliders } from "../ui/sliders.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { countedOf, extraLines } from "./extra-values.ts";

/** Bits of `supported_features`, from the entity models of Home Assistant. */
const COVER = { open: 1, close: 2, stop: 8 };
const VACUUM = { returnHome: 16, start: 8192 };

const supports = (entity: EntityState, bit: number): boolean =>
  (Number(entity.attributes["supported_features"] ?? 0) & bit) !== 0;

/** Other devices can have a source or a title as well. */
const playerOf = (entity: EntityState): EntityState | undefined =>
  domainOf(entity.entity_id) === "media_player" ? entity : undefined;

const numberOf = (entity: EntityState, name: string): number | null => {
  const value = entity.attributes[name];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

/** Domains with a switch: they are simply on or off. */
const SWITCHED = new Set(["light", "switch", "fan", "input_boolean", "humidifier"]);
/** Domains that are started, and then do something once. */
const STARTED: Readonly<Record<string, string>> = {
  scene: "turn_on",
  script: "turn_on",
  button: "press",
  input_button: "press",
};

/**
 * The devices of a room, with small controls. Everything else is one tap away in the dialog
 * of Home Assistant.
 *
 * @fires room-closed
 */
export class ExoRoomPanel extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) floor?: Floor;
  @property({ attribute: false }) roomId: string | null = null;
  @property({ type: Boolean, reflect: true }) dark = false;
  /** A slider that is being moved. Home Assistant only hears about the end. */
  @state() private sliding: { id: string; value: number } | null = null;

  private readonly counted = new CountedValues(this);

  private get room(): Place | null {
    return this.floor ? (findPlace(this.floor, this.roomId) ?? null) : null;
  }

  private call(entity: EntityState, service: string, data?: Record<string, unknown>): void {
    if (!this.hass) return;
    callEntity(this.hass, entity.entity_id, service, data).catch(() => {
      // Home Assistant already shows a message when an action fails.
    });
  }

  private lightsOff(lights: readonly EntityState[]): void {
    this.hass
      ?.callService("light", "turn_off", {}, { entity_id: lights.map((l) => l.entity_id) })
      .catch(() => undefined);
  }

  override render(): TemplateResult | typeof nothing {
    const { hass, floor, room } = this;
    if (!hass || !floor || !room) return nothing;
    const ids = roomEntities(hass, floor, room);
    this.counted.follow(
      hass,
      shownDevices(floor)
        .filter((d) => ids.includes(d.entity_id))
        .flatMap(countedOf),
    );
    const lights = ids.flatMap((id) => {
      const entity = hass.states[id];
      return entity && domainOf(id) === "light" && isActive(entity) ? [entity] : [];
    });
    const name = room.name || t("room.no_name");
    return html`<section aria-label=${name}>
      <header>
        <h2>${name}</h2>
        <button
          type="button"
          class="icon-button"
          title=${t("room.close")}
          aria-label=${t("room.close")}
          @click=${() => this.dispatchEvent(new CustomEvent("room-closed"))}
        >
          ${icon("close")}
        </button>
      </header>
      ${
        ids.some((id) => domainOf(id) === "light")
          ? html`<button
              type="button"
              class="off"
              ?disabled=${lights.length === 0}
              @click=${() => this.lightsOff(lights)}
            >
              ${icon("lightsOff")}<span>${t("room.lights_off")}</span>
            </button>`
          : nothing
      }
      ${
        ids.length === 0
          ? html`<p>${t("room.empty")}</p>`
          : html`<ul>
              ${repeat(
                ids,
                (id) => id,
                (id) => this.renderRow(hass, id),
              )}
            </ul>`
      }
    </section>`;
  }

  private renderRow(hass: HomeAssistant, id: string): TemplateResult {
    const entity = hass.states[id];
    const device = this.floor!.devices.find((d) => d.entity_id === id);
    const placed = device ?? { ...PLAIN_DEVICE, entity_id: id };
    const look = deviceState(placed, hass.states);
    const name = device?.label || nameInRoom(entityName(hass, id), this.room?.name ?? "");
    const count =
      entity && domainOf(id) === "sensor" && !look.problem
        ? countedText(hass, entity, this.counted.of(placed, hass))
        : null;
    const words = look.problem
      ? problemName(look.problem)
      : count
        ? `${count.value} ${count.period ?? ""}`.trim()
        : // The state of a scene is the time when it was used, which helps nobody.
          entity && !(domainOf(id) in STARTED)
          ? domainOf(id) === "climate"
            ? `${stateText(hass, entity)}, ${valueText(hass, entity)}`
            : [stateText(hass, entity), mediaNow(playerOf(entity)).title].filter(Boolean).join(": ")
          : "";
    // Also what the furniture tells about it.
    const values = shownDevices(this.floor!).find((d) => d.entity_id === id && d.values.length > 0);
    const more = values ? extraLines(hass, values, (value) => this.counted.of(value, hass)) : [];
    const level = entity ? valueColor(placed, count?.state ?? entity) : null;
    const tint = look.tint ?? look.outline;
    const color =
      tint ??
      (look.light
        ? `rgb(${look.light.color.join(",")})`
        : `var(--state-${look.domain}-active-color, var(--ph-on))`);
    const text = tint && luminance(parseHex(tint)) < 0.45 ? ";--on-text:#ffffff" : "";
    const classes = [
      "row",
      look.active ? "on" : "",
      tint ? "tinted" : "",
      look.problem || look.alert ? "problem" : "",
    ];
    return html`<li class=${classes.join(" ")} data-entity=${id} style=${`--on:${color}${text}`}>
      <button type="button" class="name" ?disabled=${!entity} @click=${() => openEntity(this, id)}>
        <i>${iconPath(entity ? entityIconPath(id, entity) : ICONS.missing)}</i>
        <span>
          <b>${name}</b>
          <small>${level ? html`<em style=${`background:${level}`}></em>` : nothing}${words}</small>
          ${more.map((line) => html`<small class="more">${line.words}</small>`)}
        </span>
      </button>
      ${entity && !problemOf(entity) ? this.renderControl(entity) : this.renderStart(entity)}
      ${entity ? this.renderSlider(entity) : nothing}
      ${
        entity && domainOf(id) === "camera" && !look.problem
          ? html`<button
              type="button"
              class="picture"
              aria-label=${t("camera.open", { name: entityName(hass, id) })}
              @click=${() => showMoreInfo(this, id)}
            >
              <exo-floor-planner-camera .hass=${hass} .entityId=${id}></exo-floor-planner-camera>
            </button>`
          : nothing
      }
    </li>`;
  }

  /** Screen readers hear the device as well, because every blind has a "Close". */
  private button(
    entity: EntityState,
    name: IconName,
    label: string,
    click: () => void,
    disabled = false,
  ): TemplateResult {
    return html`<button
      type="button"
      class="icon-button"
      title=${label}
      aria-label=${`${label}: ${entityName(this.hass!, entity.entity_id)}`}
      ?disabled=${disabled}
      @click=${click}
    >
      ${icon(name)}
    </button>`;
  }

  /** Scenes and scripts are "unknown" until somebody uses them the first time. */
  private renderStart(entity: EntityState | undefined): TemplateResult | typeof nothing {
    const service = entity && STARTED[domainOf(entity.entity_id)];
    return service && entity.state !== "unavailable"
      ? this.button(entity, "play", t("control.start"), () => this.call(entity, service))
      : nothing;
  }

  private renderControl(entity: EntityState): TemplateResult | typeof nothing {
    const { state: now } = entity;
    const domain = domainOf(entity.entity_id);
    if (SWITCHED.has(domain)) return this.renderSwitch(entity, now === "on");
    if (domain in STARTED) return this.renderStart(entity);
    switch (domain) {
      case "cover":
      case "valve": {
        const position = numberOf(entity, "current_position");
        return html`${
          supports(entity, COVER.open)
            ? this.button(
                entity,
                "chevronUp",
                t("control.open"),
                () => this.call(entity, `open_${domain}`),
                position === null ? now === "open" : position >= 100,
              )
            : nothing
        }
        ${
          supports(entity, COVER.stop)
            ? this.button(entity, "stop", t("control.stop"), () =>
                this.call(entity, `stop_${domain}`),
              )
            : nothing
        }
        ${
          supports(entity, COVER.close)
            ? this.button(
                entity,
                "chevronDown",
                t("control.close"),
                () => this.call(entity, `close_${domain}`),
                now === "closed",
              )
            : nothing
        }`;
      }
      case "lock": {
        const locked = now === "locked";
        return html`<button
          type="button"
          class="text"
          @click=${() => this.call(entity, locked ? "unlock" : "lock")}
        >
          ${t(locked ? "control.unlock" : "control.lock")}
        </button>`;
      }
      case "climate":
        return this.renderTemperature(entity);
      case "media_player": {
        if (now === "off" || now === "standby") {
          return canDo(entity, "turnOn") ? this.renderSwitch(entity, false) : nothing;
        }
        const plays = now === "playing";
        if (canDo(entity, plays ? "pause" : "play")) {
          return this.button(
            entity,
            plays ? "pause" : "play",
            t(plays ? "control.pause" : "control.play"),
            () => this.call(entity, "media_play_pause"),
          );
        }
        return canDo(entity, "turnOff") ? this.renderSwitch(entity, true) : nothing;
      }
      case "vacuum": {
        const works = now === "cleaning" || now === "returning";
        if (works) {
          return supports(entity, VACUUM.returnHome)
            ? this.button(entity, "home", t("control.go_home"), () =>
                this.call(entity, "return_to_base"),
              )
            : nothing;
        }
        return supports(entity, VACUUM.start)
          ? this.button(entity, "play", t("control.start"), () => this.call(entity, "start"))
          : nothing;
      }
      case "lawn_mower":
        return now === "mowing"
          ? this.button(entity, "home", t("control.go_home"), () => this.call(entity, "dock"))
          : this.button(entity, "play", t("control.start"), () =>
              this.call(entity, "start_mowing"),
            );
      default:
        return nothing;
    }
  }

  private renderSwitch(entity: EntityState, on: boolean): TemplateResult {
    return html`<button
      type="button"
      role="switch"
      class="switch"
      aria-checked=${on}
      aria-label=${entityName(this.hass!, entity.entity_id)}
      @click=${() => this.call(entity, on ? "turn_off" : "turn_on")}
    ></button>`;
  }

  private renderTemperature(entity: EntityState): TemplateResult | typeof nothing {
    const target = numberOf(entity, "temperature");
    // With a lower and an upper limit, the dialog of Home Assistant is better.
    if (target === null || entity.state === "off") return nothing;
    const step = numberOf(entity, "target_temp_step") ?? 0.5;
    const low = numberOf(entity, "min_temp") ?? -Infinity;
    const high = numberOf(entity, "max_temp") ?? Infinity;
    const to = (temperature: number): void =>
      this.call(entity, "set_temperature", {
        temperature: Math.min(high, Math.max(low, Math.round(temperature * 10) / 10)),
      });
    return html`${this.button(entity, "minus", t("control.colder"), () => to(target - step), target <= low)}
      <output>${target}°</output>
      ${this.button(entity, "plus", t("control.warmer"), () => to(target + step), target >= high)}`;
  }

  /** Brightness of a lamp, speed of a fan, volume of a player. Only while it is on. */
  private renderSlider(entity: EntityState): TemplateResult | typeof nothing {
    const { entity_id: id } = entity;
    const domain = domainOf(id);
    const isPlayer = domain === "media_player";
    if (isPlayer ? !mediaNow(entity).title : entity.state !== "on") return nothing;
    let now: number | null = isPlayer && canDo(entity, "volumeSet") ? mediaVolume(entity) : null;
    if (domain === "light") {
      const modes = entity.attributes["supported_color_modes"];
      const dims = Array.isArray(modes) && modes.some((m) => m !== "onoff" && m !== "unknown");
      const brightness = numberOf(entity, "brightness");
      now = dims && brightness !== null ? Math.max(1, Math.round(brightness / 2.55)) : null;
    } else if (domain === "fan") now = numberOf(entity, "percentage");
    if (now === null) return nothing;
    const value = this.sliding?.id === id ? this.sliding.value : now;
    const what = isPlayer ? "volume" : domain === "light" ? "brightness" : "speed";
    const label = `${t(`control.${what}`)}: ${entityName(this.hass!, id)}`;
    return html`<label class="slider">
      <input
        type="range"
        min=${isPlayer ? 0 : 1}
        max="100"
        aria-label=${label}
        style=${`--part:${value}%`}
        .value=${live(String(value))}
        @input=${(event: Event) => {
          this.sliding = { id, value: Number((event.target as HTMLInputElement).value) };
        }}
        @change=${(event: Event) => {
          const percent = Number((event.target as HTMLInputElement).value);
          this.sliding = null;
          if (isPlayer) this.call(entity, "volume_set", { volume_level: percent / 100 });
          else if (domain === "light") this.call(entity, "turn_on", { brightness_pct: percent });
          else this.call(entity, "set_percentage", { percentage: percent });
        }}
      />
      <span>${value} %</span>
    </label>`;
  }

  static override styles = [
    planColors,
    iconButtons,
    sliders,
    css`
      :host {
        display: block;
        color: var(--ph-text);
        background: var(--ph-surface);
        font-size: 14px;
      }
      header {
        position: sticky;
        top: 0;
        z-index: 1;
        display: flex;
        align-items: center;
        gap: 4px;
        min-height: 52px;
        padding: 0 4px 0 16px;
        background: var(--ph-surface);
      }
      h2 {
        flex: 1;
        min-width: 0;
        margin: 0;
        overflow: hidden;
        font-size: 18px;
        font-weight: 500;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      p {
        margin: 0;
        padding: 0 16px 16px;
        color: var(--ph-text-2);
      }
      ul {
        margin: 0;
        padding: 0 8px 8px 16px;
        list-style: none;
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        min-height: 52px;
      }
      .name {
        display: flex;
        flex: 1 1 130px;
        align-items: center;
        gap: 12px;
        min-width: 0;
        min-height: 48px;
        padding: 0;
        border: none;
        background: none;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .name[disabled] {
        cursor: default;
      }
      .name i {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: var(--ph-line);
        color: var(--ph-text-2);
      }
      .on .name i,
      .tinted .name i {
        background: var(--on);
        color: var(--on-text, #1d1d1d);
      }
      .problem .name i {
        box-shadow: 0 0 0 1.5px var(--ph-error);
        color: var(--ph-error);
      }
      .name svg {
        width: 20px;
        height: 20px;
        fill: currentColor;
      }
      .name span {
        min-width: 0;
      }
      .name b,
      .name small {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .name b {
        font-weight: 500;
      }
      .name small {
        font-size: 12px;
        color: var(--ph-text-2);
      }
      .problem .name small {
        color: var(--ph-error);
      }
      .name em {
        display: inline-block;
        width: 8px;
        height: 8px;
        margin-inline-end: 5px;
        border-radius: 50%;
      }
      output {
        min-width: 40px;
        font-weight: 500;
        text-align: center;
      }
      .picture {
        flex: 1 0 100%;
        margin: 0 8px 12px 0;
        padding: 0;
        overflow: hidden;
        border: none;
        border-radius: 12px;
        background: none;
        cursor: pointer;
      }
      .picture:focus-visible {
        outline: 3px solid var(--ph-accent);
        outline-offset: 2px;
      }
      .picture exo-floor-planner-camera {
        aspect-ratio: 16 / 9;
      }
      .off,
      .text {
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: 6px;
        min-height: 44px;
        padding: 0 12px;
        border: none;
        border-radius: 22px;
        background: none;
        color: var(--ph-accent);
        font: inherit;
        font-weight: 500;
        cursor: pointer;
      }
      .off {
        margin: -4px 0 4px 8px;
      }
      .off[disabled] {
        color: var(--ph-text-2);
        cursor: default;
      }
      .off svg {
        width: 18px;
        height: 18px;
        fill: currentColor;
      }
      @media (hover: hover) {
        .off:hover:not([disabled]),
        .text:hover {
          background: var(--ph-line);
        }
      }
      /* Large enough for a finger, although it looks small. */
      .switch {
        position: relative;
        flex: none;
        width: 56px;
        height: 44px;
        padding: 0;
        border: none;
        background: none;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .switch::before {
        content: "";
        position: absolute;
        inset: 10px 6px;
        border-radius: 12px;
        background: var(--ph-text-2);
        opacity: 0.35;
        transition: background 0.15s;
      }
      .switch::after {
        content: "";
        position: absolute;
        top: 13px;
        left: 9px;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #fff;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
        transition: transform 0.15s;
      }
      .switch[aria-checked="true"]::before {
        background: var(--ph-accent);
        opacity: 1;
      }
      .switch[aria-checked="true"]::after {
        transform: translateX(20px);
      }
      @media (prefers-reduced-motion: reduce) {
        .switch::before,
        .switch::after {
          transition: none;
        }
      }
    `,
  ];
}

/** For entities that are not on the plan. */
const PLAIN_DEVICE = { id: "", x: 0, y: 0, z: 0, ...USUAL_BUTTON } as const;
