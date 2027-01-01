/**
 * The plan format. See docs/PLAN_FORMAT.md.
 * Units are metres and degrees. `x` goes right, `y` goes down the plan, `z` is height.
 */

import type { LengthSystem } from "./lengths.ts";

/** Version of the plan format. Every change needs a migration in schema.ts and schema.py. */
export const SCHEMA_VERSION = 35;

export type Point = readonly [x: number, y: number];

export const FLOOR_MATERIALS = [
  "wood",
  "dark_wood",
  "wide_planks",
  "herringbone",
  "chevron",
  "parquet",
  "tile",
  "large_tile",
  "small_tile",
  "hexagon",
  "checker",
  "marble",
  "terrazzo",
  "stone",
  "slate",
  "brick",
  "concrete",
  "carpet",
  "grass",
  "decking",
  "paving",
  "gravel",
  "sand",
  "water",
  "none",
] as const;
export type FloorMaterial = (typeof FLOOR_MATERIALS)[number];

export const WALL_MATERIALS = [
  "paint",
  "plaster",
  "stripes",
  "dots",
  "panels",
  "wainscot",
  "acoustic",
  "wood",
  "tile",
  "metro",
  "brick",
  "stone",
  "concrete",
] as const;
export type WallMaterial = (typeof WALL_MATERIALS)[number];

/** Looks of the whole plan. See themes.ts. */
export const THEMES = [
  "home",
  "neon",
  "blueprint",
  "day",
  "focus",
  "synthwave",
  "cozy",
  "evening",
  "winter",
  "model",
  "pastel",
  "paper",
  "night",
  "ink",
] as const;
export type ThemeId = (typeof THEMES)[number];

export const OPENING_TYPES = ["door", "window", "sliding_door", "garage_door", "opening"] as const;
export type OpeningType = (typeof OPENING_TYPES)[number];

export const DEVICE_DISPLAYS = ["auto", "icon", "label", "picture", "hidden"] as const;
export type DeviceDisplay = (typeof DEVICE_DISPLAYS)[number];

export const ACTIONS = ["toggle", "more-info", "none", "navigate", "perform-action"] as const;
export type ActionType = (typeof ACTIONS)[number];

/** What happens on tap or hold. `null` in the plan means: the default for this device. */
export interface DeviceAction {
  readonly action: ActionType;
  readonly navigation_path?: string;
  readonly perform_action?: string;
  readonly data?: Readonly<Record<string, unknown>>;
  readonly target?: Readonly<Record<string, unknown>>;
}

/** A picture to trace. `scale` is metres per picture pixel, `x`/`y` the top left corner. */
export interface Background {
  readonly image_id: string | null;
  readonly scale: number;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly opacity: number;
}

/** Corners lie on the centre lines of the walls. */
/** What can be measured in a room. */
export const MEASURES = ["temperature", "humidity", "co2", "air", "power", "energy"] as const;
export type Measure = (typeof MEASURES)[number];

/** What a room can have sensors for: a heat map, or whether somebody is there. */
export const ROOM_SENSORS = [...MEASURES, "presence"] as const;
export type RoomSensor = (typeof ROOM_SENSORS)[number];

/** The heat maps whose colours have an own beginning and end. */
export const HEAT_SCALES = ["temperature", "difference", "humidity", "co2", "power"] as const;
export type HeatScaleKind = (typeof HEAT_SCALES)[number];
/** In °C, K, %, ppm and W, no matter what Home Assistant shows. */
export interface HeatRange {
  readonly from: number;
  readonly to: number;
}

/**
 * The users of Home Assistant who see it. `null`: everybody. Administrators and those who may edit
 * the plan always see it. The server takes it out of the plan for all others.
 */
export type SeenBy = readonly string[] | null;

/** What can be there above the plan, and can be for some people only. */
export const RIGHTS_BUTTONS = [
  "alarm",
  "energy",
  "heat",
  "people",
  "wiring",
  "security",
  "presets",
  "search",
  "news",
  "weather",
] as const;
export type RightsButton = (typeof RIGHTS_BUTTONS)[number];

export interface Rights {
  /** Who can open this plan. */
  readonly open: SeenBy;
  /** Who can change it, next to the administrators. */
  readonly edit: readonly string[];
  /** Who sees these buttons. What is missing is for everybody. */
  readonly buttons: Readonly<Partial<Record<RightsButton, readonly string[]>>>;
}

