import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { styleMap } from "lit/directives/style-map.js";
import { statesChanged } from "../core/device-state.ts";
import { onlyRooms, withoutSurroundings } from "../core/part.ts";
import type { Floor, Plan } from "../core/types.ts";
import type { QuarterTurn } from "../core/view.ts";
import { fireEvent } from "../data/actions.ts";
import { readSettings, writeSettings } from "../data/device-settings.ts";
import type { HomeAssistant } from "../data/hass.ts";
import type { Access } from "../data/plan-client.ts";
import { hassFor, NO_LIMITS } from "../data/rights.ts";
import { PlanController } from "../data/plan-controller.ts";
import { menusChanged } from "../ui/menus.ts";
import { t } from "../i18n/index.ts";
import { icon } from "../ui/icons.ts";
import { Speech } from "../ui/speech.ts";
import { showAccent } from "../ui/accent.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { stageVars, type ExoPlanView } from "../view/plan-view.ts";
import { switchStyles } from "../view/styles.ts";
import { ViewSwitch, type ShownPlan } from "../view/view-switch.ts";
import { checkConfig, type ExoCardConfig } from "./config.ts";
import { Dimmer } from "./dimmer.ts";

/** A wall tablet goes back to the start when nobody touches it for this long. */
const KIOSK_REST_MS = 2 * 60 * 1000;
/** The button that brings back Home Assistant is there for so long after a touch. */
const WAY_OUT_MS = 8_000;

export class ExoCard extends LitElement {
  @state() private config?: ExoCardConfig;
  /** Only replaced when something on this card changed. */
  @state() private shown?: HomeAssistant;
  @state() private floorId: string | null = null;
  @state() private roomId: string | null = null;
  @state() private turned: QuarterTurn | null = null;
  /** In full screen, somebody wants to see the menu of Home Assistant for a while. */
  @state() private hasLeft = false;
  @state() private showsWayOut = false;
  private entered = false;
  private wayOutTimer: ReturnType<typeof setTimeout> | undefined;
  private isPreview = false;

  /** The newest one, for actions. */
  /** From Home Assistant, and without what this person may not see. */
  private all?: HomeAssistant;
  private latest?: HomeAssistant;
  private takenFor?: Access;
  private readonly planner = new PlanController(this);
  private readonly switch = new ViewSwitch(this);
  private readonly speech = new Speech(this, () => this.take());
  /** The plan with only the chosen rooms. Kept, so that it is the same object every time. */
  private cropped: { of: Plan; key: string; plan: Plan } | null = null;
  private readonly dimmer = new Dimmer(this, () => ({
    hass: this.all,
    config: this.isPreview ? undefined : this.config,
    isUrgent: this.switch.isUrgent(this.plan, this.latest),
  }));
  private restTimer: ReturnType<typeof setTimeout> | undefined;

  /** The form in the dashboard. Only loaded when somebody opens it. */
  static async getConfigElement(): Promise<HTMLElement> {
    const { editorTexts } = await import("./card-editor.ts");
    await editorTexts();
    return document.createElement("exo-floor-planner-card-editor");
  }

  static getStubConfig(): Omit<ExoCardConfig, "type"> {
    return {};
  }

  setConfig(config: ExoCardConfig): void {
    checkConfig(config);
    if (config.floor !== this.config?.floor) this.floorId = null;
    this.config = config;
    if (config.menus) this.dataset["menus"] = config.menus;
    else delete this.dataset["menus"];
    menusChanged();
  }

  getCardSize(): number {
    return 8;
  }

  getGridOptions(): Record<string, number | string> {
    return { columns: 12, rows: 8, min_columns: 6, min_rows: 4 };
  }

  get hass(): HomeAssistant | undefined {
    return this.all;
  }

  /** Home Assistant sets this many times per second. Most changes are not for us. */
  set hass(hass: HomeAssistant | undefined) {
    this.all = hass;
    this.take();
  }

  /** Home Assistant sets it while somebody changes the dashboard. */
  get preview(): boolean {
    return this.isPreview;
  }

  set preview(value: boolean) {
    this.isPreview = value;
    this.requestUpdate();
  }

  private get isFull(): boolean {
    const { kiosk = false, full_screen = false } = this.config ?? {};
    return kiosk && full_screen && !this.isPreview && !this.hasLeft;
  }

  private take(): void {
    const hass = this.speech.follow(hassFor(this.all, this.access));
    // Until the texts of another language are there, everything stays as it is.
    if (this.all && !hass) return;
    this.latest = hass;
    this.switch.follow(hass);
    const { shown, floor, plan, roomId } = this;
    if (
      !hass ||
      !shown ||
      shown.connection !== hass.connection ||
      shown.themes?.darkMode !== hass.themes?.darkMode ||
      shown.language !== hass.language ||
      shown.entities !== hass.entities ||
      shown.user?.is_admin !== hass.user?.is_admin ||
      (floor &&
        statesChanged(shown.states, hass.states, this.switch.watched(plan, floor, roomId, hass)))
    ) {
      this.shown = hass;
    }
  }

