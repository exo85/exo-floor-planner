import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { mdiMenu, mdiPencil } from "@mdi/js";
import { emptyFloor, emptyPlan } from "../core/ops.ts";
import { parsePlan } from "../core/schema.ts";
import { statesChanged } from "../core/device-state.ts";
import type { Floor, Plan } from "../core/types.ts";
import { fireEvent } from "../data/actions.ts";
import { isBackup } from "../data/backup.ts";
import { isSweetHome } from "../import/files.ts";
import type { HomeAssistant } from "../data/hass.ts";
import type { Access } from "../data/plan-client.ts";
import { hassFor, NO_LIMITS } from "../data/rights.ts";
import { toApiError } from "../data/plan-client.ts";
import { PlanController } from "../data/plan-controller.ts";
import type { ExoEditor } from "../editor/exo-floor-planner-editor.ts";
import { t } from "../i18n/editor.ts";
import { t as text } from "../i18n/index.ts";
import { Speech } from "../ui/speech.ts";
import { icon, iconPath } from "../ui/icons.ts";
import { showAccent } from "../ui/accent.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import type { ExoPlanView } from "../view/plan-view.ts";
import { switchStyles } from "../view/styles.ts";
import { ViewSwitch, type ShownPlan } from "../view/view-switch.ts";

/** The page in the sidebar: the plan in full size, and the editor for admins. */
export class ExoPanel extends LitElement {
  @property({ type: Boolean, reflect: true }) narrow = false;

  @state() private shown?: HomeAssistant;
  @state() private planId: string | undefined;
  @state() private floorId: string | null = null;
  @state() private roomId: string | null = null;
  @state() private editing = false;
  @state() private problem: string | null = null;
  /** Chosen on the start page. The editor reads it as soon as it is there. */
  @state() private fileToImport: File | null = null;
  /** What an import could not take over. The editor tells it. */
  @state() private left: readonly string[] = [];
  /** A backup that was chosen on the start page. */
  @state() private backup: File | null = null;

  /** From Home Assistant, and without what this person may not see. */
  private all?: HomeAssistant;
  private latest?: HomeAssistant;
  private takenFor?: Access;
  private readonly planner = new PlanController(this);
  private readonly switch = new ViewSwitch(this);
  private readonly speech = new Speech(this, () => this.take());

  get hass(): HomeAssistant | undefined {
    return this.all;
  }

  set hass(hass: HomeAssistant | undefined) {
    this.all = hass;
    this.take();
  }

  private take(): void {
    const hass = this.speech.follow(hassFor(this.all, this.access));
    // Until the texts of another language are there, everything stays as it is.
    if (this.all && !hass) return;
    this.latest = hass;
    this.switch.follow(hass);
    const { shown, floor, plan } = this;
    if (
      !hass ||
      !shown ||
      shown.connection !== hass.connection ||
      shown.themes?.darkMode !== hass.themes?.darkMode ||
      shown.language !== hass.language ||
      shown.entities !== hass.entities ||
      shown.areas !== hass.areas ||
      shown.floors !== hass.floors ||
      shown.user?.is_admin !== hass.user?.is_admin ||
      (floor &&
        statesChanged(
          shown.states,
          hass.states,
          this.switch.watched(plan, floor, this.roomId, hass),
        ))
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
    return status.kind === "ready" ? status.loaded.plan : null;
  }

  private get floor(): Floor | null {
    const { plan } = this;
    if (!plan) return null;
    return (
      plan.floors.find((f) => f.id === this.floorId) ??
      [...plan.floors].sort((a, b) => Math.abs(a.elevation) - Math.abs(b.elevation))[0]!
    );
  }

  protected override willUpdate(_changed: PropertyValues): void {
    showAccent(this.shown?.themes?.darkMode ?? false);
    this.planner.configure(this.shown?.connection, this.planId);
    if (this.takenFor !== this.access) {
      this.takenFor = this.access;
      this.take();
    }
  }

  private async edit(): Promise<void> {
    await import("../editor/index.ts");
    this.editing = true;
  }

  // -------------------------------------------------------------------------------------
  // Plans

  /** A new plan gets the floors that Home Assistant already knows. */
  private newPlan(): Plan {
    const plan = emptyPlan(t("plan.new_name"), t("floor.default_name"));
    const known = Object.values(this.latest?.floors ?? {}).sort(
      (a, b) => (a.level ?? 0) - (b.level ?? 0),
    );
    if (known.length === 0) return plan;
    const lowest = known[0]!.level ?? 0;
    const height = plan.floors[0]!.height + 0.3;
    return {
      ...plan,
      floors: known.map((f, i) => ({
        ...emptyFloor(`floor${i + 1}`, f.name),
        ha_floor_id: f.floor_id,
        // A cellar has a level below zero.
        elevation: Math.round((Math.min(0, lowest) + i) * height * 1000) / 1000,
      })),
    };
  }

  /** Starts with a file instead of an empty page. */
  private async startWithFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (isSweetHome(file)) return this.importHome(file);
    await this.create(this.newPlan());
    if (!this.editing) return;
    this.fileToImport = file;
  }

