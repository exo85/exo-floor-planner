/** For the security window: who sees what, which ways lead inside, and what the alarm watches. */
import { isRoofWindow, roofOpening } from "./leaning.ts";
import { contactPlaces } from "./wings.ts";
import { boundsOf, pointInPolygon } from "./geometry/polygon.ts";
import { isActive, problemOf, type States } from "./device-state.ts";
import { groundAt, roomAt, type FloorGeometry, type RoomGeometry } from "./floor-geometry.ts";
import { plannedKind } from "./planned.ts";
import { roomBehind, seerOf, sidesOf, wayState, type Detector, type WayState } from "./security.ts";
import { MOTION_DEFAULTS, newCamera, viewer, type SeenArea, type Seer } from "./sights.ts";
import type { Device, Floor, Opening, Point, Room } from "./types.ts";

export interface Watcher extends SeenArea {
  readonly device: Device;
  readonly kind: Seer;
  /** Somebody only thinks about buying it. */
  readonly planned: boolean;
  /** Nobody said where it looks, so this is a guess. */
  readonly assumed: boolean;
  /** It notices something right now. */
  readonly active: boolean;
  /** It is off or can not be reached. */
  readonly blind: boolean;
}

/** Cameras and motion sensors on a floor. */
export function watchersOf(geometry: FloorGeometry, states: States): Watcher[] {
  const { floor } = geometry;
  // The motion sensor of a camera sees the same as the camera.
  const inCamera = new Set(floor.devices.map((d) => d.camera?.motion_entity));
  const viewers = {
    camera: viewer(geometry, states, "camera"),
    motion: viewer(geometry, states, "motion"),
  };
  return floor.devices.flatMap((device): Watcher[] => {
    const { entity_id: id } = device;
    const kind = seerOf(id, states);
    if (!kind || (kind === "motion" && inCamera.has(id))) return [];
    const at: Point = [device.x, device.y];
    const look = device.camera ?? {
      ...newCamera(floor, at),
      ...(kind === "motion" ? MOTION_DEFAULTS : {}),
    };
    const state = states[id];
    const planned = plannedKind(id) !== null;
    const sensor = device.camera?.motion_entity;
    return [
      {
        device,
        kind,
        planned,
        assumed: device.camera === null,
        ...viewers[kind](device.id, at, look),
        active: isActive(state) || Boolean(sensor && isActive(states[sensor])),
        blind:
          !planned && (problemOf(state) !== null || (kind === "camera" && state?.state === "off")),
      },
    ];
  });
}

export interface PlaceCoverage {
  readonly id: string;
  readonly name: string;
  /** A room, not an area outside. */
  readonly indoor: boolean;
  /** From 0 to 1: what at least one sees, and what two or more see. */
  readonly seen: number;
  readonly twice: number;
}

/** Whether somebody looks at the garden. Otherwise all of it would be a blind spot. */
export const looksOutside = (geometry: FloorGeometry, watchers: readonly Watcher[]): boolean =>
  watchers.some((w) => !roomAt(geometry, w.from));

/** More points than this do not make the percentages better. */
const MOST_POINTS = 5000;
const FINEST = 0.15;

interface Grid {
  readonly places: readonly { readonly id: string; readonly name: string; indoor: boolean }[];
  /** With the number of its place. */
  readonly points: readonly (readonly [at: Point, place: number])[];
}
const grids = new WeakMap<FloorGeometry, { inside?: Grid; all?: Grid }>();

/** Points all over the rooms, and over the areas outside. */
function gridOf(geometry: FloorGeometry, withGarden: boolean): Grid {
  const known = grids.get(geometry) ?? {};
  grids.set(geometry, known);
  const key = withGarden ? "all" : "inside";
  const found = known[key];
  if (found) return found;
  const grounds = withGarden
    ? geometry.grounds.filter(({ ground }) => ground.name).map(({ ground }) => ground)
    : [];
  const rooms = geometry.rooms.filter((r) => r.inner.length > 2);
  const places = [
    ...rooms.map(({ room }) => ({ id: room.id, name: room.name, indoor: true })),
    ...grounds.map(({ id, name }) => ({ id, name, indoor: false })),
  ];
  const points: [Point, number][] = [];
  const outlines = [...rooms.map((r) => r.inner), ...grounds.map((g) => g.points)];
  const box = boundsOf(outlines.flat());
  if (box) {
    const [w, h] = [box.maxX - box.minX, box.maxY - box.minY];
    const step = Math.max(FINEST, Math.sqrt((w * h) / MOST_POINTS));
    const number = new Map(places.map(({ id }, i) => [id, i]));
    for (let x = box.minX + step / 2; x < box.maxX; x += step) {
      for (let y = box.minY + step / 2; y < box.maxY; y += step) {
        const at: Point = [x, y];
        const room: RoomGeometry | null = roomAt(geometry, at);
        const isFloor =
          !room ||
          (pointInPolygon(at, room.inner) &&
            !geometry.floor.holes.some((hole) => pointInPolygon(at, hole.points)));
        const id = room ? room.room.id : withGarden ? groundAt(geometry, at)?.ground.id : null;
        const place = id ? number.get(id) : undefined;
        if (isFloor && place !== undefined) points.push([at, place]);
      }
    }
  }
  const grid = { places, points };
  known[key] = grid;
  return grid;
}