  private get access(): Access {
    const { status } = this.planner;
    return status.kind === "ready" ? status.loaded.access : NO_LIMITS;
  }

  private get plan(): Plan | null {
    const { status } = this.planner;
    if (status.kind !== "ready") return null;
    const { plan } = status.loaded;
    const { rooms = [], floor, surroundings } = this.config ?? {};
    const hidden = surroundings === "hidden";
    if (rooms.length === 0 && !hidden) return plan;
    const key = [hidden, floor, ...rooms].join();
    if (this.cropped?.of !== plan || this.cropped.key !== key) {
      const floors = rooms.length
        ? [onlyRooms(this.firstFloor(plan), rooms)]
        : plan.floors.map(withoutSurroundings);
      this.cropped = { of: plan, key, plan: { ...plan, floors } };
    }
    return this.cropped.plan;
  }

  private get floor(): Floor | null {
    const { plan } = this;
    return plan && (plan.floors.find((f) => f.id === this.floorId) ?? this.firstFloor(plan));
  }

  private firstFloor({ floors }: Plan): Floor {
    return (
      floors.find((f) => f.id === this.config?.floor) ??
      // The floor at street level.
      [...floors].sort((a, b) => Math.abs(a.elevation) - Math.abs(b.elevation))[0]!
    );
  }

  protected override willUpdate(_changed: PropertyValues): void {
    showAccent(this.shown?.themes?.darkMode ?? false);
    this.planner.configure(this.shown?.connection, this.config?.plan);
    if (this.takenFor !== this.access) {
      this.takenFor = this.access;
      this.take();
    }
    // States can be newer than what is shown when another floor or plan appears.
    const { floor, plan, latest, shown, roomId } = this;
    if (floor && latest && shown && shown !== latest) {
      const watched = this.switch.watched(plan, floor, roomId, latest);
      if (statesChanged(shown.states, latest.states, watched)) this.shown = latest;
    }
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener("pointerdown", this.onTouched);
    this.addEventListener("keydown", this.onTouched);
    this.addEventListener("click", this.onClicked);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener("pointerdown", this.onTouched);
    this.removeEventListener("keydown", this.onTouched);
    this.removeEventListener("click", this.onClicked);
    clearTimeout(this.restTimer);
    clearTimeout(this.wayOutTimer);
    this.showsWayOut = false;
    this.hasLeft = false;
    this.leaveBrowser();
  }

  private readonly onTouched = (): void => {
    clearTimeout(this.restTimer);
    if (!this.config?.kiosk) return;
    this.dimmer.touch();
    clearTimeout(this.wayOutTimer);
    this.showsWayOut = this.isFull;
    this.wayOutTimer = setTimeout(() => {
      this.showsWayOut = false;
    }, WAY_OUT_MS);
    this.restTimer = setTimeout(() => {
      this.floorId = null;
      this.roomId = null;
      this.hasLeft = false;
      this.switch.closeWindows();
      void this.updateComplete.then(() => this.view?.home());
    }, KIOSK_REST_MS);
  };

  /** Tablets can also hide the bars of the browser, but only while somebody touches them. */
  private readonly onClicked = (event: Event): void => {
    const page = document.documentElement;
    if (!this.isFull || document.fullscreenElement || !matchMedia("(pointer: coarse)").matches) {
      return;
    }
    if (event.composedPath().some((e) => e instanceof Element && e.matches(".way-out"))) return;
    // Not every browser can, and some do not want to.
    void page
      .requestFullscreen?.()
      .then(() => (this.entered = true))
      .catch(() => false);
  };

  private leaveBrowser(): void {
    if (this.entered && document.fullscreenElement) void document.exitFullscreen();
    this.entered = false;
  }

  private readonly leave = (): void => {
    this.hasLeft = true;
    this.showsWayOut = false;
    this.leaveBrowser();
  };

  private get view(): ExoPlanView | null {
    return this.renderRoot.querySelector("exo-floor-planner-view-2d, exo-floor-planner-view-3d");
  }

