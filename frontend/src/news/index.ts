/** "What happened", low batteries, and devices that are gone. Loaded when somebody opens it. */
import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import {
  mdiAccountArrowLeft,
  mdiAccountArrowRight,
  mdiAlert,
  mdiBatteryAlertVariantOutline,
  mdiDoorOpen,
  mdiLanDisconnect,
  mdiLockAlert,
  mdiLockOpenVariant,
  mdiMotionSensor,
  mdiShieldCheck,
  mdiShieldOffOutline,
} from "@mdi/js";
import { property, state } from "lit/decorators.js";
import { choresOn, type ChoreNote } from "../core/chores.ts";
import { placesIn, type PlaceInHome } from "../core/find.ts";
import { findPlace, floorGeometry, placeAt } from "../core/floor-geometry.ts";
import type { Away, News, NewsKind } from "../core/news.ts";
import type { Plan, Point } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName } from "../data/names.ts";
import {
  DAY,
  loadAway,
  loadNews,
  ownPerson,
  troubles,
  watched,
  type Trouble,
} from "../data/news.ts";
import { t } from "../i18n/news.ts";
import { define } from "../ui/define.ts";
import { icon, iconPath } from "../ui/icons.ts";
import { Menus, modernMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { choreSign, choreText } from "../view/chore-tag.ts";

const SINCE = ["away", "day", "week"] as const;
type Since = (typeof SINCE)[number];

/** More than this, nobody reads. */
const MOST = 150;

const ICONS: Readonly<Record<NewsKind, string>> = {
  opened: mdiDoorOpen,
  unlocked: mdiLockOpenVariant,
  jammed: mdiLockAlert,
  motion: mdiMotionSensor,
  danger: mdiAlert,
  arrived: mdiAccountArrowLeft,
  left: mdiAccountArrowRight,
  armed: mdiShieldCheck,
  disarmed: mdiShieldOffOutline,
  alarm: mdiAlert,
};
const BAD: ReadonlySet<NewsKind> = new Set(["danger", "alarm", "jammed"]);

type Found =
  | { readonly status: "loading" | "failed" | "not_you" | "never_away" }
  | { readonly status: "ready"; readonly away: Away | null; readonly news: readonly News[] };

/**
 * @fires place-chosen with the `PlaceInHome` that somebody wants to see
 * @fires window-closed
 */
export class ExoNews extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) plan!: Plan;
  @property({ type: Boolean }) withPeople = true;
  @property({ type: Boolean, reflect: true }) dark = false;
  @state() private since: Since = "away";
  @state() private found: Found = { status: "loading" };
  /** Only the last question counts. */
  private asked = 0;

  /** Asks again whenever somebody opens the window. */
  start(): void {
    if (!ownPerson(this.hass) && this.since === "away") this.since = "day";
    void this.load();
  }

  /** `hass` is new many times per second. What happened is only asked once. */
  protected override shouldUpdate(changed: PropertyValues<this>): boolean {
    if (changed.size !== 1 || !changed.has("hass")) return true;
    const before = changed.get("hass");
    return placesIn(this.plan).some(
      ({ entity }) => entity && before?.states[entity]?.state !== this.hass.states[entity]?.state,
    );
  }

  private async load(): Promise<void> {
    const asked = ++this.asked;
    const { hass, plan, since } = this;
    const tell = (found: Found): void => {
      if (asked === this.asked) this.found = found;
    };
    tell({ status: "loading" });
    try {
      let away: Away | null = null;
      if (since === "away") {
        const person = ownPerson(hass);
        if (!person) return tell({ status: "not_you" });
        away = await loadAway(hass, person);
        if (!away) return tell({ status: "never_away" });
      }
      const from = away?.from ?? Date.now() - (since === "week" ? 7 : 1) * DAY;
      const ids = watched(hass, plan, this.withPeople);
      tell({ status: "ready", away, news: await loadNews(hass, ids, from, away?.to ?? null) });
    } catch (error) {
      console.warn("Exo Floor Planner: the history could not be loaded.", error);
      tell({ status: "failed" });
    }
  }

  private time(at: number, withDay = false): string {
    const { language, config } = this.hass;
    const zone = config?.time_zone;
    return new Date(at).toLocaleString(language, {
      ...(withDay ? { weekday: "short", day: "numeric", month: "short" } : {}),
      hour: "2-digit",
      minute: "2-digit",
      ...(zone ? { timeZone: zone } : {}),
    });
  }

  private day(at: number): string {
    const { language, config } = this.hass;
    const zone = config?.time_zone;
    const name = (time: number): string =>
      new Date(time).toLocaleDateString(language, {
        weekday: "long",
        day: "numeric",
        month: "long",
        ...(zone ? { timeZone: zone } : {}),
      });
    const day = name(at);
    if (day === name(Date.now())) return t("today");
    return day === name(Date.now() - DAY) ? t("yesterday") : day;
  }

  private words({ kind, at, end, count }: News): string {
    if (kind === "motion") {
      return count > 1 && end ? t("motion_many", { count, time: this.time(end) }) : t("motion");
    }
    if (kind !== "opened" && kind !== "unlocked" && kind !== "danger") return t(kind);
    if (end) return t(`${kind}_for`, { time: lasted(end - at) });
    // What was over later than the time that was asked for is only known from now.
    const isNow = this.found.status === "ready" && !this.found.away?.to;
    return t(isNow ? `${kind}_still` : kind === "danger" ? "danger" : kind);
  }

  private renderRow(
    place: PlaceInHome | undefined,
    name: string,
    sign: string,
    words: string,
    more: { time?: string; look?: string } = {},
  ): TemplateResult {
    const floor = place && this.plan.floors.find((f) => f.id === place.floorId);
    const room = (floor && findPlace(floor, place.roomId)?.name) ?? "";
    const content = html`<i class=${more.look ?? ""}>${iconPath(sign)}</i>
      <span>
        <b>${name}</b>
        <small>${[words, room].filter(Boolean).join(" · ")}</small>
      </span>
      ${more.time ? html`<time>${more.time}</time>` : nothing}`;
    return html`<li>
      ${
        place
          ? html`<button
              type="button"
              class="row"
              title=${t("show", { name })}
              @click=${() => this.dispatchEvent(new CustomEvent("place-chosen", { detail: place }))}
            >
              ${content}
            </button>`
          : html`<div class="row">${content}</div>`
      }
    </li>`;
  }

  private renderTrouble({ place, kind, level, since }: Trouble): TemplateResult {
    const words =
      kind === "battery"
        ? level === "low"
          ? t("battery_low")
          : t("battery", { level: Math.round(level ?? 0) })
        : [
            t(kind),
            kind === "offline" && since
              ? t("since_time", { time: this.time(Date.parse(since), true) })
              : "",
          ]
            .filter(Boolean)
            .join(" ");
    const sign = kind === "battery" ? mdiBatteryAlertVariantOutline : mdiLanDisconnect;
    return this.renderRow(place, entityName(this.hass, place.entity!), sign, words, {
      look: "warn",
    });
  }

  /** What somebody has to do. A machine that still runs is not one of them. */
  private get chores(): { readonly place: PlaceInHome; readonly note: ChoreNote }[] {
    return this.plan.floors.flatMap((floor) =>
      choresOn(floor, this.hass.states, Date.now()).flatMap(({ piece, notes }) => {
        const at: Point = [piece.x, piece.y];
        const place = {
          key: `chores:${piece.id}`,
          kind: "device" as const,
          floorId: floor.id,
          roomId: placeAt(floorGeometry(floor), at)?.id ?? null,
          at,
          z: piece.z + piece.h,
          area: [at],
        };
        return notes
          .filter((note) => note.say !== "left" && note.say !== "days")
          .map((note) => ({ note, place: { ...place, entity: note.entity } }));
      }),
    );
  }

  private renderNews(): TemplateResult {
    const { found, hass, plan } = this;
    if (found.status !== "ready") {
      return html`<p role="status">${t(found.status)}</p>`;
    }
    const { away, news } = found;
    const places = new Map(placesIn(plan).map((p) => [p.key, p]));
    const days = new Map<string, News[]>();
    for (const one of news.slice(0, MOST)) {
      const day = this.day(one.at);
      days.set(day, [...(days.get(day) ?? []), one]);
    }
    return html`${
      away
        ? html`<p>
            ${
              away.to
                ? t("away", { from: this.time(away.from, true), to: this.time(away.to, true) })
                : t("still_away", { from: this.time(away.from, true) })
            }
          </p>`
        : nothing
    }
    ${news.length === 0 ? html`<p role="status">${t("nothing")}</p>` : nothing}
    ${[...days].map(
      ([day, list]) =>
        html`<h3>${day}</h3>
          <ul>
            ${list.map((one) =>
              this.renderRow(
                places.get(one.entity),
                entityName(hass, one.entity),
                ICONS[one.kind],
                this.words(one),
                { time: this.time(one.at), look: BAD.has(one.kind) ? "bad" : "" },
              ),
            )}
          </ul>`,
    )}
    ${news.length > MOST ? html`<p>${t("more", { count: news.length - MOST })}</p>` : nothing}`;
  }

  override render(): TemplateResult {
    const trouble = troubles(this.hass, this.plan);
    const { chores } = this;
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
      <h3>${t("attention")}</h3>
      ${
        trouble.length + chores.length > 0
          ? html`<ul class="trouble">
              ${chores.map(({ place, note }) =>
                this.renderRow(
                  place,
                  entityName(this.hass, note.entity),
                  choreSign(note),
                  choreText(note),
                ),
              )}
              ${trouble.map((one) => this.renderTrouble(one))}
            </ul>`
          : html`<p>${t("all_fine")}</p>`
      }
      <div class="choices" role="group" aria-label=${t("since")}>
        ${SINCE.map(
          (since) =>
            html`<button
              type="button"
              aria-pressed=${since === this.since}
              @click=${() => {
                this.since = since;
                void this.load();
              }}
            >
              ${t(`since.${since}`)}
            </button>`,
        )}
      </div>
      ${this.renderNews()}
    </section>`;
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
        margin: 14px 0 4px;
        font-size: 14px;
        font-weight: 500;
        color: var(--ph-text-2);
      }
      p {
        margin: 10px 0;
        line-height: 1.45;
        color: var(--ph-text-2);
      }
      ul {
        margin: 0 -8px;
        padding: 0;
        list-style: none;
      }
      .row {
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        min-height: 52px;
        padding: 5px 8px;
        box-sizing: border-box;
        border: none;
        border-radius: 12px;
        background: none;
        color: inherit;
        font: inherit;
        text-align: start;
        -webkit-tap-highlight-color: transparent;
      }
      button.row {
        cursor: pointer;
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
      i.warn {
        background: #b86208;
        color: #fff;
      }
      i.bad {
        background: var(--ph-error);
        color: #fff;
      }
      i svg {
        width: 21px;
        height: 21px;
        fill: currentColor;
      }
      span {
        flex: 1;
        min-width: 0;
      }
      b,
      small {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      b {
        font-size: 15px;
        font-weight: 500;
        white-space: nowrap;
      }
      small {
        color: var(--ph-text-2);
        font-size: 13px;
        line-height: 1.35;
      }
      time {
        flex: none;
        color: var(--ph-text-2);
        font-variant-numeric: tabular-nums;
      }
      .choices {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin: 18px 0 6px;
        padding-top: 16px;
        border-top: 1px solid var(--ph-line);
      }
      .choices button {
        min-height: 40px;
        padding: 0 14px;
        border: 1px solid var(--ph-line);
        border-radius: 20px;
        background: none;
        color: inherit;
        font: inherit;
        cursor: pointer;
      }
      .choices button[aria-pressed="true"] {
        border-color: var(--ph-accent);
        color: var(--ph-accent);
        box-shadow: inset 0 0 0 1px var(--ph-accent);
      }
      button:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: 2px;
      }
      @media (hover: hover) {
        button.row:hover {
          background: var(--ph-line);
        }
      }
    `,
    modernMenus,
    css`
      :host([modern]) i:not(.warn):not(.bad),
      :host([modern]) .choices button {
        border-color: var(--menu-edge);
        background: var(--menu-button);
        color: var(--ph-text);
      }
      :host([modern]) .choices button[aria-pressed="true"] {
        border-color: var(--ph-accent);
      }
    `,
  ];
}

/** "45 s", "3 min", "2 h 5 min" */
function lasted(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 90) return `${seconds} s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 90 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export const NEWS_WINDOW = "exo-floor-planner-news";
define(NEWS_WINDOW, ExoNews);
