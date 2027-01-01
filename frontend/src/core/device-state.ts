/**
 * Turns Home Assistant states into what the plan shows. Both views use this, so a lamp has
 * the same colour in 2D and in 3D.
 */
import { lookNow } from "./looks.ts";
import { isCloth } from "./furniture/rolled.ts";
import type { EntityState } from "./entity-state.ts";
import { plannedKind } from "./planned.ts";
import { sensorDoors, type SensorDoor } from "./piece-doors.ts";
import { contactsOf, ownWings } from "./wings.ts";
import {
  travelEntities,
  type ActionType,
  type Device,
  type DeviceAction,
  type Floor,
  type Furniture,
  type Opening,
} from "./types.ts";

export type States = Readonly<Record<string, EntityState | undefined>>;
export type Rgb = readonly [r: number, g: number, b: number];

/** `missing`: the entity does not exist (any more). */
export type Problem = "missing" | "unavailable" | "unknown";

export const domainOf = (entityId: string): string => entityId.split(".", 1)[0]!;

export function problemOf(state: EntityState | undefined): Problem | null {
  if (!state) return "missing";
  if (state.state === "unavailable") return "unavailable";
  if (state.state === "unknown") return "unknown";
  return null;
}

/** Scenes, scripts and buttons are "unknown" until they are used once. That is fine. */
const UNKNOWN_IS_FINE = new Set(["scene", "script", "button", "input_button", "event"]);

const NOT_ACTIVE: Readonly<Record<string, readonly string[]>> = {
  cover: ["closed"],
  valve: ["closed"],
  lock: ["locked"],
  climate: ["off"],
  water_heater: ["off"],
  humidifier: ["off"],
  media_player: ["off", "standby", "idle", "paused"],
  vacuum: ["docked", "idle", "paused", "charging"],
  lawn_mower: ["docked", "paused"],
  camera: ["idle"],
  alarm_control_panel: ["disarmed"],
  person: ["not_home"],
  device_tracker: ["not_home"],
};
/** Domains that show a value or can be started, but are never "on". */
const NEVER_ACTIVE = new Set([
  "sensor",
  "scene",
  "button",
  "input_button",
  "number",
  "input_number",
  "select",
  "input_select",
  "weather",
  "camera",
  "event",
]);

/** Whether something is on or off, open or closed. Then each of both can have its own colour. */
export const hasTwoStates = (entityId: string): boolean => {
  const domain = domainOf(entityId);
  return !NEVER_ACTIVE.has(domain) && domain !== "climate";
};

export function isActive(state: EntityState | undefined): boolean {
  if (!state || problemOf(state)) return false;
  const domain = domainOf(state.entity_id);
  if (NEVER_ACTIVE.has(domain)) return false;
  const quiet = NOT_ACTIVE[domain];
  return quiet ? !quiet.includes(state.state) : state.state === "on";
}

// ---------------------------------------------------------------------------------------
// Light

/** Colour of white light by temperature. Values in between are mixed. */
const WHITES: readonly (readonly [kelvin: number, rgb: Rgb])[] = [
  [1800, [255, 126, 0]],
  [2200, [255, 147, 44]],
  [2700, [255, 169, 87]],
  [3000, [255, 180, 107]],
  [3500, [255, 196, 137]],
  [4000, [255, 209, 163]],
  [5000, [255, 228, 206]],
  [6500, [255, 249, 253]],
  [8000, [227, 233, 255]],
  [12000, [195, 209, 255]],
];

export function kelvinToRgb(kelvin: number): Rgb {
  const first = WHITES[0]!;
  if (kelvin <= first[0]) return first[1];
  for (let i = 1; i < WHITES.length; i++) {
    const [high, to] = WHITES[i]!;
    if (kelvin > high) continue;
    const [low, from] = WHITES[i - 1]!;
    const t = (kelvin - low) / (high - low);
    return [0, 1, 2].map((c) => Math.round(from[c]! + (to[c]! - from[c]!) * t)) as unknown as Rgb;
  }
  return WHITES[WHITES.length - 1]![1];
}

const DEFAULT_LIGHT = kelvinToRgb(2700);

