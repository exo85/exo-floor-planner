/** The electrical installation: the layer on the plan, and the window. Loaded when it is opened. */
import type { Floor, Plan, Point } from "../core/types.ts";
import {
  circuitColor,
  dataHubOf,
  isData,
  wiringItems,
  wiringMap,
  type WiringItem,
  type WiringMap,
} from "../core/wiring.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { define } from "../ui/define.ts";
import { itemInRoom } from "./names.ts";
import { ExoWiringLayer, type WiringTab } from "./wiring-layer.ts";
import { ExoWiringPanel, type WiringChoice } from "./wiring-panel.ts";

const LAYER = "exo-floor-planner-wiring-layer";
const PANEL = "exo-floor-planner-wiring";
define(LAYER, ExoWiringLayer);
define(PANEL, ExoWiringPanel);

export interface WiringEvents {
  onClose(): void;
  /** Somebody tapped something in the layer. */
  onTapped(): void;
  /** Shows a place, also on another floor. */
  onPlace(floorId: string, at: Point | null): void;
  /** What the buttons of the floors say can be different now. */
  onChoice(): void;
}

export class WiringDesk {
  readonly layer = document.createElement(LAYER) as ExoWiringLayer;
  readonly window = document.createElement(PANEL) as ExoWiringPanel;
  /** The entities that tell the state of breakers. */
  watched: readonly string[] = [];

  private plan: Plan | null = null;
  private floor: Floor | null = null;
  private map: WiringMap | null = null;
  private items: readonly WiringItem[] = [];
  private hass!: HomeAssistant;
  private choice: WiringChoice = { circuit: null, item: null };
  private tab: WiringTab = "power";

  constructor(events: WiringEvents) {
    const { window, layer } = this;
    window.addEventListener("wiring-closed", () => events.onClose());
    window.addEventListener("wiring-tab", (event) => {
      this.tab = (event as CustomEvent<WiringTab>).detail;
      this.choice = { circuit: null, item: null };
      this.tell();
      events.onChoice();
    });
    window.addEventListener("wiring-choice", (event) => {
      const choice = (event as CustomEvent<WiringChoice>).detail;
      this.choose(choice);
      events.onChoice();
      const item = this.items.find((i) => i.id === choice.item);
      if (item) {
        events.onPlace(item.floorId, item.at);
        return;
      }
      if (!choice.circuit) return;
      // Something of it should be on the screen.
      const fed = this.items.filter((i) => i.circuitId === choice.circuit);
      if (fed.length > 0 && !fed.some((i) => i.floorId === this.floor?.id)) {
        events.onPlace(fed[0]!.floorId, null);
      }
    });
    layer.addEventListener("wiring-tap", (event) => {
      const item = (event as CustomEvent<WiringItem | null>).detail;
      this.choose({ circuit: item?.circuitId ?? null, item: item?.id ?? null });
      if (item) events.onTapped();
      events.onChoice();
    });
  }

  forget(): void {
    this.choose({ circuit: null, item: null });
  }

  private choose(choice: WiringChoice): void {
    this.choice = choice;
    this.tell();
  }

  show(hass: HomeAssistant, plan: Plan, floor: Floor, dark: boolean): void {
    this.hass = hass;
    this.layer.dark = dark;
    this.window.dark = dark;
    if (plan !== this.plan || floor !== this.floor) {
      this.items = wiringItems(plan);
      this.map = wiringMap(plan, floor);
      this.watched = plan.circuits.flatMap((c) => c.entity ?? []);
      this.plan = plan;
      this.floor = floor;
    }
    this.tell();
  }

  /** What belongs to the choice, or null without one. */
  private get strong(): ReadonlySet<string> | null {
    const { circuit, item: id } = this.choice;
    const item = this.items.find((i) => i.id === id);
    if (this.tab === "power" && circuit) {
      return new Set(this.items.filter((i) => i.circuitId === circuit).map((i) => i.id));
    }
    if (!item) return null;
    if (this.tab !== "switches") return new Set([item.id]);
    // A switch with its lamps, or a lamp with its switches and what else they turn on.
    const switches = item.controls.length
      ? [item]
      : this.items.filter((i) => i.controls.includes(item.ref));
    const refs = new Set(switches.flatMap((s) => s.controls));
    return new Set([
      item.id,
      ...switches.map((s) => s.id),
      ...this.items.filter((i) => refs.has(i.ref)).map((i) => i.id),
    ]);
  }

  /** How much of the chosen breaker is on a floor. */
  count(floorId: string): number {
    const { circuit } = this.choice;
    if (!circuit || this.tab !== "power") return 0;
    return this.items.filter((i) => i.floorId === floorId && i.circuitId === circuit).length;
  }

  private tell(): void {
    const { plan, map, hass, tab, layer, window } = this;
    if (!plan || !map) return;
    const linked = new Set(this.items.flatMap((i) => i.controls));
    layer.picture = {
      map,
      tab,
      items: map.items.filter((i) =>
        tab === "data"
          ? isData(i.kind)
          : tab === "power"
            ? !isData(i.kind)
            : i.kind === "switch" || linked.has(i.ref),
      ),
      colorOf: (id) => circuitColor(plan, id),
      numberOf: (id) => plan.circuits.find((c) => c.id === id)?.number ?? "",
      nameOf: (item) => itemInRoom(hass, plan, item),
      strong: this.strong,
      circuit: this.choice.circuit,
    };
    window.hass = hass;
    window.plan = plan;
    window.items = this.items;
    window.hub = dataHubOf(plan);
    window.tab = tab;
    window.choice = this.choice;
  }
}
