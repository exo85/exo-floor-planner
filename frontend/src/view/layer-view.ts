/**
 * Something that has the plan for itself while it is open: a button that shows and hides it, a
 * layer on the plan, and a window. All of it but the button is loaded when somebody opens it.
 */
import {
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import type { Floor, Plan, Point } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { iconPath } from "../ui/icons.ts";
import type { PlanOverlay } from "./plan-view.ts";

export interface LayerHost {
  onOpen(): void;
  onProblem(): void;
  onPlace(floorId: string, at: Point | readonly Point[] | null): void;
}

/** What is loaded: it draws the layer, and fills the window. */
export interface LayerDesk {
  readonly layer: PlanOverlay & { isQuiet: boolean };
  readonly window: HTMLElement;
  /** Entities that change something in it. */
  readonly watched: readonly string[];
  show(hass: HomeAssistant, plan: Plan, floor: Floor, dark: boolean): void;
  /** Nothing in it is chosen any more. */
  forget(): void;
  /** For the button of a floor. */
  count(floorId: string): number;
}

export interface LayerEvents {
  readonly onClose: () => void;
  readonly onTapped: () => void;
  readonly onPlace: (floorId: string, at: Point | readonly Point[] | null) => void;
  readonly onChoice: () => void;
}

export interface LayerShown {
  readonly plan: Plan;
  readonly floor: Floor;
  readonly dark: boolean;
  readonly isOn: boolean;
  /** A preset keeps it on the plan, also without its window. */
  readonly isPinned: boolean;
  readonly vars: Readonly<Record<string, string>>;
}

export abstract class LayerView implements ReactiveController {
  private readonly host: ReactiveControllerHost & LitElement;
  private readonly around: LayerHost;
  private hass?: HomeAssistant;
  private shown?: LayerShown;
  private opened = false;
  private desk: LayerDesk | null = null;
  private loading = false;

  protected abstract readonly icon: string;
  protected abstract readonly label: string;
  protected abstract loadDesk(events: LayerEvents): Promise<LayerDesk>;
  /** Whether this plan has anything to show. */
  protected abstract isUseful(plan: Plan, hass: HomeAssistant): boolean;

  constructor(host: ReactiveControllerHost & LitElement, around: LayerHost) {
    this.host = host;
    this.around = around;
    host.addController(this);
  }

  hostDisconnected(): void {
    this.desk = null;
    this.opened = false;
  }

  /** It is on the plan. */
  get isOpen(): boolean {
    return (this.opened || this.isPinned) && this.desk !== null;
  }

  get isWindowOpen(): boolean {
    return this.opened && this.desk !== null;
  }

  private get isPinned(): boolean {
    return this.shown?.isPinned === true && this.hasSomething;
  }

  private open(): void {
    this.around.onOpen();
    this.opened = true;
    if (this.desk) this.tell();
    else void this.load();
    this.host.requestUpdate();
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    // Without its window, nobody sees why one thing stands out.
    if (this.isPinned) this.desk?.forget();
    this.host.requestUpdate();
  }

  /** Every new state of the home comes here. The plan itself is not drawn again. */
  follow(hass: HomeAssistant | undefined): void {
    const before = this.hass;
    this.hass = hass;
    if (!hass || !this.isOpen || before === hass) return;
    if (this.desk!.watched.some((id) => before?.states[id] !== hass.states[id])) this.tell();
  }

  private async load(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    try {
      const desk = await this.loadDesk({
        onClose: () => this.close(),
        onTapped: () => {
          if (!this.opened) this.open();
        },
        onPlace: (floorId, at) => this.around.onPlace(floorId, at),
        onChoice: () => this.host.requestUpdate(),
      });
      if (!this.host.isConnected) return;
      this.desk = desk;
      this.dress();
      this.tell();
      this.host.requestUpdate();
    } catch (error) {
      console.warn(`Exo Floor Planner: "${this.label}" could not be loaded.`, error);
      if (this.opened) this.around.onProblem();
      this.close();
    } finally {
      this.loading = false;
    }
  }

  private tell(): void {
    const { hass, desk, shown } = this;
    if (hass && shown && desk && this.isOpen) desk.show(hass, shown.plan, shown.floor, shown.dark);
  }

  /** The colours of the theme. */
  private dress(): void {
    const style = Object.entries(this.shown?.vars ?? {})
      .map(([name, value]) => `${name}:${value}`)
      .join(";");
    this.desk?.layer.setAttribute("style", style);
    this.desk?.window.setAttribute("style", style);
  }

  /** Has to be called first in every rendering of the plan. */
  prepare(hass: HomeAssistant | undefined, shown: LayerShown): void {
    const before = this.shown;
    this.shown = shown;
    this.hass ??= hass;
    if (!this.hasSomething) this.opened = false;
    if (this.isPinned && !this.desk) void this.load();
    if (this.desk) this.desk.layer.isQuiet = !this.opened;
    if (!this.isOpen) return;
    this.dress();
    if (
      before?.plan !== shown.plan ||
      before.floor !== shown.floor ||
      before.dark !== shown.dark ||
      before.isPinned !== shown.isPinned
    ) {
      this.tell();
    }
  }

  private get hasSomething(): boolean {
    const { shown, hass } = this;
    return shown !== undefined && shown.isOn && !!hass && this.isUseful(shown.plan, hass);
  }

  get overlay(): PlanOverlay | null {
    return this.isOpen ? this.desk!.layer : null;
  }

  count(floorId: string): number {
    return this.isOpen ? this.desk!.count(floorId) : 0;
  }

  renderChip(): TemplateResult | typeof nothing {
    if (!this.hasSomething) return nothing;
    const { label } = this;
    return html`<button
      type="button"
      class="heat-chip"
      title=${label}
      aria-label=${label}
      aria-pressed=${this.opened}
      @click=${() => (this.opened ? this.close() : this.open())}
    >
      ${iconPath(this.icon)}
    </button>`;
  }

  renderPanel(): TemplateResult | typeof nothing {
    return this.isWindowOpen ? html`<div class="side">${this.desk!.window}</div>` : nothing;
  }
}
