/** Which preset the plan shows: the one that somebody chose, or the one that fits right now. */
import {
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import { mdiPaletteSwatchVariant } from "@mdi/js";
import { isHeatKind } from "../core/heat.ts";
import { choosePreset, toNextTime } from "../core/presets.ts";
import type { Daytime, Plan, Preset } from "../core/types.ts";
import type { ViewKind } from "../core/view-choice.ts";
import { readSettings, writeSettings } from "../data/device-settings.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { minutesAtHome } from "../data/home-time.ts";
import { t } from "../i18n/index.ts";
import type { ExoPresets } from "../presets/index.ts";
import { iconPath } from "../ui/icons.ts";
import type { ShownPlan } from "./view-switch.ts";

/** A clock can be changed, and a tablet can sleep. */
const LOOK_AGAIN = 30;

interface Shown {
  readonly planId: string;
  readonly plan: Plan;
  /** What this card starts with: `auto`, or the id of a preset. Null without presets. */
  readonly first: string | null;
  /** Whether a choice stays on this device. */
  readonly remembers: boolean;
}

export interface PresetHost {
  /** The list opens, or another preset was chosen: other windows close. */
  onOpen(): void;
  onProblem(): void;
}

export class PresetView implements ReactiveController {
  private readonly host: ReactiveControllerHost & LitElement;
  private readonly around: PresetHost;
  private hass?: HomeAssistant;
  private shown: Shown | null = null;
  private now: Preset | null = null;
  private readonly chosen = new Map<string, string>();
  /** Somebody wants the other view while this preset is shown. */
  private otherView: ViewKind | null = null;
  private otherDaytime: Daytime | null = null;
  private window: ExoPresets | null = null;
  private opened = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(host: ReactiveControllerHost & LitElement, around: PresetHost) {
    this.host = host;
    this.around = around;
    host.addController(this);
  }

  hostConnected(): void {
    // The time went on while nobody looked.
    if (this.shown) this.host.requestUpdate();
  }

  hostDisconnected(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.opened = false;
  }

  get isOpen(): boolean {
    return this.opened && this.window !== null;
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.host.requestUpdate();
  }

  /** For a tablet on the wall that nobody touches any more. */
  reset(): void {
    this.chosen.clear();
    this.host.requestUpdate();
  }

  // -------------------------------------------------------------------------------------
  // Which one

  private get choice(): string {
    const { planId, plan, first, remembers } = this.shown!;
    const saved =
      this.chosen.get(planId) ?? (remembers ? readSettings().presets?.[planId] : null) ?? first;
    return saved === "none" || plan.presets.some((p) => p.id === saved) ? saved! : "auto";
  }

  private find(): Preset | null {
    const { shown, hass } = this;
    if (!shown || shown.first === null || shown.plan.presets.length === 0) return null;
    return choosePreset(shown.plan, this.choice, hass?.states ?? {}, minutesAtHome(hass));
  }

  /** Every new state of the home comes here. The plan is only drawn when the preset changes. */
  follow(hass: HomeAssistant | undefined): void {
    if (!hass || this.hass === hass) return;
    this.hass = hass;
    if (!this.shown?.plan.presets.length) return;
    if (this.window && this.opened) this.window.hass = hass;
    if (this.find()?.id !== this.now?.id) this.host.requestUpdate();
  }

  private wait(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.host.isConnected || !this.shown || this.choice !== "auto") return;
    const minutes = toNextTime(this.shown.plan, minutesAtHome(this.hass));
    if (minutes === null) return;
    const left = Math.min(minutes, LOOK_AGAIN) * 60_000 - (Date.now() % 60_000);
    this.timer = setTimeout(() => this.host.requestUpdate(), left + 50);
  }

  /** What the card or page shows, with the preset on top of it. */
  dress(shown: ShownPlan): ShownPlan {
    const option = shown.preset;
    this.hass ??= shown.hass;
    this.shown = {
      planId: shown.planId,
      plan: shown.plan,
      first: option === "hidden" ? null : option === "button" ? "auto" : option,
      remembers: option === "button" && !shown.isKiosk,
    };
    const preset = this.find();
    if (preset?.id !== this.now?.id) this.otherView = this.otherDaytime = null;
    this.now = preset;
    this.wait();
    this.fill();
    if (!preset) return shown;
    const { theme, daytime, layer, view } = preset;
    return {
      ...shown,
      ...(theme ? { theme, themeNight: null } : {}),
      fixedDaytime: daytime && (this.otherDaytime ?? daytime),
      // A weak tablet stays in 2D, unless somebody there presses the button.
      fixedView: view && (this.otherView ?? (view === "3d" ? "auto" : "2d")),
      showNames: shown.showNames && preset.names,
      showDevices: shown.showDevices && preset.devices,
      energy: layer === "energy" && shown.energy !== "hidden" ? "always" : shown.energy,
      people: layer === "people" && shown.people !== "hidden" ? "always" : shown.people,
      heatmap: isHeatKind(layer) && shown.heatmap !== "hidden" ? layer : shown.heatmap,
      pinned: layer === "security" || layer === "wiring" ? layer : null,
    };
  }

  /** Whether the button for 2D and 3D only counts until the next preset. */
  turn(view: ViewKind): boolean {
    if (!this.now?.view) return false;
    this.otherView = view;
    return true;
  }

  /** The same for the light. */
  turnLight(daytime: Daytime): boolean {
    if (!this.now?.daytime) return false;
    this.otherDaytime = daytime;
    return true;
  }

  private choose(choice: string): void {
    const { planId, remembers } = this.shown!;
    this.chosen.set(planId, choice);
    if (remembers) {
      writeSettings({ presets: { ...readSettings().presets, [planId]: choice } });
    }
    this.opened = false;
    this.otherView = this.otherDaytime = null;
    this.around.onOpen();
    this.host.requestUpdate();
  }

  // -------------------------------------------------------------------------------------
  // The list

  private async open(): Promise<void> {
    this.around.onOpen();
    this.opened = true;
    this.host.requestUpdate();
    if (this.window) return;
    try {
      const { PRESETS_WINDOW } = await import("../presets/index.ts");
      if (this.window) return;
      const window = document.createElement(PRESETS_WINDOW) as ExoPresets;
      window.addEventListener("preset-chosen", (event) =>
        this.choose((event as CustomEvent<string>).detail),
      );
      window.addEventListener("presets-closed", () => this.close());
      this.window = window;
      this.fill();
    } catch (error) {
      console.warn("Exo Floor Planner: the presets could not be loaded.", error);
      this.opened = false;
      this.around.onProblem();
    }
    this.host.requestUpdate();
  }

  private fill(): void {
    const { window, shown, hass } = this;
    if (!window || !shown || !hass) return;
    window.hass = hass;
    window.presets = shown.plan.presets;
    window.choice = this.choice;
    window.now = this.now;
  }

  renderChip(): TemplateResult | typeof nothing {
    const { shown, now } = this;
    if (!shown || shown.first === null || shown.plan.presets.length === 0) return nothing;
    const title = t("presets.open");
    const label = now?.name ? `${title}: ${now.name}` : title;
    return html`<button
      type="button"
      class="heat-chip"
      title=${label}
      aria-label=${label}
      aria-pressed=${this.opened}
      @click=${() => (this.opened ? this.close() : void this.open())}
    >
      ${iconPath(mdiPaletteSwatchVariant)}
    </button>`;
  }

  renderPanel(isDark: boolean, colors: unknown): TemplateResult | typeof nothing {
    if (this.window) this.window.dark = isDark;
    return this.isOpen ? html`<div class="side" style=${colors}>${this.window}</div>` : nothing;
  }
}
