/**
 * Checks and completes plan data from outside: files, old versions, the clipboard, an AI.
 * The server checks every save again with the same rules (custom_components/exo_floor_planner/schema.py).
 * Both are tested with the same files in tests/fixtures/plans.
 */
import { LENGTH_SYSTEMS } from "./lengths.ts";
import { roundMm } from "./geometry/vec.ts";
import {
  COUNT_PERIODS,
  DAYTIMES,
  ACTIONS,
  DEVICE_DISPLAYS,
  DRAWER_PLACES,
  KITCHEN_ABOVE,
  KITCHEN_UNITS,
  MOST_UNITS,
  RAILINGS,
  STAIR_TURNS,
  STEPS_RANGE,
  UNIT_WIDTH,
  LIGHT_RANGE,
  MOST_CHORES,
  MOST_SCREEN_RULES,
  MOST_VALUES,
  MOST_WINGS,
  WING_KINDS,
  EMPTY_BACKGROUND,
  FLOOR_MATERIALS,
  HEAT_SCALES,
  MOST_DOORS,
  PART_ROLES,
  PERSON_ICONS,
  PRESET_ICONS,
  PRESET_LAYERS,
  PRESET_MOMENTS,
  PRESET_VIEWS,
  RIGHTS_BUTTONS,
  ROOF_SIDES,
  ROOF_STYLES,
  ROOM_SENSORS,
  OPENING_TYPES,
  OPEN_WARNINGS,
  LOOK_OUTLINES,
  LOOK_TESTS,
  MARK_SIZES,
  MOST_LOOKS,
  PIECE_MARKS,
  USUAL_MARK_SIZE,
  BUTTON_COLORS,
  MOST_LINES,
  MOST_ROWS,
  PLAIN_BUTTON,
  ROW_STATE,
  SCHEMA_VERSION,
  TEXT_RANGE,
  THEMES,
  WALL_MATERIALS,
  WIRING_KINDS,
  type Plan,
} from "./types.ts";
import { MOST_LAYERS, MOST_LAYER_POINTS } from "./own-model.ts";
import { distance } from "./geometry/vec.ts";

export interface PlanProblem {
  /** Where in the file, like `floors[0].rooms[2].points`. */
  readonly path: string;
  readonly message: string;
}

export type PlanResult =
  | { readonly ok: true; readonly plan: Plan }
  | { readonly ok: false; readonly problems: readonly PlanProblem[] };

type Json = Record<string, unknown>;
type Check = (value: unknown, path: string, report: Report) => unknown;
type Report = (path: string, message: string) => void;

/** A field that may be left out, and what it then gets. */
interface Field {
  readonly check: Check;
  readonly fallback?: unknown;
  readonly required?: boolean;
}

export const LIMITS = {
  floors: 30,
  rooms: 1000,
  walls: 10000,
  openings: 5000,
  furniture: 5000,
  devices: 5000,
  points: 1000,
  coordinate: 10000,
  text: 200,
  thresholds: 10,
  values: MOST_VALUES,
  /** Sensors of one piece. */
  doors: 40,
  /** Doors, or drawers, of one piece. */
  front: MOST_DOORS,
  sensors: 50,
  people: 50,
  circuits: 200,
  presets: 30,
  users: 100,
  members: 500,
  points_together: 12,
} as const;

const isObject = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const text: Check = (v, path, report) => {
  if (typeof v !== "string") report(path, "must be text");
  else if (v.length > LIMITS.text)
    report(path, `must not be longer than ${LIMITS.text} characters`);
  return v;
};

const pattern =
  (regex: RegExp, message: string): Check =>
  (v, path, report) => {
    if (typeof v !== "string" || !regex.test(v)) report(path, message);
    return v;
  };