export interface Room {
  readonly id: string;
  readonly name: string;
  /** The middle of the name on the plan. `null`: where it fits best. */
  readonly name_at: Point | null;
  readonly area_id: string | null;
  readonly points: readonly Point[];
  readonly floor_material: FloorMaterial;
  /** `null`: the usual colour of the material. */
  readonly floor_color: string | null;
  /** How far the texture is turned, in degrees, clockwise. */
  readonly floor_turn: number;
  readonly wall_material: WallMaterial;
  readonly wall_color: string | null;
  readonly wall_turn: number;
  /** The sensors of this room. What is missing is found by itself, an empty list means none. */
  readonly sensors: Readonly<Partial<Record<RoomSensor, readonly string[]>>>;
  readonly seen_by: SeenBy;
}

/**
 * An area without walls: lawn, terrace, path, driveway, balcony. Small ones lie on large
 * ones, and the house stands on all of them. `height` is how much it stands out.
 */
export interface Ground {
  readonly id: string;
  readonly name: string;
  readonly name_at: Point | null;
  readonly area_id: string | null;
  readonly points: readonly Point[];
  readonly material: FloorMaterial;
  readonly color: string | null;
  readonly turn: number;
  readonly height: number;
  readonly seen_by: SeenBy;
}

/** Something with a name and devices in it: a room, or an area outside. */
export type Place = Pick<Room, "id" | "name" | "name_at" | "area_id" | "points">;

/**
 * `height: null` means: as high as the floor. `color` and `material` are for both sides of
 * this wall. `null` means: as in its rooms, and outside as the outside of the floor. `turn` is
 * for its own material.
 */
export interface Wall {
  readonly id: string;
  readonly a: Point;
  readonly b: Point;
  readonly thickness: number;
  readonly height: number | null;
  readonly color: string | null;
  readonly material: WallMaterial | null;
  readonly turn: number;
}

/**
 * A hole in a wall. `offset` is the distance from the wall's end `a` to the middle of the
 * opening. Looking from `a` to `b`: `hinge: "left"` is the side of `a`, and `swing: "in"`
 * opens towards the right hand side.
 */
/** `left` and `right`: where it is hinged, seen like the hinge of the opening. */
export const WING_KINDS = ["left", "right", "tilt", "fixed"] as const;
export type WingKind = (typeof WING_KINDS)[number];
export const MOST_WINGS = 6;

/** One part of a door or a window that opens on its own, or a part that does not open. */
export interface Wing {
  readonly kind: WingKind;
  /** How wide it is compared to the others. */
  readonly share: number;
  readonly contact_entity: string | null;
}

export interface Opening {
  readonly id: string;
  readonly wall_id: string;
  readonly offset: number;
  readonly type: OpeningType;
  readonly width: number;
  readonly height: number;
  readonly sill: number;
  readonly hinge: "left" | "right";
  readonly swing: "in" | "out";
  /** From the end `a` of the wall to `b`. Empty: one wing, with `hinge`. */
  readonly wings: readonly Wing[];
  readonly contact_entity: string | null;
  readonly cover_entity: string | null;
  readonly lock_entity: string | null;
  readonly seen_by: SeenBy;
}

/** Parts of furniture that can have a colour of their own. */
export const PART_ROLES = ["top", "body", "front", "handle", "legs", "cushion"] as const;
export type PartRole = (typeof PART_ROLES)[number];
export type OwnPartColors = Readonly<Partial<Record<PartRole, string>>>;

/** Doors, or drawers, of one piece. */
export const MOST_DOORS = 12;

/** Where drawers are when a piece has doors too. */
export const DRAWER_PLACES = ["above", "below", "left", "right"] as const;
export type DrawerPlace = (typeof DRAWER_PLACES)[number];

/**
 * `x`/`y` is the middle, `w` the width, `d` the depth, `h` the height of the piece itself, and
 * `z` how high above the floor its lower edge is.
 */
/** How furniture that is a button stands out. */
export const PIECE_MARKS = ["none", "outline", "glow", "dot"] as const;
export type PieceMark = (typeof PIECE_MARKS)[number];
/** How wide its line is, in pixels. */
export const MARK_SIZES = [1, 12] as const;
export const USUAL_MARK_SIZE = 2.5;

