import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import {
  mdiCardTextOutline,
  mdiDotsHorizontal,
  mdiMusicNote,
  mdiPower,
  mdiRepeat,
  mdiRepeatOff,
  mdiRepeatOnce,
  mdiShuffle,
  mdiShuffleDisabled,
  mdiSkipNext,
  mdiSkipPrevious,
  mdiTelevision,
  mdiVolumeHigh,
  mdiVolumeMinus,
  mdiVolumeOff,
  mdiVolumePlus,
} from "@mdi/js";
import { appName } from "../core/apps.ts";
import { problemOf } from "../core/device-state.ts";
import type { EntityState } from "../core/entity-state.ts";
import {
  canDo,
  mediaDuration,
  mediaNow,
  mediaPosition,
  mediaVolume,
  timeText,
} from "../core/media.ts";
import { callEntity, showMoreInfo } from "../data/actions.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName, problemName, stateText } from "../data/names.ts";
import { t } from "../i18n/media.ts";
import { icon, iconPath } from "../ui/icons.ts";
import { sliders } from "../ui/sliders.ts";
import { Menus, modernMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { logoPath } from "../view/app-logo.ts";
import { ownPicture } from "../view/camera-picture.ts";
import { mainControl } from "./controls.ts";
import { isSmall, setSmall } from "./small.ts";

const REPEAT = ["off", "all", "one"] as const;
type Repeat = (typeof REPEAT)[number];
const REPEAT_ICON: Record<Repeat, string> = {
  off: mdiRepeatOff,
  all: mdiRepeat,
  one: mdiRepeatOnce,
};

const listOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/**
 * What a player plays, and its buttons. Only the ones that this player understands.
 *
 * @fires media-closed
 */
export class ExoMediaPanel extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) entityId = "";
  @property({ type: Boolean, reflect: true }) dark = false;
  /** The plan shows a card for this player, if one wants it. */
  @property({ type: Boolean }) canHaveCard = false;
  /** A slider that is being moved. The player only hears about the end. */
  @state() private sliding: { what: "position" | "volume"; value: number } | null = null;
  /** A cover that could not be loaded. */
  @state() private lost: string | null = null;

  private timer: ReturnType<typeof setInterval> | undefined;

  override connectedCallback(): void {
    super.connectedCallback();
    // Home Assistant does not tell every second how far a song is.
    this.timer = setInterval(() => {
      if (this.entity?.state === "playing" && !document.hidden) this.requestUpdate();
    }, 1000);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.timer);
  }

  /** `hass` is new many times per second, and only one of its states matters here. */
  protected override shouldUpdate(changed: PropertyValues<this>): boolean {
    if (changed.size !== 1 || !changed.has("hass")) return true;
    const before = changed.get("hass");
    return before?.states[this.entityId] !== this.entity;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("entityId")) this.sliding = null;
  }

  private get entity(): EntityState | undefined {
    return this.hass?.states[this.entityId];
  }

  private call(service: string, data?: Record<string, unknown>): void {
    if (!this.hass) return;
    callEntity(this.hass, this.entityId, service, data).catch(() => {
      // Home Assistant already shows a message when an action fails.
    });
  }

  override render(): TemplateResult | typeof nothing {
    const { hass, entity, entityId } = this;
    if (!hass) return nothing;
    const name = entityName(hass, entityId);
    const problem = problemOf(entity);
    return html`<section aria-label=${name}>
      <header>
        <h2>${name}</h2>
        ${
          this.canHaveCard
            ? html`<button
                type="button"
                class="icon-button"
                title=${t("on_plan")}
                aria-label=${t("on_plan")}
                aria-pressed=${!isSmall(entityId)}
                @click=${() => {
                  setSmall(entityId, !isSmall(entityId));
                  this.requestUpdate();
                }}
              >
                ${iconPath(mdiCardTextOutline)}
              </button>`
            : nothing
        }
        <button
          type="button"
          class="icon-button"
          title=${t("close")}
          aria-label=${t("close")}
          @click=${() => this.dispatchEvent(new CustomEvent("media-closed"))}
        >
          ${icon("close")}
        </button>
      </header>
      ${
        problem || !entity
          ? html`<p class="problem" role="status">${problemName(problem ?? "missing")}</p>`
          : this.renderPlayer(hass, entity)
      }
      ${
        entity
          ? html`<button type="button" class="more" @click=${() => showMoreInfo(this, entityId)}>
              ${iconPath(mdiDotsHorizontal)}<span>${t("more")}</span>
            </button>`
          : nothing
      }
    </section>`;
  }

  private renderPlayer(hass: HomeAssistant, entity: EntityState): TemplateResult {
    const now = mediaNow(entity);
    const picture = ownPicture(hass, now.picture);
    const isMusic = entity.attributes["media_content_type"] === "music";
    const hasPicture = picture !== null && picture !== this.lost;
    const brand = hasPicture ? null : now.brand;
    const logo = logoPath(brand);
    const isOff = entity.state === "off" || entity.state === "standby";
    const words = [stateText(hass, entity), now.app].filter(Boolean).join(" · ");
    const others = listOf(entity.attributes["group_members"]).filter((id) => id !== this.entityId);
    return html`${
        now.title
          ? html`<div
              class=${`cover ${isMusic ? "square" : ""} ${brand ? "app" : ""}`}
              style=${brand ? `background:${brand.color}` : nothing}
            >
              ${
                hasPicture
                  ? html`<img src=${picture} alt="" @error=${() => (this.lost = picture)} />`
                  : logo
                    ? iconPath(logo)
                    : brand
                      ? html`<strong>${brand.name}</strong>`
                      : iconPath(isMusic ? mdiMusicNote : mdiTelevision)
              }
            </div>`
          : nothing
      }
      <div class="what" role="status">
        <b>${now.title ?? (isOff ? stateText(hass, entity) : t("nothing"))}</b>
        ${now.detail ? html`<span>${now.detail}</span>` : nothing}
        ${isOff ? nothing : html`<small>${words}</small>`}
      </div>
      ${isOff ? nothing : this.renderPosition(entity)} ${this.renderButtons(entity, isOff)}
      ${isOff ? nothing : this.renderVolume(entity)}
      ${this.renderChoice(entity, "selectSource", "source", "source_list", "select_source")}
      ${
        isOff
          ? nothing
          : this.renderChoice(
              entity,
              "selectSoundMode",
              "sound_mode",
              "sound_mode_list",
              "select_sound_mode",
            )
      }
      ${
        others.length > 0
          ? html`<p>
              ${t("together", { names: others.map((id) => entityName(hass, id)).join(", ") })}
            </p>`
          : nothing
      }`;
  }

  private button(
    path: string,
    label: string,
    click: () => void,
    options: { big?: boolean; pressed?: boolean } = {},
  ): TemplateResult {
    return html`<button
      type="button"
      class=${options.big ? "icon-button big" : "icon-button"}
      title=${label}
      aria-label=${label}
      aria-pressed=${options.pressed ?? nothing}
      @click=${click}
    >
      ${iconPath(path)}
    </button>`;
  }

  private renderButtons(entity: EntityState, isOff: boolean): TemplateResult {
    const { attributes } = entity;
    if (isOff) {
      return html`<div class="buttons">
        ${
          canDo(entity, "turnOn")
            ? this.button(mdiPower, t("turn_on"), () => this.call("turn_on"), { big: true })
            : nothing
        }
      </div>`;
    }
    const control = mainControl(entity);
    const main = control
      ? this.button(control.icon, control.label, () => this.call(control.service), { big: true })
      : nothing;
    const isShuffled = attributes["shuffle"] === true;
    const repeat = REPEAT.find((r) => r === attributes["repeat"]) ?? "off";
    return html`<div class="buttons">
      ${
        canDo(entity, "turnOff")
          ? this.button(mdiPower, t("turn_off"), () => this.call("turn_off"))
          : nothing
      }
      ${
        canDo(entity, "shuffle")
          ? this.button(
              isShuffled ? mdiShuffle : mdiShuffleDisabled,
              t("shuffle"),
              () => this.call("shuffle_set", { shuffle: !isShuffled }),
              { pressed: isShuffled },
            )
          : nothing
      }
      ${
        canDo(entity, "previous")
          ? this.button(mdiSkipPrevious, t("previous"), () => this.call("media_previous_track"))
          : nothing
      }
      ${main}
      ${
        canDo(entity, "next")
          ? this.button(mdiSkipNext, t("next"), () => this.call("media_next_track"))
          : nothing
      }
      ${
        canDo(entity, "repeat")
          ? this.button(REPEAT_ICON[repeat], t(`repeat.${repeat}`), () =>
              this.call("repeat_set", {
                repeat: REPEAT[(REPEAT.indexOf(repeat) + 1) % REPEAT.length],
              }),
            )
          : nothing
      }
    </div>`;
  }

  private slider(
    what: "position" | "volume",
    now: number,
    max: number,
    say: (value: number) => string,
    send: (value: number) => void,
  ): TemplateResult {
    const value = this.sliding?.what === what ? this.sliding.value : now;
    return html`<input
      type="range"
      min="0"
      max=${Math.round(max)}
      aria-label=${t(what)}
      aria-valuetext=${say(value)}
      style=${`--part:${((value / max) * 100).toFixed(1)}%`}
      .value=${live(String(Math.round(value)))}
      @input=${(event: Event) => {
        this.sliding = { what, value: Number((event.target as HTMLInputElement).value) };
      }}
      @change=${(event: Event) => {
        this.sliding = null;
        send(Number((event.target as HTMLInputElement).value));
      }}
    />`;
  }

  private renderPosition(entity: EntityState): TemplateResult | typeof nothing {
    const now = mediaPosition(entity, Date.now());
    const duration = mediaDuration(entity);
    if (now === null || duration === null) return nothing;
    const value = this.sliding?.what === "position" ? this.sliding.value : now;
    return html`<div class="slider position">
      ${
        canDo(entity, "seek")
          ? this.slider("position", now, duration, timeText, (seek_position) =>
              this.call("media_seek", { seek_position }),
            )
          : html`<i class="bar" style=${`--part:${((now / duration) * 100).toFixed(1)}%`}></i>`
      }
      <div class="times"><span>${timeText(value)}</span><span>${timeText(duration)}</span></div>
    </div>`;
  }

  private renderVolume(entity: EntityState): TemplateResult | typeof nothing {
    const isMuted = entity.attributes["is_volume_muted"] === true;
    const level = mediaVolume(entity);
    const canSet = canDo(entity, "volumeSet") && level !== null;
    const canStep = canDo(entity, "volumeStep") || canDo(entity, "volumeSet");
    const mute = canDo(entity, "volumeMute")
      ? this.button(
          isMuted ? mdiVolumeOff : mdiVolumeHigh,
          t(isMuted ? "unmute" : "mute"),
          () => this.call("volume_mute", { is_volume_muted: !isMuted }),
          { pressed: isMuted },
        )
      : nothing;
    if (canSet) {
      const value = this.sliding?.what === "volume" ? this.sliding.value : level;
      return html`<div class="slider volume">
        ${mute === nothing ? html`<i class="sign">${iconPath(mdiVolumeHigh)}</i>` : mute}
        ${this.slider(
          "volume",
          level,
          100,
          (v) => `${v} %`,
          (v) => this.call("volume_set", { volume_level: v / 100 }),
        )}
        <span>${value} %</span>
      </div>`;
    }
    if (!canStep && mute === nothing) return nothing;
    return html`<div class="buttons">
      ${
        canStep
          ? this.button(mdiVolumeMinus, t("quieter"), () => this.call("volume_down"))
          : nothing
      }
      ${mute}
      ${canStep ? this.button(mdiVolumePlus, t("louder"), () => this.call("volume_up")) : nothing}
    </div>`;
  }

  private renderChoice(
    entity: EntityState,
    feature: "selectSource" | "selectSoundMode",
    what: "source" | "sound_mode",
    list: string,
    service: string,
  ): TemplateResult | typeof nothing {
    const options = listOf(entity.attributes[list]);
    if (!canDo(entity, feature) || options.length === 0) return nothing;
    const now = entity.attributes[what];
    const isKnown = typeof now === "string" && options.includes(now);
    return html`<label class="choice">
      <span>${t(what)}</span>
      <select
        @change=${(event: Event) => {
          const { value } = event.target as HTMLSelectElement;
          if (value) this.call(service, { [what]: value });
        }}
      >
        ${isKnown ? nothing : html`<option value="" .selected=${live(true)}>${t("choose")}</option>`}
        ${options.map((o) => html`<option value=${o} .selected=${live(o === now)}>${appName(o)}</option>`)}
      </select>
    </label>`;
  }

  static override styles = [
    planColors,
    iconButtons,
    sliders,
    css`
      :host {
        display: block;
        min-height: 100%;
        color: var(--ph-text);
        background: var(--ph-surface);
        font-size: 14px;
        --on: var(--ph-accent);
      }
      section {
        padding: 0 16px 16px;
      }
      header {
        position: sticky;
        top: 0;
        z-index: 1;
        display: flex;
        align-items: center;
        min-height: 52px;
        margin-inline-end: -12px;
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
        margin: 12px 0 0;
        color: var(--ph-text-2);
      }
      .problem {
        margin: 0;
        color: var(--ph-error);
      }
      .cover {
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        max-width: 266px;
        margin: 0 auto;
        aspect-ratio: 16 / 9;
        border-radius: 12px;
        background: var(--ph-line);
        color: var(--ph-text-2);
      }
      .cover.square {
        width: 150px;
        aspect-ratio: 1;
      }
      .cover.app {
        color: #fff;
      }
      .cover strong {
        padding: 0 8px;
        font-size: 26px;
        text-align: center;
      }
      .cover img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .cover svg {
        width: 56px;
        height: 56px;
        fill: currentColor;
      }
      .what {
        margin: 12px 0 4px;
        text-align: center;
        overflow-wrap: anywhere;
      }
      .what > * {
        display: block;
      }
      .what b {
        font-size: 17px;
        font-weight: 600;
      }
      .what small {
        margin-top: 2px;
        font-size: 12px;
        color: var(--ph-text-2);
      }
      .slider {
        margin: 0;
        padding: 0;
      }
      .position {
        flex-direction: column;
        align-items: stretch;
        gap: 0;
      }
      .position input {
        flex: none;
      }
      .times {
        display: flex;
        justify-content: space-between;
        font-variant-numeric: tabular-nums;
      }
      .slider .times span {
        width: auto;
      }
      .bar {
        height: 4px;
        margin: 10px 0 8px;
        border-radius: 2px;
        background: linear-gradient(to right, var(--on) var(--part), var(--ph-line) var(--part));
      }
      .volume {
        gap: 4px;
      }
      .sign {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 44px;
        color: var(--ph-text-2);
      }
      .sign svg {
        width: 22px;
        height: 22px;
        fill: currentColor;
      }
      .buttons {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 2px;
        margin: 4px 0;
      }
      .icon-button[aria-pressed="true"] {
        color: var(--ph-accent);
      }
      .icon-button.big,
      .icon-button.big:hover:not([disabled]) {
        width: 56px;
        height: 56px;
        margin: 0 6px;
        background: var(--ph-accent);
        color: var(--ph-own-on-accent, var(--text-primary-color, #fff));
      }
      .big svg {
        width: 30px;
        height: 30px;
      }
      .choice {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-top: 8px;
      }
      .choice span {
        flex: none;
        width: 64px;
        color: var(--ph-text-2);
      }
      select {
        flex: 1;
        min-width: 0;
        height: 44px;
        padding: 0 10px;
        border: 1px solid var(--ph-line);
        border-radius: 12px;
        background: var(--ph-surface);
        color: var(--ph-text);
        font: inherit;
      }
      select:focus-visible,
      .more:focus-visible {
        outline: 2px solid var(--ph-accent);
      }
      .more {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 44px;
        margin: 12px 0 0 -8px;
        padding: 0 12px 0 8px;
        border: none;
        border-radius: 22px;
        background: none;
        color: var(--ph-accent);
        font: inherit;
        font-weight: 500;
        cursor: pointer;
      }
      .more svg {
        width: 22px;
        height: 22px;
        fill: currentColor;
      }
    `,
    modernMenus,
  ];
}