const id = pattern(/^[A-Za-z0-9_-]{1,64}$/, "must be a short id of letters, digits, _ or -");
const entityId = pattern(/^[a-z0-9_]+\.[a-z0-9_]+$/, "must be an entity id like light.kitchen");
/** A point of the electrical installation, or a device of Home Assistant. */
const wiringRef = pattern(
  /^([A-Za-z0-9_-]{1,64}|[a-z0-9_]+\.[a-z0-9_]+)$/,
  "must be the id of a point or an entity id",
);
const screenSource = pattern(
  /^([0-9a-f]{32}|(camera|image|media_player)\.[a-z0-9_]+)$/,
  "must be a camera, an image, a media player or the id of a file",
);
const startable = pattern(
  /^(scene|script)\.[a-z0-9_]+$/,
  "must be a scene or a script like scene.good_night",
);
const time = pattern(/^([01]\d|2[0-3]):[0-5]\d$/, "must be a time like 22:30");
const color = pattern(/^#[0-9a-fA-F]{6}$/, "must be a colour like #a1b2c3");

const number =
  (min: number, max: number): Check =>
  (v, path, report) => {
    if (typeof v !== "number" || !Number.isFinite(v)) report(path, "must be a number");
    else if (v < min || v > max) report(path, `must be between ${min} and ${max}`);
    return v;
  };

const whole =
  (min: number, max: number): Check =>
  (v, path, report) => {
    if (typeof v === "number" && Number.isFinite(v) && !Number.isInteger(v)) {
      report(path, "must be a whole number");
      return v;
    }
    return number(min, max)(v, path, report);
  };

const coordinate = number(-LIMITS.coordinate, LIMITS.coordinate);

const oneOf =
  (values: readonly string[]): Check =>
  (v, path, report) => {
    if (typeof v !== "string" || !values.includes(v)) {
      report(path, `must be one of: ${values.join(", ")}`);
    }
    return v;
  };

const yesOrNo: Check = (v, path, report) => {
  if (typeof v !== "boolean") report(path, "must be true or false");
  return v;
};

const orNull =
  (check: Check): Check =>
  (v, path, report) =>
    v === null ? null : check(v, path, report);

const point: Check = (v, path, report) => {
  if (!Array.isArray(v) || v.length !== 2) {
    report(path, "must be a point like [1.5, 2]");
    return v;
  }
  return v.map((c, i) => coordinate(c, `${path}[${i}]`, report));
};

const list =
  (check: Check, max: number, min = 0): Check =>
  (v, path, report) => {
    if (!Array.isArray(v)) {
      report(path, "must be a list");
      return v;
    }
    if (v.length < min) report(path, `needs at least ${min} entries`);
    if (v.length > max) {
      report(path, `must not have more than ${max} entries`);
      return v;
    }
    return v.map((item, i) => check(item, `${path}[${i}]`, report));
  };

const required = (check: Check): Field => ({ check, required: true });
const optional = (check: Check, fallback: unknown): Field => ({ check, fallback });

/** Unknown fields are left out. */
const object =
  (fields: Record<string, Field>): Check =>
  (v, path, report) => {
    if (!isObject(v)) {
      report(path || "plan", "must be an object");
      return v;
    }
    const result: Json = {};
    for (const [name, field] of Object.entries(fields)) {
      const at = path ? `${path}.${name}` : name;
      const value = v[name];
      if (value === undefined) {
        if (field.required) report(at, "is missing");
        else if (field.fallback !== undefined) result[name] = field.fallback;
      } else {
        result[name] = field.check(value, at, report);
      }
    }
    return result;
  };

const json: Check = (v, path, report) => {
  if (!isObject(v)) report(path, "must be an object");
  else if (JSON.stringify(v).length > 5000) report(path, "is too long");
  return v;
};

const action = object({
  action: required(oneOf(ACTIONS)),
  navigation_path: { check: text },
  perform_action: { check: entityId },
  data: { check: json },
  target: { check: json },
});

const background = object({
  image_id: optional(orNull(id), EMPTY_BACKGROUND.image_id),
  scale: optional(number(0.000001, 1000), EMPTY_BACKGROUND.scale),
  x: optional(coordinate, EMPTY_BACKGROUND.x),
  y: optional(coordinate, EMPTY_BACKGROUND.y),
  rotation: optional(number(-360, 360), EMPTY_BACKGROUND.rotation),
  opacity: optional(number(0, 1), EMPTY_BACKGROUND.opacity),
});

/** The same check for each name. What is missing stays missing. */
const some = (names: readonly string[], check: Check): Check =>
  object(Object.fromEntries(names.map((name) => [name, { check }])));

/** How far a texture is turned. */
const turn = number(-360, 360);

const heatRange = object({
  from: required(number(-1e6, 1e6)),
  to: required(number(-1e6, 1e6)),
});

const users = list(id, LIMITS.users);
/** Who sees it. `null` is everybody. */
const seenBy = optional(orNull(users), null);

const room = object({
  id: required(id),
  name: optional(text, ""),
  name_at: optional(orNull(point), null),
  area_id: optional(orNull(text), null),
  points: required(list(point, LIMITS.points, 3)),
  floor_material: optional(oneOf(FLOOR_MATERIALS), "wood"),
  floor_color: optional(orNull(color), null),
  floor_turn: optional(turn, 0),
  wall_material: optional(oneOf(WALL_MATERIALS), "paint"),
  wall_color: optional(orNull(color), null),
  wall_turn: optional(turn, 0),
  sensors: optional(some(ROOM_SENSORS, list(entityId, LIMITS.sensors)), {}),
  seen_by: seenBy,
});

const wall = object({
  id: required(id),
  a: required(point),
  b: required(point),
  thickness: optional(number(0.01, 5), 0.12),
  height: optional(orNull(number(0.01, 100)), null),
  color: optional(orNull(color), null),
  material: optional(orNull(oneOf(WALL_MATERIALS)), null),
  turn: optional(turn, 0),
});

const wing = object({
  kind: required(oneOf(WING_KINDS)),
  share: optional(number(0.05, 20), 1),
  contact_entity: optional(orNull(entityId), null),
});

const opening = object({
  id: required(id),
  wall_id: required(id),
  offset: required(number(0, 2 * LIMITS.coordinate)),
  type: required(oneOf(OPENING_TYPES)),
  width: optional(number(0.05, 100), 0.9),
  height: optional(number(0.05, 100), 2.05),
  sill: optional(number(0, 100), 0),
  hinge: optional(oneOf(["left", "right"]), "left"),
  swing: optional(oneOf(["in", "out"]), "in"),
  wings: optional(list(wing, MOST_WINGS), []),
  contact_entity: optional(orNull(entityId), null),
  cover_entity: optional(orNull(entityId), null),
  lock_entity: optional(orNull(entityId), null),
  seen_by: seenBy,
});

const ground = object({
  id: required(id),
  name: optional(text, ""),
  name_at: optional(orNull(point), null),
  area_id: optional(orNull(text), null),
  points: required(list(point, LIMITS.points, 3)),
  material: optional(oneOf(FLOOR_MATERIALS), "grass"),
  color: optional(orNull(color), null),
  turn: optional(turn, 0),
  height: optional(number(0, 10), 0),
  seen_by: seenBy,
});

const hole = object({
  id: required(id),
  points: required(list(point, LIMITS.points, 3)),
});

/** How strong its light is on the plan, in percent of the usual one. */
const light = optional(orNull(number(LIGHT_RANGE[0], LIGHT_RANGE[1])), null);

/** More values in the button of a device or a piece of furniture. */
const values = optional(
  list(
    object({
      entity: required(entityId),
      name: optional(orNull(text), null),
      period: optional(orNull(oneOf(COUNT_PERIODS)), null),
    }),
    LIMITS.values,
  ),
  [],
);
const showPeriod = optional(yesOrNo, true);

/** Own words in a button. */
const lines: Check = (v, path, report) => {
  if (typeof v === "string" && v.split("\n").length > MOST_LINES) {
    report(path, `must not have more than ${MOST_LINES} lines`);
  }
  return text(v, path, report);
};

const icon = pattern(
  /^[a-z][a-z0-9-]{0,40}:[a-z0-9_-]{1,80}$/,
  "must be the name of an icon like mdi:water-boiler",
);

const row = object({
  icon: optional(orNull(icon), null),
  text: optional(text, ""),
  shows: optional(
    list((v, path, report) => (v === ROW_STATE ? v : entityId(v, path, report)), MOST_VALUES + 1),
    [],
  ),
  size: optional(number(TEXT_RANGE[0], TEXT_RANGE[1]), 100),
});

const style = optional(
  orNull(
    object({
      text: optional(orNull(lines), PLAIN_BUTTON.text),
      rows: optional(orNull(list(row, MOST_ROWS)), PLAIN_BUTTON.rows),
      show_icon: optional(yesOrNo, PLAIN_BUTTON.show_icon),
      stacked: optional(yesOrNo, PLAIN_BUTTON.stacked),
      size: optional(number(TEXT_RANGE[0], TEXT_RANGE[1]), PLAIN_BUTTON.size),
      icon: optional(orNull(icon), PLAIN_BUTTON.icon),
      fill_on: optional(orNull(color), PLAIN_BUTTON.fill_on),
      fill_off: optional(orNull(color), PLAIN_BUTTON.fill_off),
      turn: optional(turn, PLAIN_BUTTON.turn),
      opacity: optional(number(0, 100), PLAIN_BUTTON.opacity),
    }),
  ),
  null,
);

const stairs = object({
  steps: optional(orNull(whole(STEPS_RANGE[0], STEPS_RANGE[1])), null),
  railing: optional(oneOf(RAILINGS), "none"),
  closed: optional(yesOrNo, false),
  turn: optional(oneOf(STAIR_TURNS), "right"),
});

const unit = object({
  kind: required(oneOf(KITCHEN_UNITS)),
  w: optional(number(UNIT_WIDTH[0], UNIT_WIDTH[1]), 0.6),
  above: optional(oneOf(KITCHEN_ABOVE), "none"),
});

/** How much of the size of a piece, from its left, its back or its bottom. */
const part = number(0, 1);

const model = object({
  id: required(id),
  name: optional(text, ""),
  color: required(color),
  layers: required(
    list(
      object({
        z0: required(part),
        z1: required(part),
        points: required(
          list(
            (v, path, report) => {
              const at = point(v, path, report);
              if (Array.isArray(v) && v.length === 2) {
                v.forEach((c, i) => typeof c === "number" && part(c, `${path}[${i}]`, report));
              }
              return at;
            },
            MOST_LAYER_POINTS,
            3,
          ),
        ),
      }),
      MOST_LAYERS,
      1,
    ),
  ),
});

const screen = object({
  shows: optional(orNull(screenSource), null),
  rules: optional(
    list(
      object({
        entity: required(entityId),
        state: optional(text, "on"),
        shows: required(screenSource),
      }),
      MOST_SCREEN_RULES,
    ),
    [],
  ),
});

const looks = optional(
  list(
    object({
      entity: optional(orNull(entityId), null),
      test: optional(oneOf(LOOK_TESTS), "is"),
      value: optional(text, ""),
      color: optional(orNull(color), null),
      outline: optional(oneOf(LOOK_OUTLINES), "same"),
      outline_color: optional(color, "#e53935"),
    }),
    MOST_LOOKS,
  ),
  [],
);

const chore = object({
  entity: required(entityId),
  name: optional(orNull(text), null),
  color: optional(orNull(color), null),
  limit: optional(orNull(number(0, 100)), null),
});

const travel = object({
  place: optional(orNull(entityId), null),
  battery: optional(orNull(entityId), null),
  charging: optional(orNull(entityId), null),
});

const furniture = object({
  id: required(id),
  type: required(id),
  x: required(coordinate),
  y: required(coordinate),
  w: required(number(0.01, 100)),
  d: required(number(0.01, 100)),
  h: required(number(0.001, 100)),
  z: optional(number(0, 100), 0),
  rotation: optional(number(-360, 360), 0),
  tilt: optional(number(0, 85), 0),
  color: optional(orNull(color), null),
  wood_color: optional(orNull(color), null),
  part_colors: optional(some(PART_ROLES, color), {}),
  doors: optional(orNull(whole(0, LIMITS.front)), null),
  drawers: optional(orNull(whole(0, LIMITS.front)), null),
  drawers_at: optional(orNull(oneOf(DRAWER_PLACES)), null),
  stairs: optional(orNull(stairs), null),
  units: optional(orNull(list(unit, MOST_UNITS, 1)), null),
  model: optional(orNull(model), null),
  screen: optional(orNull(screen), null),
  chores: optional(list(chore, MOST_CHORES), []),
  travel: optional(orNull(travel), null),
  out: optional(number(0, 100), 100),
  entity: optional(orNull(entityId), null),
  door_entities: optional(list(orNull(entityId), LIMITS.doors), []),
  light,
  tap_action: optional(orNull(action), null),
  show_state: optional(yesOrNo, false),
  values,
  show_period: showPeriod,
  style,
  plate_colors: optional(some(BUTTON_COLORS, color), {}),
  mark: optional(orNull(oneOf(PIECE_MARKS)), null),
  mark_color: optional(orNull(color), null),
  mark_size: optional(orNull(number(...MARK_SIZES)), null),
  looks,
  group: optional(orNull(id), null),
  locked: optional(yesOrNo, false),
  seen_by: seenBy,
});

const threshold = object({ from: required(number(-1e9, 1e9)), color: required(color) });

const camera = object({
  direction: optional(number(-360, 360), 0),
  angle: optional(number(1, 360), 90),
  range: optional(number(0.1, 100), 6),
  motion_entity: optional(orNull(entityId), null),
});

const device = object({
  id: required(id),
  entity_id: required(entityId),
  x: required(coordinate),
  y: required(coordinate),
  z: optional(number(-100, 100), 1),
  display: optional(oneOf(DEVICE_DISPLAYS), "auto"),
  label: optional(orNull(text), null),
  tap_action: optional(orNull(action), null),
  hold_action: optional(orNull(action), null),
  thresholds: optional(orNull(list(threshold, LIMITS.thresholds)), null),
  color_on: optional(orNull(color), null),
  color_off: optional(orNull(color), null),
  outline_on: optional(orNull(color), null),
  outline_off: optional(orNull(color), null),
  period: optional(orNull(oneOf(COUNT_PERIODS)), null),
  show_period: showPeriod,
  values,
  light,
  style,
  camera: optional(orNull(camera), null),
  looks,
  group: optional(orNull(id), null),
  locked: optional(yesOrNo, false),
  seen_by: seenBy,
});

const wiringPoint = object({
  id: required(id),
  kind: required(oneOf(WIRING_KINDS)),
  x: required(coordinate),
  y: required(coordinate),
  z: optional(number(-100, 100), 0.3),
  count: optional(whole(1, LIMITS.points_together), 1),
  label: optional(orNull(text), null),
  circuit_id: optional(orNull(id), null),
  controls: optional(list(wiringRef, LIMITS.members), []),
});

const circuit = object({
  id: required(id),
  number: optional(text, ""),
  name: optional(text, ""),
  color: optional(orNull(color), null),
  amps: optional(orNull(number(0.1, 1000)), null),
  rcd: optional(text, ""),
  entity: optional(orNull(entityId), null),
  entities: optional(list(entityId, LIMITS.members), []),
});

const weather = pattern(
  /^(auto|off|weather\.[a-z0-9_]+)$/,
  "must be auto, off or a weather entity",
);

const roof = object({
  style: optional(oneOf(ROOF_STYLES), "gable"),
  pitch: optional(number(1, 70), 35),
  overhang: optional(number(0, 3), 0.4),
  turn: optional(turn, 0),
  eaves: optional(orNull(number(0, 100)), null),
  color: optional(orNull(color), null),
  solar: optional(list(oneOf(ROOF_SIDES), ROOF_SIDES.length), []),
});

const floor = object({
  id: required(id),
  name: optional(text, ""),
  ha_floor_id: optional(orNull(text), null),
  elevation: optional(number(-1000, 1000), 0),
  height: optional(number(0.1, 100), 2.5),
  background: optional(background, EMPTY_BACKGROUND),
  outside_color: optional(orNull(color), null),
  outside_material: optional(oneOf(WALL_MATERIALS), "paint"),
  outside_turn: optional(turn, 0),
  roof: optional(orNull(roof), null),
  rooms: optional(list(room, LIMITS.rooms), []),
  walls: optional(list(wall, LIMITS.walls), []),
  openings: optional(list(opening, LIMITS.openings), []),
  grounds: optional(list(ground, LIMITS.rooms), []),
  holes: optional(list(hole, LIMITS.rooms), []),
  furniture: optional(list(furniture, LIMITS.furniture), []),
  devices: optional(list(device, LIMITS.devices), []),
  wiring: optional(list(wiringPoint, LIMITS.devices), []),
  seen_by: seenBy,
});

const person = object({
  entity: required(entityId),
  room_entity: optional(orNull(entityId), null),
  color: optional(orNull(color), null),
  icon: optional(orNull(oneOf(PERSON_ICONS)), null),
  hidden: optional(yesOrNo, false),
});

const preset = object({
  id: required(id),
  name: optional(text, ""),
  icon: optional(oneOf(PRESET_ICONS), "star"),
  theme: optional(orNull(oneOf(THEMES)), null),
  daytime: optional(orNull(oneOf(DAYTIMES)), null),
  view: optional(orNull(oneOf(PRESET_VIEWS)), null),
  layer: optional(orNull(oneOf(PRESET_LAYERS)), null),
  devices: optional(yesOrNo, true),
  names: optional(yesOrNo, true),
  run: optional(orNull(startable), null),
  when: optional(orNull(oneOf(PRESET_MOMENTS)), null),
  when_entity: optional(orNull(entityId), null),
  when_state: optional(text, "on"),
  from: optional(time, "22:00"),
  to: optional(time, "06:00"),
});

const rights = object({
  open: optional(orNull(users), null),
  edit: optional(users, []),
  buttons: optional(some(RIGHTS_BUTTONS, users), {}),
});

const plan = object({
  schema: required(number(1, SCHEMA_VERSION)),
  name: optional(text, "Home"),
  north: optional(number(-360, 360), 0),
  theme: optional(oneOf(THEMES), "home"),
  theme_night: optional(orNull(oneOf(THEMES)), null),
  daytime: optional(oneOf(DAYTIMES), "auto"),
  weather: optional(weather, "auto"),
  sunlight: optional(yesOrNo, true),
  lengths: optional(oneOf(LENGTH_SYSTEMS), "auto"),
  accent: optional(orNull(color), null),
  alarm_entity: optional(orNull(entityId), null),
  main_box: optional(orNull(id), null),
  warn_open: optional(oneOf(OPEN_WARNINGS), "useful"),
  piece_mark: optional(oneOf(PIECE_MARKS), "none"),
  piece_mark_color: optional(orNull(color), null),
  piece_mark_size: optional(number(...MARK_SIZES), USUAL_MARK_SIZE),
  heat: optional(some(HEAT_SCALES, heatRange), {}),
  people: optional(list(person, LIMITS.people), []),
  circuits: optional(list(circuit, LIMITS.circuits), []),
  presets: optional(list(preset, LIMITS.presets), []),
  rights: optional(rights, { open: null, edit: [], buttons: {} }),
  floors: required(list(floor, LIMITS.floors, 1)),
});

/**
 * Before version 6, the height of these pieces was the one of their upper edge, and there was no
 * `z`. Their own height is `a + b * width + c * height`. Keep in step with `_HUNG` in schema.py.
 */
const HUNG: ReadonlyMap<string, readonly [a: number, b: number, c: number]> = new Map([
  ["air_conditioner", [0.3, 0, 0]],
  ["bath_mirror", [0.7, 0, 0]],
  ["coat_rack", [0, 0, 0.58]],
  ["fuse_box", [0.65, 0, 0]],
  ["hood", [0.6, 0, 0]],
  ["inverter", [0.6, 0, 0]],
  ["microwave", [0.3, 0, 0]],
  ["picture", [0, 0.7, 0]],
  ["projector_screen", [0, 0.6, 0]],
  ["radiator", [-0.12, 0, 1]],
  ["towel_radiator", [-0.15, 0, 1]],
  ["wall_cabinet", [0.7, 0, 0]],
  ["wall_shelf", [0.25, 0, 0]],
  ["wall_tv", [0, 0.57, 0]],
  ["wallbox", [0, 0, 0.6]],
  ["whiteboard", [0, 0, 0.58]],
]);

/** Everything stays where it was. What is wrong stays wrong, for the check to find it. */
function hang(piece: Json): Json {
  const { type, w, h } = piece;
  const own = HUNG.get(String(type));
  if (!own || typeof w !== "number" || typeof h !== "number") return piece;
  const height = roundMm(Math.max(0.01, own[0] + own[1] * w + own[2] * h));
  return { ...piece, h: height, z: roundMm(Math.max(0, h - height)) };
}

/**
 * Before version 13, the colours of a button that shows its value were only a line around it. They
 * stay that line, and its background is free to choose.
 */
function lineAround(device: Json): Json {
  if (device["display"] !== "label") return device;
  const { color_on, color_off, ...rest } = device;
  return { ...rest, outline_on: color_on ?? null, outline_off: color_off ?? null };
}

function changeAll(plan: Json, name: "furniture" | "devices", change: (thing: Json) => Json): Json {
  const each = (v: unknown, next: (item: Json) => Json): unknown =>
    Array.isArray(v) ? v.map((item: unknown) => (isObject(item) ? next(item) : item)) : v;
  return {
    ...plan,
    floors: each(plan["floors"], (floor) =>
      name in floor ? { ...floor, [name]: each(floor[name], change) } : floor,
    ),
  };
}

/**
 * Steps from one version of the format to the next: `MIGRATIONS[1]` turns version 1 into 2.
 * Keep in step with `MIGRATIONS` in custom_components/exo_floor_planner/schema.py.
 */
export const MIGRATIONS: Readonly<Record<number, (old: Json) => Json>> = {
  // 2 has `thresholds` for devices. Nothing to change: a missing field means "the usual ones".
  // It is a new version so that an old page can not save the plan and lose them.
  1: (plan) => plan,
  // 3 has more floors, finishes for walls, a second colour for furniture, areas around the
  // house, and themes. A plan without them looks as before.
  2: (plan) => plan,
  // 4 knows where cameras look.
  3: (plan) => plan,
  // 5 has an alarm.
  4: (plan) => plan,
  // 6 knows where people have put the names of rooms, and how high furniture hangs.
  5: (plan) => changeAll(plan, "furniture", hang),
  // 7 has colours for devices that are on and off, and holes in floors.
  6: (plan) => plan,
  // 8 knows three more themes.
  7: (plan) => plan,
  // 9 knows which sensors belong to a room, and the scales of heat maps.
  8: (plan) => plan,
  // 10 knows how people are shown, and which sensors notice them.
  9: (plan) => plan,
  // 11 knows the electrical installation: breakers, and what hangs on them.
  10: (plan) => plan,
  // 12 has turned textures, the number of doors and drawers, and colours for parts of furniture.
  11: (plan) => plan,
  // 13 knows outlines of buttons, periods of counters, and the main fuse box.
  12: (plan) => changeAll(plan, "devices", lineAround),
  // 14 knows when to warn about open windows, where motion sensors look, and what is planned.
  13: (plan) => plan,
  // 15 has presets.
  14: (plan) => plan,
  // 16 knows how strong the light of a lamp is on the plan.
  15: (plan) => plan,
  // 17 knows more values in one button, and what furniture tells about its device.
  16: (plan) => plan,
  // 18 knows the text, the icon, the size and the background of buttons.
  17: (plan) => plan,
  // 19 knows who sees what, and who may edit the plan.
  18: (plan) => plan,
  // 20 knows every line of a button.
  19: (plan) => plan,
  // 21 has one more button that can be for some people only.
  20: (plan) => plan,
  // 22 knows roofs, the weather, and sunlight in 2D.
  21: (plan) => plan,
  // 23 knows how stairs are built, kitchens from parts, and feet and inches.
  22: (plan) => plan,
  // 24 has own 3D models, and awnings that are not all the way out.
  23: (plan) => plan,
  // 25 knows what screens show.
  24: (plan) => plan,
  // 26 has solar modules on roofs.
  25: (plan) => plan,
  // 27 knows what furniture tells about the work at home.
  26: (plan) => plan,
  // 28 knows where robots and vehicles are.
  27: (plan) => plan,
  // 29 has acoustic panels for walls.
  28: (plan) => plan,
  // 30 knows windows and doors with several wings.
  29: (plan) => plan,
  // 31 has windows in roofs.
  30: (plan) => plan,
  // 32 marks furniture that is a button.
  31: (plan) => plan,
  // 33 has groups of furniture and devices.
  32: (plan) => plan,
  // 34 has locked furniture and devices.
  33: (plan) => plan,
  // 35 has conditions for the look of things, and how wide the line around furniture is.
  34: (plan) => plan,
};

export function migrate(
  data: Json,
  migrations: Readonly<Record<number, (old: Json) => Json>> = MIGRATIONS,
  target: number = SCHEMA_VERSION,
): Json {
  let current = data;
  let version = Number(current["schema"]);
  while (version < target) {
    const step = migrations[version];
    if (!step) throw new Error(`No migration from plan version ${version}`);
    version += 1;
    current = { ...step(current), schema: version };
  }
  return current;
}

/** Checks data from outside. Missing optional fields are filled in. */
export function parsePlan(data: unknown): PlanResult {
  const problems: PlanProblem[] = [];
  const report: Report = (path, message) => {
    problems.push({ path, message });
  };
  if (!isObject(data)) {
    report("plan", "must be an object");
    return { ok: false, problems };
  }
  const version = data["schema"];
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    report("schema", "must be the version of the plan format, for example 1");
    return { ok: false, problems };
  }
  if (version > SCHEMA_VERSION) {
    report(
      "schema",
      `is ${version}, but this Exo Floor Planner only knows up to ${SCHEMA_VERSION}`,
    );
    return { ok: false, problems };
  }

  const result = plan(migrate(data), "", report) as Plan;
  if (problems.length === 0) checkReferences(result, report);
  return problems.length > 0 ? { ok: false, problems } : { ok: true, plan: result };
}