export function coverageOf(geometry: FloorGeometry, watchers: readonly Watcher[]): PlaceCoverage[] {
  const looking = watchers.filter((w) => !w.blind && w.area.length > 2);
  const { places, points } = gridOf(geometry, looksOutside(geometry, looking));
  const boxes = looking.map((w) => ({ area: w.area, box: boundsOf(w.area)! }));
  const count = places.map(() => ({ all: 0, seen: 0, twice: 0 }));
  for (const [at, place] of points) {
    let by = 0;
    for (const { area, box } of boxes) {
      if (at[0] < box.minX || at[0] > box.maxX || at[1] < box.minY || at[1] > box.maxY) continue;
      if (pointInPolygon(at, area) && ++by === 2) break;
    }
    const sum = count[place]!;
    sum.all++;
    if (by > 0) sum.seen++;
    if (by > 1) sum.twice++;
  }
  return places.map((place, i) => {
    const { all, seen, twice } = count[i]!;
    return { ...place, seen: all ? seen / all : 0, twice: all ? twice / all : 0 };
  });
}

// ---------------------------------------------------------------------------------------
// Ways into the home

export interface WayIn {
  readonly opening: Opening;
  readonly at: Point;
  readonly z: number;
  /** The room behind it. */
  readonly roomName: string;
  readonly state: WayState;
  readonly watchedBy: readonly Watcher[];
}

/** Doors and windows that lead outside. */
export const waysIn = (
  geometry: FloorGeometry,
  states: States,
  watchers: readonly Watcher[],
): WayIn[] => [
  ...geometry.openings.flatMap((g): WayIn[] => {
    const room = roomBehind(geometry, g);
    if (!room) return [];
    const sides = sidesOf(g);
    const { opening } = g;
    return [
      {
        opening,
        at: g.center,
        z: opening.sill + opening.height / 2,
        roomName: room.room.name,
        state: wayState(opening, states),
        watchedBy: watchers.filter(
          (w) => !w.blind && sides.some((side) => pointInPolygon(side, w.area)),
        ),
      },
    ];
  }),
  ...geometry.floor.furniture.filter(isRoofWindow).map((f): WayIn => {
    const at: Point = [f.x, f.y];
    const opening = roofOpening(f);
    return {
      opening,
      at,
      z: f.z + f.h,
      roomName: roomAt(geometry, at)?.room.name ?? "",
      state: wayState(opening, states),
      watchedBy: watchers.filter((w) => !w.blind && pointInPolygon(at, w.area)),
    };
  }),
];

// ---------------------------------------------------------------------------------------
// Smoke

export function roomsWithoutSmoke(floor: Floor, detectors: readonly Detector[]): Room[] {
  const safe = new Set(detectors.flatMap((d) => (d.kind === "smoke" ? [d.roomId] : [])));
  return floor.rooms.filter((r) => !safe.has(r.id));
}

// ---------------------------------------------------------------------------------------
// What the alarm watches

export interface AlarmPlace {
  readonly entityId: string;
  readonly at: Point;
  readonly z: number;
  /** For a door or a window. */
  readonly openingId: string | null;
  /** For what notices something in a whole room: movement there sets off the alarm. */
  readonly roomId: string | null;
}

/** Where the sensors are that set off the alarm. */
export function alarmPlaces(
  geometry: FloorGeometry,
  guarded: ReadonlySet<string>,
): readonly AlarmPlace[] {
  const { floor, openings } = geometry;
  const doors = openings.flatMap((g): AlarmPlace[] => {
    const { id: openingId, sill, height } = g.opening;
    return contactPlaces(g)
      .filter(({ entity }) => guarded.has(entity))
      .map(({ entity, at }) => ({
        entityId: entity,
        at,
        z: sill + height / 2,
        openingId,
        roomId: null,
      }));
  });
  const known = new Set(doors.map((d) => d.entityId));
  const devices = floor.devices.flatMap((d): AlarmPlace[] => {
    const id = [d.entity_id, d.camera?.motion_entity].find((e) => e && guarded.has(e));
    if (!id || known.has(id)) return [];
    known.add(id);
    const at: Point = [d.x, d.y];
    const room = roomAt(geometry, at)?.room.id ?? null;
    return [{ entityId: id, at, z: d.z, openingId: null, roomId: room }];
  });
  return [...doors, ...devices];
}