export const LOOK_TESTS = ["is", "is_not", "above", "below"] as const;
export type LookTest = (typeof LOOK_TESTS)[number];
export const LOOK_OUTLINES = ["same", "on", "off"] as const;
export type LookOutline = (typeof LOOK_OUTLINES)[number];

/** While this is true, a button or a piece of furniture looks different. */
export interface LookRule {
  /** `null`: the device of the thing itself. */
  readonly entity: string | null;
  readonly test: LookTest;
  /** A state, or a number. */
  readonly value: string;
  /** The background of its button. `null`: as without the condition. */
  readonly color: string | null;
  /** Around its button, or around the piece of furniture. */
  readonly outline: LookOutline;
  readonly outline_color: string;
}

/** So many are still easy to understand. */
export const MOST_LOOKS = 8;

export interface Furniture {
  readonly id: string;
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
  readonly z: number;
  readonly rotation: number;
  /** How much its front is lower than its back, in degrees. Only for windows in a roof. */
  readonly tilt: number;
  readonly color: string | null;
  /** For what is made of wood, such as the top of a table. */
  readonly wood_color: string | null;
  /** Instead of these two, for single parts. */
  readonly part_colors: OwnPartColors;
  /** How many it has. `null`: as many as fit. Only for pieces like cabinets. */
  readonly doors: number | null;
  readonly drawers: number | null;
  /** `null`: where they usually are. */
  readonly drawers_at: DrawerPlace | null;
  /** Only for stairs. `null`: the usual ones. */
  readonly stairs: StairsBuild | null;
  /** Only for `own_kitchen`: its units, from left to right as one stands in front of them. */
  readonly units: readonly KitchenUnit[] | null;
  /** Only for awnings without a motor: how far they are out, in percent. */
  readonly out: number;
  /** Only for `own_model`. */
  readonly model: OwnModel | null;
  /** Only for pieces with a screen. `null`: what its player plays, if it has one. */
  readonly screen: ScreenChoice | null;
  /** What it tells about the work at home. Only for bins, letterboxes, plants and machines. */
  readonly chores: readonly Chore[];
  /** Where it is right now. Only for robots and vehicles. */
  readonly travel: Travel | null;
  /** Sensors of its doors, drawers and lids: from the top down, and from left to right. */
  readonly door_entities: readonly (string | null)[];
  readonly entity: string | null;
  /** For lamps: see `light` of a device. */
  readonly light: number | null;
  /** The same as for a device. `null`: a lamp switches its light. */
  readonly tap_action: DeviceAction | null;
  /** Whether one can read on the plan what `entity` says, for example "On". */
  readonly show_state: boolean;
  /** What else one can read there. Both only with an `entity`. */
  readonly values: readonly ExtraValue[];
  readonly show_period: boolean;
  /** How its state and its values look on the plan. */
  readonly style: ButtonStyle | null;
  /** The colours for that. The same as for a device. */
  readonly plate_colors: Partial<Record<ButtonColor, string>>;
  /** When it is a button: how one sees that. `null`: as the plan says. */
  readonly mark: PieceMark | null;
  readonly mark_color: string | null;
  readonly mark_size: number | null;
  /** The first one that is true counts. */
  readonly looks: readonly LookRule[];
  /** The same for everything that belongs together, see `core/groups.ts`. */
  readonly group: string | null;
  /** In the editor, it stays where it is, see `core/locks.ts`. */
  readonly locked: boolean;
  readonly seen_by: SeenBy;
}

/** One bin, the post, the soil of a plant, or a machine. What it means depends on the piece. */
export interface Chore {
  readonly entity: string;
  /** Which bin it is. `null`: as the calendar calls it. */
  readonly name: string | null;
  readonly color: string | null;
  /** Bins: so many days before. Plants: thirsty below so many percent. `null`: the usual. */
  readonly limit: number | null;
}

/** What Home Assistant knows about a robot or a vehicle. */
export interface Travel {
  /** Robots: the name of the room where it is. Vehicles: whether it is here. */
  readonly place: string | null;
  /** Percent. */
  readonly battery: string | null;
  readonly charging: string | null;
}

