import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { mdiOpenInNew } from "@mdi/js";
import {
  FLOWS_FROM,
  SOURCE_KINDS,
  energyText,
  energyUsed,
  powerText,
  type EnergyNow,
  type EnergySetup,
  type EnergyUsed,
  type Mix,
  type SourceNow,
} from "../core/energy.ts";
import { fireEvent } from "../data/actions.ts";
import { COUNT_AGAIN_MS, PERIODS, startOf, type Period } from "../data/counted.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { t, type EnergyTextKey } from "../i18n/energy.ts";
import { icon, iconPath } from "../ui/icons.ts";
import { Menus, modernMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { energyColors } from "./colors.ts";
import { TAG_ICON } from "./energy-layer.ts";
import { loadCounted } from "./questions.ts";

/** What is known about a source or device besides its numbers. */
export interface EnergyThing {
  readonly name: string;
  /** The room, or the floor. Null when it is not on the plan. */
  readonly room: string | null;
  readonly roomId: string | null;
  /** From the last five minutes, because it has no sensor for right now. */
  readonly isAverage: boolean;
}

interface Row {
  readonly id: string;
  readonly name: string;
  readonly small: string;
  readonly kwh: number | null;
  readonly watts: number | null;
  /** Can be shown on the plan. */
  readonly isPlaced: boolean;
  readonly isRest?: boolean;
}

/**
 * What the home uses, where it comes from and where it goes: now, today, and in some days.
 *
 * @fires energy-closed
 * @fires energy-show with the id of a device, to show it on the plan
 */
export class ExoEnergyPanel extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) setup!: EnergySetup;
  @property({ attribute: false }) now!: EnergyNow;
  @property({ attribute: false }) things: ReadonlyMap<string, EnergyThing> = new Map();
  @property({ type: Boolean, reflect: true }) dark = false;

  /** Cards above the devices in 3D. */
  @property({ attribute: false }) withCards = true;

  @state() private period: Period = "day";
  @state() private used: EnergyUsed | null = null;
  @state() private by: "device" | "room" = "device";

  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Counts up, so that an old answer does not replace a new one. */
  private turn = 0;

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) void this.count();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.timer);
    this.turn++;
  }

  protected override firstUpdated(): void {
    void this.count();
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("setup") && changed.get("setup")) void this.count();
  }

  private async count(): Promise<void> {
    clearTimeout(this.timer);
    const turn = ++this.turn;
    const { hass, setup, period } = this;
    const counted = await loadCounted(hass, setup, startOf(period));
    if (turn !== this.turn) return;
    this.used = energyUsed(setup, counted);
    this.timer = setTimeout(() => void this.count(), COUNT_AGAIN_MS);
  }

  private choose(period: Period): void {
    if (period === this.period) return;
    this.period = period;
    this.used = null;
    void this.count();
  }

  private readonly power = (watts: number): string => powerText(watts, this.hass.language);
  private readonly energy = (kwh: number): string => energyText(kwh, this.hass.language);
  private readonly nameOf = (id: string): string => this.things.get(id)?.name ?? id;

  // -------------------------------------------------------------------------------------
  // Rendering

  override render(): TemplateResult {
    return html`<section aria-label=${t("title")}>
      <header>
        <h2>${t("title")}</h2>
        <button
          type="button"
          class="icon-button"
          title=${t("close")}
          aria-label=${t("close")}
          @click=${() => this.dispatchEvent(new CustomEvent("energy-closed"))}
        >
          ${icon("close")}
        </button>
      </header>
      ${this.renderNow()} ${this.renderPeriod()} ${this.renderWhere()}
      ${
        this.setup.devices.length > 0
          ? html`<label class="check">
              <input
                type="checkbox"
                .checked=${this.withCards}
                @change=${(event: Event) =>
                  this.dispatchEvent(
                    new CustomEvent("energy-cards", {
                      detail: (event.target as HTMLInputElement).checked,
                    }),
                  )}
              />
              ${t("cards")}
            </label>`
          : nothing
      }
      <button type="button" class="text" @click=${this.openDashboard}>
        ${t("dashboard")} ${iconPath(mdiOpenInNew)}
      </button>
    </section>`;
  }

  private renderNow(): TemplateResult {
    const { sources, used, known } = this.now;
    const silent = sources.filter((s) => s.watts === null);
    const names = silent.map((s) => this.nameOf(s.source.id)).join(", ");
    const value = used ?? known;
    return html`${
        value === null
          ? html`<p class="quiet">${t("now_none")}</p>`
          : html`<p class="hero">
              <strong>${this.power(value)}</strong>
              <span>${t(used === null ? "now_known" : "now")}</span>
            </p>`
      }
      ${
        silent.length > 0 && used === null
          ? html`<p class="quiet">
              ${t(silent.some((s) => s.source.power) ? "now_silent" : "now_unmeasured", { names })}
            </p>`
          : nothing
      }
      <ul class="sources">
        ${SOURCE_KINDS.flatMap((kind) =>
          sources.filter((s) => s.source.kind === kind).map((s) => this.renderSource(s)),
        )}
      </ul>`;
  }

  private renderSource({ source, watts, level }: SourceNow): TemplateResult {
    const { kind, id } = source;
    const flows = watts !== null && Math.abs(watts) >= FLOWS_FROM;
    const way = (
      flows ? `way.${kind}.${watts > 0 || kind === "solar" ? "in" : "out"}` : "way.none"
    ) as EnergyTextKey;
    const small = [
      watts === null ? null : t(way),
      level === null ? null : t("level", { percent: Math.round(level) }),
      this.things.get(id)?.isAverage ? t("average") : null,
    ].filter(Boolean);
    return html`<li class=${kind}>
      ${iconPath(TAG_ICON[kind])}
      <span
        >${this.nameOf(id)}${small.length > 0 ? html`<small>${small.join(" · ")}</small>` : nothing}</span
      >
      <b>${watts === null ? html`<em>${t("no_answer")}</em>` : this.power(watts)}</b>
    </li>`;
  }

  private renderPeriod(): TemplateResult {
    const { used, setup } = this;
    return html`<div class="choice" role="group" aria-label=${t("period")}>
        ${PERIODS.map(
          (p) =>
            html`<button
              type="button"
              aria-pressed=${p === this.period}
              @click=${() => this.choose(p)}
            >
              ${t(`period.${p}`)}
            </button>`,
        )}
      </div>
      ${
        // Some people only measure devices.
        setup.sources.length === 0 && !setup.meter
          ? nothing
          : used
            ? this.renderUsed(used)
            : html`<p class="quiet">${t("counting")}</p>`
      }`;
  }

  private renderUsed({ from, to, mix, used, missing }: EnergyUsed): TemplateResult {
    const own = mix.filter((m) => m.kind !== "grid").reduce((sum, m) => sum + m.part, 0);
    const rows = [
      ...SOURCE_KINDS.map((kind) => ({ side: "from", kind, kwh: from[kind] })),
      ...(["battery", "grid"] as const).map((kind) => ({ side: "to", kind, kwh: to[kind] })),
    ].flatMap(({ side, kind, kwh }) => (kwh === null ? [] : [{ side, kind, kwh }]));
    const names = missing.map((s) => this.nameOf(s.id)).join(", ");
    return html`${
        used === null
          ? html`<p class="quiet">
              ${names && rows.length > 0 ? t("used_silent", { names }) : t("used_none")}
            </p>`
          : html`<p class="total">
              <strong>${t("used", { energy: this.energy(used) })}</strong>
              ${
                from.solar !== null && used > 0 && mix.length > 0
                  ? html`<small>${t("own", { percent: Math.round(own * 100) })}</small>`
                  : nothing
              }
            </p>`
      }
      ${this.renderMix(mix)}
      <ul class="sources plain">
        ${rows.map(
          ({ side, kind, kwh }) =>
            html`<li class=${side === "from" ? kind : "back"}>
              <i></i><span>${t(`${side}.${kind}` as EnergyTextKey)}</span>
              <b>${this.energy(kwh)}</b>
            </li>`,
        )}
      </ul>`;
  }

  /** Where the used energy comes from. The rows below have the same colours and all numbers. */
  private renderMix(mix: Mix): TemplateResult | typeof nothing {
    if (mix.length === 0) return nothing;
    const words = mix
      .map(({ kind, part }) => `${t(`source.${kind}`)} ${Math.round(part * 100)} %`)
      .join(", ");
    return html`<div class="mix" role="img" aria-label=${words}>
      ${mix.map(({ kind, part }) => html`<i class=${kind} style=${`flex-grow:${part}`}></i>`)}
    </div>`;
  }

  private renderWhere(): TemplateResult {
    const { setup, by } = this;
    if (setup.devices.length === 0) {
      return html`<h3>${t("where")}</h3>
        <p class="quiet">${t("no_devices")}</p>`;
    }
    const rows = by === "device" ? this.deviceRows() : this.roomRows();
    const most = Math.max(0, ...rows.map((r) => r.kwh ?? 0));
    const missing = setup.devices.some((d) => this.things.get(d.id)?.room === null);
    return html`<div class="where">
        <h3>${t("where")}</h3>
        <div class="choice small" role="group" aria-label=${t("where")}>
          ${(["device", "room"] as const).map(
            (b) =>
              html`<button
                type="button"
                aria-pressed=${b === by}
                @click=${() => {
                  this.by = b;
                }}
              >
                ${t(`by_${b}`)}
              </button>`,
          )}
        </div>
      </div>
      <ul class="rows">
        ${rows.map((row) => this.renderRow(row, most))}
      </ul>
      ${
        missing && by === "device" && this.hass.user?.is_admin
          ? html`<p class="quiet">${t("place_help")}</p>`
          : nothing
      }
      ${this.hass.user?.is_admin ? html`<p class="quiet">${t("supply_help")}</p>` : nothing}`;
  }

  private renderRow(row: Row, most: number): TemplateResult {
    const { kwh, watts, name } = row;
    const flows = watts !== null && watts >= FLOWS_FROM;
    const small = [row.small, flows ? this.power(watts) : null].filter(Boolean).join(" · ");
    const content = html`<span class="line">
        <span>${name}</span>
        <b
          >${kwh === null ? html`<em>${this.used ? t("no_numbers") : "…"}</em>` : this.energy(kwh)}</b
        >
      </span>
      <span class="bar"
        ><i style=${`width:${most > 0 && kwh ? Math.max(1.5, (kwh / most) * 100) : 0}%`}></i
      ></span>
      <small class=${flows ? "live" : ""}>${small}</small>`;
    return html`<li class=${row.isRest ? "rest" : ""}>
      ${
        row.isPlaced
          ? html`<button
              type="button"
              aria-label=${t("show", { name })}
              @click=${() => this.dispatchEvent(new CustomEvent("energy-show", { detail: row.id }))}
            >
              ${content}
            </button>`
          : html`<div>${content}</div>`
      }
    </li>`;
  }

  private deviceRows(): Row[] {
    const { now, used, things } = this;
    const rows = now.devices.map(({ device, own }, i): Row => {
      const thing = things.get(device.id);
      return {
        id: device.id,
        name: thing?.name ?? device.id,
        small: thing?.room ?? t("elsewhere"),
        kwh: used?.devices[i]?.own ?? null,
        watts: own,
        isPlaced: thing?.room !== null && thing !== undefined,
      };
    });
    return sorted([...rows, ...this.restRow()]);
  }

  private roomRows(): Row[] {
    const rooms = new Map<string, { name: string; names: string[]; kwh: number; watts: number }>();
    this.now.devices.forEach(({ device, own }, i) => {
      const thing = this.things.get(device.id);
      const key = thing?.roomId ?? thing?.room ?? "";
      const room = rooms.get(key) ?? {
        name: thing?.room ?? t("elsewhere"),
        names: [],
        kwh: 0,
        watts: 0,
      };
      room.names.push(thing?.name ?? device.id);
      room.kwh += this.used?.devices[i]?.own ?? 0;
      room.watts += own ?? 0;
      rooms.set(key, room);
    });
    const rows = [...rooms].map(([id, { name, names, kwh, watts }]): Row => ({
      id,
      name,
      small: names.join(", "),
      kwh: this.used ? kwh : null,
      watts,
      isPlaced: false,
    }));
    return sorted([...rows, ...this.restRow()]);
  }

  private restRow(): Row[] {
    const { rest } = this.used ?? { rest: null };
    if (rest === null && this.now.rest === null) return [];
    return [
      {
        id: "",
        name: t("rest"),
        small: "",
        kwh: rest,
        watts: this.now.rest,
        isPlaced: false,
        isRest: true,
      },
    ];
  }

  private readonly openDashboard = (): void => {
    history.pushState(null, "", "/energy");
    fireEvent(window, "location-changed", { replace: false });
  };

  static override styles = [
    planColors,
    iconButtons,
    energyColors,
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
        margin: 0;
        font-size: 14px;
        font-weight: 500;
      }
      p {
        margin: 8px 0;
        line-height: 1.45;
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      button {
        color: inherit;
        font: inherit;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      b,
      strong {
        font-weight: 500;
      }
      small {
        display: block;
        color: var(--ph-text-2);
        font-size: 12px;
        line-height: 1.4;
      }
      em {
        color: var(--ph-text-2);
        font-style: normal;
        font-weight: 400;
      }
      .quiet {
        color: var(--ph-text-2);
        font-size: 13px;
      }
      .hero {
        margin: 0 0 10px;
      }
      .hero strong {
        display: block;
        font-size: 44px;
        font-weight: 400;
        line-height: 1.1;
        letter-spacing: -0.02em;
      }
      .hero span {
        color: var(--ph-text-2);
        font-size: 13px;
      }
      .sources li {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 44px;
        border-top: 1px solid var(--ph-line);
      }
      .sources svg {
        flex: none;
        width: 24px;
        height: 24px;
        fill: currentColor;
      }
      .sources span {
        flex: 1;
        min-width: 0;
      }
      .sources b,
      .line b {
        font-variant-numeric: tabular-nums;
      }
      .sources .solar svg {
        fill: var(--energy-solar);
      }
      .sources .battery svg {
        fill: var(--energy-battery);
      }
      .sources .grid svg {
        fill: var(--energy-grid);
      }
      .sources.plain li {
        min-height: 32px;
        border: none;
      }
      .plain i {
        flex: none;
        width: 10px;
        height: 10px;
        box-sizing: border-box;
        border-radius: 3px;
      }
      .plain .solar i,
      .mix .solar {
        background: var(--energy-solar);
      }
      .plain .battery i,
      .mix .battery {
        background: var(--energy-battery);
      }
      .plain .grid i,
      .mix .grid {
        background: var(--energy-grid);
      }
      .plain .back i {
        border: 2px solid var(--ph-text-2);
      }
      .mix {
        display: flex;
        gap: 2px;
        height: 10px;
        margin: 10px 0 6px;
        overflow: hidden;
        border-radius: 4px;
      }
      .mix i {
        flex: 0 1 0;
        min-width: 3px;
      }
      .choice {
        display: flex;
        margin: 18px 0 12px;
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
        font-weight: 500;
        white-space: nowrap;
      }
      .choice button[aria-pressed="true"] {
        background: var(--ph-surface);
        color: var(--ph-text);
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
      }
      .choice.small {
        margin: 0;
      }
      .total strong {
        font-size: 18px;
      }
      .where {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin: 22px 0 6px;
      }
      .rows li > * {
        display: block;
        width: 100%;
        box-sizing: border-box;
        padding: 9px 0;
        border: none;
        background: none;
        text-align: start;
      }
      .line {
        display: flex;
        gap: 10px;
        justify-content: space-between;
      }
      .line > span {
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .line b {
        flex: none;
      }
      .bar {
        display: block;
        height: 6px;
        margin: 5px 0 3px;
        border-radius: 3px;
        background: var(--ph-line);
      }
      .bar i {
        display: block;
        height: 100%;
        border-radius: 3px;
        background: var(--ph-accent);
      }
      .rest .bar i {
        background: var(--ph-text-2);
      }
      small.live {
        color: var(--ph-text);
      }
      .check {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 44px;
        font-size: 14px;
        cursor: pointer;
      }
      .check input {
        width: 20px;
        height: 20px;
        margin: 0;
        accent-color: var(--ph-accent);
      }
      .text {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 44px;
        margin: 8px 0 0 -10px;
        padding: 0 10px;
        border: none;
        border-radius: 22px;
        background: none;
        color: var(--ph-accent);
        font-weight: 500;
      }
      .text svg {
        width: 17px;
        height: 17px;
        fill: currentColor;
      }
      button:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: 2px;
      }
    `,
    modernMenus,
  ];
}

/** The most first. What nobody measures comes last, because it is no device. */
const sorted = (rows: readonly Row[]): Row[] =>
  [...rows].sort(
    (a, b) =>
      Number(a.isRest ?? false) - Number(b.isRest ?? false) ||
      (b.kwh ?? -1) - (a.kwh ?? -1) ||
      (b.watts ?? 0) - (a.watts ?? 0),
  );
