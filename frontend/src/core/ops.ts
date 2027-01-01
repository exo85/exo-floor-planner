/**
 * All changes that the editor makes to a plan. Every function returns a new object and
 * leaves the old one alone, so undo only has to remember the old plan.
 */
import {
  MOST_VALUES,
  NO_LINKS,
  USUAL_BUTTON,
  USUAL_LOOK,
  EMPTY_BACKGROUND,
  SCHEMA_VERSION,
  type Device,
  type Floor,
  type Furniture,
  type Ground,
  type Hole,
  type Opening,
  type OpeningType,
  type Plan,
  type Point,
  type Room,
  type Wall,
  type WiringPoint,
  USUAL_MARK_SIZE,
} from "./types.ts";
import { startUnits } from "./furniture/own-kitchen.ts";
import { ATTIC_LADDER } from "./furniture/hatch.ts";
import { hasStairsBuild } from "./furniture/stairs.ts";
import { edges, labelPoint, pointInPolygon, withoutRepeats } from "./geometry/polygon.ts";
import {
  add,
  distance,
  distanceToSegment,
  lerp,
  mapPoint,
  pointKey,
  project,
  roundMm,
  roundPoint,
  samePoint,
  scale,
  sub,
  unit,
} from "./geometry/vec.ts";
import { followValues } from "./button-look.ts";
import { closeGaps, isRun } from "./fences.ts";
import { furnitureType } from "./furniture.ts";
import { idMaker } from "./ids.ts";
import { renewGroups } from "./groups.ts";
import { nameAfter } from "./labels.ts";
import { plannedKind, type PlannedKind } from "./planned.ts";
import { newCamera, MOTION_DEFAULTS } from "./sights.ts";
import { edgeKey, fitOpening, mergeStraightWalls, normalizeFloor, wallLength } from "./topology.ts";