export const travelEntities = ({ travel }: Pick<Furniture, "travel">): string[] =>
  travel ? [travel.place, travel.battery, travel.charging].filter((id) => id !== null) : [];

/** A piece can tell about so many. */
export const MOST_CHORES = 6;

/** While `entity` has this state, the screen shows something else. */
export interface ScreenRule {
  readonly entity: string;
  /** Not for events and buttons: they count for one minute. */
  readonly state: string;
  readonly shows: string;
}

/** What a TV or another screen shows. All `shows` are a player, a camera, an image or a file. */
export interface ScreenChoice {
  /** `null`: what the device of the piece shows. */
  readonly shows: string | null;
  /** The first one that is true wins. */
  readonly rules: readonly ScreenRule[];
}

/** So many are still easy to understand. */
export const MOST_SCREEN_RULES = 10;

/** One flat layer of an own model. All numbers are parts of its size, from 0 to 1. */
export interface ModelLayer {
  /** Its bottom and its top. */
  readonly z0: number;
  readonly z1: number;
  /** From the left and from the back. */
  readonly points: readonly Point[];
}

/** An own 3D model. The file is on the server, and its shape in the plan. */
export interface OwnModel {
  readonly id: string;
  /** Usually the name of the file. */
  readonly name: string;
  /** Its colour on average. As long as the piece has it, 3D shows the real colours. */
  readonly color: string;
  readonly layers: readonly ModelLayer[];
}

/** On which side, as one walks up. */
export const RAILINGS = ["none", "left", "right", "both"] as const;
/** Where stairs with a corner go, as one walks up. */
export const STAIR_TURNS = ["right", "left"] as const;

/** How stairs are built. */
export interface StairsBuild {
  /** How many steps. `null`: as many as are easy to walk. */
  readonly steps: number | null;
  readonly railing: (typeof RAILINGS)[number];
  /** Nobody can look or walk under them. */
  readonly closed: boolean;
  readonly turn: (typeof STAIR_TURNS)[number];
}
export const USUAL_STAIRS: StairsBuild = {
  steps: null,
  railing: "none",
  closed: false,
  turn: "right",
};
export const STEPS_RANGE = [6, 40] as const;

/**
 * What a kitchen is made of. `space` is only a worktop, for example with a stool below it. After a
 * `corner`, the kitchen goes on along the next wall. The last three reach up to the top.
 */
export const KITCHEN_UNITS = [
  "doors",
  "drawers",
  "open",
  "sink",
  "hob",
  "dishwasher",
  "washer",
  "space",
  "corner",
  "tall",
  "tall_oven",
  "fridge",
] as const;
export type KitchenUnitKind = (typeof KITCHEN_UNITS)[number];
/** What hangs on the wall over a unit. */
export const KITCHEN_ABOVE = ["none", "cabinet", "shelf", "hood"] as const;

export interface KitchenUnit {
  readonly kind: KitchenUnitKind;
  /** In metres. A corner is always as wide as the kitchen is deep. */
  readonly w: number;
  readonly above: (typeof KITCHEN_ABOVE)[number];
}
export const MOST_UNITS = 24;
export const UNIT_WIDTH = [0.1, 5] as const;

/** The background of a button and the line around it, each for on and off. */
export const BUTTON_COLORS = ["color_on", "outline_on", "color_off", "outline_off"] as const;
export type ButtonColor = (typeof BUTTON_COLORS)[number];

/** What else somebody can choose about a button on the plan. */
/** One line in a button. A new line starts only here, and nowhere by itself. */
export interface ButtonRow {
  /** In front of the line, such as `mdi:flash`. */
  readonly icon: string | null;
  readonly text: string;
  /** What follows the text: `state` is the state of the device, everything else one of its `values`. */
  readonly shows: readonly string[];
  /** Compared with the other lines, in percent. */
  readonly size: number;
}
export const ROW_STATE = "state";
export const MOST_ROWS = 8;