  protected override updated(): void {
    const editor = this.renderRoot.querySelector<ExoEditor>("exo-floor-planner-editor");
    if (editor && this.left.length > 0) {
      const { left } = this;
      this.left = [];
      void editor.updateComplete.then(() => editor.showLeft(left));
    }
    if (!editor || !this.fileToImport) return;
    const file = this.fileToImport;
    this.fileToImport = null;
    void editor.updateComplete.then(() => editor.importFile(file));
  }

  private async create(plan: unknown): Promise<void> {
    this.problem = null;
    try {
      const summary = await this.planner.client!.import(plan);
      this.planId = summary.id;
      this.floorId = null;
      await this.edit();
    } catch (error) {
      this.problem = t("error.general", { message: toApiError(error).message });
    }
  }

  private async importHome(file: File): Promise<void> {
    const { HomeError, openHome } = await import("../import/sweet-home.ts");
    try {
      const { plan, left } = await openHome(file, Object.values(this.hass?.areas ?? {}));
      await this.create(plan);
      if (this.editing) this.left = left;
    } catch (error) {
      if (!(error instanceof HomeError)) throw error;
      this.problem = t(error.key);
    }
  }

  private async importFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (isSweetHome(file)) return this.importHome(file);
    if (await isBackup(file)) {
      await import("../editor/index.ts");
      this.backup = file;
      return;
    }
    try {
      const data: unknown = JSON.parse(await file.text());
      const result = parsePlan(data);
      if (result.ok) await this.create(data);
      else {
        const [first] = result.problems;
        this.problem = `${t("import.title")}: ${first!.path} ${first!.message}`;
      }
    } catch {
      this.problem = t("import.not_json");
    }
  }

  // -------------------------------------------------------------------------------------
  // Rendering

  override render(): TemplateResult | typeof nothing {
    const { shown, planner, floor, plan, shownPlan } = this;
    if (!shown) return nothing;
    const { status } = planner;
    const dark = shown.themes?.darkMode ?? false;
    if (this.editing && status.kind === "ready") {
      return html`<exo-floor-planner-editor
        .hass=${this.shown}
        .client=${planner.client}
        .loaded=${status.loaded}
        .firstFloor=${floor?.id ?? null}
        .dark=${dark}
        @editor-closed=${(event: CustomEvent<{ floorId: string }>) => {
          this.editing = false;
          this.floorId = event.detail.floorId;
        }}
        @plan-chosen=${(event: CustomEvent<{ id: string | null }>) => {
          this.planId = event.detail.id ?? undefined;
          this.floorId = null;
          if (!event.detail.id) this.editing = false;
        }}
      ></exo-floor-planner-editor>`;
    }
    return html`<div class="page">
      <header>
        ${
          this.narrow
            ? html`<button
                type="button"
                class="icon-button"
                aria-label=${t("editor.menu")}
                @click=${() => fireEvent(this, "hass-toggle-menu")}
              >
                ${iconPath(mdiMenu)}
              </button>`
            : nothing
        }
        ${this.renderTitle(plan)} ${shownPlan ? this.switch.renderButton(shownPlan) : nothing}
        ${
          plan
            ? html`<button
                type="button"
                class="icon-button"
                title=${text("view.fit")}
                aria-label=${text("view.fit")}
                @click=${() => this.view?.fitNext()}
              >
                ${icon("fit")}
              </button>`
            : nothing
        }
        ${
          plan && this.access.can_edit
            ? html`<button type="button" class="edit" @click=${this.edit}>
                ${iconPath(mdiPencil)}<span>${t("editor.edit")}</span>
              </button>`
            : nothing
        }
      </header>
      ${this.renderContent(floor)}
    </div>`;
  }

  private get view(): ExoPlanView | null {
    return this.renderRoot.querySelector("exo-floor-planner-view-2d, exo-floor-planner-view-3d");
  }

  private get shownPlan(): ShownPlan | null {
    const { status } = this.planner;
    const { floor, plan, shown } = this;
    if (status.kind !== "ready" || !floor || !plan) return null;
    return this.switch.dress(
      {
        planId: status.loaded.id,
        plan,
        floor,
        hass: shown,
        dark: shown?.themes?.darkMode ?? false,
        wholeGarden: false,
        theme: null,
        themeNight: null,
        daytime: null,
        roomId: this.roomId,
        rotation: 0,
        scrollPage: false,
        option: "2d",
        canSwitch: true,
        showNames: true,
        showDevices: true,
        roomPanel: true,
        camera: null,
        viewOptions: true,
        alarm: plan.alarm_entity,
        energy: "button",
        heatmap: "button",
        people: "button",
        showWiring: true,
        showSecurity: true,
        showSearch: true,
        showNews: true,
        showWeather: true,
        showPlayerCards: true,
        preset: "button",
        isKiosk: false,
      },
      this.access,
    );
  }

  private renderTitle(plan: Plan | null): TemplateResult {
    const { plans } = this.planner;
    const { status } = this.planner;
    if (plans.length > 1) {
      const id = status.kind === "ready" ? status.loaded.id : (this.planId ?? "");
      return html`<select
        aria-label=${t("plan.title")}
        @change=${(event: Event) => {
          this.planId = (event.target as HTMLSelectElement).value;
          this.floorId = null;
        }}
      >
        ${plans.map((p) => html`<option value=${p.id} ?selected=${p.id === id}>${p.name}</option>`)}
      </select>`;
    }
    return html`<h1>${plan?.name ?? text("card.name")}</h1>`;
  }

  private renderContent(floor: Floor | null): TemplateResult {
    const { status } = this.planner;
    const { plan, shownPlan } = this;
    if (status.kind === "message") return html`<p class="message">${status.text}</p>`;
    if (status.kind === "empty") return this.renderStart();
    if (!floor || !plan || !shownPlan) {
      return html`<p class="message">${text("card.loading")}</p>`;
    }
    return html`${
      plan.floors.length > 1
        ? html`<div class="floors" role="tablist" aria-label=${text("view.floors")}>
            ${plan.floors.map(
              (f) =>
                html`<button
                  type="button"
                  role="tab"
                  aria-selected=${f.id === floor.id}
                  @click=${() => {
                    this.floorId = f.id;
                    this.roomId = null;
                  }}
                >
                  ${f.name}${this.switch.renderMark(shownPlan, f.id)}
                </button>`,
            )}
          </div>`
        : nothing
    }
    ${this.switch.render(shownPlan, {
      onRoom: (roomId) => {
        this.roomId = roomId === this.roomId ? null : roomId;
      },
      onFloor: (id) => {
        this.floorId = id;
        this.roomId = null;
      },
    })}`;
  }

  private renderStart(): TemplateResult {
    if (!this.shown?.user?.is_admin) {
      return html`<p class="message">${text("card.no_plan")} ${text("card.no_plan_user")}</p>`;
    }
    return html`<div class="start">
      <h2>${t("start.title")}</h2>
      <p>${t("start.text")}</p>
      <button type="button" class="main" @click=${() => this.create(this.newPlan())}>
        ${t("start.draw")}
      </button>
      <label class="file">
        ${t("start.import_plan")}
        <input
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp,.pdf,.dxf,.dwg,.sh3d,.sh3x"
          @change=${this.startWithFile}
        />
      </label>
      <label class="file">
        ${t("start.import")}
        <input
          type="file"
          accept="application/json,application/zip,.json,.zip,.sh3d,.sh3x"
          @change=${this.importFile}
        />
      </label>
      ${this.problem ? html`<p class="problem" role="alert">${this.problem}</p>` : nothing}
      ${
        this.backup
          ? html`<exo-floor-planner-backup
              .hass=${this.shown}
              .file=${this.backup}
              @dialog-closed=${() => {
                this.backup = null;
              }}
              @backup-restored=${(event: CustomEvent<{ ids: string[] }>) => {
                this.backup = null;
                this.planId = event.detail.ids[0];
                this.floorId = null;
              }}
            ></exo-floor-planner-backup>`
          : nothing
      }
    </div>`;
  }

  static override styles = [
    planColors,
    iconButtons,
    switchStyles,
    css`
      /* Home Assistant gives a page no height, so 100% would be nothing. */
      :host {
        display: block;
        height: calc(100vh - var(--safe-area-inset-top, 0px) - var(--safe-area-inset-bottom, 0px));
        overflow: hidden;
        background: var(--primary-background-color, #fafafa);
        color: var(--ph-text);
        font-family: var(--ha-font-family-body, Roboto, system-ui, sans-serif);
      }
      @supports (height: 100dvh) {
        :host {
          height: calc(
            100dvh - var(--safe-area-inset-top, 0px) - var(--safe-area-inset-bottom, 0px)
          );
        }
      }
      .page {
        display: flex;
        flex-direction: column;
        height: 100%;
      }
      header {
        display: flex;
        flex: none;
        align-items: center;
        height: 56px;
        padding: 0 12px;
        border-bottom: 1px solid var(--ph-line);
        background: var(--app-header-background-color, var(--ph-surface));
        color: var(--app-header-text-color, var(--ph-text));
      }
      h1,
      select {
        flex: 1;
        min-width: 0;
        margin: 0 8px;
        overflow: hidden;
        font-size: 20px;
        font-weight: 400;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      select {
        flex: 0 1 auto;
        height: 44px;
        margin-inline-end: auto;
        border: none;
        background: none;
        color: inherit;
        font-family: inherit;
      }
      .edit,
      .main,
      .file {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        min-height: 44px;
        padding: 0 20px;
        border: none;
        border-radius: 22px;
        background: var(--ph-accent);
        color: var(--ph-own-on-accent, var(--text-primary-color, #fff));
        font: inherit;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
      }
      .edit svg {
        width: 20px;
        fill: currentColor;
      }
      .file {
        background: none;
        color: var(--ph-accent);
      }
      .file input {
        position: absolute;
        width: 1px;
        height: 1px;
        opacity: 0;
      }
      .file:focus-within {
        outline: 2px solid var(--ph-accent);
      }
      .floors {
        display: flex;
        flex: none;
        gap: 4px;
        padding: 6px 12px 0;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .floors button {
        flex: none;
        min-height: 44px;
        padding: 0 16px;
        border: none;
        border-radius: 22px;
        background: none;
        color: var(--ph-text-2);
        font: inherit;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
      }
      .floors button[aria-selected="true"] {
        background: var(--ph-surface);
        color: var(--ph-accent);
        box-shadow: inset 0 0 0 1px var(--ph-line);
      }
      /* On a phone, the name of the plan needs the space. */
      @media (max-width: 480px) {
        .edit {
          width: 44px;
          padding: 0;
        }
        .edit span {
          position: absolute;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip-path: inset(50%);
        }
      }
      exo-floor-planner-view-2d {
        flex: 1;
        min-height: 0;
      }
      .message,
      .start {
        margin: auto;
        padding: 24px;
        text-align: center;
        color: var(--ph-text-2);
      }
      .start {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
        max-width: 420px;
      }
      .start h2 {
        margin: 0;
        font-size: 24px;
        font-weight: 500;
        color: var(--ph-text);
      }
      .start p {
        margin: 0 0 8px;
        line-height: 1.5;
      }
      .problem {
        color: var(--ph-error);
      }
    `,
  ];
}