const isRgb = (v: unknown): v is Rgb =>
  Array.isArray(v) && v.length === 3 && v.every((c) => typeof c === "number" && Number.isFinite(c));

const finite = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

export interface LightState {
  readonly on: boolean;
  readonly color: Rgb;
  /** 0 to 1 */
  readonly brightness: number;
}

export function lightState(state: EntityState | undefined): LightState {
  if (!state || state.state !== "on") return { on: false, color: DEFAULT_LIGHT, brightness: 0 };
  const { rgb_color, color_temp_kelvin, color_mode, brightness } = state.attributes;
  const kelvin = finite(color_temp_kelvin);
  let color: Rgb = DEFAULT_LIGHT;
  if (kelvin !== null && (color_mode === "color_temp" || !isRgb(rgb_color))) {
    color = kelvinToRgb(kelvin);
  } else if (isRgb(rgb_color)) {
    color = rgb_color;
  }
  const level = finite(brightness);
  return {
    on: true,
    color,
    brightness: level === null ? 1 : Math.min(1, Math.max(0, level / 255)),
  };
}

// ---------------------------------------------------------------------------------------
// Doors, windows, blinds

export interface OpeningState {
  /** 0 closed, 1 open, null when nothing tells us. */
  readonly open: number | null;
  /** The same for each wing, when it has several. */
  readonly wings: readonly (number | null)[];
  /** How much a blind lets through: 0 down, 1 up, null without a blind. */
  readonly shade: number | null;
  readonly locked: boolean | null;
  readonly problem: Problem | null;
}

/** 0 closed, 1 open. */
export function coverPosition(state: EntityState | undefined): number | null {
  if (!state || problemOf(state)) return null;
  const position = finite(state.attributes["current_position"]);
  if (position !== null) return Math.min(1, Math.max(0, position / 100));
  if (state.state === "open" || state.state === "closing") return 1;
  if (state.state === "closed" || state.state === "opening") return 0;
  return null;
}

/** Contact sensors are "on" when open. Locks and covers can also be used as a contact. */
function contactOpen(state: EntityState | undefined): number | null {
  if (!state || problemOf(state)) return null;
  if (domainOf(state.entity_id) === "cover") return coverPosition(state);
  if (state.state === "on" || state.state === "open") return 1;
  if (state.state === "off" || state.state === "closed") return 0;
  return null;
}

/**
 * A door of a piece of furniture. When nothing is known, it is closed as on a paper plan, and
 * an awning is out.
 */
export function pieceDoorState(
  { sensor, door }: Pick<SensorDoor, "sensor" | "door">,
  states: States | null,
): { readonly open: number; readonly problem: Problem | null } {
  const state = states?.[sensor];
  const unknown = isCloth(door.kind) ? 1 : 0;
  return { open: contactOpen(state) ?? unknown, problem: states ? problemOf(state) : null };
}

/** In a garage door or sliding door the cover *is* the door. Elsewhere it is a blind. */
export const coverIsDoor = (opening: Opening): boolean =>
  opening.type === "garage_door" || opening.type === "sliding_door";

/** A door as on a paper plan: nothing is known about it. */
const ON_PAPER: OpeningState = {
  open: null,
  wings: [],
  shade: null,
  locked: null,
  problem: null,
};

/** Without states (null), everything looks as on a paper plan. */
export function openingState(opening: Opening, states: States | null): OpeningState {
  if (!states) return ON_PAPER;
  const { contact_entity, cover_entity, lock_entity } = opening;
  const contact = contact_entity ? states[contact_entity] : undefined;
  const cover = cover_entity ? states[cover_entity] : undefined;
  const lock = lock_entity ? states[lock_entity] : undefined;

  const whole = contact_entity ? contactOpen(contact) : null;
  const wings = ownWings(opening).map(({ kind, contact_entity: own }) =>
    own ? contactOpen(states[own]) : kind === "fixed" ? null : whole,
  );
  const known = [whole, ...wings].filter((o) => o !== null);
  let open = known.length > 0 ? Math.max(...known) : null;
  let shade: number | null = null;
  if (cover_entity) {
    const position = coverPosition(cover);
    if (coverIsDoor(opening)) open = position ?? open;
    else shade = position;
  }
  const used: [string | null, EntityState | undefined][] = [
    ...contactsOf(opening).map((id): [string, EntityState | undefined] => [id, states[id]]),
    [cover_entity, cover],
    [lock_entity, lock],
  ];
  return {
    open,
    wings,
    shade,
    locked: lock && !problemOf(lock) ? lock.state === "locked" : null,
    problem: used.reduce<Problem | null>((p, [id, s]) => p ?? (id ? problemOf(s) : null), null),
  };
}