export const ITEM_KINDS = [
  "room",
  "wall",
  "opening",
  "ground",
  "hole",
  "furniture",
  "device",
  "wiring",
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** Points to one thing on a floor. */
export interface ItemRef {
  readonly kind: ItemKind;
  readonly id: string;
}

export const sameRef = (a: ItemRef, b: ItemRef): boolean => a.kind === b.kind && a.id === b.id;

export const DEFAULT_WALL_THICKNESS = 0.12;
/** Between the ceiling of a floor and the floor above it. */
export const SLAB = 0.3;

export const OPENING_DEFAULTS: Readonly<
  Record<OpeningType, { width: number; height: number; sill: number }>
> = {
  door: { width: 0.9, height: 2.05, sill: 0 },
  sliding_door: { width: 1.8, height: 2.1, sill: 0 },
  window: { width: 1.2, height: 1.3, sill: 0.9 },
  garage_door: { width: 2.5, height: 2.1, sill: 0 },
  opening: { width: 1.2, height: 2.1, sill: 0 },
};

// ---------------------------------------------------------------------------------------
// Plans and floors

export function emptyFloor(id: string, name: string): Floor {
  return {
    id,
    name,
    ha_floor_id: null,
    elevation: 0,
    height: 2.5,
    background: EMPTY_BACKGROUND,
    outside_color: null,
    outside_material: "paint",
    outside_turn: 0,
    roof: null,
    rooms: [],
    walls: [],
    openings: [],
    grounds: [],
    holes: [],
    furniture: [],
    devices: [],
    wiring: [],
    seen_by: null,
  };
}

export const emptyPlan = (name: string, floorName: string): Plan => ({
  schema: SCHEMA_VERSION,
  name,
  north: 0,
  theme: "home",
  theme_night: null,
  daytime: "auto",
  weather: "auto",
  sunlight: true,
  lengths: "auto",
  accent: null,
  alarm_entity: null,
  heat: {},
  people: [],
  circuits: [],
  main_box: null,
  warn_open: "useful",
  piece_mark: "none",
  piece_mark_color: null,
  piece_mark_size: USUAL_MARK_SIZE,
  presets: [],
  rights: { open: null, edit: [], buttons: {} },
  floors: [emptyFloor("floor1", floorName)],
});

export const findFloor = (plan: Plan, id: string): Floor | undefined =>
  plan.floors.find((f) => f.id === id);

export function updateFloor(plan: Plan, id: string, change: (floor: Floor) => Floor): Plan {
  let changed = false;
  const floors = plan.floors.map((floor) => {
    if (floor.id !== id) return floor;
    const next = change(floor);
    changed ||= next !== floor;
    return next;
  });
  return changed ? { ...plan, floors } : plan;
}

/** Floors are listed from the bottom to the top. Puts each one on top of the one below. */
function restack(floors: readonly Floor[]): Floor[] {
  let elevation = Math.min(...floors.map((f) => f.elevation));
  return floors.map((floor) => {
    const next = floor.elevation === elevation ? floor : { ...floor, elevation };
    elevation = roundMm(elevation + floor.height + SLAB);
    return next;
  });
}

/** Adds an empty floor above the given one, or a copy of it. */
export function addFloor(
  plan: Plan,
  name: string,
  options: { above?: string; copyFrom?: string } = {},
): { plan: Plan; id: string } {
  const id = idMaker("floor", plan.floors)();
  const source = options.copyFrom ? findFloor(plan, options.copyFrom) : undefined;
  const floor: Floor = source
    ? {
        ...source,
        id,
        name,
        ha_floor_id: null,
        background: EMPTY_BACKGROUND,
        outside_color: null,
        outside_material: "paint",
        outside_turn: 0,
        roof: null,
        // The shape is the same, but the things in it are not the same things.
        rooms: source.rooms.map((r) => ({ ...r, area_id: null, sensors: {} })),
        openings: source.openings.map((o) => ({
          ...o,
          wings: o.wings.map((w) => ({ ...w, contact_entity: null })),
          contact_entity: null,
          cover_entity: null,
          lock_entity: null,
        })),
        // There is only one garden.
        grounds: [],
        furniture: source.furniture
          .filter((f) => source.rooms.some((r) => pointInPolygon([f.x, f.y], r.points)))
          .map((f) => ({
            ...f,
            entity: null,
            screen: null,
            chores: [],
            travel: null,
            door_entities: [],
          })),
        devices: [],
        wiring: [],
      }
    : emptyFloor(id, name);
  const at = plan.floors.findIndex((f) => f.id === (options.above ?? options.copyFrom));
  const floors = [...plan.floors];
  floors.splice(at < 0 ? floors.length : at + 1, 0, floor);
  return { plan: { ...plan, floors: restack(floors) }, id };
}

export function removeFloor(plan: Plan, id: string): Plan {
  if (plan.floors.length < 2) return plan;
  return { ...plan, floors: restack(plan.floors.filter((f) => f.id !== id)) };
}

/** Moves a floor up (1) or down (-1). */
export function reorderFloor(plan: Plan, id: string, by: 1 | -1): Plan {
  const from = plan.floors.findIndex((f) => f.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= plan.floors.length) return plan;
  const floors = [...plan.floors];
  const [floor] = floors.splice(from, 1);
  floors.splice(to, 0, floor!);
  return { ...plan, floors: restack(floors) };
}

export function setFloorHeight(plan: Plan, id: string, height: number): Plan {
  const next = updateFloor(plan, id, (f) => ({ ...f, height }));
  return { ...next, floors: restack(next.floors) };
}

// ---------------------------------------------------------------------------------------
// Rooms and walls

/** Adds a room and the walls around it. Existing walls are shared, not doubled. */
export function addRoom(
  floor: Floor,
  points: readonly Point[],
  options: { name?: string; area_id?: string | null; thickness?: number } = {},
): { floor: Floor; id: string } {
  const id = idMaker("r", floor.rooms)();
  const outline = withoutRepeats(points.map(roundPoint));
  const newWall = idMaker("w", floor.walls);
  const room: Room = {
    id,
    name: options.name ?? "",
    name_at: null,
    area_id: options.area_id ?? null,
    points: outline,
    floor_material: "wood",
    floor_color: null,
    floor_turn: 0,
    wall_material: "paint",
    wall_color: null,
    wall_turn: 0,
    sensors: {},
    seen_by: null,
  };
  const walls = [...edges(outline)].map(([a, b]): Wall => ({
    id: newWall(),
    a,
    b,
    thickness: options.thickness ?? DEFAULT_WALL_THICKNESS,
    height: null,
    color: null,
    material: null,
    turn: 0,
  }));
  // Existing walls come first, so they win where a new wall lies on top of them.
  return {
    id,
    floor: normalizeFloor({
      ...floor,
      rooms: [...floor.rooms, room],
      walls: [...floor.walls, ...walls],
    }),
  };
}

export function addWall(floor: Floor, a: Point, b: Point, thickness?: number): Floor {
  const wall: Wall = {
    id: idMaker("w", floor.walls)(),
    a: roundPoint(a),
    b: roundPoint(b),
    thickness: thickness ?? DEFAULT_WALL_THICKNESS,
    height: null,
    color: null,
    material: null,
    turn: 0,
  };
  return normalizeFloor({ ...floor, walls: [...floor.walls, wall] });
}

/** Adds a corner in the middle of a wall, so it can be pulled out. */
export function splitWall(floor: Floor, wallId: string, at: Point): Floor {
  const wall = floor.walls.find((w) => w.id === wallId);
  if (!wall) return floor;
  const t = project(at, wall.a, wall.b);
  const point = roundPoint(lerp(wall.a, wall.b, Math.min(0.99, Math.max(0.01, t))));
  // A second wall that ends here makes normalizeFloor split this one, and the room edges.
  const next = {
    ...floor,
    walls: [
      ...floor.walls.map((w) => (w === wall ? { ...wall, b: point } : w)),
      { ...wall, id: idMaker("w", floor.walls)(), a: point },
    ],
    openings: floor.openings.map((o) => {
      const split = distance(wall.a, point);
      if (o.wall_id !== wall.id || o.offset <= split) return o;
      return { ...o, wall_id: idMaker("w", floor.walls)(), offset: roundMm(o.offset - split) };
    }),
  };
  return normalizeFloor(next);
}

export type CornerMoves = ReadonlyMap<string, Point>;

/**
 * Moves corners. Everything that shares a corner moves with it: both rooms, and all walls
 * that end there. Doors and windows keep their distance to the end that did not move.
 * Call `normalizeFloor` when the move is finished.
 */
export function moveCorners(floor: Floor, moves: CornerMoves): Floor {
  if (moves.size === 0) return floor;
  const to = (p: Point): Point => moves.get(pointKey(p)) ?? p;
  const before = new Map(floor.walls.map((w) => [w.id, w]));
  const walls = floor.walls.map((wall) => {
    const a = to(wall.a);
    const b = to(wall.b);
    return a === wall.a && b === wall.b ? wall : { ...wall, a, b };
  });
  const after = new Map(walls.map((w) => [w.id, w]));
  return {
    ...floor,
    rooms: floor.rooms.map((room) => {
      if (!room.points.some((p) => moves.has(pointKey(p)))) return room;
      const points = room.points.map(to);
      return { ...room, points, name_at: nameAfter(room, points) };
    }),
    walls,
    openings: floor.openings.map((o) => {
      const old = before.get(o.wall_id);
      const now = after.get(o.wall_id);
      if (!old || !now || old === now) return o;
      const oldLength = wallLength(old);
      const length = wallLength(now);
      const aMoved = !samePoint(old.a, now.a);
      const bMoved = !samePoint(old.b, now.b);
      let offset = o.offset;
      if (aMoved && !bMoved) offset = length - (oldLength - o.offset);
      else if (aMoved && bMoved) offset = (o.offset / oldLength) * length;
      return fitOpening({ ...o, offset: roundMm(offset) }, now);
    }),
  };
}

/** The corners that belong to the selected rooms and walls. */
export function cornersOf(floor: Floor, refs: readonly ItemRef[]): Point[] {
  const corners = new Map<string, Point>();
  for (const { kind, id } of refs) {
    if (kind === "room") {
      for (const p of floor.rooms.find((r) => r.id === id)?.points ?? []) {
        corners.set(pointKey(p), p);
      }
    } else if (kind === "wall") {
      const wall = floor.walls.find((w) => w.id === id);
      if (wall) for (const p of [wall.a, wall.b]) corners.set(pointKey(p), p);
    }
  }
  return [...corners.values()];
}

/** Moves the selected things. Names, furniture and devices in a moved room come along. */
export function moveItems(floor: Floor, refs: readonly ItemRef[], by: Point): Floor {
  const moves = new Map(
    cornersOf(floor, refs).map((p) => [pointKey(p), roundPoint(add(p, by))] as const),
  );
  const rooms = floor.rooms.filter((r) => refs.some((f) => f.kind === "room" && f.id === r.id));
  const selected = (kind: ItemKind, id: string): boolean =>
    refs.some((r) => r.kind === kind && r.id === id);
  const comesAlong = (x: number, y: number): boolean =>
    rooms.some((r) => pointInPolygon([x, y], r.points));
  const shift = <T extends { x: number; y: number }>(item: T): T => ({
    ...item,
    x: roundMm(item.x + by[0]),
    y: roundMm(item.y + by[1]),
  });
  const move = (p: Point): Point => roundPoint(add(p, by));
  const moved = moveCorners(floor, moves);
  return {
    ...moved,
    rooms: moved.rooms.map((r, i) =>
      selected("room", r.id) ? { ...r, name_at: mapPoint(floor.rooms[i]!.name_at, move) } : r,
    ),
    grounds: floor.grounds.map((g) =>
      selected("ground", g.id)
        ? { ...g, points: g.points.map(move), name_at: mapPoint(g.name_at, move) }
        : g,
    ),
    holes: floor.holes.map((h) =>
      selected("hole", h.id) || comesAlong(...labelPoint(h.points))
        ? { ...h, points: h.points.map(move) }
        : h,
    ),
    furniture: floor.furniture.map((f) =>
      selected("furniture", f.id) || comesAlong(f.x, f.y) ? shift(f) : f,
    ),
    devices: floor.devices.map((d) =>
      selected("device", d.id) || comesAlong(d.x, d.y) ? shift(d) : d,
    ),
    wiring: floor.wiring.map((w) =>
      selected("wiring", w.id) || comesAlong(w.x, w.y) ? shift(w) : w,
    ),
  };
}

// ---------------------------------------------------------------------------------------
// Around the house

/** A strip along a line, for paths. Its corners are pointed, like those of a wall. */
export function stripAlong(line: readonly Point[], width: number): Point[] {
  const points = line.filter((p, i) => i === 0 || distance(p, line[i - 1]!) > 0.01);
  if (points.length < 2) return [];
  const side = (sign: 1 | -1): Point[] =>
    points.map((p, i) => {
      const before = i > 0 ? unit(sub(p, points[i - 1]!)) : null;
      const after = i + 1 < points.length ? unit(sub(points[i + 1]!, p)) : null;
      const [a, b] = [before ?? after!, after ?? before!];
      const normal = unit([-(a[1] + b[1]), a[0] + b[0]]);
      // Very sharp corners would reach far out.
      const long = Math.min(2, 1 / Math.max(0.1, Math.abs(normal[0] * -a[1] + normal[1] * a[0])));
      return roundPoint(add(p, scale(normal, (sign * width * long) / 2)));
    });
  return [...side(1), ...side(-1).reverse()];
}

/** Kinds of areas to choose from before drawing. The rest is in the properties. */
export const GROUND_KINDS = {
  lawn: { material: "grass", height: 0 },
  terrace: { material: "decking", height: 0.05 },
  path: { material: "paving", height: 0.02 },
  driveway: { material: "paving", height: 0.02, color: "#a9a7a1" },
  gravel: { material: "gravel", height: 0 },
  bed: { material: "gravel", height: 0.06, color: "#7a5c44" },
  sand: { material: "sand", height: 0 },
  water: { material: "water", height: 0.02 },
  balcony: { material: "tile", height: 0.02 },
} as const satisfies Record<string, Partial<Ground>>;
export type GroundKind = keyof typeof GROUND_KINDS;

export function addGround(
  floor: Floor,
  points: readonly Point[],
  options: Partial<Omit<Ground, "id" | "points">> = {},
): { floor: Floor; id: string } {
  const id = idMaker("g", floor.grounds)();
  const ground: Ground = {
    name: "",
    name_at: null,
    area_id: null,
    material: "grass",
    color: null,
    turn: 0,
    height: 0,
    seen_by: null,
    ...options,
    id,
    points: points.map(roundPoint),
  };
  return { id, floor: { ...floor, grounds: [...floor.grounds, ground] } };
}

export function addHole(floor: Floor, points: readonly Point[]): { floor: Floor; id: string } {
  const id = idMaker("h", floor.holes)();
  return {
    id,
    floor: { ...floor, holes: [...floor.holes, { id, points: points.map(roundPoint) }] },
  };
}

/** An area without walls: it is changed corner by corner. */
export type AreaRef = ItemRef & { readonly kind: "ground" | "hole" };
export const isArea = (ref: ItemRef | null | undefined): ref is AreaRef =>
  ref?.kind === "ground" || ref?.kind === "hole";

/** Changes one corner. `insert` adds a new one behind it instead. */
export function moveAreaCorner(
  floor: Floor,
  { kind, id }: AreaRef,
  index: number,
  to: Point,
  insert = false,
): Floor {
  const item = findItem(floor, { kind, id });
  if (!item) return floor;
  const points = [...item.points];
  if (insert) points.splice(index + 1, 0, roundPoint(to));
  else points[index] = roundPoint(to);
  return kind === "hole"
    ? updateItem(floor, { kind, id }, { points })
    : updateItem(floor, { kind, id }, { points, name_at: nameAfter(item as Ground, points) });
}

/** After a drag: a corner on top of another one, or in a straight line, is one too many. */
export function tidyAreas(floor: Floor): Floor {
  let changed = false;
  const tidy = <T extends { readonly points: readonly Point[] }>(item: T): T[] => {
    const all = item.points;
    const points = all.filter((p, i) => {
      const before = all[(i + all.length - 1) % all.length]!;
      const after = all[(i + 1) % all.length]!;
      return distance(p, before) > 0.02 && distanceToSegment(p, before, after) > 0.01;
    });
    if (points.length === all.length) return [item];
    changed = true;
    return points.length >= 3 ? [{ ...item, points }] : [];
  };
  const [grounds, holes] = [floor.grounds.flatMap(tidy), floor.holes.flatMap(tidy)];
  return changed ? { ...floor, grounds, holes } : floor;
}

// ---------------------------------------------------------------------------------------
// Openings, furniture and devices

export function addOpening(
  floor: Floor,
  wallId: string,
  offset: number,
  type: OpeningType,
): { floor: Floor; id: string } | null {
  const wall = floor.walls.find((w) => w.id === wallId);
  if (!wall) return null;
  const id = idMaker("o", floor.openings)();
  const opening: Opening = {
    id,
    wall_id: wallId,
    offset: roundMm(offset),
    type,
    ...OPENING_DEFAULTS[type],
    hinge: "left",
    swing: "in",
    wings: [],
    contact_entity: null,
    cover_entity: null,
    lock_entity: null,
    seen_by: null,
  };
  return { id, floor: { ...floor, openings: [...floor.openings, fitOpening(opening, wall)] } };
}

export function addFurniture(
  floor: Floor,
  type: string,
  at: Point,
  rotation = 0,
  /** For own models: the model and its size. */
  own: Partial<Furniture> = {},
): { floor: Floor; id: string } {
  const size = furnitureType(type) ?? { w: 1, d: 1, h: 1, z: 0 };
  const id = idMaker("f", floor.furniture)();
  const [x, y] = roundPoint(at);
  const piece: Furniture = {
    id,
    type,
    x,
    y,
    w: size.w,
    d: size.d,
    // The hatch is in the ceiling.
    h: type === ATTIC_LADDER ? floor.height : size.h,
    z: size.z,
    rotation,
    color: null,
    wood_color: null,
    ...USUAL_LOOK,
    ...NO_LINKS,
    units: startUnits(type),
    ...own,
  };
  return { id, floor: { ...floor, furniture: [...floor.furniture, piece] } };
}

/**
 * Another piece at the same place. It keeps its size when that is about right for the new one,
 * because drawings know how large something is, but not always what it is.
 */
export function swapPiece(floor: Floor, id: string, type: string): Floor {
  const next = furnitureType(type);
  const piece = floor.furniture.find((f) => f.id === id);
  if (!next || !piece) return floor;
  const fits = (a: number, b: number): boolean => Math.max(a / b, b / a) < 1.6;
  if (isRun(piece) && isRun(next)) {
    return updateItem(floor, { kind: "furniture", id }, { type, d: next.d, h: next.h, z: next.z });
  }
  const { w, d } =
    !startUnits(type) && fits(piece.w, next.w) && fits(piece.d, next.d) ? piece : next;
  // It has its own number of doors.
  const own = {
    doors: null,
    drawers: null,
    drawers_at: null,
    stairs: hasStairsBuild(next) ? piece.stairs : null,
    units: startUnits(type),
    model: null,
    out: 100,
  };
  return updateItem(floor, { kind: "furniture", id }, { type, w, d, h: next.h, z: next.z, ...own });
}

/** Height above the floor where a device usually hangs or stands. */
const DEVICE_HEIGHTS: Readonly<Record<string, number>> = {
  light: 2.3,
  camera: 2.2,
  climate: 1.5,
  cover: 1.5,
  fan: 2.2,
  lock: 1.1,
  vacuum: 0.1,
};

const PLANNED_HEIGHTS: Readonly<Record<PlannedKind, number>> = {
  camera: 2.2,
  motion: 2.2,
  smoke: 2.4,
  water: 0.05,
};

/** `motion` is the sensor that belongs to a camera. */
export function addDevice(
  floor: Floor,
  entityId: string,
  at: Point,
  motion: string | null = null,
): { floor: Floor; id: string } {
  const id = idMaker("d", floor.devices)();
  const [x, y] = roundPoint(at);
  const domain = entityId.split(".")[0]!;
  const planned = plannedKind(entityId);
  const device: Device = {
    id,
    entity_id: entityId,
    x,
    y,
    z: (planned ? PLANNED_HEIGHTS[planned] : DEVICE_HEIGHTS[domain]) ?? 1,
    ...USUAL_BUTTON,
    camera:
      domain === "camera" || planned === "camera"
        ? { ...newCamera(floor, [x, y]), motion_entity: motion }
        : planned === "motion"
          ? { ...newCamera(floor, [x, y]), ...MOTION_DEFAULTS }
          : null,
  };
  return { id, floor: { ...floor, devices: [...floor.devices, device] } };
}

export interface ItemTypes {
  room: Room;
  wall: Wall;
  opening: Opening;
  ground: Ground;
  hole: Hole;
  furniture: Furniture;
  device: Device;
  wiring: WiringPoint;
}

const LISTS = {
  room: "rooms",
  wall: "walls",
  opening: "openings",
  ground: "grounds",
  hole: "holes",
  furniture: "furniture",
  device: "devices",
  wiring: "wiring",
} as const satisfies Record<ItemKind, keyof Floor>;

export function findItem<K extends ItemKind>(
  floor: Floor,
  ref: { readonly kind: K; readonly id: string },
): ItemTypes[K] | undefined {
  const items: readonly { readonly id: string }[] = floor[LISTS[ref.kind]];
  return items.find((item) => item.id === ref.id) as ItemTypes[K] | undefined;
}

/** Changes fields of one thing, for example from the properties panel. */
export function updateItem<K extends ItemKind>(
  floor: Floor,
  ref: { readonly kind: K; readonly id: string },
  patch: Partial<ItemTypes[K]>,
): Floor {
  const list = LISTS[ref.kind];
  const items: readonly { readonly id: string }[] = floor[list];
  return {
    ...floor,
    [list]: items.map((item) => {
      if (item.id !== ref.id) return item;
      const next = { ...item, ...patch };
      if (ref.kind !== "opening") return next;
      const opening = next as unknown as Opening;
      const wall = floor.walls.find((w) => w.id === opening.wall_id);
      return wall ? fitOpening(opening, wall) : opening;
    }),
  };
}

// ---------------------------------------------------------------------------------------
// Delete, copy and paste

/**
 * Deletes things. Walls that only belonged to a deleted room go with it, walls that another
 * room uses stay. Deleting only a wall keeps the room: its floor is then open on that side.
 */
export function deleteItems(floor: Floor, refs: readonly ItemRef[]): Floor {
  const ids = (kind: ItemKind): Set<string> =>
    new Set(refs.filter((r) => r.kind === kind).map((r) => r.id));
  const goneRooms = ids("room");
  const goneWalls = ids("wall");

  const rooms = floor.rooms.filter((r) => !goneRooms.has(r.id));
  const edgesOf = (list: readonly Room[]): Set<string> =>
    new Set(list.flatMap((r) => [...edges(r.points)].map(([a, b]) => edgeKey(a, b))));
  const kept = edgesOf(rooms);
  const lost = edgesOf(floor.rooms.filter((r) => goneRooms.has(r.id)));
  const walls = floor.walls.filter((w) => {
    const key = edgeKey(w.a, w.b);
    return !goneWalls.has(w.id) && !(lost.has(key) && !kept.has(key));
  });
  const left = new Set(walls.map((w) => w.id));

  const places = floor.walls.flatMap((w) => (left.has(w.id) ? [] : [w.a, w.b]));
  const openings = ids("opening");
  const grounds = ids("ground");
  const holes = ids("hole");
  const inAny = (list: readonly Room[], p: Point): boolean =>
    list.some((r) => pointInPolygon(p, r.points));
  /** A floor that is gone has no holes. */
  const isLeft = ({ points }: Hole): boolean => {
    const p = labelPoint(points);
    return inAny(rooms, p) || !inAny(floor.rooms, p);
  };
  const furniture = ids("furniture");
  const devices = ids("device");
  const wiring = ids("wiring");
  const next = mergeStraightWalls(
    {
      ...floor,
      rooms,
      walls,
      openings: floor.openings.filter((o) => !openings.has(o.id) && left.has(o.wall_id)),
      grounds: floor.grounds.filter((g) => !grounds.has(g.id)),
      holes: floor.holes.filter((h) => !holes.has(h.id) && isLeft(h)),
      furniture: floor.furniture.filter((f) => !furniture.has(f.id)),
      devices: floor.devices.filter((d) => !devices.has(d.id)),
      wiring: floor.wiring.filter((w) => !wiring.has(w.id)),
    },
    places,
  );
  return furniture.size > 0 ? closeGaps(floor, next) : next;
}

export interface Clipboard {
  readonly rooms: readonly Room[];
  readonly walls: readonly Wall[];
  readonly openings: readonly Opening[];
  readonly grounds: readonly Ground[];
  readonly holes: readonly Hole[];
  readonly furniture: readonly Furniture[];
  readonly devices: readonly Device[];
  readonly wiring: readonly WiringPoint[];
  /** Middle of everything, so a paste can put it under the pointer. */
  readonly center: Point;
}

export function copyItems(floor: Floor, refs: readonly ItemRef[]): Clipboard | null {
  const has = (kind: ItemKind, id: string): boolean =>
    refs.some((r) => r.kind === kind && r.id === id);
  const rooms = floor.rooms.filter((r) => has("room", r.id));
  const roomEdges = new Set(
    rooms.flatMap((r) => [...edges(r.points)].map(([a, b]) => edgeKey(a, b))),
  );
  const walls = floor.walls.filter((w) => has("wall", w.id) || roomEdges.has(edgeKey(w.a, w.b)));
  const wallIds = new Set(walls.map((w) => w.id));
  const inside = (x: number, y: number): boolean =>
    rooms.some((r) => pointInPolygon([x, y], r.points));
  const furniture = floor.furniture.filter((f) => has("furniture", f.id) || inside(f.x, f.y));
  const devices = floor.devices.filter((d) => has("device", d.id) || inside(d.x, d.y));
  const wiring = floor.wiring.filter((w) => has("wiring", w.id) || inside(w.x, w.y));
  const grounds = floor.grounds.filter((g) => has("ground", g.id));
  const holes = floor.holes.filter((h) => has("hole", h.id) || inside(...labelPoint(h.points)));
  const points: Point[] = [
    ...[...grounds, ...holes].flatMap((g) => g.points),
    ...walls.flatMap((w) => [w.a, w.b]),
    ...rooms.flatMap((r) => r.points),
    ...[...furniture, ...devices, ...wiring].map((i): Point => [i.x, i.y]),
  ];
  if (points.length === 0) return null;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return {
    rooms,
    walls,
    openings: floor.openings.filter((o) => wallIds.has(o.wall_id)),
    grounds,
    holes,
    furniture,
    devices,
    wiring,
    center: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2],
  };
}

