/** The electrical installation on a plan: a button that shows and hides it, and its window. */
import {
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import { mdiFlashOutline } from "@mdi/js";
import type { Floor, Plan, Point } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { t } from "../i18n/index.ts";
import { iconPath } from "../ui/icons.ts";
import type { WiringDesk } from "../wiring/index.ts";
import type { PlanOverlay } from "./plan-view.ts";

interface WiringHost {
  onOpen(): void;
  onProblem(): void;
  onPlace(floorId: string, at: Point | null): void;
}

interface Shown {
  readonly plan: Plan;
  readonly floor: Floor;
  readonly dark: boolean;
  readonly isOn: boolean;
  readonly vars: Readonly<Record<string, string>>;
}

export class WiringView implements ReactiveController {
  private readonly host: ReactiveControllerHost & LitElement;
  private readonly around: WiringHost;
  private hass?: HomeAssistant;
  private shown?: Shown;
  private opened = false;
  private desk: WiringDesk | null = null;
  private loading = false;

  constructor(host: ReactiveControllerHost & LitElement, around: WiringHost) {
    this.host = host;
    this.around = around;
    host.addController(this);
  }

  hostDisconnected(): void {
    this.desk = null;
    this.opened = false;
  }

  get isOpen(): boolean {
    return this.opened && this.desk !== null;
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
      const { WiringDesk } = await import("../wiring/index.ts");
      if (!this.host.isConnected) return;
      this.desk = new WiringDesk({
        onClose: () => this.close(),
        onPlace: (floorId, at) => this.around.onPlace(floorId, at),
        onChoice: () => this.host.requestUpdate(),
      });
      this.dress();
      this.tell();
      this.host.requestUpdate();
    } catch (error) {
      console.warn("Exo Floor Planner: the electrical installation could not be loaded.", error);
      if (this.opened) this.around.onProblem();
      this.close();
    } finally {
      this.loading = false;
    }
  }

  private tell(): void {
    const { hass, desk, shown } = this;
    if (hass && shown && desk && this.opened) desk.show(hass, shown.plan, shown.floor, shown.dark);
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
  prepare(hass: HomeAssistant | undefined, shown: Shown): void {
    const before = this.shown;
    this.shown = shown;
    this.hass ??= hass;
    if (!this.hasSomething) this.opened = false;
    if (!this.isOpen) return;
    this.dress();
    if (before?.plan !== shown.plan || before.floor !== shown.floor || before.dark !== shown.dark) {
      this.tell();
    }
  }

  /** Without a breaker or a socket there is nothing to open. */
  private get hasSomething(): boolean {
    const { shown } = this;
    return (
      shown !== undefined &&
      shown.isOn &&
      (shown.plan.circuits.length > 0 || shown.plan.floors.some((f) => f.wiring.length > 0))
    );
  }

  get overlay(): PlanOverlay | null {
    return this.isOpen ? this.desk!.layer : null;
  }

  /** How much of the chosen breaker is on a floor. */
  count(floorId: string): number {
    return this.isOpen ? this.desk!.count(floorId) : 0;
  }

  renderChip(): TemplateResult | typeof nothing {
    if (!this.hasSomething || !this.hass) return nothing;
    const label = t("wiring.open");
    return html`<button
      type="button"
      class="heat-chip wiring-chip"
      title=${label}
      aria-label=${label}
      aria-pressed=${this.opened}
      @click=${() => (this.opened ? this.close() : this.open())}
    >
      ${iconPath(mdiFlashOutline)}
    </button>`;
  }

  renderPanel(): TemplateResult | typeof nothing {
    return this.isOpen ? html`<div class="side">${this.desk!.window}</div>` : nothing;
  }
}
