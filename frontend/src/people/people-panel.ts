import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import type { PastState } from "../core/alarm.ts";
import type { Problem } from "../core/device-state.ts";
import { joinSpans, type Span } from "../core/people.ts";
import { showMoreInfo } from "../data/actions.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName, problemName, valueText } from "../data/names.ts";
import type { PlanRoom } from "../heat/rooms.ts";
import { t } from "../i18n/people.ts";
import { icon } from "../ui/icons.ts";
import { Menus, modernMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { avatar, avatarStyles } from "./avatar.ts";
import { DAY_MS, lastChange, pastOf, type HomeNow, type PersonNow, type RoomNow } from "./model.ts";

/** Breaks up to this long do not divide a visit. */
const BREAK_MS = 5 * 60_000;
const VISITS = 8;
const MINUTE_MS = 60_000;

/**
 * Everybody, and all rooms with a sensor: the ones in use first, then by their last movement.
 *
 * @fires people-closed
 * @fires people-show with a room
 */
export class ExoPeoplePanel extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) home!: HomeNow;
  /** States of the last 24 hours, by entity. Null when there is no history. */
  @property({ attribute: false }) past:
    ReadonlyMap<string, readonly PastState[]> | "loading" | null = "loading";
  @property({ attribute: false }) floorId = "";
  /** The room whose sensors and visits are listed. */
  @property({ attribute: false }) open: string | null = null;
  @property({ type: Boolean, reflect: true }) dark = false;

  private timer: ReturnType<typeof setInterval> | undefined;

  override connectedCallback(): void {
    super.connectedCallback();
    // "2 minutes ago" becomes "3 minutes ago".
    this.timer = setInterval(() => this.requestUpdate(), MINUTE_MS);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.timer);
  }

  private get states(): ReadonlyMap<string, readonly PastState[]> | null {
    return this.past === "loading" ? null : this.past;
  }

  override render(): TemplateResult {
    const { hass, home, past } = this;
    const now = Date.now();
    const rooms = home.rooms
      .filter((r) => r.inUse || r.sensors.length > 0)
      .map((room) => {
        const history = pastOf(room, this.states, now);
        const last = history ? history.last : past === null ? lastChange(room, hass) : null;
        return { room, spans: history?.spans ?? null, last };
      })
      .sort((a, b) => Number(b.room.inUse) - Number(a.room.inUse) || (b.last ?? 0) - (a.last ?? 0));
    const without = home.rooms.filter((r) => !r.inUse && r.sensors.length === 0);
    const isAdmin = hass.user?.is_admin === true;
    const isLost = home.people.some((p) => p.where.status === "home");
    return html`<section aria-label=${t("title")}>
      <header>
        <h2>${t("title")}</h2>
        <button
          type="button"
          class="icon-button"
          title=${t("close")}
          aria-label=${t("close")}
          @click=${() => this.dispatchEvent(new CustomEvent("people-closed"))}
        >
          ${icon("close")}
        </button>
      </header>
      <h3>${t("people")}</h3>
      ${
        home.people.length === 0
          ? html`<p class="quiet">${t("nobody")}</p>`
          : html`<ul class="people">
              ${home.people.map((p) => this.renderPerson(p, now))}
            </ul>`
      }
      ${isAdmin && isLost ? html`<p class="quiet">${t("room_hint")}</p>` : nothing}
      <h3>${t("rooms")}</h3>
      ${
        rooms.length === 0
          ? html`<p class="quiet">${t("no_rooms")}</p>`
          : html`<p class="quiet" role="status">
                ${t(past === "loading" ? "bars_loading" : past ? "bars" : "bars_failed")}
              </p>
              ${this.states ? this.renderAxis(now) : nothing}
              <ul class="rooms">
                ${rooms.map(({ room, spans, last }) => this.renderRoom(room, spans, last, now))}
              </ul>`
      }
      ${
        without.length > 0 && rooms.length > 0
          ? html`<h3>${t("without")}</h3>
              <p class="quiet">${without.map(nameOf).join(", ")}</p>`
          : nothing
      }
      ${isAdmin ? html`<p class="quiet">${t("wrong_sensor")}</p>` : nothing}
    </section>`;
  }

  private renderPerson(person: PersonNow, now: number): TemplateResult {
    const { where } = person;
    const room = this.home.rooms.find((r) => r.key === where.room);
    const since = where.since ? this.timeText(where.since, now) : "";
    const place =
      where.status === "room"
        ? t("in_room", { room: nameOf(room!), time: since })
        : where.status === "zone"
          ? t("zone", { zone: where.zone! })
          : where.status === "home"
            ? t("at_home")
            : where.status === "away"
              ? since
                ? t("away_since", { time: since })
                : t("away")
              : problemName(where.status satisfies Problem);
    return html`<li class=${room || where.status === "home" ? "" : "gone"}>
      <button
        type="button"
        title=${room ? t("show", { name: person.name }) : person.name}
        @click=${() => (room ? this.show(room) : showMoreInfo(this, person.entity))}
      >
        ${avatar(person)}
        <span><b>${person.name}</b><small>${place}</small></span>
      </button>
    </li>`;
  }

  private show(room: PlanRoom): void {
    this.dispatchEvent(new CustomEvent<PlanRoom>("people-show", { detail: room }));
  }

  private renderAxis(now: number): TemplateResult {
    const at = (ms: number): string => this.clock(now - ms);
    return html`<p class="axis" aria-hidden="true">
      <span>${at(DAY_MS)}</span><span>${at(DAY_MS / 2)}</span><span>${t("now")}</span>
    </p>`;
  }

  private renderRoom(
    room: RoomNow,
    spans: readonly Span[] | null,
    last: number | null,
    now: number,
  ): TemplateResult {
    const isOpen = this.open === room.key;
    const status = room.inUse
      ? t("movement_now")
      : room.silent
        ? t("no_answer")
        : last
          ? this.agoText(last, now)
          : this.past === null || this.past === "loading"
            ? ""
            : t("none_today");
    const small = [room.floor, ...room.people.map((p) => p.name)].filter(Boolean).join(" · ");
    return html`<li>
      <button
        type="button"
        class="room"
        aria-expanded=${isOpen}
        title=${t("show", { name: nameOf(room) })}
        @click=${() => {
          this.open = isOpen ? null : room.key;
          if (!isOpen) this.show(room);
        }}
      >
        <span class="line">
          <span>${nameOf(room)}</span>
          <b class=${room.inUse ? "used" : ""}>${status}</b>
        </span>
        ${spans ? this.renderBar(spans, now) : nothing}
        <small>${small}</small>
      </button>
      ${isOpen ? this.renderMore(room, spans, now) : nothing}
    </li>`;
  }

  /** The same as text is in the list of visits. */
  private renderBar(spans: readonly Span[], now: number): TemplateResult {
    const start = now - DAY_MS;
    return html`<span class="bar" aria-hidden="true">
      ${spans.map((s) => {
        const left = ((s.from - start) / DAY_MS) * 100;
        const width = ((s.to - s.from) / DAY_MS) * 100;
        return html`<i
          class=${s.isOn ? "on" : "silent"}
          title=${s.isOn ? this.visitText(s, now) : t("no_answer")}
          style=${`left:${left.toFixed(2)}%;width:${width.toFixed(2)}%`}
        ></i>`;
      })}
    </span>`;
  }

  private renderMore(room: RoomNow, spans: readonly Span[] | null, now: number): TemplateResult {
    const { hass } = this;
    const visits = joinSpans(spans ?? [], BREAK_MS).reverse();
    return html`<div class="more">
      ${
        visits.length > 0
          ? html`<h4>${t("visits")}</h4>
              <ul class="visits">
                ${visits.slice(0, VISITS).map((s) => html`<li>${this.visitText(s, now)}</li>`)}
                ${
                  visits.length > VISITS
                    ? html`<li>${t("visits_more", { count: visits.length - VISITS })}</li>`
                    : nothing
                }
              </ul>`
          : nothing
      }
      <ul class="sensors" aria-label=${t("sensors", { name: nameOf(room) })}>
        ${room.sensors.map((id) => {
          const sensor = hass.states[id];
          return html`<li>
            <button type="button" ?disabled=${!sensor} @click=${() => showMoreInfo(this, id)}>
              <span>${entityName(hass, id)}</span
              ><b>${sensor ? valueText(hass, sensor) : t("missing")}</b>
            </button>
          </li>`;
        })}
      </ul>
    </div>`;
  }

  private clock(at: number): string {
    return new Date(at).toLocaleTimeString(this.hass.language, {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  private visitText(span: Span, now: number): string {
    const from = this.clock(span.from);
    return span.to >= now
      ? t("visit_now", { from })
      : t("visit", { from, to: this.clock(span.to) });
  }

  /** A time today, or a day. */
  private timeText(at: number, now: number): string {
    if (now - at < DAY_MS / 2 || new Date(at).toDateString() === new Date(now).toDateString()) {
      return this.clock(at);
    }
    return new Date(at).toLocaleDateString(this.hass.language, { day: "numeric", month: "short" });
  }

  private agoText(at: number, now: number): string {
    const minutes = Math.max(0, Math.floor((now - at) / MINUTE_MS));
    const words = new Intl.RelativeTimeFormat(this.hass.language, {
      numeric: "auto",
      style: "short",
    });
    if (minutes < 1) return words.format(0, "second");
    if (minutes < 60) return words.format(-minutes, "minute");
    const hours = Math.floor(minutes / 60);
    return hours < 24 ? words.format(-hours, "hour") : words.format(-Math.floor(hours / 24), "day");
  }

  static override styles = [
    planColors,
    iconButtons,
    avatarStyles,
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
        margin: 14px 0 0;
        font-size: 14px;
        font-weight: 500;
      }
      header + h3 {
        margin-top: 0;
      }
      h4 {
        margin: 6px 0 2px;
        font-size: 13px;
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
      .people button {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 48px;
        padding: 5px 0;
      }
      .people button > span:last-child {
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .gone .avatar {
        filter: grayscale(1);
        opacity: 0.55;
      }
      .people b {
        display: block;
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
      .line b:not(.used) {
        color: var(--ph-text-2);
        font-weight: 400;
      }
      .used::before {
        content: "";
        display: inline-block;
        width: 8px;
        height: 8px;
        margin-inline-end: 6px;
        border-radius: 50%;
        background: var(--ph-accent);
      }
      small {
        display: block;
        color: var(--ph-text-2);
        font-size: 12px;
        line-height: 1.4;
      }
      .axis {
        display: flex;
        justify-content: space-between;
        margin: 0;
        color: var(--ph-text-2);
        font-size: 11px;
        font-variant-numeric: tabular-nums;
      }
      .bar {
        position: relative;
        display: block;
        height: 10px;
        margin: 5px 0 4px;
        overflow: hidden;
        border-radius: 3px;
        background: var(--ph-line);
      }
      .bar i {
        position: absolute;
        top: 0;
        bottom: 0;
        /* Somebody who only walks through should still be seen. */
        min-width: 2px;
      }
      .bar .on {
        background: var(--ph-accent);
      }
      .bar .silent {
        background: repeating-linear-gradient(
          135deg,
          var(--ph-text-2) 0 1.5px,
          transparent 1.5px 5px
        );
        opacity: 0.6;
      }
      .more {
        margin: 0 0 8px;
        padding: 2px 12px;
        border-radius: 10px;
        background: var(--ph-line);
        font-size: 13px;
      }
      .visits {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
        gap: 2px 10px;
        margin-bottom: 6px;
        font-variant-numeric: tabular-nums;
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
      button:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: 2px;
      }
    `,
    modernMenus,
  ];
}

const nameOf = ({ name }: PlanRoom): string => name || t("room");
