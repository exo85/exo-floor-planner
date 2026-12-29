/**
 * Checks and completes plan data from outside: files, old versions, the clipboard, an AI.
 * The server checks every save again with the same rules (custom_components/exo_floor_planner/schema.py).
 * Both are tested with the same files in tests/fixtures/plans.
 */
import {
  ACTIONS,
  DEVICE_DISPLAYS,
  EMPTY_BACKGROUND,
  FLOOR_MATERIALS,
  OPENING_TYPES,
  SCHEMA_VERSION,
  THEMES,
  WALL_MATERIALS,
  type Plan,
} from "./types.ts";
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
  doors: 24,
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
const color = pattern(/^#[0-9a-fA-F]{6}$/, "must be a colour like #a1b2c3");

const number =
  (min: number, max: number): Check =>
  (v, path, report) => {
    if (typeof v !== "number" || !Number.isFinite(v)) report(path, "must be a number");
    else if (v < min || v > max) report(path, `must be between ${min} and ${max}`);
    return v;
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

const room = object({
  id: required(id),
  name: optional(text, ""),
  name_at: optional(orNull(point), null),
  area_id: optional(orNull(text), null),
  points: required(list(point, LIMITS.points, 3)),
  floor_material: optional(oneOf(FLOOR_MATERIALS), "wood"),
  floor_color: optional(orNull(color), null),
  wall_material: optional(oneOf(WALL_MATERIALS), "paint"),
  wall_color: optional(orNull(color), null),
});

const wall = object({
  id: required(id),
  a: required(point),
  b: required(point),
  thickness: optional(number(0.01, 5), 0.12),
  height: optional(orNull(number(0.01, 100)), null),
  color: optional(orNull(color), null),
  material: optional(orNull(oneOf(WALL_MATERIALS)), null),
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
  contact_entity: optional(orNull(entityId), null),
  cover_entity: optional(orNull(entityId), null),
  lock_entity: optional(orNull(entityId), null),
});

const ground = object({
  id: required(id),
  name: optional(text, ""),
  name_at: optional(orNull(point), null),
  area_id: optional(orNull(text), null),
  points: required(list(point, LIMITS.points, 3)),
  material: optional(oneOf(FLOOR_MATERIALS), "grass"),
  color: optional(orNull(color), null),
  height: optional(number(0, 10), 0),
});

const furniture = object({
  id: required(id),
  type: required(id),
  x: required(coordinate),
  y: required(coordinate),
  w: required(number(0.01, 100)),
  d: required(number(0.01, 100)),
  h: required(number(0.001, 100)),
  rotation: optional(number(-360, 360), 0),
  color: optional(orNull(color), null),
  wood_color: optional(orNull(color), null),
  entity: optional(orNull(entityId), null),
  door_entities: optional(list(orNull(entityId), LIMITS.doors), []),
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
  camera: optional(orNull(camera), null),
});

const floor = object({
  id: required(id),
  name: optional(text, ""),
  ha_floor_id: optional(orNull(text), null),
  elevation: optional(number(-1000, 1000), 0),
  height: optional(number(0.5, 100), 2.5),
  background: optional(background, EMPTY_BACKGROUND),
  outside_color: optional(orNull(color), null),
  outside_material: optional(oneOf(WALL_MATERIALS), "paint"),
  rooms: optional(list(room, LIMITS.rooms), []),
  walls: optional(list(wall, LIMITS.walls), []),
  openings: optional(list(opening, LIMITS.openings), []),
  grounds: optional(list(ground, LIMITS.rooms), []),
  furniture: optional(list(furniture, LIMITS.furniture), []),
  devices: optional(list(device, LIMITS.devices), []),
});

const plan = object({
  schema: required(number(1, SCHEMA_VERSION)),
  name: optional(text, "Home"),
  north: optional(number(-360, 360), 0),
  theme: optional(oneOf(THEMES), "home"),
  theme_night: optional(orNull(oneOf(THEMES)), null),
  accent: optional(orNull(color), null),
  alarm_entity: optional(orNull(entityId), null),
  floors: required(list(floor, LIMITS.floors, 1)),
});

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
  // 6 knows where people have put the names of rooms.
  5: (plan) => plan,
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
  result.floors.forEach((f, i) => {
    const at = `floors[${i}]`;
    unique(f.rooms, `${at}.rooms`);
    // Rooms and areas outside are looked up together.
    unique(f.grounds, `${at}.grounds`, f.rooms);
    unique(f.walls, `${at}.walls`);
    unique(f.openings, `${at}.openings`);
    unique(f.furniture, `${at}.furniture`);
    unique(f.devices, `${at}.devices`);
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