export interface ButtonStyle {
  /** Own words in the button, in up to 4 lines. */
  readonly text: string | null;
  /** Every line one by one, instead of `text` and what the button says by itself. */
  readonly rows: readonly ButtonRow[] | null;
  /** With `rows`: whether the large icon of the device is there as well. */
  readonly show_icon: boolean;
  /** Everything in it is one below the other. */
  readonly stacked: boolean;
  /** Of its text, in percent. */
  readonly size: number;
  /** An icon of Home Assistant, such as `mdi:water-boiler`. `null`: the one of the device. */
  readonly icon: string | null;
  /** The background goes from `color_on` to this colour, and from `color_off` to the other. */
  readonly fill_on: string | null;
  readonly fill_off: string | null;
  /** Where it goes: 0 is up, 90 to the right. */
  readonly turn: number;
  /** Of the background, in percent. 0: one sees only the icon and the text. */
  readonly opacity: number;
}

export const PLAIN_BUTTON: ButtonStyle = {
  text: null,
  rows: null,
  show_icon: true,
  stacked: false,
  size: 100,
  icon: null,
  fill_on: null,
  fill_off: null,
  turn: 180,
  opacity: 100,
};
export const TEXT_RANGE = [50, 300] as const;
export const MOST_LINES = 4;

/** One more value in the button of a device, for example what a plug measures. */
export interface ExtraValue {
  readonly entity: string;
  /** A word in front of it. `null`: only the value. */
  readonly name: string | null;
  /** The same as `period` of a device. */
  readonly period: CountPeriod | null;
}

/** So many lines are still easy to read. */
export const MOST_VALUES = 4;

/** How strong the light of a lamp can be on the plan, in percent. */
export const LIGHT_RANGE = [5, 400] as const;

/** A piece where nobody has chosen anything about its parts. */
export const USUAL_LOOK = {
  part_colors: {},
  doors: null,
  drawers: null,
  drawers_at: null,
  stairs: null,
  units: null,
  model: null,
  out: 100,
  tilt: 0,
} as const satisfies Partial<Furniture>;

/** A piece that is not linked to anything. */
export const NO_LINKS = {
  group: null,
  locked: false,
  entity: null,
  screen: null,
  chores: [],
  travel: null,
  door_entities: [],
  light: null,
  tap_action: null,
  show_state: false,
  values: [],
  show_period: true,
  style: null,
  seen_by: null,
  plate_colors: {},
  mark: null,
  mark_color: null,
  mark_size: null,
  looks: [],
} as const satisfies Partial<Furniture>;

/** From this value on, a sensor has this colour. */
export interface Threshold {
  readonly from: number;
  readonly color: string;
}

/** Where a camera looks. */
export interface DeviceCamera {
  /** Clockwise. 0 looks down the plan, like the front of a piece of furniture. */
  readonly direction: number;
  /** How wide it sees, in degrees. */
  readonly angle: number;
  /** How far the plan shows it, in metres. */
  readonly range: number;
  /** A sensor that knows when something moves in the picture. */
  readonly motion_entity: string | null;
}

/** Always from the start of today, of this week and so on. */
export const COUNT_PERIODS = ["day", "week", "month", "quarter", "year"] as const;
export type CountPeriod = (typeof COUNT_PERIODS)[number];

export interface Device {
  readonly id: string;
  readonly entity_id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly display: DeviceDisplay;
  readonly label: string | null;
  readonly tap_action: DeviceAction | null;
  readonly hold_action: DeviceAction | null;
  /** From the lowest to the highest. `null`: usual ones for this kind of sensor. */
  readonly thresholds: readonly Threshold[] | null;
  /**
   * The background of its button while it is on or open, and while it is off or closed. What is
   * never on or off, such as a sensor, has the one for "off". `null`: the usual one.
   */
  readonly color_on: string | null;
  readonly color_off: string | null;
  /** The line around its button, in the same way. */
  readonly outline_on: string | null;
  readonly outline_off: string | null;
  /** For counters: what they have counted in this time. `null`: what the sensor itself shows. */
  readonly period: CountPeriod | null;
  /** Whether the button also says which time that is, such as "this month". */
  readonly show_period: boolean;
  /** More values in the same button, usually of the same device. */
  readonly values: readonly ExtraValue[];
  /** For lamps: how strong their light is on the plan, in percent. `null`: 100, the usual one. */
  readonly light: number | null;
  readonly style: ButtonStyle | null;
  /** Null for everything that is not a camera, and for a camera without a direction. */
  readonly camera: DeviceCamera | null;
  /** The first one that is true counts. */
  readonly looks: readonly LookRule[];
  /** See `group` and `locked` of furniture. */
  readonly group: string | null;
  readonly locked: boolean;
  readonly seen_by: SeenBy;
}

