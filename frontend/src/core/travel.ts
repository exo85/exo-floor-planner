/**
 * What is not always where it was drawn: the robot vacuum, the robot mower, the car. Where they
 * are right now, and the way of a robot through a room.
 */
import { domainOf, problemOf, type States } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";
import { groundAt, type FloorGeometry } from "./floor-geometry.ts";
import { furnitureParts, furnitureType, type Part } from "./furniture.ts";
import { boundsOf, edges, pointInPolygon } from "./geometry/polygon.ts";
import { distanceToSegment, rotate } from "./geometry/vec.ts";
import { roomFinder, type NamedRoom } from "./people.ts";
import { stillParts } from "./piece-doors.ts";
import type { Furniture, Point } from "./types.ts";

export type TravelKind = "robot" | "vehicle";

/** How many parts of the piece stay when its robot drives away. */
const DOCKS: Readonly<Record<string, number>> = {
  robot_vacuum: 0,
  vacuum_dock: 1,
  mower_station: 2,
};

export function travelKind(type: string): TravelKind | null {
  if (type in DOCKS) return "robot";
  // An own 3D model can be the own car.
  return type === "own_model" || furnitureType(type)?.group === "vehicles" ? "vehicle" : null;
}

export function robotParts(f: Furniture): { still: readonly Part[]; robot: readonly Part[] } {
  const parts = furnitureParts(f);
  const count = DOCKS[f.type] ?? parts.length;
  return { still: parts.slice(0, count), robot: parts.slice(count) };
}

/** Whether it is drawn on its own, because it can be somewhere else. */
export const canLeave = ({ type, entity, travel }: Furniture): boolean => {
  const kind = travelKind(type);
  return kind === "robot" ? isRobot(entity) : kind === "vehicle" && Boolean(travel?.place);
};

/** What is drawn where it stands. The rest is drawn where it is. */
export const stayingParts = (f: Furniture): readonly Part[] =>
  !canLeave(f) ? stillParts(f) : travelKind(f.type) === "robot" ? robotParts(f).still : [];

export const leavingParts = (f: Furniture): readonly Part[] =>
  travelKind(f.type) === "robot" ? robotParts(f).robot : stillParts(f);

const isRobot = (entity: string | null): entity is string =>
  entity !== null && /^(vacuum|lawn_mower)\./.test(entity);

// ---------------------------------------------------------------------------------------
// What Home Assistant knows

export type TravelWords = "cleaning" | "mowing" | "returning" | "paused" | "stuck" | "away";

export interface TravelNote {
  readonly kind: TravelKind;
  /** What a tap shows. */
  readonly entity: string;
  readonly say: TravelWords | null;
  readonly room: string | null;
  /** Percent. */
  readonly battery: number | null;
  readonly isCharging: boolean;
}

export interface TravelNow {
  readonly piece: Furniture;
  /** A vehicle that is not here. */
  readonly isAway: boolean;
  /** Where a robot is, when it is not at its dock: a room or an area outside. */
  readonly room: string | null;
  readonly drives: boolean;
  /** Since when, in milliseconds. */
  readonly since: number;
  /** What one can read next to it. */
  readonly note: TravelNote | null;
}

export type RoomNames = readonly NamedRoom[];

const AWAY = /^(off|no|false|0|not_home|not home|away|gone|absent|out)$/i;
const HERE = /^(on|yes|true|1|home|here|at home|parked|present|garage)$/i;
/** Almost full is full: many robots stop there. */
const FULL = 95;

const known = (state: EntityState | undefined): EntityState | null =>
  state && !problemOf(state) ? state : null;

function isElsewhere(state: EntityState | null): boolean {
  if (!state) return false;
  if (AWAY.test(state.state)) return true;
  // Another place that Home Assistant knows, such as "Work".
  return /^(device_tracker|person)\./.test(state.entity_id) && !HERE.test(state.state);
}

const percent = (value: unknown): number | null => {
  const text = String(value ?? "").trim();
  return /^\d+(\.\d+)?$/.test(text) ? Math.min(100, Math.round(Number(text))) : null;
};

const charges = (state: EntityState | null): boolean =>
  state !== null && (/^(on|charging|true|yes)$/i.test(state.state) || Number(state.state) > 0);

const ROBOT_SAYS: Readonly<Record<string, TravelWords>> = {
  cleaning: "cleaning",
  mowing: "mowing",
  returning: "returning",
  paused: "paused",
  error: "stuck",
};

