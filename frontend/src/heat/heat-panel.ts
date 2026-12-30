import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { energyText } from "../core/energy.ts";
import { MEASURE_OF, heatColor, type HeatMap, type HeatRoom } from "../core/heat.ts";
import { showMoreInfo } from "../data/actions.ts";
import { PERIODS, type Period } from "../data/counted.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName, valueText } from "../data/names.ts";
import type { RoomSensors } from "../data/room-sensors.ts";
import { t } from "../i18n/heat.ts";
import { icon } from "../ui/icons.ts";
import { Menus, modernMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import type { PlanRoom } from "./rooms.ts";
import { degreesText, heatText, timesText, type Words } from "./text.ts";

interface Row {
  readonly room: PlanRoom;
  readonly heat: HeatRoom;
}

/**
 * All rooms of the home, sorted by what a heat map shows. A tap on a room shows it on the
 * plan, and the sensors that its value comes from.
 *
 * @fires heat-closed
 * @fires heat-period with the chosen time
 * @fires heat-show with the room
 */
export class ExoHeatPanel extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) map!: HeatMap;
  @property({ attribute: false }) rooms: readonly PlanRoom[] = [];
  @property({ attribute: false }) sensors!: RoomSensors;
  @property({ attribute: false }) counted: ReadonlyMap<string, number | null> | null = null;
  @property({ attribute: false }) words: Words = {};
  @property({ attribute: false }) floorId = "";
  @property({ attribute: false }) period: Period = "week";
  @property({ attribute: false }) isCounting = false;
  @property({ type: Boolean, reflect: true }) dark = false;

  /** The room whose sensors are listed. */
  @state() private open: string | null = null;

  override render(): TemplateResult {
    const { map, rooms } = this;
    const rows = rooms.map((room): Row => ({ room, heat: map.rooms.get(room.key)! }));
    const known = rows
      .filter(({ heat }) => heat.value !== null)
      .sort((a, b) => orderOf(b.heat) - orderOf(a.heat));
    const silent = rows.filter(({ heat }) => heat.value === null && heat.silent > 0);
    const without = rows.filter(({ heat }) => heat.value === null && heat.silent === 0);
    const isAdmin = this.hass.user?.is_admin === true;
    return html`<section aria-label=${t(map.kind)}>
      <header>
        <h2>${t(map.kind)}</h2>
        <button
          type="button"
          class="icon-button"
          title=${t("close")}
          aria-label=${t("close")}
          @click=${() => this.dispatchEvent(new CustomEvent("heat-closed"))}
        >
          ${icon("close")}
        </button>
      </header>
      ${map.kind === "efficiency" ? this.renderPeriod() : nothing}
      ${
        this.isCounting
          ? html`<p class="quiet" role="status">${t("counting")}</p>`
          : known.length + silent.length === 0
            ? html`<p class="quiet">${t("nothing")}</p>`
            : html`<p class="quiet">${this.explain()}</p>
                <ul class="rows">
                  ${[...known, ...silent].map((row) => this.renderRow(row))}
                </ul>`
      }
      ${
        without.length > 0 && known.length + silent.length > 0 && !this.isCounting
          ? html`<h3>${t("without")}</h3>
              <p class="quiet">${without.map(({ room }) => nameOf(room)).join(", ")}</p>`
          : nothing
      }
      ${isAdmin ? html`<p class="quiet">${t("wrong_sensor")}</p>` : nothing}
    </section>`;
  }

  private explain(): string {
    const { map, words } = this;
    const { kind, typical } = map;
    if (kind === "difference") {
      return typical === null
        ? t("help.difference_none")
        : t("help.difference", { typical: degreesText(typical, words) });
    }
    if (kind === "efficiency") {
      return typical
        ? t("help.efficiency", {
            typical: t("square", { value: energyText(typical, words.language) }),
          })
        : t("help.efficiency_none");
    }
    return t(kind === "co2" && this.dark ? "help.co2_dark" : `help.${kind}`);
  }

  private renderPeriod(): TemplateResult {
    return html`<div class="choice" role="group" aria-label=${t("period")}>
      ${PERIODS.map(
        (p) =>
          html`<button
            type="button"
            aria-pressed=${p === this.period}
            @click=${() =>
              p !== this.period &&
              this.dispatchEvent(new CustomEvent<Period>("heat-period", { detail: p }))}
          >
            ${t(`period.${p}`)}
          </button>`,
      )}
    </div>`;
  }

  private renderRow({ room, heat }: Row): TemplateResult {
    const { map, words, dark } = this;
    const { kind } = map;
    const isOpen = this.open === room.key;
    const name = nameOf(room);
    const { value, shown, silent } = heat;
    const isRatio = kind === "efficiency" && value !== null && shown !== null;
    const text = isRatio ? energyText(value, words.language) : heatText(kind, heat, words);
    const small = [
      room.floor,
      isRatio ? t("times", { value: timesText(shown, words) }) : null,
      isRatio && room.area > 0
        ? t("square", { value: energyText(value / room.area, words.language) })
        : null,
      value !== null && silent > 0
        ? silent === 1
          ? t("silent_one")
          : t("silent_more", { count: silent })
        : null,
    ].filter(Boolean);
    return html`<li>
      <button
        type="button"
        class="room"
        aria-expanded=${isOpen}
        title=${t("show", { name })}
        @click=${() => this.choose(room, isOpen)}
      >
        <span class="line">
          <span>${name}</span>
          <b>${text ?? html`<em>${t("nothing_counted")}</em>`}</b>
        </span>
        ${heat.t === null ? nothing : renderBar(map, heat.t, dark)}
        <small>${small.join(" · ")}</small>
      </button>
      ${isOpen ? this.renderSensors(room) : nothing}
    </li>`;
  }

  /** Where the value comes from. A tap opens the sensor in Home Assistant. */
  private renderSensors(room: PlanRoom): TemplateResult {
    const { hass, words, counted } = this;
    const measure = MEASURE_OF[this.map.kind];
    const ids = [...new Set(this.sensors.rooms.get(room.key)?.[measure] ?? [])];
    const say = (id: string): string => {
      if (measure !== "energy") {
        const sensor = hass.states[id];
        return sensor ? valueText(hass, sensor) : t("missing");
      }
      const kwh = counted?.get(id) ?? null;
      return kwh === null ? t("nothing_counted") : energyText(kwh, words.language);
    };
    return html`<ul class="sensors" aria-label=${t("sensors", { name: nameOf(room) })}>
      ${ids.map(
        (id) =>
          html`<li>
            <button
              type="button"
              ?disabled=${!hass.states[id]}
              @click=${() => showMoreInfo(this, id)}
            >
              <span>${entityName(hass, id)}</span><b>${say(id)}</b>
            </button>
          </li>`,
      )}
    </ul>`;
  }

  private choose(room: PlanRoom, isOpen: boolean): void {
    this.open = isOpen ? null : room.key;
    if (!isOpen) this.dispatchEvent(new CustomEvent<PlanRoom>("heat-show", { detail: room }));
  }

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
        margin: 18px 0 0;
        font-size: 14px;
        font-weight: 500;
      }
      p {
        margin: 4px 0 10px;
        line-height: 1.45;
      }
      .quiet {
        color: var(--ph-text-2);
        font-size: 13px;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li button {
        width: 100%;
        box-sizing: border-box;
        border: none;
        background: none;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .room {
        display: block;
        padding: 9px 0;
      }
      .line,
      .sensors button {
        display: flex;
        gap: 10px;
        justify-content: space-between;
      }
      .line > span,
      .sensors span {
        min-width: 0;
        overflow-wrap: anywhere;
      }
      b {
        flex: none;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
      }
      em {
        color: var(--ph-text-2);
        font-style: normal;
        font-weight: 400;
      }
      small {
        display: block;
        color: var(--ph-text-2);
        font-size: 12px;
        line-height: 1.4;
      }
      .bar {
        position: relative;
        display: block;
        height: 8px;
        margin: 5px 0 3px;
        border-radius: 4px;
        background: var(--ph-line);
      }
      .bar i {
        position: absolute;
        top: 0;
        bottom: 0;
        border-radius: 4px;
      }
      /* The middle of the scale. */
      .bar.two::after {
        content: "";
        position: absolute;
        top: -2px;
        bottom: -2px;
        left: 50%;
        width: 2px;
        margin-left: -1px;
        background: var(--ph-text-2);
      }
      .sensors {
        margin: 0 0 8px;
        padding: 2px 12px;
        border-radius: 10px;
        background: var(--ph-line);
      }
      .sensors button {
        align-items: center;
        min-height: 40px;
        padding: 4px 0;
        font-size: 13px;
      }
      .sensors button[disabled] {
        cursor: default;
      }
      .choice {
        display: flex;
        margin: 0 0 12px;
        padding: 3px;
        border-radius: 22px;
        background: var(--ph-line);
      }
      .choice button {
        flex: 1;
        min-height: 38px;
        padding: 0 10px;
        border: none;
        border-radius: 19px;
        background: none;
        color: var(--ph-text-2);
        font: inherit;
        font-weight: 500;
        white-space: nowrap;
        cursor: pointer;
      }
      .choice button[aria-pressed="true"] {
        background: var(--ph-surface);
        color: var(--ph-text);
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
      }
      button:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: 2px;
      }
    `,
    modernMenus,
  ];
}

const nameOf = ({ name }: PlanRoom): string => name || t("room");

const orderOf = ({ shown, value }: HeatRoom): number => shown ?? value ?? -Infinity;

/** From the left, or from the middle to the side where the value is. */
function renderBar({ kind, scale }: HeatMap, at: number, dark: boolean): TemplateResult {
  const color = heatColor(kind, at, dark);
  const isTwo = scale.shape === "two";
  const part = scale.shape === "steps" ? 0.25 + at * 0.75 : Math.abs(at);
  const width = isTwo ? Math.max(2, part * 50) : Math.max(1.5, part * 100);
  const left = !isTwo ? 0 : at < 0 ? 50 - width : 50;
  return html`<span class=${isTwo ? "bar two" : "bar"}
    ><i style=${`left:${left}%;width:${width}%;background:${color}`}></i
  ></span>`;
}