  override render(): TemplateResult {
    return html`<ha-card class=${classMap({ full: this.isFull })}>
      ${this.config && this.shown ? this.renderContent() : nothing}
      ${
        this.isFull
          ? html`<button
              type="button"
              class=${classMap({ "way-out": true, visible: this.showsWayOut })}
              @click=${this.leave}
            >
              ${t("card.leave_full_screen")}
            </button>`
          : nothing
      }
      ${this.dimmer.render()}
    </ha-card>`;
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
    const { config } = this;
    const kiosk = config?.kiosk ?? false;
    const shown = this.switch.dress(
      {
        planId,
        plan,
        floor,
        hass: this.shown,
        dark: this.shown?.themes?.darkMode ?? false,
        wholeGarden: config?.surroundings === "all",
        theme: config?.theme ?? null,
        themeNight: config?.theme_night ?? null,
        daytime: config?.daytime ?? null,
        roomId: this.roomId,
        rotation: this.rotation,
        scrollPage: true,
        option: config?.view ?? "2d",
        canSwitch: !kiosk && (config?.show_view_toggle ?? true),
        showNames: config?.show_room_names ?? true,
        showDevices: config?.show_devices ?? true,
        roomPanel: config?.show_room_panel ?? true,
        camera: config?.camera ?? null,
        viewOptions: !kiosk,
        alarm: config?.show_alarm === false ? null : plan.alarm_entity,
        energy: config?.energy ?? "button",
        heatmap: config?.heatmap ?? "button",
        people: config?.people ?? "button",
        showWiring: config?.show_wiring ?? true,
        showSecurity: config?.show_security ?? true,
        showSearch: config?.show_search ?? true,
        showNews: config?.show_news ?? true,
        showWeather: config?.show_weather ?? true,
        showPlayerCards: config?.show_player_cards ?? true,
        preset: config?.preset ?? "button",
        isKiosk: kiosk,
      },
      this.access,
    );
    const manyFloors = plan.floors.length > 1 && !(kiosk && config?.floor);
    return html`
      ${
        kiosk && !manyFloors
          ? nothing
          : html`<div class="toolbar" style=${styleMap(stageVars(this.switch.paint(shown)))}>
              ${manyFloors ? this.renderFloors(shown) : html`<div class="floors"></div>`}
              ${kiosk ? nothing : this.renderButtons(shown)}
            </div>`
      }
      ${this.switch.render(shown, {
        onRoom: (roomId) => {
          this.roomId = roomId === this.roomId ? null : roomId;
        },
        onFloor: (id) => this.showFloor(id),
      })}
    `;
  }

  private renderFloors(shown: ShownPlan): TemplateResult {
    const { plan, floor } = shown;
    return html`<div class="floors" role="tablist" aria-label=${t("view.floors")}>
      ${plan.floors.map(
        (f) =>
          html`<button
            type="button"
            role="tab"
            aria-selected=${f.id === floor.id}
            @click=${() => this.showFloor(f.id)}
          >
            ${f.name}${this.switch.renderMark(shown, f.id)}
          </button>`,
      )}
    </div>`;
  }

  private renderButtons(shown: ShownPlan): TemplateResult {
    return html`${this.switch.renderButton(shown)}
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
        @click=${() => this.view?.fitNext()}
      >
        ${icon("fit")}
      </button>`;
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
    history.pushState(null, "", "/exo-floor-planner");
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
        position: relative;
      }
      /* Above the menu and the header of Home Assistant, but below its windows. */
      ha-card.full {
        position: fixed;
        inset: 0;
        z-index: 7;
        height: auto;
        padding: env(safe-area-inset-top, 0) env(safe-area-inset-right, 0)
          env(safe-area-inset-bottom, 0) env(safe-area-inset-left, 0);
        border: none;
        border-radius: 0;
      }
      .way-out {
        position: absolute;
        bottom: calc(12px + env(safe-area-inset-bottom, 0px));
        inset-inline-start: 12px;
        z-index: 20;
        min-height: 44px;
        padding: 0 20px;
        border: 1px solid var(--ph-line);
        border-radius: 22px;
        background: var(--ph-surface);
        color: var(--ph-text);
        font: inherit;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        visibility: hidden;
        opacity: 0;
        transition:
          opacity 0.3s,
          visibility 0.3s;
      }
      .way-out.visible,
      .way-out:focus-visible {
        visibility: visible;
        opacity: 1;
      }
      .night {
        position: absolute;
        inset: 0;
        z-index: 100;
        background: #000;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.3s;
      }
      .night.dark {
        opacity: var(--night);
        pointer-events: auto;
        transition: opacity 3s;
      }
      .night.waking {
        pointer-events: auto;
      }
      .toolbar {
        display: flex;
        align-items: center;
        padding: 4px 4px 0 8px;
        background: var(--ph-surface);
        color: var(--ph-text);
      }
      .floors {
        display: flex;
        flex: 1;
        min-width: 0;
        gap: 4px;
        padding-inline-end: 12px;
        overflow-x: auto;
        scrollbar-width: none;
        /* Names that do not fit fade out, so one sees that there is more. */
        -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 20px), transparent);
        mask-image: linear-gradient(to right, #000 calc(100% - 20px), transparent);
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
        border: 4px solid transparent;
        padding: 0 8px;
        background: var(--ph-chosen, none) padding-box;
        color: var(--ph-on-accent, var(--ph-accent));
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
        color: var(--ph-own-on-accent, var(--text-primary-color, #fff));
        font: inherit;
        font-weight: 500;
        cursor: pointer;
      }
    `,
  ];
}
