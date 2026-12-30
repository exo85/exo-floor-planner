/** The settings of the card, as they are in the dashboard. */
import { MAX_POLAR, type CameraAngles } from "../core/camera.ts";
import { ENERGY_OPTIONS, type EnergyOption } from "../core/energy.ts";
import { HEAT_OPTIONS, type HeatOption } from "../core/heat.ts";
import { PEOPLE_OPTIONS, type PeopleOption } from "../core/people-option.ts";
import { clockOf, MOST_DIMMING } from "../core/night.ts";
import type { PresetOption } from "../core/presets.ts";
import { DAYTIMES, THEMES, type Daytime, type ThemeId } from "../core/types.ts";
import { MENU_LOOKS, type MenuLook } from "../ui/menus.ts";
import { VIEW_OPTIONS, type ViewOption } from "../core/view-choice.ts";

export const SURROUNDINGS = ["house", "all", "hidden"] as const;
export type Surroundings = (typeof SURROUNDINGS)[number];

export interface ExoCardConfig {
  readonly type: string;
  /** Id of the plan. Without it, the first plan is shown. */
  readonly plan?: string;
  /** Id of the floor that is shown first. */
  readonly floor?: string;
  /** Ids of rooms on this floor. Only they are shown, and no other floor. */
  readonly rooms?: readonly string[];
  /** `auto` shows 3D, but not on weak devices. */
  readonly view?: ViewOption;
  /** Another look than the plan has. */
  readonly theme?: ThemeId;
  /** And another one while the sun is down. Only together with `theme`. */
  readonly theme_night?: ThemeId;
  /** Light like by `day` or at `night`, or `auto` for what the sun does. */
  readonly daytime?: Daytime;
  /** The look of the menus beside the plan. Without it, everybody can choose. */
  readonly menus?: MenuLook;
  /** What is around the house: start at the `house` (standard), with `all`, or `hidden`. */
  readonly surroundings?: Surroundings;
  /** The button that switches between 2D and 3D. On by default. */
  readonly show_view_toggle?: boolean;
  readonly show_room_names?: boolean;
  readonly show_devices?: boolean;
  /** Tapping a room opens its devices. On by default. */
  readonly show_room_panel?: boolean;
  /** The shield of the alarm, if the plan has one. On by default. */
  readonly show_alarm?: boolean;
  /**
   * The energy of the home, if Home Assistant knows it: behind a `button` (standard), on the
   * plan `always`, or `hidden`.
   */
  readonly energy?: EnergyOption;
  /**
   * Colours for the rooms: behind a `button` (standard), `hidden`, or the map that the card
   * starts with, for example `co2`.
   */
  readonly heatmap?: HeatOption;
  /**
   * The presets of the plan: behind a `button` (standard), `hidden`, or the id of the one that
   * this card starts with.
   */
  readonly preset?: PresetOption;
  /** Who is in which room: behind a `button` (standard), on the plan `always`, or `hidden`. */
  readonly people?: PeopleOption;
  /** The button for the electrical installation, if the plan has one. On by default. */
  readonly show_wiring?: boolean;
  /** The button for cameras, doors and windows, the alarm and smoke. On by default. */
  readonly show_security?: boolean;
  /** The button for "Where is…?". On by default. */
  readonly show_search?: boolean;
  /** The button for "What happened". On by default. */
  readonly show_news?: boolean;
  /** The weather above the plan. On by default. */
  readonly show_weather?: boolean;
  /** Cards on the plan with what plays, and its buttons. Without them, only the title. */
  readonly show_player_cards?: boolean;
  /**
   * Where one looks from in 3D, in degrees. `azimuth` 0 is the bottom of the plan and 90 its
   * right side. `polar` 0 is straight from above.
   */
  readonly camera?: CameraAngles;
  /** Only the plan, without buttons. Goes back to the start when nobody touches it. */
  readonly kiosk?: boolean;
  /** In kiosk mode: above the menu and the header of Home Assistant. */
  readonly full_screen?: boolean;
  /** In kiosk mode: how much darker it is at night while nobody touches it, 0 to 95 percent. */
  readonly night_dimming?: number;
  /** The night, such as "22:00" to "06:30". Without both: while the sun is down. */
  readonly night_from?: string | number;
  readonly night_to?: string | number;
}