function checkReferences(result: Plan, report: Report): void {
  const unique = (
    items: readonly { id: string }[],
    path: string,
    taken: readonly { id: string }[] = [],
  ): void => {
    const seen = new Set(taken.map((item) => item.id));
    items.forEach((item, i) => {
      if (seen.has(item.id)) report(`${path}[${i}].id`, `"${item.id}" is used twice`);
      seen.add(item.id);
    });
  };
  unique(result.floors, "floors");
  for (const [kind, range] of Object.entries(result.heat)) {
    if (range.to <= range.from) report(`heat.${kind}.to`, 'must be more than "from"');
  }
  result.people.forEach(({ entity }, i) => {
    if (result.people.findIndex((p) => p.entity === entity) < i) {
      report(`people[${i}].entity`, "is there twice");
    }
  });
  unique(result.presets, "presets");
  unique(result.circuits, "circuits");
  const fed = new Set<string>();
  result.circuits.forEach((c, i) => {
    c.entities.forEach((entity, j) => {
      if (fed.has(entity)) report(`circuits[${i}].entities[${j}]`, "is there twice");
      fed.add(entity);
    });
  });
  const breakers = new Set(result.circuits.map((c) => c.id));
  const before: { id: string }[] = [];
  result.floors.forEach((f, i) => {
    const at = `floors[${i}]`;
    unique(f.rooms, `${at}.rooms`);
    // Rooms and areas outside are looked up together.
    unique(f.grounds, `${at}.grounds`, f.rooms);
    unique(f.holes, `${at}.holes`);
    unique(f.walls, `${at}.walls`);
    unique(f.openings, `${at}.openings`);
    unique(f.furniture, `${at}.furniture`);
    unique(f.devices, `${at}.devices`);
    unique(f.wiring, `${at}.wiring`, before);
    before.push(...f.wiring);
    f.wiring.forEach(({ circuit_id }, j) => {
      if (circuit_id !== null && !breakers.has(circuit_id)) {
        report(`${at}.wiring[${j}].circuit_id`, `there is no breaker "${circuit_id}"`);
      }
    });
    const walls = new Map(f.walls.map((w) => [w.id, w]));
    f.openings.forEach((o, j) => {
      const on = walls.get(o.wall_id);
      if (!on) {
        report(`${at}.openings[${j}].wall_id`, `there is no wall "${o.wall_id}" on this floor`);
      } else if (o.offset > distance(on.a, on.b) + 0.01) {
        report(`${at}.openings[${j}].offset`, "lies past the end of the wall");
      }
    });
  });
}