/** How far each wing is open, for one wing or for several. Null: nothing tells us. */
export const wingsOpen = ({ open, wings }: OpeningState): readonly (number | null)[] =>
  wings.length > 0 ? wings : [open];

/** The sensor to show for a door or window: of what is open, or else the first one. */
export function openContact(opening: Opening, states: States): string | null {
  const all = contactsOf(opening);
  return all.find((id) => (contactOpen(states[id]) ?? 0) > 0.02) ?? all[0] ?? null;
}

/** Lamps shine through holes, and through doors that a sensor reports as open. */
export const lightPasses = (opening: Opening, states: States): boolean =>
  opening.type === "opening" ||
  (opening.type !== "window" && (openingState(opening, states).open ?? 0) > 0.3);

// ---------------------------------------------------------------------------------------
// Devices

export interface DeviceState {
  readonly domain: string;
  readonly active: boolean;
  readonly problem: Problem | null;
  /** Set for lights that are on. */
  readonly light: LightState | null;
  /** A camera whose sensor sees something move. */
  readonly motion: boolean;
  /** Something is wrong and a person should look: smoke, water, gas, an open safety device. */
  readonly alert: boolean;
  /** Shows its value as text instead of an icon. */
  readonly asLabel: boolean;
  /** Whether it has the colours for "on". Only for what has two states. */
  readonly isOn: boolean;
  /** No problem, no alert, and nothing moves: it can look like somebody wants it. */
  readonly isQuiet: boolean;
  /** The background that somebody chose for this state. Never for a problem or an alert. */
  readonly tint: string | null;
  /** The same for the line around its button. */
  readonly outline: string | null;
}

const ALERT_CLASSES = new Set(["smoke", "gas", "carbon_monoxide", "moisture", "safety", "problem"]);

export function deviceState(device: Device, states: States): DeviceState {
  const state = states[device.entity_id];
  const domain = domainOf(device.entity_id);
  const found = problemOf(state);
  const isFine = found === "unknown" && UNKNOWN_IS_FINE.has(domain);
  const problem = isFine || plannedKind(device.entity_id) ? null : found;
  const sensor = device.camera?.motion_entity;
  const motion = Boolean(sensor && isActive(states[sensor]));
  const active = isActive(state) || motion;
  const deviceClass = String(state?.attributes["device_class"] ?? "");
  const alert =
    (domain === "binary_sensor" && active && ALERT_CLASSES.has(deviceClass)) ||
    (domain === "alarm_control_panel" && state?.state === "triggered");
  // What is never on has only the colours for "off". A thermostat is neither.
  const isOn = active && hasTwoStates(device.entity_id);
  const isQuiet = !problem && !alert && !motion;
  // A condition also counts while the device does not answer. Nothing hides an alert.
  const look = alert ? null : lookNow(device.looks, device.entity_id, states);
  const ownOutline = isQuiet ? device[isOn ? "outline_on" : "outline_off"] : null;
  return {
    domain,
    active,
    motion,
    problem,
    light: domain === "light" && active ? lightState(state) : null,
    alert,
    isOn,
    isQuiet,
    tint: look?.color ?? (isQuiet ? device[isOn ? "color_on" : "color_off"] : null),
    outline:
      look?.outline === "on" ? look.outline_color : look?.outline === "off" ? null : ownOutline,
    asLabel:
      device.display === "label" ||
      (device.display === "auto" && (domain === "sensor" || domain === "climate")),
  };
}

// ---------------------------------------------------------------------------------------
// Actions

const TOGGLED_BY_TAP = new Set(["light", "switch", "fan", "input_boolean"]);
const RISKY_COVERS = new Set(["garage", "gate", "door"]);