/** Null for what never moves. */
export function travelNow(
  piece: Furniture,
  states: States,
  rooms: RoomNames,
  geometry?: FloorGeometry,
): TravelNow | null {
  const kind = travelKind(piece.type);
  const { place, battery, charging } = piece.travel ?? {};
  const now = { piece, isAway: false, room: null, drives: false, since: 0 };
  const stateOf = (id: string | null | undefined): EntityState | null =>
    id ? known(states[id]) : null;
  const at = stateOf(place);
  if (kind === "vehicle") {
    const entity = battery ?? place ?? charging;
    if (!entity) return null;
    const isAway = isElsewhere(at);
    const level = percent(stateOf(battery)?.state);
    const isCharging = !isAway && charges(stateOf(charging));
    const tells = isAway || level !== null || isCharging;
    const say = isAway ? "away" : null;
    const note = { kind, entity, say, room: null, battery: level, isCharging } as const;
    return { ...now, isAway, note: tells ? note : null };
  }
  const { entity } = piece;
  if (kind !== "robot" || !isRobot(entity)) return null;
  const state = stateOf(entity);
  const say = (state && ROBOT_SAYS[state.state]) ?? null;
  const level = percent(battery ? stateOf(battery)?.state : state?.attributes["battery_level"]);
  if (!say) {
    const isLow = state !== null && level !== null && level < FULL;
    const isCharging = charging ? charges(stateOf(charging)) : state?.state === "docked";
    const note = { kind, entity, say, room: null, battery: level, isCharging };
    return { ...now, note: isLow ? note : null };
  }
  const found = at && roomFinder(rooms)(at.state);
  // Nobody has to say where a mower is: on its lawn.
  const lawn =
    geometry && !place && domainOf(entity) === "lawn_mower"
      ? groundAt(geometry, [piece.x, piece.y])?.ground.id
      : null;
  const room = found ?? lawn ?? null;
  const name = found ? rooms.find((r) => r.key === found)!.name : (at?.state ?? null);
  return {
    ...now,
    room,
    drives: room !== null && say !== "paused" && say !== "stuck",
    since: Date.parse(state!.last_changed ?? "") || 0,
    note: {
      kind,
      entity,
      say,
      room: say === "returning" ? null : name || null,
      battery: level,
      isCharging: false,
    },
  };
}

// ---------------------------------------------------------------------------------------
// The way of a robot

/** It ends where it starts. */
export interface Route {
  readonly points: readonly Point[];
  /** Metres from the start to each point. */
  readonly at: readonly number[];
  readonly length: number;
}

export interface Pose {
  readonly at: Point;
  /** Degrees, like the rotation of a piece. */
  readonly angle: number;
}

/** Metres between two lanes. Larger rooms have wider ones, so that this stays quick. */
const LANES = { vacuum: 0.3, mower: 0.5 };
const MOST_CELLS = 1600;
/** As far as this from walls and furniture. */
const FREE = 0.2;
/** It drives below what is higher than this, and over what is lower than that. */
const BELOW = 0.12;
const OVER = 0.03;

const routes = new WeakMap<FloorGeometry, Map<string, Route | null>>();

/** Up and down the room, around everything that stands there. Null when there is no space. */
export function travelRoute(geometry: FloorGeometry, room: string, f: Furniture): Route | null {
  let all = routes.get(geometry);
  if (!all) routes.set(geometry, (all = new Map()));
  const key = `${room} ${f.id}`;
  let route = all.get(key);
  if (route === undefined) all.set(key, (route = findRoute(geometry, room, f)));
  return route;
}

