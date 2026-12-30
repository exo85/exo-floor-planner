/** A button above the plan whose window is a list of places, and the ring around the chosen one. */
import {
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import type { PlaceInHome } from "../core/find.ts";
import type { Plan } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { t } from "../i18n/index.ts";
import { iconPath } from "../ui/icons.ts";
import type { Pin } from "./plan-view.ts";

/** Long enough to look up from the list. */
const RING_MS = 8000;

export interface FindHost {
  onOpen(): void;
  onProblem(): void;
  onPlace(place: PlaceInHome): void;
}

/** "Where is…?" and "What happened" are such windows. */
export interface PlaceWindow extends HTMLElement {
  hass: HomeAssistant;
  plan: Plan;
  dark: boolean;
  /** Somebody has opened it. */
  start(): void;
}

export interface PlaceList {
  readonly id: string;
  readonly icon: string;
  readonly label: () => string;
  readonly load: () => Promise<PlaceWindow>;
}

export class FindView implements ReactiveController {
  private readonly host: ReactiveControllerHost & LitElement;
  private readonly around: FindHost;
  private readonly list: PlaceList;
  private window: PlaceWindow | null = null;
  private opened = false;
  private ring: PlaceInHome | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private isShown = false;
  private plan: Plan | null = null;
  private hass?: HomeAssistant;

  constructor(host: ReactiveControllerHost & LitElement, around: FindHost, list: PlaceList) {
    this.list = list;
    this.host = host;
    this.around = around;
    host.addController(this);
  }

  hostDisconnected(): void {
    this.opened = false;
    this.clear();
  }

  private clear(): void {
    clearTimeout(this.timer);
    this.ring = null;
  }

  get isOpen(): boolean {
    return this.isShown && this.opened && this.window !== null;
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.host.requestUpdate();
  }

  follow(hass: HomeAssistant | undefined): void {
    this.hass = hass;
    if (hass && this.window && this.opened) this.window.hass = hass;
  }

  prepare(hass: HomeAssistant | undefined, plan: Plan, isShown: boolean): void {
    this.hass = hass;
    this.plan = plan;
    this.isShown = isShown;
    this.fill();
  }

  private fill(): void {
    if (!this.window || !this.hass || !this.plan) return;
    this.window.hass = this.hass;
    this.window.plan = this.plan;
  }

  get pins(): readonly Pin[] {
    const { ring } = this;
    // A room is shown as large as possible, and needs no ring.
    if (!ring || ring.kind === "room") return [];
    const { key, floorId, at, z } = ring;
    return [{ id: `${this.list.id}:${key}`, floorId, at, z, text: "", label: t("find.here") }];
  }

  private readonly choose = (event: Event): void => {
    const place = (event as CustomEvent<PlaceInHome>).detail;
    this.clear();
    this.ring = place;
    this.timer = setTimeout(() => {
      this.ring = null;
      this.host.requestUpdate();
    }, RING_MS);
    this.around.onPlace(place);
    this.host.requestUpdate();
  };

  private async open(): Promise<void> {
    this.around.onOpen();
    this.opened = true;
    this.host.requestUpdate();
    try {
      if (!this.window) {
        const window = await this.list.load();
        if (!this.window) {
          window.addEventListener("place-chosen", this.choose);
          window.addEventListener("window-closed", () => this.close());
          this.window = window;
          this.fill();
        }
      }
      this.host.requestUpdate();
      await this.host.updateComplete;
      this.window.start();
    } catch (error) {
      console.warn("Exo Floor Planner: a window could not be loaded.", error);
      this.opened = false;
      this.around.onProblem();
      this.host.requestUpdate();
    }
  }

  renderChip(): TemplateResult | typeof nothing {
    if (!this.isShown || !this.hass) return nothing;
    const label = this.list.label();
    return html`<button
      type="button"
      class="heat-chip"
      title=${label}
      aria-label=${label}
      aria-pressed=${this.opened}
      @click=${() => (this.opened ? this.close() : void this.open())}
    >
      ${iconPath(this.list.icon)}
    </button>`;
  }

  renderPanel(isDark: boolean, colors: unknown): TemplateResult | typeof nothing {
    if (this.window) this.window.dark = isDark;
    return this.isOpen ? html`<div class="side" style=${colors}>${this.window}</div>` : nothing;
  }
}
