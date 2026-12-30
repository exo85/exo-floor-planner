/** The window of a player and the cards on the plan. Their code loads when something plays. */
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
import { isPlaying } from "../core/media.ts";
import { shownDevices } from "../core/plates.ts";
import type { Floor } from "../core/types.ts";
import type { ExoMediaPanel, ExoPlayerCards } from "../media/index.ts";
import { chipBoxes } from "./chip-boxes.ts";

export class MediaView implements ReactiveController {
  private readonly host: ReactiveControllerHost & LitElement;
  private hass?: HomeAssistant;
  private entityId: string | null = null;
  private panel: ExoMediaPanel | null = null;
  private players: ExoPlayerCards | null = null;
  private loading = false;
  /** There is no second try for the cards: the titles next to the buttons are enough. */
  private failed = false;

  constructor(host: ReactiveControllerHost & LitElement) {
    this.host = host;
    host.addController(this);
  }

  hostDisconnected(): void {
    this.entityId = null;
    this.panel = null;
    this.players = null;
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
    const { panel, players, entityId, hass } = this;
    if (players && hass) players.hass = hass;
    if (!panel || !entityId || !hass) return;
    panel.hass = hass;
    panel.entityId = entityId;
  }

  /** The cards for what plays on this floor. */
  cards(hass: HomeAssistant | undefined, floor: Floor, dark: boolean): ExoPlayerCards | null {
    this.hass ??= hass;
    const { players } = this;
    if (players) players.dark = dark;
    else if (!this.failed && hass) {
      const some = shownDevices(floor).some(({ entity_id: id }) => {
        const state = id.startsWith("media_player.") ? hass.states[id] : undefined;
        return isPlaying(state) || state?.state === "paused";
      });
      if (some) void this.load();
    }
    return players;
  }

  private async load(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    try {
      const { createMediaPanel, createPlayerCards } = await import("../media/index.ts");
      if (!this.host.isConnected || this.panel) return;
      this.panel = createMediaPanel(() => this.close());
      const players = createPlayerCards();
      players.covered = () => {
        // In 3D, there is one more button on the plan.
        const more = (players.getRootNode() as ParentNode).querySelectorAll(".stage .controls");
        return chipBoxes(this.host, players, more);
      };
      this.players = players;
      this.tell();
    } catch (error) {
      this.failed = true;
      console.warn("Exo Floor Planner: the player could not be loaded.", error);
      // The dialog of Home Assistant can do the same.
      if (this.entityId) showMoreInfo(this.host, this.entityId);
      this.entityId = null;
    } finally {
      this.loading = false;
    }
    this.host.requestUpdate();
  }

  renderPanel(
    dark: boolean,
    colors: unknown,
    /** The floor that one sees, or null when the plan shows no cards. */
    floor: Floor | null,
  ): TemplateResult | typeof nothing {
    if (!this.isOpen) return nothing;
    this.panel!.canHaveCard =
      floor !== null &&
      shownDevices(floor).some((d) => d.entity_id === this.entityId && d.display === "auto");
    this.panel!.dark = dark;
    return html`<div class="side" style=${colors}>${this.panel}</div>`;
  }
}
