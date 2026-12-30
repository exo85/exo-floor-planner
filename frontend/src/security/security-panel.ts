import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import type { AlarmMode } from "../core/alarm.ts";
import { type PlaceCoverage } from "../core/coverage.ts";
import type { Seer } from "../core/sights.ts";
import { t as word } from "../i18n/index.ts";
import { t } from "../i18n/security.ts";
import { icon, iconPath } from "../ui/icons.ts";
import { Menus, modernMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { securityColors, toneColor } from "./colors.ts";
import { SECURITY_TABS, type Entry, type Group, type Page, type SecurityTab } from "./pages.ts";

export interface SecurityState {
  readonly tab: SecurityTab;
  readonly page: Page;
  readonly who: Seer | "all";
  /** The modes that this alarm has. */
  readonly modes: readonly AlarmMode[];
  readonly mode: AlarmMode | null;
  readonly chosen: string | null;
  readonly isAdmin: boolean;
}

/** Of the legend and the bars: what is on the plan now. */
function seenColor({ who, page: { kinds } }: SecurityState): string {
  const shown = who === "all" ? kinds : [who];
  if (shown.length === 1) return toneColor(shown[0]!);
  return `linear-gradient(135deg, ${toneColor("camera")} 50%, ${toneColor("motion")} 50%)`;
}

const percent = (part: number): number =>
  // Nearly everything is not everything.
  part > 0.99 && part < 0.998 ? 99 : Math.round(part * 100);

/**
 * How safe the home is, in four parts. It only shows: nothing can be switched here.
 *
 * @fires security-closed
 * @fires security-change with a part of `SecurityState`
 * @fires security-entry with an `Entry`
 * @fires security-place with the id of a room or an area outside
 */
export class ExoSecurityPanel extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) state!: SecurityState;
  @property({ type: Boolean, reflect: true }) dark = false;

  private tell<T>(name: string, detail?: T): void {
    this.dispatchEvent(new CustomEvent(name, { detail }));
  }

  private change(change: Partial<SecurityState>): void {
    this.tell("security-change", change);
  }

  protected override updated(changed: Map<PropertyKey, unknown>): void {
    const before = changed.get("state") as SecurityState | undefined;
    if (before?.chosen === this.state.chosen) return;
    this.renderRoot.querySelector("li [aria-pressed=true]")?.scrollIntoView({ block: "nearest" });
  }

  override render(): TemplateResult {
    const { tab, page, isAdmin } = this.state;
    return html`<section aria-label=${t("title")} style=${`--seen:${seenColor(this.state)}`}>
      <header>
        <h2>${t("title")}</h2>
        <button
          type="button"
          class="icon-button"
          title=${t("close")}
          aria-label=${t("close")}
          @click=${() => this.tell("security-closed")}
        >
          ${icon("close")}
        </button>
      </header>
      ${this.renderChoice(
        t("tabs"),
        SECURITY_TABS.map((id) => [id, t(`tab.${id}`)] as const),
        tab,
        (id) => this.change({ tab: id }),
      )}
      ${tab === "seen" ? this.renderSeen() : nothing}
      ${tab === "alarm" ? this.renderModes() : nothing}
      ${page.summary ? html`<p class="summary">${page.summary}</p>` : nothing}
      ${page.groups.map((g) => this.renderGroup(g))}
      ${tab === "seen" ? html`<p class="help">${t("see_help")}</p>` : nothing}
      ${tab === "smoke" ? html`<p class="help">${t("smoke.help")}</p>` : nothing}
      ${isAdmin && (tab === "seen" || tab === "smoke") ? html`<p class="quiet">${t("admin_hint")}</p>` : nothing}
    </section>`;
  }

  private renderChoice<T extends string>(
    label: string,
    options: readonly (readonly [value: T, name: string])[],
    now: T | null,
    change: (value: T) => void,
  ): TemplateResult {
    return html`<div class="choice" role="group" aria-label=${label}>
      ${options.map(
        ([value, name]) =>
          html`<button type="button" aria-pressed=${value === now} @click=${() => change(value)}>
            ${name}
          </button>`,
      )}
    </div>`;
  }

  private renderSeen(): TemplateResult {
    const { page, who } = this.state;
    const { coverage, kinds } = page;
    const places = [...coverage].sort((a, b) => b.seen - a.seen);
    return html`${
      kinds.length > 1
        ? this.renderChoice(
            t("who"),
            (["all", ...kinds] as const).map((id) => [id, t(`who.${id}`)] as const),
            who,
            (id) => this.change({ who: id }),
          )
        : nothing
    }
    ${
      kinds.length > 0
        ? html`<ul class="legend">
            <li><i class="once"></i>${t("legend.once")}</li>
            <li><i class="twice"></i>${t("legend.twice")}</li>
            <li><i class="never"></i>${t("legend.never")}</li>
          </ul>`
        : nothing
    }
    ${
      kinds.length > 0 && places.length > 0
        ? html`<h3>${t("places")}</h3>
            <ul>
              ${places.map((p) => this.renderPlace(p))}
            </ul>`
        : nothing
    }`;
  }

  private renderPlace({ id, name, seen, twice }: PlaceCoverage): TemplateResult {
    // Both colours together would look as if it said how much each of them sees.
    const isMixed = this.state.who === "all" && this.state.page.kinds.length > 1;
    return html`<li>
      <button type="button" class="place" @click=${() => this.tell("security-place", id)}>
        <span class="line"
          ><span>${name || t("no_name")}</span
          ><b>${t("place_percent", { percent: percent(seen) })}</b></span
        >
        <span class="bar"
          ><i
            class="once"
            style=${`width:${seen * 100}%${isMixed ? ";background:var(--quiet)" : ""}`}
          ></i
          ><i class="twice" style=${`width:${twice * 100}%`}></i
        ></span>
        ${
          twice >= 0.005
            ? html`<small>${t("place_twice", { percent: percent(twice) })}</small>`
            : nothing
        }
      </button>
    </li>`;
  }

  private renderModes(): TemplateResult | typeof nothing {
    const { modes, mode, page } = this.state;
    if (modes.length === 0 || page.groups.length === 0) return nothing;
    return html`<h3>${t("alarm.mode")}</h3>
      ${this.renderChoice(
        t("alarm.mode"),
        modes.map((id) => [id, word(`alarm.${id}`)] as const),
        mode,
        (id) => this.change({ mode: id }),
      )}`;
  }

  private renderGroup({ title, text, entries }: Group): TemplateResult {
    return html`<h3>${title}</h3>
      ${text ? html`<p class="quiet">${text}</p>` : nothing}
      <ul>
        ${entries.map((e) => this.renderEntry(e))}
      </ul>`;
  }

  private renderEntry(entry: Entry): TemplateResult {
    const { id, name, notes, state, tone } = entry;
    const color = toneColor(tone);
    return html`<li>
      <button
        type="button"
        class="row"
        aria-pressed=${this.state.chosen === id}
        @click=${() => this.tell("security-entry", entry)}
      >
        <i class=${entry.planned ? "sign planned" : "sign"} style=${`color:${color}`}
          >${iconPath(entry.icon)}</i
        >
        <span>${name}${notes.length ? html`<small>${notes.join(" · ")}</small>` : nothing}</span>
        ${state ? html`<em style=${`color:${color}`}>${state}</em>` : nothing}
      </button>
    </li>`;
  }

  static override styles = [
    planColors,
    securityColors,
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
        margin: 16px 0 4px;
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
      .summary {
        font-weight: 500;
      }
      .help {
        margin-top: 16px;
        padding: 10px 12px;
        border-radius: 10px;
        background: var(--ph-line);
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
        border-radius: 8px;
        background: none;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .choice {
        display: flex;
        flex-wrap: wrap;
        margin: 0 0 12px;
        padding: 3px;
        border-radius: 22px;
        background: var(--ph-line);
      }
      .choice button {
        flex: 1;
        min-height: 38px;
        padding: 0 8px;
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
      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 16px;
        font-size: 13px;
      }
      .legend li {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .legend i {
        width: 16px;
        height: 16px;
        border-radius: 4px;
      }
      i.once {
        background: var(--seen);
      }
      i.twice {
        background: var(--twice);
      }
      i.never {
        background: repeating-linear-gradient(45deg, var(--ph-text-2) 0 2px, transparent 2px 6px);
        box-shadow: inset 0 0 0 1px var(--ph-line);
      }
      .place {
        display: block;
        padding: 7px 0;
      }
      .line {
        display: flex;
        gap: 10px;
        justify-content: space-between;
      }
      .line span,
      .row > span {
        min-width: 0;
        overflow-wrap: anywhere;
      }
      b {
        flex: none;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
      }
      .bar {
        position: relative;
        display: block;
        height: 8px;
        margin: 5px 0 3px;
        overflow: hidden;
        border-radius: 4px;
        background: var(--ph-line);
      }
      .bar i {
        position: absolute;
        inset: 0 auto 0 0;
        border-radius: 4px;
      }
      .row {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 48px;
        padding: 5px 0;
      }
      .row > span {
        flex: 1;
      }
      .row[aria-pressed="true"] {
        background: var(--ph-line);
        box-shadow: 0 0 0 6px var(--ph-line);
      }
      .sign {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        border: 2px solid currentColor;
        border-radius: 50%;
      }
      .sign.planned {
        border-style: dashed;
      }
      .sign svg {
        width: 18px;
        height: 18px;
        fill: currentColor;
      }
      small {
        display: block;
        color: var(--ph-text-2);
        font-size: 12px;
        line-height: 1.4;
      }
      em {
        flex: none;
        font-style: normal;
        font-weight: 600;
      }
      button:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: 2px;
      }
    `,
    modernMenus,
  ];
}
