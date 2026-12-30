/** Small choices that belong to this phone or tablet, not to the plan. */
import type { HeatKind } from "../core/heat.ts";
import type { WallMode } from "../core/cutaway.ts";
import type { ViewKind } from "../core/view-choice.ts";

const KEY = "exo-floor-planner";

export interface DeviceSettings {
  /** Quarter turns of the 2D view, by plan. */
  readonly rotation?: Readonly<Record<string, number>>;
  /** 2D or 3D, by plan. */
  readonly view?: Readonly<Record<string, ViewKind>>;
  /** How the 3D view shows walls and floors. */
  readonly walls?: WallMode;
  readonly floors?: "one" | "stacked" | "apart";
  /** The heat map that somebody looked at last. */
  readonly heat?: HeatKind;
  /** Players that only show their title on the plan, and not their card. */
  readonly smallPlayers?: readonly string[];
}

export function readSettings(): DeviceSettings {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return typeof value === "object" && value !== null ? value : {};
  } catch {
    return {};
  }
}

export function writeSettings(change: DeviceSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readSettings(), ...change }));
  } catch {
    // Private windows can refuse. The choice then only lasts until the page is closed.
  }
}
