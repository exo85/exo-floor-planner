/** The energy of the home on top of a plan: a button, moving cables, and the window. */
import {
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from "lit";
import type { EnergyTag } from "../core/energy-map.ts";
import {
  FLOWS_FROM,
  NO_ENERGY,
  energyNow,
  powerText,
  roomKey,
  roughWatts,
  sensorsOf,
  type EnergyNow,
  type EnergyOption,
  type EnergySetup,
} from "../core/energy.ts";
import type { Floor, Plan, Point } from "../core/types.ts";
import { showMoreInfo } from "../data/actions.ts";
import { loadSetup } from "../data/energy.ts";
import type { HassConnection, HomeAssistant } from "../data/hass.ts";
import type { EnergyDesk } from "../energy/index.ts";
import { chipBoxes } from "./chip-boxes.ts";
import type { ExoEnergyChip } from "./energy-chip.ts";
import type { ExoPlanView, PlanOverlay } from "./plan-view.ts";

const TELL_AGAIN_MS = 900;

interface Shown {
  readonly plan: Plan;
  readonly floor: Floor;
  readonly dark: boolean;
  readonly option: EnergyOption;
  /** Colours of the theme. */
  readonly vars: Readonly<Record<string, string>>;
}

export interface EnergyHost {
  onFloor(id: string): void;
  onOpen(): void;
  /** The window could not be loaded. */
  onProblem(): void;
}

export class EnergyView implements ReactiveController {
  private readonly host: ReactiveControllerHost & LitElement;
  private chip: ExoEnergyChip | null = null;
  private readonly around: EnergyHost;
  private hass?: HomeAssistant;
  private connection: HassConnection | null = null;
  private setup: EnergySetup = NO_ENERGY;
  private shown?: Shown;
  private opened = false;
  private desk: EnergyDesk | null = null;
  private loading = false;
  private told = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private notes: ReadonlyMap<string, string> | null = null;
  private marks: ReadonlyMap<string, string> = new Map();
  private outside: readonly Point[] | null = null;
  /** What the sun gives, rounded. Null when nobody knows. */
  solarWatts: number | null = null;

  constructor(host: ReactiveControllerHost & LitElement, around: EnergyHost) {
    this.host = host;
    this.around = around;
    host.addController(this);
  }

  hostDisconnected(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.desk?.stop();
    this.desk = null;
    this.connection = null;
    this.opened = false;
  }

  private get exists(): boolean {
    return this.setup.sources.length + this.setup.devices.length > 0;
  }

  get isOpen(): boolean {
    return this.opened && this.desk !== null && this.exists;
  }

  /** The cables are on the plan right now. */
  private get isActive(): boolean {
    return this.exists && this.desk !== null && (this.opened || this.shown?.option === "always");
  }

  open(): void {
    this.opened = true;
    this.around.onOpen();
    if (this.desk) this.tell();
    else void this.load();
    this.host.requestUpdate();
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.host.requestUpdate();
  }

  // -------------------------------------------------------------------------------------
  // Data

  /**
   * Every new state of the home comes here, many times per second. Only the numbers are
   * drawn again, not the plan.
   */
  follow(hass: HomeAssistant | undefined): void {
    const before = this.hass;
    this.hass = hass;
    if (!hass || !this.shown || this.shown.option === "hidden") return;
    const isBack = before?.connected === false && hass.connected === true;
    if (this.connection !== hass.connection || isBack) {
      this.connection = hass.connection;
      void this.ask(hass);
      return;
    }
    if (!this.exists || !before || before === hass) return;
    const changed = sensorsOf(this.setup).some((id) => before.states[id] !== hass.states[id]);
    if (!changed || this.timer) return;
    // Some meters tell something new many times per second. Nobody can read that fast.
    const wait = this.told + TELL_AGAIN_MS - Date.now();
    if (wait <= 0) this.tell();
    else {
      this.timer = setTimeout(() => {
        this.timer = undefined;
        this.tell();
      }, wait);
    }
  }

  private async ask(hass: HomeAssistant): Promise<void> {
    const setup = await loadSetup(hass);
    if (this.connection !== hass.connection) return;
    this.setup = setup;
    if (!this.exists) return;
    this.desk?.start(this.hass ?? hass, setup);
    if (this.shown?.option === "always") void this.load();
    this.tell();
    this.host.requestUpdate();
  }

  private async load(): Promise<void> {
    if (this.desk || this.loading) return;
    this.loading = true;
    try {
      const { EnergyDesk } = await import("../energy/index.ts");
      if (!this.host.isConnected || !this.hass) return;
      const desk = new EnergyDesk(() => this.tell());
      desk.layer.addEventListener("energy-tag", (event) =>
        this.tapped((event as CustomEvent<EnergyTag>).detail),
      );
      desk.window.addEventListener("energy-closed", () => this.close());
      desk.window.addEventListener(
        "energy-show",
        (event) => void this.showDevice((event as CustomEvent<string>).detail),
      );
      desk.layer.covered = () => chipBoxes(this.host, desk.layer);
      desk.start(this.hass, this.setup);
      this.desk = desk;
      this.tell();
      this.host.requestUpdate();
    } catch (error) {
      console.warn("Exo Floor Planner: the energy could not be loaded.", error);
      if (this.opened) this.around.onProblem();
      this.close();
    } finally {
      this.loading = false;
    }
  }

  /** New numbers for everything that shows them. */
  private tell(): void {
    const { hass, setup, desk, shown } = this;
    if (!hass || !this.exists) return;
    this.told = Date.now();
    const chip = (this.chip ??= this.createChip());
    chip.language = hass.language;
    if (desk && shown && this.isActive) {
      desk.show(hass, shown.plan, shown.floor);
      chip.now = desk.now;
      this.describePlaces(desk);
    } else {
      // Nobody sees the cables, so nobody has to find their ways.
      chip.now = desk ? desk.count(hass) : energyNow(setup, hass.states);
    }
    this.countSun(chip.now);
  }

  /** For the modules on the roof. They change rarely, because the numbers are rounded. */
  private countSun(now: EnergyNow | null): void {
    const values = (now?.sources ?? []).flatMap((s) =>
      s.source.kind === "solar" && s.watts !== null ? [s.watts] : [],
    );
    const sum = values.reduce((a, b) => a + b, 0);
    const watts = values.length > 0 ? roughWatts(Math.max(0, sum)) : null;
    if (watts === this.solarWatts) return;
    this.solarWatts = watts;
    this.host.requestUpdate();
  }

  /** Rooms and floors change rarely, because they get rounded numbers. */
  private describePlaces(desk: EnergyDesk): void {
    const text = (map: ReadonlyMap<string, number>, start = ""): Map<string, string> =>
      new Map(
        [...map].flatMap(([key, watts]) =>
          key.startsWith(start) && watts >= FLOWS_FROM
            ? [
                [
                  key.slice(start.length),
                  powerText(roughWatts(watts), this.hass?.language),
                ] as const,
              ]
            : [],
        ),
      );
    const { rooms, floors } = desk.places();
    const [notes, marks] = [text(rooms, roomKey(desk.floorId, "")), text(floors)];
    const outside =
      desk.map?.tags.filter((tag) => tag.id.startsWith("outside-")).map((tag) => tag.at) ?? [];
    const isNew =
      !sameMap(notes, this.notes) ||
      !sameMap(marks, this.marks) ||
      JSON.stringify(outside) !== JSON.stringify(this.outside);
    if (!isNew) return;
    this.notes = notes;
    this.marks = marks;
    this.outside = outside;
    if (this.isActive) this.host.requestUpdate();
  }

  // -------------------------------------------------------------------------------------
  // On the plan

  private get view(): ExoPlanView | null {
    return this.host.renderRoot.querySelector(
      "exo-floor-planner-view-2d, exo-floor-planner-view-3d",
    );
  }

  private tapped({ ids }: EnergyTag): void {
    const [id] = ids;
    const all = [...this.setup.sources, ...this.setup.devices];
    const item = ids.length === 1 ? all.find((e) => e.id === id) : undefined;
    const entity = item?.power ?? item?.id;
    if (entity && this.hass?.states[entity]) showMoreInfo(this.host, entity);
    else if (!this.opened) this.open();
  }

  private async showDevice(id: string): Promise<void> {
    const spot = this.desk?.spotOf(id);
    if (!spot || !this.shown) return;
    if (spot.floorId !== this.shown.floor.id) this.around.onFloor(spot.floorId);
    // Another floor has to be there before the plan can move to a place on it.
    await this.host.updateComplete;
    await this.view?.updateComplete;
    this.view?.showPlaces([spot]);
  }

  /** Has to be called first in every rendering of the plan. */
  prepare(hass: HomeAssistant | undefined, shown: Shown): void {
    const before = this.shown;
    this.shown = shown;
    if (shown.option === "hidden") this.opened = false;
    // `follow` knows newer states than the plan, which is only drawn again when it has to.
    this.follow(this.hass ?? hass);
    if (shown.option === "always" && this.exists) void this.load();
    const { desk } = this;
    if (!desk) return;
    desk.layer.dark = shown.dark;
    desk.window.dark = shown.dark;
    desk.window.setAttribute(
      "style",
      Object.entries(shown.vars)
        .map(([name, value]) => `${name}:${value}`)
        .join(";"),
    );
    if (before?.plan !== shown.plan || before.floor !== shown.floor) this.tell();
  }

  /** With the window open, the numbers have the plan for themselves. */
  get hidesDevices(): boolean {
    return this.isActive && this.opened;
  }

  get overlay(): PlanOverlay | null {
    return this.isActive ? this.desk!.layer : null;
  }

  get roomNotes(): ReadonlyMap<string, string> | null {
    return this.isActive ? this.notes : null;
  }

  /** Sources that stand outside, next to the house. */
  get alsoShow(): readonly Point[] | null {
    return this.isActive ? this.outside : null;
  }

  /** What a floor uses, for its button. */
  mark(floorId: string): string | null {
    return this.isActive ? (this.marks.get(floorId) ?? null) : null;
  }

  private createChip(): ExoEnergyChip {
    const chip = document.createElement("exo-floor-planner-energy-chip") as ExoEnergyChip;
    chip.addEventListener("energy-toggled", () => (this.opened ? this.close() : this.open()));
    return chip;
  }

  renderChip(): ExoEnergyChip | typeof nothing {
    if (!this.chip || !this.exists || this.shown?.option === "hidden") return nothing;
    this.chip.isOpen = this.opened;
    return this.chip;
  }

  renderPanel(): TemplateResult | typeof nothing {
    return this.isOpen ? html`<div class="side">${this.desk!.window}</div>` : nothing;
  }
}

export const sameMap = <T>(a: ReadonlyMap<string, T>, b: ReadonlyMap<string, T> | null): boolean =>
  b !== null && a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
