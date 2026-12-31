import { LitElement, css, html, nothing, svg, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { repeat } from "lit/directives/repeat.js";
import {
  mdiMusicNote,
  mdiSkipNext,
  mdiSkipPrevious,
  mdiTelevision,
  mdiVolumeMinus,
  mdiWindowMinimize,
  mdiVolumePlus,
} from "@mdi/js";
import type { EntityState } from "../core/entity-state.ts";
import type { Box } from "../core/labels.ts";
import { canDo, isPlaying, mediaNow, mediaVolume } from "../core/media.ts";
import { cardCount, isPhone, placeCard, wantsCard } from "../core/player-cards.ts";
import type { Device, Point } from "../core/types.ts";
import type { Size } from "../core/view.ts";
import { callEntity, openEntity } from "../data/actions.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { deviceName, stateText } from "../data/names.ts";
import { t } from "../i18n/media.ts";
import { iconPath } from "../ui/icons.ts";
import { sliders } from "../ui/sliders.ts";
import { logoPath } from "../view/app-logo.ts";
import { ownPicture } from "../view/camera-picture.ts";
import type { PlayerCards } from "../view/plan-view.ts";
import { mainControl } from "./controls.ts";
import { isSmall, setSmall } from "./small.ts";

const FIRST_SIZE = { w: 252, h: 138 };

/**
 * Small cards on the plan: what a player plays, with its most important buttons, and a line to
 * where it is. It lies on top of the plan and not in it, so its buttons do not move the plan.
 *
 * @fires media-opened
 */
export class ExoPlayerCards extends LitElement implements PlayerCards {
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ type: Boolean, reflect: true }) dark = false;
  /** The view puts in what the buttons above the plan cover. */
  covered: () => readonly Box[] = () => [];
  /** The view puts in what it does when other players have a card. */
  onLayout: () => void = () => {};

  /** Only the cover, the title and one button. */
  @property({ type: Boolean, reflect: true }) compact = false;

  @state() private players: readonly Device[] = [];
  /** A volume that is being moved. The player only hears about the end. */
  @state() private sliding: { id: string; value: number } | null = null;
  /** Covers that could not be loaded. */
  @state() private lost: ReadonlySet<string> = new Set();

  private at = new Map<string, Point>();
  private size: Size = { width: 0, height: 0 };
  private devices: readonly Box[] = [];
  private buttons: readonly Box[] | null = null;
  private readonly sizes = new Map<string, { w: number; h: number }>();
  private readonly places = new Map<string, number>();
  boxes: readonly Box[] = [];

  /** `hass` is new many times per second, and only a few of its states matter here. */
  protected override shouldUpdate(changed: PropertyValues<this>): boolean {
    if (changed.size !== 1 || !changed.has("hass")) return true;
    const before = changed.get("hass");
    return this.players.some(({ entity_id: id }) => before?.states[id] !== this.hass?.states[id]);
  }

  choose(
    all: readonly { readonly device: Device; readonly at: Point | null }[],
    size: Size,
  ): ReadonlySet<string> {
    if (size.width !== this.size.width || size.height !== this.size.height) this.buttons = null;
    this.size = size;
    this.compact = isPhone(size);
    const now = Date.now();
    const found = all
      .flatMap(({ device, at }) =>
        at &&
        at[0] >= 0 &&
        at[1] >= 0 &&
        at[0] <= size.width &&
        at[1] <= size.height &&
        wantsCard(this.hass?.states[device.entity_id], device.display, now) &&
        !isSmall(device.entity_id)
          ? [{ device, at }]
          : [],
      )
      .slice(0, cardCount(size));
    this.at = new Map(found.map(({ device, at }) => [device.id, at]));
    const players = found.map((f) => f.device);
    if (players.length !== this.players.length || players.some((d, i) => d !== this.players[i])) {
      this.players = players;
    }
    return new Set(this.at.keys());
  }

  place(devices: readonly Box[]): void {
    this.devices = devices;
    if (this.players.length > 0) this.buttons ??= this.covered();
    // A tap on the button of a player opens its window, so no card may cover one.
    const own = [...this.at.values()].map(([x, y]) => ({ x: x - 16, y: y - 16, w: 32, h: 32 }));
    const taken = [...(this.buttons ?? []), ...own];
    const boxes: Box[] = [];
    for (const { id } of this.players) {
      const at = this.at.get(id);
      const card = this.renderRoot.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`);
      if (!at) continue;
      const size = this.sizes.get(id) ?? FIRST_SIZE;
      const found = placeCard(at, size, devices, taken, this.size, this.places.get(id) ?? null);
      this.places.set(id, found.place);
      const { box } = found;
      taken.push(box);
      boxes.push(box);
      if (!card) continue;
      card.style.transform = `translate(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px)`;
      const line = this.renderRoot.querySelector(`[data-line="${CSS.escape(id)}"]`);
      const end = [
        Math.min(box.x + box.w, Math.max(box.x, at[0])),
        Math.min(box.y + box.h, Math.max(box.y, at[1])),
      ];
      line?.setAttribute("d", `M${at[0]} ${at[1]}L${end[0]} ${end[1]}`);
    }
    this.boxes = boxes;
  }

  protected override updated(): void {
    this.sizes.clear();
    for (const card of this.renderRoot.querySelectorAll<HTMLElement>("[data-card]")) {
      const { offsetWidth: w, offsetHeight: h } = card;
      if (w > 0) this.sizes.set(card.dataset["card"]!, { w, h });
    }
    // The other buttons can have moved as well.
    this.buttons = null;
    this.place(this.devices);
  }

  private call(entityId: string, service: string, data?: Record<string, unknown>): void {
    if (!this.hass) return;
    callEntity(this.hass, entityId, service, data).catch(() => {
      // Home Assistant already shows a message when an action fails.
    });
  }

  override render(): TemplateResult | typeof nothing {
    const { hass, players } = this;
    if (!hass || players.length === 0) return nothing;
    return html`<svg class="lines" aria-hidden="true">
        ${repeat(
          players,
          (d) => d.id,
          (d) => svg`<path data-line=${d.id}></path>`,
        )}
      </svg>
      ${repeat(
        players,
        (d) => d.id,
        (d) => {
          const entity = hass.states[d.entity_id];
          return entity ? this.renderCard(hass, d, entity) : nothing;
        },
      )}`;
  }

  private renderCard(hass: HomeAssistant, device: Device, entity: EntityState): TemplateResult {
    const id = device.entity_id;
    const now = mediaNow(entity);
    const picture = ownPicture(hass, now.picture);
    const name = deviceName(hass, device);
    const status = stateText(hass, entity);
    const isMusic = entity.attributes["media_content_type"] === "music";
    const sign = iconPath(isMusic ? mdiMusicNote : mdiTelevision);
    const hasPicture = picture !== null && !this.lost.has(picture);
    const brand = hasPicture ? null : now.brand;
    const logo = logoPath(brand);
    return html`<section data-card=${device.id} aria-label=${name}>
      <header>
        <i>${sign}</i><span class="name" title=${name}>${name}</span>
        <span class=${isPlaying(entity) ? "status on" : "status"}>${status}</span>
        <button
          type="button"
          class="small"
          title=${t("small")}
          aria-label=${t("small")}
          @click=${() => {
            setSmall(id, true);
            this.onLayout();
          }}
        >
          ${iconPath(mdiWindowMinimize)}
        </button>
      </header>
      <button type="button" class="what" title=${t("open")} @click=${() => openEntity(this, id)}>
        <span
          class=${brand ? "cover app" : "cover"}
          style=${brand ? `background:${brand.color}` : nothing}
          >${
            hasPicture
              ? html`<img
                  src=${picture}
                  alt=""
                  @error=${() => (this.lost = new Set([...this.lost, picture]))}
                />`
              : logo
                ? iconPath(logo)
                : sign
          }</span
        >
        <span class="words">
          <b>${now.title ?? status}</b>
          ${now.detail || now.app ? html`<small>${now.detail ?? now.app}</small>` : nothing}
        </span>
      </button>
      ${this.renderControls(id, entity)}
    </section>`;
  }

  private button(
    id: string,
    icon: string,
    label: string,
    service: string,
    look = "",
  ): TemplateResult {
    return html`<button
      type="button"
      class=${`control ${look}`}
      title=${label}
      aria-label=${label}
      @click=${() => this.call(id, service)}
    >
      ${iconPath(icon)}
    </button>`;
  }

  private renderControls(id: string, entity: EntityState): TemplateResult | typeof nothing {
    const main = mainControl(entity);
    const level = mediaVolume(entity);
    const parts = [
      canDo(entity, "previous")
        ? this.button(id, mdiSkipPrevious, t("previous"), "media_previous_track")
        : null,
      main ? this.button(id, main.icon, main.label, main.service, "main") : null,
      canDo(entity, "next") ? this.button(id, mdiSkipNext, t("next"), "media_next_track") : null,
      canDo(entity, "volumeSet") && level !== null
        ? this.renderVolume(id, level)
        : canDo(entity, "volumeStep")
          ? html`${this.button(id, mdiVolumeMinus, t("quieter"), "volume_down")}
            ${this.button(id, mdiVolumePlus, t("louder"), "volume_up")}`
          : null,
    ].filter((part) => part !== null);
    return parts.length > 0 ? html`<div class="controls">${parts}</div>` : nothing;
  }

  private renderVolume(id: string, level: number): TemplateResult {
    const value = this.sliding?.id === id ? this.sliding.value : level;
    const valueOf = (event: Event): number => Number((event.target as HTMLInputElement).value);
    return html`<div class="slider">
      <input
        type="range"
        min="0"
        max="100"
        aria-label=${t("volume")}
        aria-valuetext=${`${value} %`}
        style=${`--part:${value}%`}
        .value=${live(String(value))}
        @input=${(event: Event) => (this.sliding = { id, value: valueOf(event) })}
        @change=${(event: Event) => {
          this.sliding = null;
          this.call(id, "volume_set", { volume_level: valueOf(event) / 100 });
        }}
      />
      <span>${value} %</span>
    </div>`;
  }

  static override styles = [
    // Without own colours: it takes the ones of the theme that the view puts around it.
    sliders,
    css`
      :host {
        position: absolute;
        inset: 0;
        overflow: hidden;
        pointer-events: none;
        color: var(--ph-text);
        font-size: 14px;
        --on: var(--ph-accent);
        --plays: #17784a;
      }
      :host([dark]) {
        --plays: #5fe3a1;
      }
      svg {
        width: 100%;
        height: 100%;
        fill: currentColor;
      }
      .lines {
        position: absolute;
        inset: 0;
        fill: none;
        stroke: var(--ph-accent);
        stroke-width: 2;
      }
      section {
        position: absolute;
        top: 0;
        left: 0;
        box-sizing: border-box;
        width: 252px;
        padding: 9px 11px;
        border: 1.5px solid var(--ph-accent);
        border-radius: 16px;
        background: var(--ph-surface);
        box-shadow: 0 4px 18px rgba(0, 0, 0, 0.3);
        pointer-events: auto;
      }
      :host([dark]) section {
        box-shadow:
          0 0 16px -3px var(--ph-accent),
          0 4px 18px rgba(0, 0, 0, 0.5);
      }
      header {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.06em;
        line-height: 16px;
        text-transform: uppercase;
      }
      header i {
        display: flex;
        flex: none;
        width: 14px;
        height: 14px;
        color: var(--ph-accent);
      }
      .name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .status {
        flex: none;
        max-width: 50%;
        overflow: hidden;
        color: var(--ph-text-2);
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .status.on {
        color: var(--plays);
      }
      .status.on::before {
        content: "";
        display: inline-block;
        width: 6px;
        height: 6px;
        margin-inline-end: 5px;
        border-radius: 50%;
        background: currentColor;
        vertical-align: 2px;
      }
      button {
        padding: 0;
        border: none;
        background: none;
        color: inherit;
        font: inherit;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      button:focus-visible,
      input:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: 2px;
      }
      /* Small to look at, but large enough for a finger. */
      .small {
        position: relative;
        display: flex;
        flex: none;
        width: 16px;
        height: 16px;
        margin-inline-start: 3px;
        color: var(--ph-text-2);
      }
      .small::after {
        content: "";
        position: absolute;
        inset: -11px -12px -8px -8px;
      }
      .what {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        margin: 6px 0 0;
        border-radius: 10px;
        text-align: start;
      }
      .cover {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        width: 52px;
        height: 52px;
        border-radius: 10px;
        background: var(--ph-line);
        color: var(--ph-text-2);
      }
      .cover.app {
        color: #fff;
      }
      .cover img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .cover svg {
        width: 26px;
        height: 26px;
      }
      .words {
        flex: 1;
        min-width: 0;
      }
      .words > * {
        display: -webkit-box;
        overflow: hidden;
        overflow-wrap: anywhere;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 1;
      }
      .words b {
        font-size: 15px;
        font-weight: 600;
        line-height: 18px;
        -webkit-line-clamp: 2;
      }
      .words small {
        font-size: 13px;
        line-height: 17px;
        color: var(--ph-text-2);
      }
      .controls {
        display: flex;
        align-items: center;
        gap: 4px;
        margin: 6px 0 0 -4px;
      }
      .control {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: 38px;
        height: 38px;
        border-radius: 50%;
        background: var(--ph-line);
      }
      .control svg {
        width: 22px;
        height: 22px;
      }
      /* On a phone, one still has to see the house. */
      :host([compact]) section {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 226px;
        padding: 6px 8px;
      }
      :host([compact]) header {
        order: 3;
      }
      :host([compact]) header > :not(.small),
      :host([compact]) .control:not(.main),
      :host([compact]) .slider {
        display: none;
      }
      :host([compact]) .small::after {
        inset: -14px -8px -14px -4px;
      }
      :host([compact]) .what {
        flex: 1;
        gap: 8px;
        min-width: 0;
        margin: 0;
      }
      :host([compact]) .cover {
        width: 40px;
        height: 40px;
      }
      :host([compact]) .words b {
        font-size: 14px;
        -webkit-line-clamp: 1;
      }
      :host([compact]) .controls {
        margin: 0;
      }
      @media (hover: hover) {
        .control:hover {
          color: var(--ph-accent);
        }
      }
      .slider {
        flex: 1;
        gap: 4px;
        margin: 0;
        padding: 0;
      }
      .slider input {
        width: 40px;
        height: 40px;
        touch-action: pan-y;
      }
      .slider span {
        width: 38px;
        white-space: nowrap;
      }
    `,
  ];
}