/** A device where nobody has chosen anything about its button. */
export const USUAL_BUTTON = {
  display: "auto",
  label: null,
  tap_action: null,
  hold_action: null,
  thresholds: null,
  color_on: null,
  color_off: null,
  outline_on: null,
  outline_off: null,
  period: null,
  show_period: true,
  values: [],
  light: null,
  style: null,
  seen_by: null,
  camera: null,
  looks: [],
  group: null,
  locked: false,
} as const satisfies Partial<Device>;

/** An opening in the floor, for example above the stairs. One sees the floor below. */
export interface Hole {
  readonly id: string;
  readonly points: readonly Point[];
}

/** Parts of the electrical installation. A HA device needs none: it stands for itself. */
export const WIRING_KINDS = [
  "socket",
  "switch",
  "light",
  "appliance",
  "junction",
  "network",
  "antenna",
] as const;
export type WiringKind = (typeof WIRING_KINDS)[number];

export interface WiringPoint {
  /** Unique in the whole plan, because a switch can control a lamp on another floor. */
  readonly id: string;
  readonly kind: WiringKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Sockets or switches side by side in one frame. */
  readonly count: number;
  readonly label: string | null;
  /** The breaker that this hangs on. */
  readonly circuit_id: string | null;
  /** What a switch turns on: ids of points, and entity ids. What is gone is ignored. */
  readonly controls: readonly string[];
}

/** A circuit breaker in the fuse box, and the devices of Home Assistant behind it. */
export interface Circuit {
  readonly id: string;
  /** As it is written in the fuse box: "F3", "12". */
  readonly number: string;
  readonly name: string;
  /** `null`: every breaker has another one. */
  readonly color: string | null;
  readonly amps: number | null;
  /** The residual current device in front of it. */
  readonly rcd: string;
  /** Tells what goes through, or whether it is on. */
  readonly entity: string | null;
  readonly entities: readonly string[];
}

/** Sides of the house, as one sees them on the plan. */
export const ROOF_SIDES = ["top", "right", "bottom", "left"] as const;
export type RoofSide = (typeof ROOF_SIDES)[number];

export const ROOF_STYLES = ["flat", "gable", "hip", "shed"] as const;
export type RoofStyle = (typeof ROOF_STYLES)[number];

/** Its shape follows the rooms. See roof.ts. */
export interface Roof {
  readonly style: RoofStyle;
  /** How steep it is, in degrees. */
  readonly pitch: number;
  /** How far it hangs over the walls, in metres. */
  readonly overhang: number;
  /** In quarters, in degrees. 0: the ridge goes along the longer side. */
  readonly turn: number;
  /** The height of the walls below it, for an attic. `null`: as high as the floor. */
  readonly eaves: number | null;
  readonly color: string | null;
  /** The sides with solar modules. A flat roof has them with any side. */
  readonly solar: readonly RoofSide[];
}

export interface Floor {
  readonly id: string;
  readonly name: string;
  readonly ha_floor_id: string | null;
  readonly elevation: number;
  readonly height: number;
  readonly background: Background;
  /** Outer walls, seen from outside. */
  readonly outside_color: string | null;
  readonly outside_material: WallMaterial;
  readonly outside_turn: number;
  readonly roof: Roof | null;
  readonly rooms: readonly Room[];
  readonly walls: readonly Wall[];
  readonly openings: readonly Opening[];
  readonly grounds: readonly Ground[];
  readonly holes: readonly Hole[];
  readonly furniture: readonly Furniture[];
  readonly devices: readonly Device[];
  readonly wiring: readonly WiringPoint[];
  readonly seen_by: SeenBy;
}

/** `north` is the direction of north in degrees, clockwise from the top of the plan. */
/** Pictures for people, and for animals with a tracker. */
export const PERSON_ICONS = [
  "person",
  "man",
  "woman",
  "child",
  "baby",
  "elder",
  "guest",
  "cat",
  "dog",
  "star",
  "heart",
] as const;
export type PersonIcon = (typeof PERSON_ICONS)[number];

