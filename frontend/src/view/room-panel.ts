import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { repeat } from "lit/directives/repeat.js";
import { luminance, parseHex } from "../core/colors.ts";
import { deviceState, domainOf, isActive, problemOf } from "../core/device-state.ts";
import type { EntityState } from "../core/entity-state.ts";
import { canDo, mediaNow, mediaVolume } from "../core/media.ts";
import { shownDevices } from "../core/plates.ts";
import { canTurnOff, groupsOf, lampColors, lampWarmth } from "../core/room-groups.ts";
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
import { climateEntities } from "../data/room-climate.ts";
import { roomEntities } from "../data/room-entities.ts";
import { t } from "../i18n/index.ts";
import { ICONS, entityIconPath, icon, iconPath, type IconName } from "../ui/icons.ts";
import { Menus, modernMenus } from "../ui/menus.ts";
import { sliders } from "../ui/sliders.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { countedOf, extraLines } from "./extra-values.ts";
import { modernRoom } from "./room-panel-modern.ts";

/** Bits of `supported_features`, from the entity models of Home Assistant. */
const COVER = { open: 1, close: 2, position: 4, stop: 8 };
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

/** One tap, one colour. */
const COLORS = [
  ["color.amber", [255, 176, 64]],
  ["color.warm_white", [255, 226, 190]],
  ["color.turquoise", [48, 214, 240]],
  ["color.blue", [88, 116, 255]],
  ["color.pink", [255, 86, 200]],
  ["color.green", [110, 255, 140]],
] as const;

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
  private readonly menus = new Menus(this);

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
    if (this.menus.isModern) return this.renderModern(hass, room, name, ids, lights);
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

  /** The same devices in parts, with more to change without another window. */
  private renderModern(
    hass: HomeAssistant,
    room: Place,
    name: string,
    ids: readonly string[],
    lights: readonly EntityState[],
  ): TemplateResult {
    const climate = climateEntities(hass, room, ids).map((id) => valueText(hass, hass.states[id]!));
    const running = ids.map((id) => hass.states[id]).filter(canTurnOff);
    return html`<section aria-label=${name}>
      <header>
        <div>
          <h2>${name}</h2>
          ${climate.length > 0 ? html`<p class="air">${climate.join(" · ")}</p>` : nothing}
        </div>
        <button
          type="button"
          class="icon-button"
          title=${t("room.close")}
          aria-label=${t("room.close")}
          @click=${() => this.dispatchEvent(new CustomEvent("room-closed"))}
        >
          ${icon("close")}
        </button>
        ${
          running.length > 0
            ? html`<div class="head-end">
                <button
                  type="button"
                  class="all-off"
                  title=${t("room.all_off_help")}
                  @click=${() => this.allOff(running)}
                >
                  ${icon("power")}<span>${t("room.all_off", { count: running.length })}</span>
                </button>
              </div>`
            : nothing
        }
      </header>
      ${ids.length === 0 ? html`<p>${t("room.empty")}</p>` : nothing}
      ${groupsOf(ids).map(
        (part) =>
          html`<div class="part" role="group" aria-label=${t(`room.group.${part.group}`)}>
            <div class="part-head">
              <h3>${t(`room.group.${part.group}`)}</h3>
              ${
                part.group === "lights" && lights.length > 0
                  ? html`<button
                      type="button"
                      class="small"
                      aria-label=${t("room.lights_off")}
                      @click=${() => this.lightsOff(lights)}
                    >
                      ${t("room.group.lights_off")}
                    </button>`
                  : nothing
              }
            </div>
            <ul>
              ${repeat(
                part.ids,
                (id) => id,
                (id) => this.renderRow(hass, id),
              )}
            </ul>
          </div>`,
      )}
    </section>`;
  }

  /** Never more than `canTurnOff` allows. */
  private allOff(running: readonly EntityState[]): void {
    this.hass
      ?.callService("homeassistant", "turn_off", {}, { entity_id: running.map((e) => e.entity_id) })
      .catch(() => undefined);
  }

  /** What stands at the end of a row. A switch already says whether something is on. */
  private endOf(entity: EntityState | undefined, words: string): string {
    if (!entity || problemOf(entity)) return words;
    const domain = domainOf(entity.entity_id);
    if (domain === "light" || domain === "fan") {
      const now = this.levelOf(entity);
      return now === null ? "" : `${now} %`;
    }
    if (SWITCHED.has(domain)) return "";
    if (domain === "climate") return valueText(this.hass!, entity);
    if (domain === "cover" || domain === "valve") {
      const position = numberOf(entity, "current_position");
      return position !== null && position > 0 && position < 100 ? `${position} %` : words;
    }
    if (domain === "media_player") return stateText(this.hass!, entity);
    return words;
  }

  /** What only the modern look has below a row. */
  private renderMore(entity: EntityState): TemplateResult | typeof nothing {
    const { entity_id: id, state: now } = entity;
    if (problemOf(entity)) return nothing;
    switch (domainOf(id)) {
      case "light": {
        const warmth = lampWarmth(entity);
        return html`${this.renderSlider(entity)}
        ${
          warmth
            ? this.slide(
                entity,
                "warmth",
                warmth.now ?? warmth.low,
                (color_temp_kelvin) => this.call(entity, "turn_on", { color_temp_kelvin }),
                warmth,
              )
            : nothing
        }
        ${
          lampColors(entity)
            ? html`<div class="colors" role="group" aria-label=${t("control.colors")}>
                ${COLORS.map(
                  ([name, rgb_color]) =>
                    html`<button
                      type="button"
                      title=${t(name)}
                      aria-label=${`${t(name)}: ${entityName(this.hass!, id)}`}
                      style=${`--dot:rgb(${rgb_color.join(",")})`}
                      @click=${() => this.call(entity, "turn_on", { rgb_color: [...rgb_color] })}
                    ></button>`,
                )}
              </div>`
            : nothing
        }`;
      }
      case "cover":
      case "valve": {
        const position = numberOf(entity, "current_position");
        const domain = domainOf(id);
        return html`<div class="buttons">${this.renderCover(entity, this.words)}</div>
          ${
            position !== null && supports(entity, COVER.position)
              ? this.slide(entity, "position", position, (to) =>
                  this.call(entity, `set_${domain}_position`, { position: to }),
                )
              : nothing
          }`;
      }
      case "climate": {
        const modes = entity.attributes["hvac_modes"];
        return html`<div class="buttons target">${this.renderTemperature(entity)}</div>
          ${
            Array.isArray(modes) && modes.length > 1
              ? html`<div class="modes" role="group" aria-label=${t("control.modes")}>
                  ${modes
                    .filter((mode): mode is string => typeof mode === "string")
                    .map(
                      (mode) =>
                        html`<button
                          type="button"
                          aria-pressed=${mode === now}
                          @click=${() => this.call(entity, "set_hvac_mode", { hvac_mode: mode })}
                        >
                          ${stateText(this.hass!, entity, mode)}
                        </button>`,
                    )}
                </div>`
              : nothing
          }`;
      }
      case "media_player": {
        const { title, detail } = mediaNow(entity);
        const off = now === "off" || now === "standby";
        return html`${title ? html`<p class="playing">${[title, detail].filter(Boolean).join(" · ")}</p>` : nothing}
        ${
          off
            ? nothing
            : html`<div class="buttons">
                ${
                  canDo(entity, "previous")
                    ? this.button(entity, "previous", t("control.previous"), () =>
                        this.call(entity, "media_previous_track"),
                      )
                    : nothing
                }
                ${this.renderControl(entity)}
                ${
                  canDo(entity, "next")
                    ? this.button(entity, "next", t("control.next"), () =>
                        this.call(entity, "media_next_track"),
                      )
                    : nothing
                }
              </div>`
        }
        ${this.renderSlider(entity)}`;
      }
      default:
        return this.renderSlider(entity);
    }
  }

  /** What stands beside the name of a device. The bigger controls are below it. */
  private renderBeside(entity: EntityState): TemplateResult | typeof nothing {
    switch (domainOf(entity.entity_id)) {
      case "cover":
      case "valve":
      case "climate":
        return nothing;
      case "media_player":
        return entity.state === "off" || entity.state === "standby"
          ? this.renderControl(entity)
          : nothing;
      default:
        return this.renderControl(entity);
    }
  }

  private renderRow(hass: HomeAssistant, id: string): TemplateResult {
    const { isModern } = this.menus;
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
          ${
            isModern
              ? nothing
              : html`<small
                  >${level ? html`<em style=${`background:${level}`}></em>` : nothing}${words}</small
                >`
          }
          ${more.map((line) => html`<small class="more">${line.words}</small>`)}
        </span>
      </button>
      ${
        isModern
          ? html`<span class="end"
              >${level ? html`<em style=${`background:${level}`}></em>` : nothing}${this.endOf(entity, words)}</span
            >`
          : nothing
      }
      ${
        entity && !problemOf(entity)
          ? isModern
            ? this.renderBeside(entity)
            : this.renderControl(entity)
          : this.renderStart(entity)
      }
      ${entity ? (isModern ? this.renderMore(entity) : this.renderSlider(entity)) : nothing}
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
  private readonly button = (
    entity: EntityState,
    name: IconName,
    label: string,
    click: () => void,
    disabled = false,
  ): TemplateResult =>
    html`<button
      type="button"
      class="icon-button"
      title=${label}
      aria-label=${`${label}: ${entityName(this.hass!, entity.entity_id)}`}
      ?disabled=${disabled}
      @click=${click}
    >
      ${icon(name)}
    </button>`;

  /** The same with its word instead of an icon. */
  private readonly words: ExoRoomPanel["button"] = (entity, _name, label, click, disabled) =>
    html`<button
      type="button"
      class="small"
      aria-label=${`${label}: ${entityName(this.hass!, entity.entity_id)}`}
      ?disabled=${disabled ?? false}
      @click=${click}
    >
      ${label}
    </button>`;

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
      case "valve":
        return this.renderCover(entity, this.button);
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

  private renderCover(entity: EntityState, button: ExoRoomPanel["button"]): TemplateResult {
    const domain = domainOf(entity.entity_id);
    const position = numberOf(entity, "current_position");
    const make = (
      feature: number,
      name: IconName,
      what: "open" | "stop" | "close",
      done: boolean,
    ): TemplateResult | typeof nothing =>
      supports(entity, feature)
        ? button(
            entity,
            name,
            t(`control.${what}`),
            () => this.call(entity, `${what}_${domain}`),
            done,
          )
        : nothing;
    return html`${make(COVER.open, "chevronUp", "open", position === null ? entity.state === "open" : position >= 100)}
    ${make(COVER.stop, "stop", "stop", false)}
    ${make(COVER.close, "chevronDown", "close", entity.state === "closed")}`;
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
      ${this.menus.isModern ? html`<small>${t("control.target")}</small>` : nothing}
      <output>${target}°</output>
      ${this.button(entity, "plus", t("control.warmer"), () => to(target + step), target >= high)}`;
  }

  /** Brightness of a lamp, speed of a fan, volume of a player. Only while it is on. */
  private levelOf(entity: EntityState): number | null {
    const domain = domainOf(entity.entity_id);
    if (domain === "media_player") {
      return mediaNow(entity).title && canDo(entity, "volumeSet") ? mediaVolume(entity) : null;
    }
    if (entity.state !== "on") return null;
    if (domain === "fan") return numberOf(entity, "percentage");
    if (domain !== "light") return null;
    const modes = entity.attributes["supported_color_modes"];
    const dims = Array.isArray(modes) && modes.some((m) => m !== "onoff" && m !== "unknown");
    const brightness = numberOf(entity, "brightness");
    return dims && brightness !== null ? Math.max(1, Math.round(brightness / 2.55)) : null;
  }

  private renderSlider(entity: EntityState): TemplateResult | typeof nothing {
    const now = this.levelOf(entity);
    if (now === null) return nothing;
    switch (domainOf(entity.entity_id)) {
      case "media_player":
        return this.slide(entity, "volume", now, (percent) =>
          this.call(entity, "volume_set", { volume_level: percent / 100 }),
        );
      case "light":
        return this.slide(
          entity,
          "brightness",
          now,
          (brightness_pct) => this.call(entity, "turn_on", { brightness_pct }),
          { low: 1, high: 100 },
        );
      default:
        return this.slide(
          entity,
          "speed",
          now,
          (percentage) => this.call(entity, "set_percentage", { percentage }),
          { low: 1, high: 100 },
        );
    }
  }

  private slide(
    entity: EntityState,
    what: "volume" | "brightness" | "speed" | "warmth" | "position",
    now: number,
    send: (value: number) => void,
    { low, high }: { readonly low: number; readonly high: number } = { low: 0, high: 100 },
  ): TemplateResult {
    const id = `${entity.entity_id} ${what}`;
    const value = this.sliding?.id === id ? this.sliding.value : now;
    const name = t(`control.${what}`);
    const { isModern } = this.menus;
    // Without a name beside it, the filled part is the whole number of percent.
    const part = high === 100 ? value : Math.round(((value - low) / (high - low)) * 100);
    return html`<label class=${`slider ${what}`}>
      ${isModern ? html`<span>${name}</span>` : nothing}
      <input
        type="range"
        min=${low}
        max=${high}
        aria-label=${`${name}: ${entityName(this.hass!, entity.entity_id)}`}
        style=${`--part:${part}%`}
        .value=${live(String(value))}
        @input=${(event: Event) => {
          this.sliding = { id, value: Number((event.target as HTMLInputElement).value) };
        }}
        @change=${(event: Event) => {
          this.sliding = null;
          send(Number((event.target as HTMLInputElement).value));
        }}
      />
      ${isModern ? nothing : html`<span>${value} %</span>`}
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
    modernMenus,
    modernRoom,
  ];
}

/** For entities that are not on the plan. */
const PLAIN_DEVICE = { id: "", x: 0, y: 0, z: 0, ...USUAL_BUTTON } as const;
