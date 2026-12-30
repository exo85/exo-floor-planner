/** People and rooms: avatars for the plan, and the window. Loaded when somebody opens them. */
import type { PastState } from "../core/alarm.ts";
import { withLive } from "../core/alarm.ts";
import type { Floor, Plan } from "../core/types.ts";
import { showMoreInfo } from "../data/actions.ts";
import { loadPast } from "../data/alarm.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { findPresence, peopleOf, type ShownPerson } from "../data/room-presence.ts";
import type { PlanRoom } from "../heat/rooms.ts";
import { define } from "../ui/define.ts";
import { DAY_MS, readHome, type HomeNow } from "./model.ts";
import { ExoPeopleLayer, type PeopleTap } from "./people-layer.ts";
import { ExoPeoplePanel } from "./people-panel.ts";

const LAYER = "exo-floor-planner-people-layer";
const PANEL = "exo-floor-planner-people";
define(LAYER, ExoPeopleLayer);
define(PANEL, ExoPeoplePanel);

export interface PeopleEvents {
  onClose(): void;
  onOpen(): void;
  onRoom(room: PlanRoom): void;
}

export class PeopleDesk {
  readonly layer = document.createElement(LAYER) as ExoPeopleLayer;
  readonly window = document.createElement(PANEL) as ExoPeoplePanel;
  /** The entities that change something here. */
  watched: readonly string[] = [];

  private home: HomeNow = { people: [], rooms: [] };
  private known: readonly unknown[] = [];
  private presence: ReadonlyMap<string, readonly string[]> = new Map();
  private people: readonly ShownPerson[] = [];
  /** What the sensors said since the window was loaded. The history is some seconds late. */
  private readonly live = new Map<string, PastState[]>();
  private recorded: Record<string, PastState[]> | null = null;
  private recordedFor = "";
  private hass!: HomeAssistant;
  private stopped = false;

  constructor(events: PeopleEvents) {
    this.window.addEventListener("people-closed", () => events.onClose());
    this.window.addEventListener("people-show", (event) =>
      events.onRoom((event as CustomEvent<PlanRoom>).detail),
    );
    this.layer.addEventListener("people-tap", (event) => {
      const tap = (event as CustomEvent<PeopleTap>).detail;
      if ("person" in tap) {
        showMoreInfo(this.layer, tap.person);
        return;
      }
      this.window.open = tap.room;
      events.onOpen();
    });
  }

  stop(): void {
    this.stopped = true;
  }

  names(floorId: string): string[] {
    return this.home.rooms
      .filter((r) => r.floorId === floorId)
      .flatMap((r) => r.people.map((p) => p.name));
  }

  private find(hass: HomeAssistant, plan: Plan): void {
    const depends = [
      plan,
      hass.entities,
      hass.devices,
      hass.areas,
      Object.keys(hass.states).length,
    ];
    if (depends.every((d, i) => d === this.known[i])) return;
    this.known = depends;
    this.presence = findPresence(hass, plan);
    this.people = peopleOf(hass, plan);
    const sensors = [...new Set([...this.presence.values()].flat())];
    this.watched = [
      ...sensors,
      ...this.people.flatMap((p) => (p.room_entity ? [p.entity, p.room_entity] : [p.entity])),
    ];
    void this.load(sensors);
  }

  show(hass: HomeAssistant, plan: Plan, floor: Floor, dark: boolean): void {
    this.hass = hass;
    this.find(hass, plan);
    this.listen();
    this.home = readHome(hass, plan, this.presence, this.people);
    const { layer, window } = this;
    layer.floor = floor;
    layer.rooms = this.home.rooms.filter((r) => r.floorId === floor.id);
    layer.dark = dark;
    window.hass = hass;
    window.home = this.home;
    window.floorId = floor.id;
    window.dark = dark;
    this.tellPast();
  }

  private listen(): void {
    for (const id of new Set([...this.presence.values()].flat())) {
      const now = this.hass.states[id];
      if (!now) continue;
      const states = this.live.get(id) ?? [];
      const last = states[states.length - 1];
      if (last?.state === now.state) continue;
      const at = Date.parse(now.last_changed ?? "") || Date.now();
      this.live.set(id, [...states, { state: now.state, attributes: {}, at }]);
    }
  }

  private async load(sensors: readonly string[]): Promise<void> {
    const key = sensors.join();
    if (key === this.recordedFor && this.recorded) return;
    this.recordedFor = key;
    this.recorded = null;
    this.window.past = sensors.length > 0 ? "loading" : null;
    if (sensors.length === 0) return;
    try {
      const recorded = await loadPast(this.hass, sensors, Date.now() - DAY_MS, null, false);
      if (this.stopped || key !== this.recordedFor) return;
      this.recorded = recorded;
      this.tellPast();
    } catch (error) {
      console.warn("Exo Floor Planner: the history could not be loaded.", error);
      if (key === this.recordedFor) this.window.past = null;
    }
  }

  private tellPast(): void {
    const { recorded, live } = this;
    if (!recorded) return;
    this.window.past = new Map(
      [...live].map(([id, states]) => [id, withLive(recorded[id] ?? [], states)]),
    );
  }
}
