/** Heat maps on a plan: a button, colours for the rooms, the legend and the list of rooms. */
import {
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import { mdiHeatWave } from "@mdi/js";
import { roomKey } from "../core/energy.ts";
import { isHeatKind, measureOf, type HeatKind, type HeatOption } from "../core/heat.ts";
import type { Floor, Plan } from "../core/types.ts";
import { readSettings, writeSettings } from "../data/device-settings.ts";
import type { HomeAssistant } from "../data/hass.ts";
import type { HeatDesk } from "../heat/index.ts";
import type { PlanRoom } from "../heat/rooms.ts";
import { t } from "../i18n/index.ts";
import { iconPath } from "../ui/icons.ts";
import { sameMap } from "./energy-view.ts";
import type { RoomTints } from "./plan-view.ts";

const TELL_AGAIN_MS = 900;

interface Shown {
  readonly plan: Plan;
  readonly floor: Floor;
  readonly dark: boolean;
  readonly option: HeatOption;
  /** Colours of the theme. */
  readonly vars: Readonly<Record<string, string>>;
}

export interface HeatHost {
  /** Shows a room on the plan. */
  onRoom(room: PlanRoom): void;
  /** A map or its list was opened, so other windows have to make space. */
  onOpen(): void;
  /** It could not be loaded. */
  onProblem(): void;
}

export class HeatView implements ReactiveController {
  private readonly host: ReactiveControllerHost & LitElement;
  private readonly around: HeatHost;
  private hass?: HomeAssistant;
  private shown?: Shown;
  /** Somebody pressed the button. */
  private opened = false;
  private listed = false;
  private chosen: HeatKind | null = null;
  private hasSensors = false;
  private desk: HeatDesk | null = null;
  private loading = false;
  private told = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private rooms: RoomTints = new Map();
  private notes: ReadonlyMap<string, string> = new Map();

  constructor(host: ReactiveControllerHost & LitElement, around: HeatHost) {
    this.host = host;
    this.around = around;
    host.addController(this);
  }

  hostDisconnected(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.desk?.stop();
    this.desk = null;
    this.opened = false;
    this.listed = false;
  }

  /** The card starts with a map, and nobody has to press a button. */
  private get isAlways(): boolean {
    return isHeatKind(this.shown?.option);
  }

  get isActive(): boolean {
    return this.desk !== null && (this.opened || this.isAlways);
  }

  get isListOpen(): boolean {
    return this.isActive && this.listed;
  }

  private get kind(): HeatKind {
    const { option } = this.shown!;
    const saved = readSettings().heat;
    return (
      this.chosen ??
      (isHeatKind(option) ? option : isHeatKind(saved) ? saved : null) ??
      this.desk!.firstKind(this.hass!, this.shown!.plan)
    );
  }

  open(): void {
    this.opened = true;
    this.around.onOpen();
    if (this.desk) this.tell();
    else void this.load();
    this.host.requestUpdate();
  }

  close(): void {
    if (!this.opened && !this.listed) return;
    this.opened = false;
    this.listed = false;
    this.host.requestUpdate();
  }

  /** The map stays, for example while somebody looks at the devices of a room. */
  closeList(): void {
    if (!this.listed) return;
    this.listed = false;
    this.host.requestUpdate();
  }

  // -------------------------------------------------------------------------------------
  // Data

  /** Every new state of the home comes here. The plan is only drawn when a colour changes. */
  follow(hass: HomeAssistant | undefined): void {
    const before = this.hass;
    this.hass = hass;
    if (!hass || !before || before === hass || !this.isActive || this.timer) return;
    const changed = this.desk!.watched(this.kind).some(
      (id) => before.states[id] !== hass.states[id],
    );
    if (!changed) return;
    this.timer = setTimeout(
      () => {
        this.timer = undefined;
        this.tell();
      },
      Math.max(0, this.told + TELL_AGAIN_MS - Date.now()),
    );
  }

  private async load(): Promise<void> {
    if (this.desk || this.loading || !this.hass) return;
    this.loading = true;
    try {
      const { HeatDesk } = await import("../heat/index.ts");
      const desk = new HeatDesk(() => this.tell());
      await desk.start(this.hass);
      if (!this.host.isConnected) return;
      desk.legend.addEventListener("heat-kind", (event) => {
        this.chosen = (event as CustomEvent<HeatKind>).detail;
        // What a card starts with is a decision for this card, not for this phone.
        if (!this.isAlways) writeSettings({ heat: this.chosen });
        this.tell();
      });
      desk.legend.addEventListener("heat-off", () => this.close());
      desk.legend.addEventListener("heat-list", () => {
        this.listed = !this.listed;
        if (this.listed) this.around.onOpen();
        this.host.requestUpdate();
      });
      desk.window.addEventListener("heat-closed", () => this.closeList());
      desk.window.addEventListener("heat-show", (event) =>
        this.around.onRoom((event as CustomEvent<PlanRoom>).detail),
      );
      this.desk = desk;
      this.tell();
      this.host.requestUpdate();
    } catch (error) {
      console.warn("Exo Floor Planner: the heat map could not be loaded.", error);
      if (this.opened) this.around.onProblem();
      this.close();
    } finally {
      this.loading = false;
    }
  }

  private tell(): void {
    const { hass, desk, shown } = this;
    if (!hass || !shown || !desk || !this.isActive) return;
    this.told = Date.now();
    desk.show(hass, shown.plan, shown.floor, this.kind, shown.dark);
    const start = roomKey(shown.floor.id, "");
    const notes = new Map(
      [...desk.notes].flatMap(([key, text]) =>
        key.startsWith(start) ? [[key.slice(start.length), text] as const] : [],
      ),
    );
    if (sameMap(desk.tints, this.rooms) && sameMap(notes, this.notes)) return;
    this.rooms = desk.tints;
    this.notes = notes;
    this.host.requestUpdate();
  }

  // -------------------------------------------------------------------------------------
  // On the plan

  /** Has to be called first in every rendering of the plan. */
  prepare(hass: HomeAssistant | undefined, shown: Shown): void {
    const before = this.shown;
    this.shown = shown;
    this.hass ??= hass;
    if (before && before.option !== shown.option) this.chosen = null;
    if (shown.option === "hidden") this.opened = false;
    if (!hass || shown.option === "hidden") return;
    this.hasSensors ||= Object.values(hass.states).some((state) => measureOf(state) !== null);
    if (this.isAlways) void this.load();
    const { desk } = this;
    if (!desk) return;
    const style = Object.entries(shown.vars)
      .map(([name, value]) => `${name}:${value}`)
      .join(";");
    desk.legend.setAttribute("style", style);
    desk.window.setAttribute("style", style);
    desk.legend.canClose = !this.isAlways;
    desk.legend.isListOpen = this.isListOpen;
    if (
      before?.plan !== shown.plan ||
      before.floor !== shown.floor ||
      before.dark !== shown.dark ||
      before.option !== shown.option
    ) {
      this.tell();
    }
  }

  get tints(): RoomTints | null {
    return this.isActive ? this.rooms : null;
  }

  get roomNotes(): ReadonlyMap<string, string> {
    return this.notes;
  }

  /** After the button was pressed, the colours have the plan for themselves. */
  get hidesDevices(): boolean {
    return this.isActive && !this.isAlways;
  }

  renderChip(): TemplateResult | typeof nothing {
    const { shown } = this;
    const hasRooms = shown?.plan.floors.some((f) => f.rooms.length > 0);
    if (shown?.option !== "button" || !this.hasSensors || !hasRooms) return nothing;
    const label = t("heat.open");
    return html`<button
      type="button"
      class="heat-chip"
      title=${label}
      aria-label=${label}
      aria-pressed=${this.opened}
      @click=${() => (this.opened ? this.close() : this.open())}
    >
      ${iconPath(mdiHeatWave)}
    </button>`;
  }

  renderLegend(): HTMLElement | typeof nothing {
    return this.isActive ? this.desk!.legend : nothing;
  }

  renderPanel(): TemplateResult | typeof nothing {
    return this.isListOpen ? html`<div class="side">${this.desk!.window}</div>` : nothing;
  }
}
