import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { state } from "lit/decorators.js";
import { statesChanged, watchedEntities } from "../core/device-state.ts";
import type { Floor, Plan } from "../core/types.ts";
import type { QuarterTurn } from "../core/view.ts";
import { VIEW_OPTIONS, type ViewOption } from "../core/view-choice.ts";
import { fireEvent } from "../data/actions.ts";
import { readSettings, writeSettings } from "../data/device-settings.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { PlanController } from "../data/plan-controller.ts";
import { t } from "../i18n/index.ts";
import { icon } from "../ui/icons.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import type { PlanhausPlanView } from "../view/plan-view.ts";
import { switchStyles } from "../view/styles.ts";
import { ViewSwitch, type ShownPlan } from "../view/view-switch.ts";

export interface PlanhausCardConfig {
  readonly type: string;
  /** Id of the plan. Without it, the first plan is shown. */
  readonly plan?: string;
  /** Id of the floor that is shown first. */
  readonly floor?: string;
  /** `auto` shows 3D, but not on weak devices. */
  readonly view?: ViewOption;
  /** The button that switches between 2D and 3D. On by default. */
  readonly show_view_toggle?: boolean;
}

export class PlanhausCard extends LitElement {
  @state() private config?: PlanhausCardConfig;
  /** Only replaced when something on this card changed. */
  @state() private shown?: HomeAssistant;
  @state() private floorId: string | null = null;
  @state() private roomId: string | null = null;
  @state() private turned: QuarterTurn | null = null;

  /** The newest one, for actions. */
  private latest?: HomeAssistant;
  private readonly planner = new PlanController(this);
  private readonly switch = new ViewSwitch(this);

  static getStubConfig(): Omit<PlanhausCardConfig, "type"> {
    return {};
  }

  setConfig(config: PlanhausCardConfig): void {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    for (const key of ["plan", "floor"] as const) {
      if (config[key] !== undefined && typeof config[key] !== "string") {
        throw new Error(`"${key}" must be text`);
      }
    }
    if (config.view !== undefined && !VIEW_OPTIONS.includes(config.view)) {
      throw new Error(`"view" must be one of: ${VIEW_OPTIONS.join(", ")}`);
    }
    if (config.show_view_toggle !== undefined && typeof config.show_view_toggle !== "boolean") {
      throw new Error('"show_view_toggle" must be true or false');
    }
    if (config.floor !== this.config?.floor) this.floorId = null;
    this.config = config;
  }

  getCardSize(): number {
    return 8;
  }

  getGridOptions(): Record<string, number | string> {
    return { columns: 12, rows: 8, min_columns: 6, min_rows: 4 };
  }

  get hass(): HomeAssistant | undefined {
    return this.latest;
  }

  /** Home Assistant sets this many times per second. Most changes are not for us. */
  set hass(hass: HomeAssistant | undefined) {
    this.latest = hass;
    const { shown } = this;
    const { floor } = this;
    if (
      !hass ||
      !shown ||
      shown.connection !== hass.connection ||
      shown.themes?.darkMode !== hass.themes?.darkMode ||
      shown.language !== hass.language ||
      shown.entities !== hass.entities ||
      shown.user?.is_admin !== hass.user?.is_admin ||
      (floor && statesChanged(shown.states, hass.states, this.watched(floor)))
    ) {
      this.shown = hass;
    }
  }

  private watched(floor: Floor): readonly ReadonlySet<string>[] {
    return watchedEntities(floor, this.switch.showing === "3d" ? (this.plan?.floors ?? []) : null);
  }

  private get plan(): Plan | null {
    const { status } = this.planner;
    return status.kind === "ready" ? status.loaded.plan : null;
  }

  private get floor(): Floor | null {
    const floors = this.plan?.floors;
    if (!floors?.length) return null;
    return (
      floors.find((f) => f.id === this.floorId) ??
      floors.find((f) => f.id === this.config?.floor) ??
      // The floor at street level.
      [...floors].sort((a, b) => Math.abs(a.elevation) - Math.abs(b.elevation))[0]!
    );
  }

  protected override willUpdate(_changed: PropertyValues): void {
    this.planner.configure(this.shown?.connection, this.config?.plan);
    // States can be newer than what is shown when another floor or plan appears.
    const { floor, latest, shown } = this;
    if (floor && latest && shown && shown !== latest) {
      if (statesChanged(shown.states, latest.states, this.watched(floor))) this.shown = latest;
    }
  }

  private get view(): PlanhausPlanView | null {
    return this.renderRoot.querySelector("planhaus-view-2d, planhaus-view-3d");
  }

  override render(): TemplateResult {
    return html`<ha-card>${this.config && this.shown ? this.renderContent() : nothing}</ha-card>`;
  }

