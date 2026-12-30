/** The window of a television, a speaker or another player. Its code loads when it is opened. */
import {
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import { showMoreInfo } from "../data/actions.ts";
import type { HomeAssistant } from "../data/hass.ts";
import type { ExoMediaPanel } from "../media/index.ts";

export class MediaView implements ReactiveController {
  private readonly host: ReactiveControllerHost & LitElement;
  private hass?: HomeAssistant;
  private entityId: string | null = null;
  private panel: ExoMediaPanel | null = null;

  constructor(host: ReactiveControllerHost & LitElement) {
    this.host = host;
    host.addController(this);
  }

  hostDisconnected(): void {
    this.entityId = null;
    this.panel = null;
  }

  get isOpen(): boolean {
    return this.entityId !== null && this.panel !== null;
  }

  open(entityId: string): void {
    this.entityId = entityId;
    if (this.panel) this.tell();
    else void this.load();
    this.host.requestUpdate();
  }

  close(): void {
    if (this.entityId === null) return;
    this.entityId = null;
    this.host.requestUpdate();
  }

  /** Every new state of the home comes here. The plan itself is not drawn again. */
  follow(hass: HomeAssistant | undefined): void {
    this.hass = hass;
    this.tell();
  }

  private tell(): void {
    const { panel, entityId, hass } = this;
    if (!panel || !entityId || !hass) return;
    panel.hass = hass;
    panel.entityId = entityId;
  }

  private async load(): Promise<void> {
    try {
      const { createMediaPanel } = await import("../media/index.ts");
      if (!this.host.isConnected || this.panel) return;
      this.panel = createMediaPanel(() => this.close());
      this.tell();
    } catch (error) {
      console.warn("Exo Floor Planner: the player could not be loaded.", error);
      // The dialog of Home Assistant can do the same.
      if (this.entityId) showMoreInfo(this.host, this.entityId);
      this.entityId = null;
    }
    this.host.requestUpdate();
  }

  renderPanel(dark: boolean, colors: unknown): TemplateResult | typeof nothing {
    if (!this.isOpen) return nothing;
    this.panel!.dark = dark;
    return html`<div class="side" style=${colors}>${this.panel}</div>`;
  }
}