function findRoute(geometry: FloorGeometry, id: string, robot: Furniture): Route | null {
  const inner = geometry.rooms.find((r) => r.room.id === id)?.inner;
  const lawn = geometry.grounds.findIndex((g) => g.ground.id === id);
  const outline = inner ?? geometry.grounds[lawn]?.ground.points;
  const box = outline && boundsOf(outline);
  if (!outline || !box) return null;
  const [wide, deep] = [box.maxX - box.minX, box.maxY - box.minY];
  const lane = robot.type === "mower_station" ? LANES.mower : LANES.vacuum;
  const step = Math.max(lane, Math.sqrt((wide * deep) / MOST_CELLS));

  /** Where it cannot go: other areas on top of this one, and the house. */
  const others = inner
    ? []
    : [
        ...geometry.grounds.slice(lawn + 1).map((g) => g.ground.points),
        ...geometry.rooms.map((r) => r.room.points),
      ];
  const things = geometry.floor.furniture.filter(
    (f) => f.z < BELOW && f.z + f.h > OVER && !(f === robot && DOCKS[f.type] === 0),
  );
  const isFree = (p: Point): boolean =>
    pointInPolygon(p, outline) &&
    [...edges(outline)].every(([a, b]) => distanceToSegment(p, a, b) > FREE) &&
    !others.some((o) => pointInPolygon(p, o)) &&
    !geometry.walls.some(
      ({ wall }) => distanceToSegment(p, wall.a, wall.b) < wall.thickness / 2 + FREE,
    ) &&
    !things.some((f) => {
      const [x, y] = rotate([p[0] - f.x, p[1] - f.y], -f.rotation);
      return Math.abs(x) < f.w / 2 + FREE && Math.abs(y) < f.d / 2 + FREE;
    });

  // Lanes go along the longer side.
  const isWide = wide >= deep;
  const [along, across] = isWide ? [wide, deep] : [deep, wide];
  const [columns, rows] = [along, across].map((size) => Math.max(1, Math.floor(size / step)));
  const placeOf = (cell: number): Point => {
    const u = ((cell % columns!) + 0.5) * (along / columns!);
    const v = (Math.floor(cell / columns!) + 0.5) * (across / rows!);
    return isWide ? [box.minX + u, box.minY + v] : [box.minX + v, box.minY + u];
  };
  const free = Array.from({ length: columns! * rows! }, (_, cell) => isFree(placeOf(cell)));
  const nextTo = (cell: number): number[] => {
    const column = cell % columns!;
    return [
      ...(column > 0 ? [cell - 1] : []),
      ...(column < columns! - 1 ? [cell + 1] : []),
      cell - columns!,
      cell + columns!,
    ].filter((c) => free[c]);
  };
  /** The shortest way, without the start. Without an end: everything that it can reach. */
  const wayTo = (start: number, end: number | null): number[] => {
    const from = new Map([[start, start]]);
    const list = [start];
    for (const cell of list) {
      if (cell === end) break;
      for (const next of nextTo(cell)) {
        if (from.has(next)) continue;
        from.set(next, cell);
        list.push(next);
      }
    }
    if (end === null) return list;
    const way: number[] = [];
    for (let cell = end; cell !== start; cell = from.get(cell)!) way.unshift(cell);
    return way;
  };

  // The largest part of the room that hangs together.
  let part: readonly number[] = [];
  const seen = new Set<number>();
  free.forEach((isOk, cell) => {
    if (!isOk || seen.has(cell)) return;
    const found = wayTo(cell, null);
    for (const c of found) seen.add(c);
    if (found.length > part.length) part = found;
  });
  if (part.length < 2) return null;
  const order = [...part].sort((a, b) => {
    const [i, k] = [Math.floor(a / columns!), Math.floor(b / columns!)];
    return i - k || (i % 2 === 0 ? a - b : b - a);
  });
  const cells = [order[0]!];
  for (const target of [...order.slice(1), order[0]!]) {
    const last = cells[cells.length - 1]!;
    cells.push(...(nextTo(last).includes(target) ? [target] : wayTo(last, target)));
  }

  // Only the corners.
  const points = cells
    .filter((c, i) => {
      const [before, after] = [cells[i - 1], cells[i + 1]];
      return before === undefined || after === undefined || c - before !== after - c;
    })
    .map(placeOf);
  const at = [0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    at.push(at[i - 1]! + Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  return { points, at, length: at[at.length - 1]! };
}

/** It turns slowly, over so many metres. */
const CURVE = 0.12;

function pointOn({ points, at, length }: Route, metres: number): Point {
  const m = ((metres % length) + length) % length;
  let [low, high] = [0, at.length - 1];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (at[middle]! <= m) low = middle;
    else high = middle;
  }
  const [a, b] = [points[low]!, points[high]!];
  const k = (m - at[low]!) / (at[high]! - at[low]! || 1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

export function onPath(route: Route, metres: number): Pose {
  const at = pointOn(route, metres);
  const [[x0, y0], [x1, y1]] = [pointOn(route, metres - CURVE), pointOn(route, metres + CURVE)];
  // The front of a piece without a rotation points up.
  return { at, angle: (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI + 90 };
}

/** Metres in a second. */
const SPEED = 0.25;

/** The middle of the robot in its piece: a dock is larger than what stands in it. */
export function robotMiddle(f: Furniture): Point {
  const { robot } = robotParts(f);
  const box = boundsOf(
    robot.flatMap((p): Point[] => [
      [p.x - p.w / 2, p.y - p.d / 2],
      [p.x + p.w / 2, p.y + p.d / 2],
    ]),
  );
  return box ? [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2] : [0, 0];
}

export function homePose(f: Furniture): Pose {
  const [x, y] = rotate(robotMiddle(f), f.rotation);
  return { at: [f.x + x, f.y + y], angle: f.rotation };
}

/**
 * Where a robot is at a moment, in milliseconds. Null: at its dock. Every screen shows the same,
 * and it stops where it is.
 */
export function robotPose(
  geometry: FloorGeometry,
  { piece, room, drives, since }: TravelNow,
  now: number,
): Pose | null {
  const route = room === null ? null : travelRoute(geometry, room, piece);
  return route && onPath(route, ((drives ? now : since) / 1000) * SPEED);
}
