/** "Where is…?": finds rooms and devices on all floors. Loaded when somebody opens it. */
import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { mdiFloorPlan, mdiMagnify, mdiStar, mdiStarOutline } from "@mdi/js";
import { property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { repeat } from "lit/directives/repeat.js";
import { isActive, lightState, problemOf } from "../core/device-state.ts";
import { findPlace } from "../core/floor-geometry.ts";
import { findInHome, placesIn, type Findable, type PlaceInHome } from "../core/find.ts";
import type { Plan } from "../core/types.ts";
import { callEntity } from "../data/actions.ts";
import { loadFavourites, type Favourites } from "../data/favourites.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName, problemName, stateText } from "../data/names.ts";
import { t } from "../i18n/find.ts";
import { define } from "../ui/define.ts";
import { entityIconPath, icon, iconPath } from "../ui/icons.ts";
import { Menus, modernMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";

/** More than this, nobody reads. */
const MOST = 40;
/** What is simply on or off. Everything else is one tap away, on the plan. */
const SWITCHED = /^(light|switch|fan|input_boolean)\./;

interface Row extends Findable, PlaceInHome {
  readonly where: string;
}

/**
 * @fires place-chosen with the `PlaceInHome` that somebody wants to see
 * @fires window-closed
 */
export class ExoFind extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) plan!: Plan;
  @property({ type: Boolean, reflect: true }) dark = false;
  @state() private words = "";
  @state() private favourites: Favourites | null = null;
  private rows: readonly Row[] = [];

  override connectedCallback(): void {
    super.connectedCallback();
    void loadFavourites(this.hass).then((favourites) => (this.favourites = favourites));
  }

  /** The keyboard of a phone would cover the favourites, so only a real one is ready at once. */
  start(): void {
    if (matchMedia("(pointer: fine)").matches) {
      void this.updateComplete.then(() => this.renderRoot.querySelector("input")?.focus());
    }
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    const { hass, plan } = this;
    if (changed.has("plan") || changed.get("hass")?.entities !== hass.entities) {
      const isOne = plan.floors.length === 1;
      this.rows = placesIn(plan)
        .filter((p) => !p.entity || hass.states[p.entity] || hass.entities?.[p.entity])
        .map((p) => {
          const floor = plan.floors.find((f) => f.id === p.floorId)!;
          const room = findPlace(floor, p.roomId)?.name ?? "";
          const name = p.entity ? entityName(hass, p.entity) : room;
          const where = [p.entity ? room : "", isOne ? "" : floor.name].filter(Boolean).join(" · ");
          return { ...p, name, where, more: `${where} ${p.entity ?? ""}` };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    }
  }

  private async star(key: string): Promise<void> {
    const change = this.favourites?.toggle(this.hass, key);
    this.requestUpdate();
    await change?.catch(() => {
      // It stays like this until the page is loaded again.
    });
  }

  private renderRow(row: Row): TemplateResult {
    const { hass } = this;
    const { key, entity, name, where } = row;
    const now = entity ? hass.states[entity] : undefined;
    const problem = entity ? problemOf(now) : null;
    const words = problem ? problemName(problem) : now ? stateText(hass, now) : "";
    const isStarred = this.favourites?.keys.includes(key) ?? false;
    const isOn = isActive(now);
    const isLamp = isOn && entity?.startsWith("light.");
    return html`<li>
      <button
        type="button"
        class="place"
        aria-label=${t("show", { name })}
        @click=${() => this.dispatchEvent(new CustomEvent("place-chosen", { detail: row }))}
      >
        <i
          class=${isOn ? "on" : ""}
          style=${isLamp ? `--on:rgb(${lightState(now).color.join()})` : ""}
          >${iconPath(entity ? entityIconPath(entity, now) : mdiFloorPlan)}</i
        >
        <span>
          <b>${name}</b>
          <small>${[words, where].filter(Boolean).join(" · ")}</small>
        </span>
      </button>
      ${
        entity && now && !problem && SWITCHED.test(entity)
          ? html`<button
              type="button"
              role="switch"
              class="switch"
              aria-checked=${isOn}
              aria-label=${name}
              @click=${() =>
                void callEntity(hass, entity, isOn ? "turn_off" : "turn_on").catch(() => {
                  // Home Assistant already shows a message when an action fails.
                })}
            ></button>`
          : nothing
      }
      <button
        type="button"
        class="icon-button star"
        aria-pressed=${isStarred}
        aria-label=${t("star", { name })}
        title=${t("star", { name })}
        @click=${() => void this.star(key)}
      >
        ${iconPath(isStarred ? mdiStar : mdiStarOutline)}
      </button>
    </li>`;
  }

  private renderList(rows: readonly Row[]): TemplateResult {
    return html`<ul>
      ${repeat(
        rows,
        (r) => r.key,
        (r) => this.renderRow(r),
      )}
    </ul>`;
  }

  private renderFound(): TemplateResult {
    const found = findInHome(this.rows, this.words);
    const left = found.length - MOST;
    return html`<p role="status" class=${found.length > 0 ? "count" : ""}>
        ${found.length > 0 ? t("found", { count: found.length }) : t("nothing")}
      </p>
      ${this.renderList(found.slice(0, MOST))}
      ${left > 0 ? html`<p>${t("more", { count: left })}</p>` : nothing}`;
  }

  /** Before somebody types: favourites, and all rooms. */
  private renderStart(): TemplateResult {
    const keys = this.favourites?.keys ?? [];
    const starred = keys.flatMap((key) => this.rows.filter((r) => r.key === key));
    const rooms = this.rows.filter((r) => r.kind === "room" && !keys.includes(r.key));
    return html`<h3>${t("favourites")}</h3>
      ${starred.length > 0 ? this.renderList(starred) : html`<p>${t("no_favourites")}</p>`}
      ${
        rooms.length > 0
          ? html`<h3>${t("rooms")}</h3>
              ${this.renderList(rooms)}`
          : nothing
      }`;
  }

  override render(): TemplateResult {
    return html`<section aria-label=${t("title")}>
      <header>
        <h2>${t("title")}</h2>
        <button
          type="button"
          class="icon-button"
          aria-label=${t("close")}
          title=${t("close")}
          @click=${() => this.dispatchEvent(new CustomEvent("window-closed"))}
        >
          ${icon("close")}
        </button>
      </header>
      <div class="search">
        ${iconPath(mdiMagnify)}
        <input
          type="text"
          inputmode="search"
          enterkeyhint="search"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          placeholder=${t("search")}
          aria-label=${t("search")}
          .value=${live(this.words)}
          @input=${(event: Event) => (this.words = (event.target as HTMLInputElement).value)}
          @keydown=${this.onKey}
        />
        ${
          this.words
            ? html`<button
                type="button"
                class="icon-button"
                aria-label=${t("clear")}
                title=${t("clear")}
                @click=${() => (this.words = "")}
              >
                ${icon("close")}
              </button>`
            : nothing
        }
      </div>
      ${this.words.trim() ? this.renderFound() : this.renderStart()}
    </section>`;
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key === "Enter") {
      this.renderRoot.querySelector<HTMLElement>(".place")?.click();
      // The keyboard of a phone would cover the plan.
      (event.target as HTMLElement).blur();
    } else if (event.key === "Escape") {
      if (this.words) this.words = "";
      else this.dispatchEvent(new CustomEvent("window-closed"));
    } else if (event.key.length > 1) return;
    // Home Assistant opens its own search with single letters.
    event.stopPropagation();
  };

  static override styles = [
    planColors,
    iconButtons,
    css`
      :host {
        display: block;
        min-height: 100%;
        color: var(--ph-text);
        background: var(--ph-surface);
        font-size: 14px;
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
        margin-right: -12px;
        background: var(--ph-surface);
      }
      h2 {
        flex: 1;
        margin: 0;
        font-size: 18px;
        font-weight: 500;
      }
      h3 {
        margin: 18px 0 4px;
        font-size: 14px;
        font-weight: 500;
        color: var(--ph-text-2);
      }
      p {
        margin: 10px 0;
        line-height: 1.45;
        color: var(--ph-text-2);
      }
      .search {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 46px;
        padding-inline-start: 12px;
        border: 1px solid var(--ph-line);
        border-radius: 14px;
      }
      .search:focus-within {
        border-color: var(--ph-accent);
        box-shadow: inset 0 0 0 1px var(--ph-accent);
      }
      .search > svg {
        flex: none;
        width: 22px;
        height: 22px;
        fill: var(--ph-text-2);
      }
      input {
        flex: 1;
        min-width: 0;
        height: 44px;
        padding: 0;
        border: none;
        outline: none;
        background: none;
        color: inherit;
        /* Smaller, and iPhones zoom into the field. */
        font: inherit;
        font-size: 16px;
      }
      input::placeholder {
        color: var(--ph-text-2);
        opacity: 1;
      }
      ul {
        margin: 0 -8px;
        padding: 0;
        list-style: none;
      }
      li {
        display: flex;
        align-items: center;
      }
      .place {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 12px;
        min-width: 0;
        min-height: 54px;
        padding: 6px 8px;
        border: none;
        border-radius: 12px;
        background: none;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      i {
        display: grid;
        flex: none;
        place-items: center;
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: var(--ph-line);
        color: var(--ph-text-2);
      }
      i.on {
        background: var(--on, var(--ph-on));
        color: #1b1b1b;
      }
      i svg {
        width: 21px;
        height: 21px;
        fill: currentColor;
      }
      span {
        min-width: 0;
      }
      b,
      small {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      b {
        font-size: 15px;
        font-weight: 500;
      }
      small {
        color: var(--ph-text-2);
        font-size: 13px;
        line-height: 1.4;
      }
      .star[aria-pressed="true"],
      .star[aria-pressed="true"]:hover:not([disabled]) {
        color: var(--ph-on);
      }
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
      }
      .switch[aria-checked="true"]::before {
        background: var(--ph-accent);
        opacity: 1;
      }
      .switch[aria-checked="true"]::after {
        transform: translateX(20px);
      }
      @media (prefers-reduced-motion: no-preference) {
        .switch::after {
          transition: transform 0.15s;
        }
      }
      @media (hover: hover) {
        .place:hover {
          background: var(--ph-line);
        }
      }
    `,
    modernMenus,
    css`
      :host([modern]) .search {
        border-color: var(--menu-edge);
        background: var(--menu-button);
        border-radius: 23px;
      }
      :host([modern]) i:not(.on) {
        background: var(--menu-button);
        color: var(--ph-text);
      }
      :host([modern]) .switch::before {
        background: var(--menu-track);
        opacity: 1;
      }
      :host([modern]) .switch[aria-checked="true"]::before {
        background: var(--ph-on);
      }
    `,
  ];
}

export const FIND_WINDOW = "exo-floor-planner-find";
define(FIND_WINDOW, ExoFind);