  private renderContent(): TemplateResult {
    const { status } = this.planner;
    const { floor, plan } = this;
    if (status.kind === "ready" && floor && plan)
      return this.renderPlan(status.loaded.id, plan, floor);
    if (status.kind === "message") return html`<p class="message">${status.text}</p>`;
    if (status.kind === "empty") return this.renderEmpty();
    return html`<p class="message">${t("card.loading")}</p>`;
  }

  private renderEmpty(): TemplateResult {
    const admin = this.shown?.user?.is_admin;
    return html`<div class="message">
      <p>${t("card.no_plan")}</p>
      <p>${t(admin ? "card.no_plan_admin" : "card.no_plan_user")}</p>
      ${
        admin
          ? html`<button type="button" class="text-button" @click=${this.openEditor}>
              ${t("card.open_editor")}
            </button>`
          : nothing
      }
    </div>`;
  }

  private renderPlan(planId: string, plan: Plan, floor: Floor): TemplateResult {
    const shown: ShownPlan = {
      planId,
      plan,
      floor,
      hass: this.shown,
      dark: this.shown?.themes?.darkMode ?? false,
      roomId: this.roomId,
      rotation: this.rotation,
      scrollPage: true,
      option: this.config?.view ?? "2d",
      canSwitch: this.config?.show_view_toggle ?? true,
    };
    return html`
      <div class="toolbar">
        <div class="floors" role="tablist" aria-label=${t("view.floors")}>
          ${
            plan.floors.length > 1
              ? plan.floors.map(
                  (f) =>
                    html`<button
                      type="button"
                      role="tab"
                      aria-selected=${f.id === floor.id}
                      @click=${() => this.showFloor(f.id)}
                    >
                      ${f.name}
                    </button>`,
                )
              : nothing
          }
        </div>
        ${this.switch.renderButton(shown)}
        ${
          this.switch.kind(shown) === "2d"
            ? html`<button
                type="button"
                class="icon-button"
                title=${t("view.rotate")}
                aria-label=${t("view.rotate")}
                @click=${this.rotate}
              >
                ${icon("rotate")}
              </button>`
            : nothing
        }
        <button
          type="button"
          class="icon-button"
          title=${t("view.fit")}
          aria-label=${t("view.fit")}
          @click=${() => this.view?.fit()}
        >
          ${icon("fit")}
        </button>
      </div>
      ${this.switch.render(shown, (roomId) => {
        this.roomId = roomId === this.roomId ? null : roomId;
      })}
    `;
  }

  private showFloor(id: string): void {
    this.floorId = id;
    this.roomId = null;
  }

  /** Remembered on this device, because it depends on the shape of the screen. */
  private get rotation(): QuarterTurn {
    const { status } = this.planner;
    const id = status.kind === "ready" ? status.loaded.id : "";
    const saved = this.turned ?? readSettings().rotation?.[id];
    return saved === 90 || saved === 180 || saved === 270 ? saved : 0;
  }

  private readonly rotate = (): void => {
    const { status } = this.planner;
    this.turned = ((this.rotation + 90) % 360) as QuarterTurn;
    if (status.kind === "ready") {
      const { rotation } = readSettings();
      writeSettings({ rotation: { ...rotation, [status.loaded.id]: this.turned } });
    }
  };

  private readonly openEditor = (): void => {
    history.pushState(null, "", "/planhaus");
    fireEvent(window, "location-changed", { replace: false });
  };

  static override styles = [
    planColors,
    iconButtons,
    switchStyles,
    css`
      :host {
        display: block;
        height: 100%;
      }
      ha-card {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 320px;
        box-sizing: border-box;
        overflow: hidden;
      }
      .toolbar {
        display: flex;
        align-items: center;
        padding: 4px 4px 0 8px;
      }
      .floors {
        display: flex;
        flex: 1;
        min-width: 0;
        gap: 4px;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .floors::-webkit-scrollbar {
        display: none;
      }
      .floors button {
        flex: none;
        min-height: 44px;
        padding: 0 12px;
        border: none;
        border-radius: 22px;
        background: none;
        color: var(--ph-text-2);
        font: inherit;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .floors button[aria-selected="true"] {
        color: var(--ph-accent);
        box-shadow: inset 0 0 0 1px var(--ph-line);
      }
      .message {
        margin: auto;
        padding: 24px;
        text-align: center;
        color: var(--ph-text-2);
      }
      .message p {
        margin: 0 0 8px;
      }
      .text-button {
        min-height: 44px;
        padding: 0 20px;
        border: none;
        border-radius: 22px;
        background: var(--ph-accent);
        color: var(--text-primary-color, #fff);
        font: inherit;
        font-weight: 500;
        cursor: pointer;
      }
    `,
  ];
}
