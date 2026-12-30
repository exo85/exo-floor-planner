/** Energy on the plan and its window. Loaded when somebody opens it. */
import {
  energyMap,
  energyByPlace,
  placeIdOf,
  type EnergyMap,
  type EnergySpot,
  type EnergyTag,
} from "../core/energy-map.ts";
import {
  energyNow,
  energyUsed,
  roomKey,
  type EnergyNow,
  type EnergySetup,
} from "../core/energy.ts";
import { findPlace } from "../core/floor-geometry.ts";
import type { Floor, Plan } from "../core/types.ts";
import { COUNT_AGAIN_MS, startOf } from "../data/counted.ts";
import { readSettings, writeSettings } from "../data/device-settings.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { t } from "../i18n/energy.ts";
import { define } from "../ui/define.ts";
import { ExoEnergyLayer } from "./energy-layer.ts";
import { ExoEnergyPanel, type EnergyThing } from "./energy-panel.ts";
import { findSpots, loadAverages, loadCounted, loadOutsideNames, nameOf } from "./questions.ts";

const LAYER = "exo-floor-planner-energy-layer";
const PANEL = "exo-floor-planner-energy";
define(LAYER, ExoEnergyLayer);
define(PANEL, ExoEnergyPanel);

const AVERAGE_AGAIN_MS = 60_000;

/** Everything about the energy of one home, for the plan and for the window. */
export class EnergyDesk {
  readonly layer = document.createElement(LAYER) as ExoEnergyLayer;
  readonly window = document.createElement(PANEL) as ExoEnergyPanel;
  now: EnergyNow | null = null;
  map: EnergyMap | null = null;

  private hass!: HomeAssistant;
  private plan!: Plan;
  private floor!: Floor;
  private setup!: EnergySetup;
  private spots: ReadonlyMap<string, EnergySpot> = new Map();
  private things: ReadonlyMap<string, EnergyThing> = new Map();
  private averages: ReadonlyMap<string, number> = new Map();
  private outside: ReadonlyMap<string, string> = new Map();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private counting: ReturnType<typeof setTimeout> | undefined;
  /** What the places depend on. */
  private known: readonly unknown[] = [];
  private readonly onNews: () => void;

  /** `onNews` is called when something changed that no sensor told. */
  constructor(onNews: () => void) {
    this.onNews = onNews;
    this.layer.onRaised = () => void this.countToday();
    this.showCards(readSettings().energyCards !== false);
    this.window.addEventListener("energy-cards", (event) => {
      const isOn = (event as CustomEvent<boolean>).detail;
      writeSettings({ energyCards: isOn });
      this.showCards(isOn);
    });
  }

  start(hass: HomeAssistant, setup: EnergySetup): void {
    this.hass = hass;
    this.setup = setup;
    void this.askNames();
    void this.average();
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    clearTimeout(this.counting);
  }

  private showCards(isOn: boolean): void {
    this.layer.withCards = isOn;
    this.window.withCards = isOn;
  }

  /** For the cards in 3D, and only as long as somebody sees them. */
  private async countToday(): Promise<void> {
    clearTimeout(this.counting);
    const { setup, layer } = this;
    if (this.stopped || !layer.raised || !layer.isConnected) return;
    const counted = await loadCounted(this.hass, setup, startOf("day"));
    if (this.stopped || setup !== this.setup) return;
    layer.today = new Map(
      energyUsed(setup, counted).devices.flatMap(({ device, own }) =>
        own === null ? [] : [[device.id, own] as const],
      ),
    );
    clearTimeout(this.counting);
    this.counting = setTimeout(() => void this.countToday(), COUNT_AGAIN_MS);
  }

  private async askNames(): Promise<void> {
    this.outside = await loadOutsideNames(this.hass, this.setup);
    if (this.outside.size === 0) return;
    this.known = [];
    this.onNews();
  }

  private async average(): Promise<void> {
    clearTimeout(this.timer);
    const { setup } = this;
    const { sources, devices, meter } = setup;
    const isNeeded = [...sources, ...devices, ...(meter ? [meter] : [])].some((e) => !e.power);
    if (!isNeeded) return;
    const averages = await loadAverages(this.hass, setup);
    if (setup !== this.setup || this.stopped) return;
    if (averages.size > 0 || this.averages.size > 0) {
      this.averages = averages;
      this.known = [];
      this.onNews();
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.average(), AVERAGE_AGAIN_MS);
  }

  /** Only the numbers, while nobody looks at the plan. */
  count(hass: HomeAssistant): EnergyNow {
    this.hass = hass;
    return energyNow(this.setup, hass.states, this.averages);
  }

  /** New numbers, or another floor. */
  show(hass: HomeAssistant, plan: Plan, floor: Floor): void {
    this.hass = hass;
    this.plan = plan;
    this.floor = floor;
    const { setup } = this;
    const depends = [plan, setup, hass.entities, hass.devices];
    if (this.known.length === 0 || depends.some((d, i) => d !== this.known[i])) {
      this.known = depends;
      this.spots = findSpots(plan, hass, setup);
      this.things = this.describe();
    }
    this.now = this.count(hass);
    this.map = energyMap(plan, floor, this.now, this.spots);
    const { layer, window } = this;
    layer.now = this.now;
    layer.map = this.map;
    layer.language = hass.language;
    layer.nameOf = this.tagName;
    window.hass = hass;
    window.setup = setup;
    window.now = this.now;
    window.things = this.things;
  }

  private describe(): Map<string, EnergyThing> {
    const { hass, plan, setup, spots, outside, averages } = this;
    const all = [...setup.sources, ...setup.devices];
    return new Map(
      all.map((item) => {
        const spot = spots.get(item.id);
        const floor = plan.floors.find((f) => f.id === spot?.floorId);
        const placeId = spot ? placeIdOf(plan, spot) : null;
        const place = floor && findPlace(floor, placeId);
        const room = place ? place.name || floor.name : t("outside");
        const isSource = "kind" in item;
        const alone =
          isSource && setup.sources.filter((s) => s.kind === item.kind).length === 1 && !item.name;
        const thing: EnergyThing = {
          name: alone ? t(`source.${item.kind}`) : nameOf(hass, item, setup, outside),
          room: spot ? room : null,
          roomId: floor && placeId ? roomKey(floor.id, placeId) : null,
          isAverage: averages.has(item.id),
        };
        return [item.id, thing] as const;
      }),
    );
  }

  private readonly tagName = ({ kind, ids }: EnergyTag): string => {
    if (kind === "home" || kind === "riser") return t(kind);
    return ids.map((id) => this.things.get(id)?.name ?? id).join(", ");
  };

  spotOf(id: string): EnergySpot | undefined {
    return this.spots.get(id);
  }

  /** What rooms and floors use right now. */
  places(): ReturnType<typeof energyByPlace> {
    const values = (this.now?.devices ?? []).map((d) => ({ id: d.device.id, own: d.own }));
    return energyByPlace(this.plan, values, this.spots);
  }

  get floorId(): string {
    return this.floor.id;
  }
}
