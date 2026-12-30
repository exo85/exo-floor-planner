import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import type { Circuit, Plan } from "../core/types.ts";
import { circuitColor, isData, placeNameAt, type WiringItem } from "../core/wiring.ts";
import type { Spot } from "../core/locate.ts";
import { problemOf } from "../core/device-state.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { problemName, valueText } from "../data/names.ts";
import { t } from "../i18n/wiring.ts";
import { icon, iconPath } from "../ui/icons.ts";
import { Menus, modernMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { iconOf } from "./marks.ts";
import { circuitName, itemInRoom } from "./names.ts";
import type { WiringTab } from "./wiring-layer.ts";

/** What stands out on the plan. An item also chooses its breaker. */
export interface WiringChoice {
  readonly circuit: string | null;
  readonly item: string | null;
}

const TABS: readonly WiringTab[] = ["power", "switches", "data"];

/**
 * All breakers with what hangs on them, all switches with what they turn on, and the network.
 * It only shows: nothing can be switched here.
 *
 * @fires wiring-closed
 * @fires wiring-tab with a `WiringTab`
 * @fires wiring-choice with a `WiringChoice`
 */
export class ExoWiringPanel extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) plan!: Plan;
  /** On all floors. */
  @property({ attribute: false }) items: readonly WiringItem[] = [];
  /** Where the network comes from. */
  @property({ attribute: false }) hub: Spot | null = null;
  @property({ attribute: false }) tab: WiringTab = "power";
  @property({ attribute: false }) choice: WiringChoice = { circuit: null, item: null };
  @property({ type: Boolean, reflect: true }) dark = false;

  private tell<T>(name: string, detail?: T): void {
    this.dispatchEvent(new CustomEvent(name, { detail }));
  }

  private choose(choice: WiringChoice): void {
    this.tell("wiring-choice", choice);
  }

  private nameOf(item: WiringItem): string {
    return itemInRoom(this.hass, this.plan, item);
  }

  protected override updated(): void {
    this.renderRoot.querySelector("[aria-expanded=true]")?.scrollIntoView({ block: "nearest" });
  }

  override render(): TemplateResult {
    const { tab } = this;
    const isAdmin = this.hass.user?.is_admin === true;
    return html`<section aria-label=${t("title")}>
      <header>
        <h2>${t("title")}</h2>
        <button
          type="button"
          class="icon-button"
          title=${t("close")}
          aria-label=${t("close")}
          @click=${() => this.tell("wiring-closed")}
        >
          ${icon("close")}
        </button>
      </header>
      <div class="tabs" role="group" aria-label=${t("tabs")}>
        ${TABS.map(
          (id) =>
            html`<button
              type="button"
              aria-pressed=${id === tab}
              @click=${() => this.tell("wiring-tab", id)}
            >
              ${t(`tab.${id}`)}
            </button>`,
        )}
      </div>
      ${this.renderChosen()}
      ${
        tab === "power"
          ? this.renderBreakers()
          : tab === "switches"
            ? this.renderSwitches()
            : this.renderData()
      }
      <p class="safety">${t("safety")}</p>
      ${isAdmin ? html`<p class="quiet">${t("admin_hint")}</p>` : nothing}
    </section>`;
  }

  /** What somebody has tapped on the plan. */
  private renderChosen(): TemplateResult | typeof nothing {
    const { plan, items, choice } = this;
    const item = items.find((i) => i.id === choice.item);
    if (!item) return nothing;
    const switches = items.filter((i) => i.controls.includes(item.ref));
    const circuit = plan.circuits.find((c) => c.id === item.circuitId);
    const from = this.hubName;
    return html`<div class="chosen" role="status" aria-label=${t("chosen")}>
      <b>${iconPath(iconOf(item))}${this.nameOf(item)}</b>
      <dl>
        ${
          isData(item.kind)
            ? from
              ? html`<dt>${t("comes_from")}</dt>
                  <dd>${from}</dd>`
              : nothing
            : html`<dt>${t("hangs_on")}</dt>
                <dd>${circuit ? circuitName(circuit) : t("unknown_breaker")}</dd>`
        }
        ${
          item.kind === "switch"
            ? html`<dt>${t("turns_on")}</dt>
                <dd>${this.lampsOf(item)}</dd>`
            : nothing
        }
        ${
          switches.length > 0
            ? html`<dt>${t("switched_by")}</dt>
                <dd>${switches.map((s) => this.nameOf(s)).join(", ")}</dd>`
            : nothing
        }
      </dl>
      <button type="button" class="all" @click=${() => this.choose({ circuit: null, item: null })}>
        ${t("show_all")}
      </button>
    </div>`;
  }

  private lampsOf(item: WiringItem): string {
    const lamps = this.items.filter((i) => item.controls.includes(i.ref));
    return lamps.length > 0 ? lamps.map((l) => this.nameOf(l)).join(", ") : t("turns_on_nothing");
  }

  // -------------------------------------------------------------------------------------
  // Breakers

  private renderBreakers(): TemplateResult {
    const { plan, items } = this;
    const free = items.filter((i) => i.circuitId === null && !isData(i.kind));
    return html`${
      plan.circuits.length === 0
        ? html`<p class="quiet">${t("no_breakers")}</p>`
        : html`<ul>
            ${plan.circuits.map((c) => this.renderBreaker(c))}
          </ul>`
    }
    ${
      free.length > 0
        ? html`<h3>${t("without")}</h3>
            <p class="quiet">${t("without_text")}</p>
            <ul>
              ${free.map((i) => this.renderItem(i))}
            </ul>`
        : nothing
    }`;
  }

  private renderBreaker(circuit: Circuit): TemplateResult {
    const { choice, plan } = this;
    const fed = this.items.filter((i) => i.circuitId === circuit.id);
    // What has no place on the plan still hangs on it.
    const placed = new Set(fed.map((i) => i.ref));
    const count = fed.length + circuit.entities.filter((e) => !placed.has(e)).length;
    const isOpen = choice.circuit === circuit.id;
    const name = circuitName(circuit);
    const { text, isOff } = this.stateOf(circuit);
    const details = [
      circuit.amps ? t("amps", { amps: circuit.amps }) : "",
      circuit.rcd,
      count === 0 ? t("nothing") : count === 1 ? t("thing") : t("things", { count }),
    ].filter(Boolean);
    return html`<li>
      <button
        type="button"
        class="row"
        aria-expanded=${isOpen}
        title=${t("show_breaker", { name })}
        @click=${() => this.choose({ circuit: isOpen ? null : circuit.id, item: null })}
      >
        <i style=${`background:${circuitColor(plan, circuit.id)}`}></i>
        <span><b>${name}</b><small>${details.join(" · ")}</small></span>
        <em class=${isOff ? "off" : ""}>${text}</em>
      </button>
      ${
        isOpen && fed.length > 0
          ? html`<ul class="inner">
              ${fed.map((i) => this.renderItem(i))}
            </ul>`
          : nothing
      }
    </li>`;
  }

  private stateOf({ entity }: Circuit): { text: string; isOff: boolean } {
    if (!entity) return { text: "", isOff: false };
    const { hass } = this;
    const state = hass.states[entity];
    const problem = problemOf(state);
    if (problem) return { text: problemName(problem), isOff: false };
    if (state!.state === "on" || state!.state === "off") {
      const isOff = state!.state === "off";
      return { text: t(isOff ? "off" : "on"), isOff };
    }
    return { text: valueText(hass, state!), isOff: false };
  }

  private renderItem(item: WiringItem, more = ""): TemplateResult {
    return html`<li>
      <button
        type="button"
        class="row item"
        aria-pressed=${this.choice.item === item.id}
        @click=${() => this.choose({ circuit: item.circuitId, item: item.id })}
      >
        ${iconPath(iconOf(item))}
        <span>${this.nameOf(item)}${more ? html`<small>${more}</small>` : nothing}</span>
      </button>
    </li>`;
  }

  // -------------------------------------------------------------------------------------
  // Switches and network

  private renderSwitches(): TemplateResult {
    const switches = this.items.filter((i) => i.kind === "switch");
    if (switches.length === 0) return html`<p class="quiet">${t("no_switches")}</p>`;
    return html`<ul>
      ${switches.map((s) => this.renderItem(s, `${t("turns_on")}: ${this.lampsOf(s)}`))}
    </ul>`;
  }

  private get hubName(): string {
    const { hub, plan } = this;
    if (!hub) return "";
    const floor = plan.floors.find((f) => f.id === hub.floorId)!;
    return [placeNameAt(floor, hub.at), plan.floors.length > 1 ? floor.name : ""]
      .filter(Boolean)
      .join(", ");
  }

  private renderData(): TemplateResult {
    const lines = this.items.filter((i) => isData(i.kind));
    if (lines.length === 0) return html`<p class="quiet">${t("no_data")}</p>`;
    return html`<p class="quiet">
        ${this.hub ? t("data_from", { name: this.hubName }) : t("no_hub")}
      </p>
      <ul>
        ${lines.map((i) => this.renderItem(i))}
      </ul>`;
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
        margin: 14px 0 0;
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
      .safety {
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
      .tabs {
        display: flex;
        margin-bottom: 10px;
        overflow: hidden;
        border: 1px solid var(--ph-line);
        border-radius: 12px;
      }
      button {
        border: none;
        background: none;
        color: inherit;
        font: inherit;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .tabs button {
        flex: 1;
        min-height: 44px;
        padding: 0 4px;
      }
      .tabs button[aria-pressed="true"] {
        background: var(--ph-line);
        font-weight: 600;
      }
      .row {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        min-height: 48px;
        padding: 5px 0;
        text-align: start;
      }
      .row i {
        flex: none;
        width: 14px;
        height: 14px;
        border-radius: 4px;
      }
      .row > span {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      b {
        font-weight: 500;
      }
      .row b {
        display: block;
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
        font-variant-numeric: tabular-nums;
      }
      em.off {
        padding: 2px 8px;
        border: 1.5px solid currentColor;
        border-radius: 10px;
        font-weight: 600;
      }
      .item {
        min-height: 44px;
      }
      .item[aria-pressed="true"] {
        font-weight: 600;
      }
      .item svg,
      .chosen svg {
        flex: none;
        width: 20px;
        height: 20px;
        fill: currentColor;
      }
      .inner {
        margin: 0 0 8px 6px;
        padding-left: 14px;
        border-left: 2px solid var(--ph-line);
      }
      .chosen {
        margin-bottom: 10px;
        padding: 10px 12px 2px;
        border: 1.5px solid var(--ph-accent);
        border-radius: 12px;
      }
      .chosen b {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      dl {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: 4px 12px;
        margin: 8px 0 0;
        font-size: 13px;
      }
      dt {
        color: var(--ph-text-2);
      }
      dd {
        margin: 0;
        overflow-wrap: anywhere;
      }
      .all {
        min-height: 44px;
        padding: 0;
        color: var(--ph-accent);
        font-weight: 500;
      }
      button:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: 2px;
      }
    `,
    modernMenus,
  ];
}