/** What a tap does when the user did not choose something else. */
export const defaultTap = (entityId: string): ActionType =>
  TOGGLED_BY_TAP.has(domainOf(entityId)) ? "toggle" : "more-info";

/**
 * Locks, garage doors, gates, alarms, and scenes with one of them: they always ask first, and
 * "all off" skips them.
 */
export function isRisky(entityId: string, states: States): boolean {
  const domain = domainOf(entityId);
  if (domain === "lock" || domain === "alarm_control_panel") return true;
  if (domain === "scene") {
    const members = states[entityId]?.attributes["entity_id"];
    return (
      Array.isArray(members) &&
      members.some(
        (id) => typeof id === "string" && domainOf(id) !== "scene" && isRisky(id, states),
      )
    );
  }
  return (
    domain === "cover" && RISKY_COVERS.has(String(states[entityId]?.attributes["device_class"]))
  );
}

/** All entities that an action can reach, as far as the plan knows them. */
export function actionTargets(device: Device, action: DeviceAction): string[] {
  if (action.action === "toggle") return [device.entity_id];
  if (action.action !== "perform-action") return [];
  const ids = [action.target?.["entity_id"], action.data?.["entity_id"]].flat();
  return ids.filter((id): id is string => typeof id === "string");
}

/** An action needs a question first when it can open or disarm something. */
export function needsConfirmation(device: Device, action: DeviceAction, states: States): boolean {
  if (actionTargets(device, action).some((id) => isRisky(id, states))) return true;
  const domain = action.action === "perform-action" ? domainOf(action.perform_action ?? "") : "";
  return domain === "lock" || domain === "alarm_control_panel";
}

// ---------------------------------------------------------------------------------------
// Which entities matter

/** Everything that a screen looks at. Its pictures of your own are no entities. */
export const screenEntities = ({ screen }: Pick<Furniture, "screen">): string[] =>
  screen
    ? [screen.shows, ...screen.rules.flatMap((r) => [r.entity, r.shows])].filter(
        (e): e is string => e !== null && e.includes("."),
      )
    : [];

const floorEntities = new WeakMap<Floor, ReadonlySet<string>>();

/** Every entity that can change how a floor looks. */
export function entitiesOf(floor: Floor): ReadonlySet<string> {
  let ids = floorEntities.get(floor);
  if (!ids) {
    const found = new Set<string>();
    for (const d of floor.devices) {
      found.add(d.entity_id);
      if (d.camera?.motion_entity) found.add(d.camera.motion_entity);
      for (const { entity } of d.values) found.add(entity);
      for (const { entity } of d.looks) if (entity) found.add(entity);
    }
    for (const f of floor.furniture) {
      for (const id of screenEntities(f)) found.add(id);
      for (const { entity } of f.chores) found.add(entity);
      for (const id of travelEntities(f)) found.add(id);
      for (const { entity } of f.looks) if (entity) found.add(entity);
      if (!f.entity) continue;
      found.add(f.entity);
      for (const { entity } of f.values) found.add(entity);
    }
    for (const d of sensorDoors(floor)) found.add(d.sensor);
    for (const o of floor.openings) {
      for (const id of [...contactsOf(o), o.cover_entity, o.lock_entity]) if (id) found.add(id);
    }
    ids = found;
    floorEntities.set(floor, ids);
  }
  return ids;
}

const SUN: ReadonlySet<string> = new Set(["sun.sun"]);

/**
 * What a view has to follow: the floor, and in 3D also the other floors and the sun. In 2D
 * only a theme for the night needs the sun.
 */
export const watchedEntities = (
  floor: Floor,
  others: readonly Floor[] | null,
  withSun = false,
): readonly ReadonlySet<string>[] =>
  others
    ? [SUN, ...others.map(entitiesOf)]
    : withSun
      ? [SUN, entitiesOf(floor)]
      : [entitiesOf(floor)];

/** `hass` changes many times per second. This tells whether anything here really changed. */
export function statesChanged(
  before: States,
  now: States,
  groups: readonly ReadonlySet<string>[],
): boolean {
  if (before === now) return false;
  return groups.some((ids) => {
    for (const id of ids) if (before[id] !== now[id]) return true;
    return false;
  });
}
