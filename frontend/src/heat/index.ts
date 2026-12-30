/** Heat maps: colours for the plan, the legend and the list. Loaded when somebody opens one. */
import { NO_ENERGY, roughWatts, type EnergySetup } from "../core/energy.ts";
import { MEASURE_OF, heatColor, type HeatKind, type HeatMap } from "../core/heat.ts";
import type { Floor, Plan } from "../core/types.ts";
import { COUNT_AGAIN_MS, countUp, startOf, type Period } from "../data/counted.ts";
import { loadSetup } from "../data/energy.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { findRoomSensors, type RoomSensors } from "../data/room-sensors.ts";
import { define } from "../ui/define.ts";
import { ExoHeatLegend } from "./heat-legend.ts";
import { ExoHeatPanel } from "./heat-panel.ts";
import { degreesOf, planRooms, readHeat } from "./rooms.ts";
import { heatText, type Words } from "./text.ts";

const LEGEND = "exo-floor-planner-heat-legend";
const PANEL = "exo-floor-planner-heat";
define(LEGEND, ExoHeatLegend);
define(PANEL, ExoHeatPanel);

/** Colours change in steps nobody sees, so that the plan is not drawn again for every watt. */
const STEPS = 50;

export class HeatDesk {
  readonly legend = document.createElement(LEGEND) as ExoHeatLegend;
  readonly window = document.createElement(PANEL) as ExoHeatPanel;
  /** Of all floors, by `roomKey`. */
  tints: ReadonlyMap<string, string | null> = new Map();
  /** Of all floors, by `roomKey`. */
  notes: ReadonlyMap<string, string> = new Map();

  private hass!: HomeAssistant;
  private setup: EnergySetup = NO_ENERGY;
  private sensors: RoomSensors | null = null;
  /** What the sensors of rooms depend on. */
  private known: readonly unknown[] = [];
  private period: Period = "week";
  private counted: ReadonlyMap<string, number | null> | null = null;
  /** What was counted, or is being counted right now. */
  private countedFor = "";
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private readonly onNews: () => void;

  /** `onNews` is called when something changed that no sensor told. */
  constructor(onNews: () => void) {
    this.onNews = onNews;
    this.window.addEventListener("heat-period", (event) => {
      this.period = (event as CustomEvent<Period>).detail;
      this.counted = null;
      this.countedFor = "";
      this.onNews();
    });
  }

  /** Without the energy settings, the meter of the home would look like a device. */
  async start(hass: HomeAssistant): Promise<void> {
    this.setup = await loadSetup(hass);
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  /** The entities that change this map. Counters only tell something every few minutes. */
  watched(kind: HeatKind): string[] {
    const measure = MEASURE_OF[kind];
    if (measure === "energy" || !this.sensors) return [];
    const ids = [...this.sensors.rooms.values()].flatMap((r) => r[measure]);
    return [...ids, ...ids.flatMap((id) => this.sensors!.parts.get(id) ?? [])];
  }

  /** The first map that some room has a sensor for. */
  firstKind(hass: HomeAssistant, plan: Plan): HeatKind {
    const { rooms } = this.findSensors(hass, plan);
    const all = [...rooms.values()];
    const has = (kind: HeatKind): boolean => all.some((r) => r[MEASURE_OF[kind]].length > 0);
    return (["temperature", "power", "humidity", "co2", "air"] as const).find(has) ?? "temperature";
  }

  private findSensors(hass: HomeAssistant, plan: Plan): RoomSensors {
    const depends = [
      plan,
      this.setup,
      hass.entities,
      hass.devices,
      hass.areas,
      Object.keys(hass.states).length,
    ];
    if (!this.sensors || depends.some((d, i) => d !== this.known[i])) {
      this.known = depends;
      this.sensors = findRoomSensors(hass, plan, this.setup);
    }
    return this.sensors;
  }

  show(hass: HomeAssistant, plan: Plan, floor: Floor, kind: HeatKind, dark: boolean): void {
    this.hass = hass;
    const sensors = this.findSensors(hass, plan);
    if (kind === "efficiency") void this.count(sensors);
    const map = readHeat(kind, plan, hass, sensors, this.counted);
    const words: Words = {
      language: hass.language,
      fahrenheit: degreesOf(hass) === "°F",
    };
    const rooms = planRooms(plan);
    this.tints = tintsOf(map, dark);
    this.notes = new Map(
      rooms.flatMap(({ key }) => {
        const room = map.rooms.get(key)!;
        const rough =
          kind === "power" && room.shown !== null
            ? { ...room, shown: roughWatts(room.shown) }
            : room;
        const text = heatText(kind, rough, words);
        return text === null ? [] : [[key, text] as const];
      }),
    );
    const isCounting = kind === "efficiency" && this.counted === null;
    const { legend, window } = this;
    legend.map = map;
    legend.words = words;
    legend.dark = dark;
    window.hass = hass;
    window.map = map;
    window.words = words;
    window.dark = dark;
    window.rooms = rooms;
    window.floorId = floor.id;
    window.sensors = sensors;
    window.counted = this.counted;
    window.period = this.period;
    window.isCounting = isCounting;
  }

  private async count({ rooms, parts }: RoomSensors): Promise<void> {
    const counters = [...rooms.values()].flatMap((r) => r.energy);
    const ids = [...new Set([...counters, ...counters.flatMap((id) => parts.get(id) ?? [])])];
    const wanted = `${this.period} ${ids.join()}`;
    if (wanted === this.countedFor) return;
    this.countedFor = wanted;
    clearTimeout(this.timer);
    const counted = await countUp(this.hass, ids, startOf(this.period));
    if (wanted !== this.countedFor || this.stopped) return;
    this.counted = counted;
    this.timer = setTimeout(() => {
      this.countedFor = "";
      this.onNews();
    }, COUNT_AGAIN_MS);
    this.onNews();
  }
}

const tintsOf = ({ kind, rooms }: HeatMap, dark: boolean): Map<string, string | null> =>
  new Map(
    [...rooms].map(([key, { t }]) => [
      key,
      t === null ? null : heatColor(kind, Math.round(t * STEPS) / STEPS, dark),
    ]),
  );