/**
 * `wired` are the points of the installation on all floors: their ids are unique in the plan.
 * When things only move, null keeps the ids, because switches know them.
 */
export function pasteItems(
  floor: Floor,
  clip: Clipboard,
  at: Point,
  wired: readonly { readonly id: string }[] | null = floor.wiring,
): { floor: Floor; refs: ItemRef[] } {
  const by = sub(at, clip.center);
  const move = (p: Point): Point => roundPoint(add(p, by));
  const refs: ItemRef[] = [];
  const renew = <T extends { id: string }>(
    kind: ItemKind,
    prefix: string,
    items: readonly T[],
    taken: readonly { id: string }[],
  ): Map<string, string> => {
    const next = idMaker(prefix, taken);
    return new Map(
      items.map((item) => {
        const id = next();
        refs.push({ kind, id });
        return [item.id, id];
      }),
    );
  };
  const rooms = renew("room", "r", clip.rooms, floor.rooms);
  const walls = renew("wall", "w", clip.walls, floor.walls);
  const openings = renew("opening", "o", clip.openings, floor.openings);
  const grounds = renew("ground", "g", clip.grounds, floor.grounds);
  const holes = renew("hole", "h", clip.holes, floor.holes);
  const furniture = renew("furniture", "f", clip.furniture, floor.furniture);
  const devices = renew("device", "d", clip.devices, floor.devices);
  const wiring = wired
    ? renew("wiring", "e", clip.wiring, wired)
    : new Map(clip.wiring.map(({ id }) => [id, id]));
  if (!wired) refs.push(...clip.wiring.map(({ id }): ItemRef => ({ kind: "wiring", id })));
  const groups = renewGroups(floor, [...clip.furniture, ...clip.devices]);
  // Somebody wants to put a copy somewhere.
  const free = wired ? { locked: false } : {};
  const placed = <T extends { x: number; y: number }>(item: T): T => {
    const [x, y] = move([item.x, item.y]);
    return { ...item, x, y };
  };
  const next = normalizeFloor({
    ...floor,
    rooms: [
      ...floor.rooms,
      ...clip.rooms.map((r) => ({
        ...r,
        id: rooms.get(r.id)!,
        points: r.points.map(move),
        name_at: mapPoint(r.name_at, move),
      })),
    ],
    walls: [
      ...floor.walls,
      ...clip.walls.map((w) => ({ ...w, id: walls.get(w.id)!, a: move(w.a), b: move(w.b) })),
    ],
    openings: [
      ...floor.openings,
      ...clip.openings.map((o) => ({
        ...o,
        id: openings.get(o.id)!,
        wall_id: walls.get(o.wall_id)!,
      })),
    ],
    grounds: [
      ...floor.grounds,
      ...clip.grounds.map((g) => ({
        ...g,
        id: grounds.get(g.id)!,
        points: g.points.map(move),
        name_at: mapPoint(g.name_at, move),
      })),
    ],
    holes: [
      ...floor.holes,
      ...clip.holes.map((h) => ({ id: holes.get(h.id)!, points: h.points.map(move) })),
    ],
    furniture: [
      ...floor.furniture,
      ...clip.furniture.map((f) =>
        placed({ ...f, ...free, id: furniture.get(f.id)!, group: groups(f.group) }),
      ),
    ],
    devices: [
      ...floor.devices,
      ...clip.devices.map((d) =>
        placed({ ...d, ...free, id: devices.get(d.id)!, group: groups(d.group) }),
      ),
    ],
    wiring: [
      ...floor.wiring,
      ...clip.wiring.map((w) =>
        placed({
          ...w,
          id: wiring.get(w.id)!,
          // The copy of a switch controls the copy of its lamp.
          controls: w.controls.map((ref) => wiring.get(ref) ?? ref),
        }),
      ),
    ],
  });
  // When rooms were pasted, select the rooms and not every single wall and door.
  const main = refs.filter((r) =>
    clip.rooms.length > 0
      ? r.kind === "room"
      : r.kind !== "opening" && (r.kind !== "wall" || next.walls.some((w) => w.id === r.id)),
  );
  return { floor: next, refs: main };
}