/** How somebody is shown. Without an entry, a person is shown in the usual way. */
export interface Person {
  /** A `person`, or a `device_tracker`. */
  readonly entity: string;
  /** Its state is the name of the room where this person is. `null`: found by itself. */
  readonly room_entity: string | null;
  /** `null`: every person has another one. */
  readonly color: string | null;
  /** `null`: the picture from Home Assistant, or the first letters of the name. */
  readonly icon: PersonIcon | null;
  readonly hidden: boolean;
}

/** `useful`: when nobody is at home, the alarm is on, or it rains. */
export const OPEN_WARNINGS = ["useful", "always", "never"] as const;
export type OpenWarning = (typeof OPEN_WARNINGS)[number];

/** Pictures for presets. */
export const PRESET_ICONS = [
  "day",
  "night",
  "away",
  "holiday",
  "security",
  "energy",
  "home",
  "movie",
  "party",
  "work",
  "star",
] as const;
export type PresetIcon = (typeof PRESET_ICONS)[number];

/** What a preset puts on the plan: one of our layers, or a heat map. */
export const PRESET_LAYERS = [
  "energy",
  "people",
  "security",
  "wiring",
  "temperature",
  "difference",
  "humidity",
  "co2",
  "air",
  "power",
  "efficiency",
] as const;
export type PresetLayer = (typeof PRESET_LAYERS)[number];

/** When a preset appears by itself. `armed`: the alarm is on. `away`: nobody is at home. */
export const PRESET_MOMENTS = ["day", "night", "time", "away", "armed", "entity"] as const;
export type PresetMoment = (typeof PRESET_MOMENTS)[number];

/** The light on the plan. `auto` follows the sun of Home Assistant. */
export const DAYTIMES = ["auto", "day", "night"] as const;
export type Daytime = (typeof DAYTIMES)[number];

export const PRESET_VIEWS = ["2d", "3d"] as const;

/** A look of the plan with a name. `null` everywhere: as without a preset. */
export interface Preset {
  readonly id: string;
  readonly name: string;
  readonly icon: PresetIcon;
  readonly theme: ThemeId | null;
  readonly daytime: Daytime | null;
  readonly view: (typeof PRESET_VIEWS)[number] | null;
  readonly layer: PresetLayer | null;
  /** Whether the buttons of devices, and the names of rooms, are on the plan. */
  readonly devices: boolean;
  readonly names: boolean;
  /** A scene or script that starts when somebody chooses this preset, and never by itself. */
  readonly run: string | null;
  readonly when: PresetMoment | null;
  /** For `entity`: it has to have this state. */
  readonly when_entity: string | null;
  readonly when_state: string;
  /** For `time`, like "22:30". It can go over midnight. */
  readonly from: string;
  readonly to: string;
}

export interface Plan {
  readonly schema: number;
  readonly name: string;
  readonly north: number;
  readonly theme: ThemeId;
  /** Another look while the sun is down. */
  readonly theme_night: ThemeId | null;
  readonly daytime: Daytime;
  /** Which weather one sees: `auto` is the first one, `off` is none, or an entity. */
  readonly weather: string;
  /** Whether the sun shines through windows in 2D, and the house throws a shadow. */
  readonly sunlight: boolean;
  /** Metres, or feet and inches. Only for what people read and type. */
  readonly lengths: LengthSystem;
  /** For themes with glowing lines. `null`: the colour of the theme. */
  readonly accent: string | null;
  /** The alarm of this home. Its shield is on every plan. */
  readonly alarm_entity: string | null;
  /** The fuse box where all cables start, when there are several. `null`: the first one. */
  readonly main_box: string | null;
  /** When the plan tells that windows are open. */
  readonly warn_open: OpenWarning;
  /** For all furniture that is a button. */
  readonly piece_mark: PieceMark;
  /** `null`: it depends on whether it is on. */
  readonly piece_mark_color: string | null;
  readonly piece_mark_size: number;
  /** Where the colours of heat maps begin and end. What is missing has the usual ones. */
  readonly heat: Readonly<Partial<Record<HeatScaleKind, HeatRange>>>;
  readonly people: readonly Person[];
  readonly circuits: readonly Circuit[];
  readonly presets: readonly Preset[];
  readonly rights: Rights;
  readonly floors: readonly Floor[];
}

export const EMPTY_BACKGROUND: Background = {
  image_id: null,
  scale: 0.01,
  x: 0,
  y: 0,
  rotation: 0,
  opacity: 0.5,
};