export const SWITCHES = [
  "show_view_toggle",
  "show_room_names",
  "show_devices",
  "show_wiring",
  "show_security",
  "show_search",
  "show_news",
  "show_weather",
  "show_player_cards",
  "show_room_panel",
  "show_alarm",
  "kiosk",
  "full_screen",
] as const;

const isBetween = (v: unknown, low: number, high: number): boolean =>
  typeof v === "number" && v >= low && v <= high;

/** Throws with a message that Home Assistant shows instead of the card. */
export function checkConfig(config: ExoCardConfig): void {
  if (!config || typeof config !== "object") throw new Error("Invalid configuration");
  for (const key of ["plan", "floor", "preset"] as const) {
    if (config[key] !== undefined && typeof config[key] !== "string") {
      throw new Error(`"${key}" must be text`);
    }
  }
  const { rooms, view, camera, surroundings, energy, heatmap, people, daytime, menus } = config;
  if (rooms !== undefined && !(Array.isArray(rooms) && rooms.every((r) => typeof r === "string"))) {
    throw new Error('"rooms" must be a list of room ids');
  }
  if (view !== undefined && !VIEW_OPTIONS.includes(view)) {
    throw new Error(`"view" must be one of: ${VIEW_OPTIONS.join(", ")}`);
  }
  if (surroundings !== undefined && !SURROUNDINGS.includes(surroundings)) {
    throw new Error(`"surroundings" must be one of: ${SURROUNDINGS.join(", ")}`);
  }
  if (energy !== undefined && !ENERGY_OPTIONS.includes(energy)) {
    throw new Error(`"energy" must be one of: ${ENERGY_OPTIONS.join(", ")}`);
  }
  if (heatmap !== undefined && !HEAT_OPTIONS.includes(heatmap)) {
    throw new Error(`"heatmap" must be one of: ${HEAT_OPTIONS.join(", ")}`);
  }
  if (people !== undefined && !PEOPLE_OPTIONS.includes(people)) {
    throw new Error(`"people" must be one of: ${PEOPLE_OPTIONS.join(", ")}`);
  }
  for (const key of ["theme", "theme_night"] as const) {
    const theme = config[key];
    if (theme !== undefined && !THEMES.includes(theme)) {
      throw new Error(`"${key}" must be one of: ${THEMES.join(", ")}`);
    }
  }
  if (menus !== undefined && !MENU_LOOKS.includes(menus)) {
    throw new Error(`"menus" must be one of: ${MENU_LOOKS.join(", ")}`);
  }
  if (daytime !== undefined && !DAYTIMES.includes(daytime)) {
    throw new Error(`"daytime" must be one of: ${DAYTIMES.join(", ")}`);
  }
  for (const key of SWITCHES) {
    if (config[key] !== undefined && typeof config[key] !== "boolean") {
      throw new Error(`"${key}" must be true or false`);
    }
  }
  const { night_dimming, night_from, night_to } = config;
  if (night_dimming !== undefined && !isBetween(night_dimming, 0, MOST_DIMMING)) {
    throw new Error(`"night_dimming" must be a number from 0 to ${MOST_DIMMING}`);
  }
  if ((night_from === undefined) !== (night_to === undefined)) {
    throw new Error('"night_from" and "night_to" only work together');
  }
  if (night_from !== undefined && (clockOf(night_from) === null || clockOf(night_to) === null)) {
    throw new Error('"night_from" and "night_to" must be times such as "22:00"');
  }
  if (
    camera !== undefined &&
    !(isBetween(camera?.azimuth, -360, 360) && isBetween(camera?.polar, 0, MAX_POLAR))
  ) {
    throw new Error(`"camera" needs azimuth (-360 to 360) and polar (0 to ${MAX_POLAR})`);
  }
}