/**
 * Puts things on another floor, at the same place. What was in a moved room comes along.
 * Null when there is nothing to put there, for example only a door.
 */
export function sendToFloor(
  plan: Plan,
  from: string,
  refs: readonly ItemRef[],
  to: string,
  keep: boolean,
): { plan: Plan; refs: ItemRef[] } | null {
  const [source, target] = [findFloor(plan, from), findFloor(plan, to)];
  const clip = source && copyItems(source, refs);
  if (!source || !target || source === target || !clip) return null;
  const wired = plan.floors.flatMap((f) => f.wiring.flatMap((w) => [w.id, ...w.controls]));
  const pasted = pasteItems(target, clip, clip.center, keep ? wired.map((id) => ({ id })) : null);
  let next = updateFloor(plan, to, () => pasted.floor);
  if (!keep) {
    const inside = (["furniture", "device", "hole", "wiring"] as const).flatMap((kind) =>
      clip[LISTS[kind]].map(({ id }): ItemRef => ({ kind, id })),
    );
    next = updateFloor(next, from, () => deleteItems(source, [...refs, ...inside]));
  }
  return { plan: next, refs: pasted.refs };
}

/**
 * One button instead of two: the value of another device moves into the button of this one, or
 * to this piece of furniture, and the other button is gone. Nothing happens without space for it.
 */
export function takeOver(
  plan: Plan,
  floorId: string,
  into: ItemRef & { readonly kind: "device" | "furniture" },
  from: { readonly floorId: string; readonly id: string },
): Plan {
  const device = plan.floors
    .find((f) => f.id === from.floorId)
    ?.devices.find((d) => d.id === from.id);
  const floor = plan.floors.find((f) => f.id === floorId);
  const item = floor && findItem(floor, into);
  if (!device || !item) return plan;
  const own = item.values.map((v) => v.entity);
  if (!own.includes(device.entity_id) && own.length >= MOST_VALUES) return plan;
  const { entity_id: entity, period } = device;
  const values = [...item.values, { entity, name: null, period }, ...device.values]
    .filter((v, i, all) => all.findIndex((o) => o.entity === v.entity) === i)
    .slice(0, MOST_VALUES);
  const show_period = item.show_period && device.show_period;
  const less = updateFloor(plan, from.floorId, (f) =>
    deleteItems(f, [{ kind: "device", id: from.id }]),
  );
  return updateFloor(less, floorId, (f) =>
    updateItem(f, into, {
      values,
      show_period,
      style: followValues(item.style, item.values, values),
    }),
  );
}
