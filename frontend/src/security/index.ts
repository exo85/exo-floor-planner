/** The security view: the layer on the plan, and the window. Loaded when it is opened. */
import { alarmOf, type AlarmMode } from "../core/alarm.ts";
import { entitiesOf } from "../core/device-state.ts";
import type { Floor, Plan, Point } from "../core/types.ts";
import { findPlace } from "../core/floor-geometry.ts";
import type { Seer } from "../core/sights.ts";
import { loadGuards } from "../data/alarm.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { define } from "../ui/define.ts";
import {
  alarmPage,
  doorsPage,
  seenPage,
  smokePage,
  type Entry,
  type Guards,
  type Page,
  type SecurityTab,
} from "./pages.ts";
import { ExoSecurityLayer } from "./security-layer.ts";
import { ExoSecurityPanel, type SecurityState } from "./security-panel.ts";

const LAYER = "exo-floor-planner-security-layer";
const PANEL = "exo-floor-planner-security";
define(LAYER, ExoSecurityLayer);
define(PANEL, ExoSecurityPanel);

export interface SecurityEvents {
  onClose(): void;
  /** Somebody tapped something in the layer. */
  onTapped(): void;
  /** Shows a place, also on another floor. */
  onPlace(floorId: string, at: Point | readonly Point[] | null): void;
  /** What the buttons of the floors say can be different now. */
  onChoice(): void;
}

export class SecurityDesk {
  readonly layer = document.createElement(LAYER) as ExoSecurityLayer;
  readonly window = document.createElement(PANEL) as ExoSecurityPanel;
  watched: readonly string[] = [];

  private hass!: HomeAssistant;
  private plan: Plan | null = null;
  private floor: Floor | null = null;
  private page: Page | null = null;
  private tab: SecurityTab = "seen";
  private who: Seer | "all" = "all";
  private mode: AlarmMode | null = null;
  private chosen: string | null = null;
  /** What the alarm said, and which alarm it was. */
  private guards: Guards = "loading";
  private asked: string | null = null;

  constructor(events: SecurityEvents) {
    const { window, layer } = this;
    window.addEventListener("security-closed", () => events.onClose());
    window.addEventListener("security-change", (event) => {
      const change = (event as CustomEvent<Partial<SecurityState>>).detail;
      if (change.tab) {
        this.tab = change.tab;
        this.chosen = null;
      }
      if (change.who) this.who = change.who;
      if (change.mode) this.mode = change.mode;
      this.tell();
      events.onChoice();
    });
    window.addEventListener("security-entry", (event) => {
      const { id, floorId, at } = (event as CustomEvent<Entry>).detail;
      this.chosen = this.chosen === id ? null : id;
      this.tell();
      if (this.chosen) events.onPlace(floorId, at);
    });
    window.addEventListener("security-place", (event) => {
      const { floor } = this;
      const place = floor && findPlace(floor, (event as CustomEvent<string>).detail);
      if (place) events.onPlace(floor.id, place.points);
    });
    layer.addEventListener("security-tap", (event) => {
      this.chosen = (event as CustomEvent<string | null>).detail;
      this.tell();
      if (this.chosen) events.onTapped();
    });
  }

  show(hass: HomeAssistant, plan: Plan, floor: Floor, dark: boolean): void {
    this.hass = hass;
    this.layer.dark = dark;
    this.window.dark = dark;
    if (plan !== this.plan) {
      const ids = new Set(plan.floors.flatMap((f) => [...entitiesOf(f)]));
      if (plan.alarm_entity) ids.add(plan.alarm_entity);
      this.watched = [...ids];
    }
    // The same id can be another thing on another floor.
    if (this.floor && floor.id !== this.floor.id && this.tab !== "doors" && this.tab !== "alarm") {
      this.chosen = null;
    }
    this.plan = plan;
    this.floor = floor;
    this.tell();
  }

  forget(): void {
    this.chosen = null;
    this.tell();
  }

  /** Open doors on a floor. */
  count(floorId: string): number {
    return this.page?.counts.get(floorId) ?? 0;
  }

  /** The alarm is only asked when somebody wants to know it. */
  private async ask(entityId: string): Promise<void> {
    this.asked = entityId;
    this.guards = "loading";
    const guards = await loadGuards(this.hass, entityId);
    if (this.asked !== entityId) return;
    this.guards = guards;
    this.tell();
  }

  private tell(): void {
    const { plan, floor, hass, tab, layer, window } = this;
    if (!plan || !floor) return;
    const alarmId = plan.alarm_entity;
    if (tab === "alarm" && alarmId && this.asked !== alarmId) void this.ask(alarmId);
    const alarm = alarmId ? alarmOf(alarmId, hass.states) : null;
    const modes = alarm?.modes ?? [];
    const mode =
      this.mode && modes.includes(this.mode) ? this.mode : (alarm?.mode ?? modes[0] ?? null);
    const page =
      tab === "seen"
        ? seenPage(hass, floor, this.who)
        : tab === "doors"
          ? doorsPage(hass, plan)
          : tab === "alarm"
            ? alarmPage(hass, plan, floor, this.guards, mode)
            : smokePage(hass, floor);
    this.page = page;
    layer.picture = {
      entries: page.groups.flatMap((g) => g.entries).filter((e) => e.floorId === floor.id),
      ground: page.ground,
      chosen: this.chosen,
    };
    window.state = {
      tab,
      page,
      who: page.kinds.length > 1 ? this.who : "all",
      modes: this.guards === null ? [] : modes,
      mode,
      chosen: this.chosen,
      isAdmin: hass.user?.is_admin === true,
    };
  }
}
