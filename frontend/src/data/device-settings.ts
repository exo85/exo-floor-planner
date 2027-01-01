/** Small choices that belong to this phone or tablet, not to the plan. */
import type { HeatKind } from "../core/heat.ts";
import type { WallMode } from "../core/cutaway.ts";
import type { Daytime } from "../core/types.ts";
import type { ViewKind } from "../core/view-choice.ts";
import type { Language } from "../i18n/language.ts";
import type { MenuLook } from "../ui/menus.ts";

const KEY = "exo-floor-planner";

/** The boxes in the panel of the editor. */
export const SECTIONS = [
  "actions",
  "alarm",
  "arrange",
  "balcony",
  "breakers",
  "button_colors",
  "button_text",
  "camera",
  "colors",
  "chores",
  "device",
  "devices",
  "floor",
  "front",
  "heat",
  "home",
  "kitchen",
  "light",
  "link",
  "links",
  "look",
  "looks",
  "mark",
  "outside",
  "overlap",
  "people",
  "piece_doors",
  "screen",
  "planned",
  "presets",
  "roof",
  "room",
  "sensors",
  "size",
  "travel",
  "stairs",
  "supply",
  "theme",
  "value",
  "values",
  "wings",
  "seen",
  "seen_floor",
  "rights",
] as const;
export type SectionId = (typeof SECTIONS)[number];

export interface DeviceSettings {
  /** Quarter turns of the 2D view, by plan. */
  readonly rotation?: Readonly<Record<string, number>>;
  /** 2D or 3D, by plan. */
  readonly view?: Readonly<Record<string, ViewKind>>;
  /** Day or night, by plan. */
  readonly daytime?: Readonly<Record<string, Daytime>>;
  /** How the 3D view shows walls and floors. */
  readonly walls?: WallMode;
  /** The look of the menus beside the plan. */
  readonly menus?: MenuLook;
  /** Without one, it is the main colour of Home Assistant. */
  readonly accent?: string | null;
  /** Without one, it is the language of Home Assistant. */
  readonly language?: Language | null;
  readonly floors?: "one" | "stacked" | "apart" | "outside";
  /** Rain, snow and fog in 3D. */
  readonly weather?: boolean;
  /** In 3D, cards with the energy above the devices. */
  readonly energyCards?: boolean;
  /** Kinds of furniture with a star. */
  readonly favourites?: readonly string[];
  /** Rooms and devices with a star, only when Home Assistant cannot keep them. */
  readonly places?: readonly string[];
  /** The heat map that somebody looked at last. */
  readonly heat?: HeatKind;
  /** Players that only show their title on the plan, and not their card. */
  readonly smallPlayers?: readonly string[];
  /** What somebody chose, by plan: the id of a preset, `auto` or `none`. */
  readonly presets?: Readonly<Record<string, string>>;
  /** The boxes in the editor that somebody opened or closed. */
  readonly sections?: Readonly<Partial<Record<SectionId, boolean>>>;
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
