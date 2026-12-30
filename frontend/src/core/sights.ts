/** What the cameras on a floor can see. For both views. */
import { domainOf, isActive, openingState, problemOf, type States } from "./device-state.ts";
import { lightBlockers, type FloorGeometry, type OpeningGeometry } from "./floor-geometry.ts";
import { lightPolygon, type Segment } from "./geometry/light.ts";
import { labelPoint, pointInPolygon } from "./geometry/polygon.ts";
import { along, distance, rotate } from "./geometry/vec.ts";
import { plannedKind } from "./planned.ts";
import type { Device, DeviceCamera, Floor, Opening, Point } from "./types.ts";

export interface Sight {
  readonly device: Device;
  readonly camera: DeviceCamera;
  /** Where one starts to see: in front of the wall that the camera hangs on. */
  readonly from: Point;
  /** Stops at walls and closed doors. The first point is `from`. */
  readonly area: readonly Point[];
  /** Its sensor sees something move. */
  readonly motion: boolean;
  /** It is off or can not be reached, so nobody sees anything. */
  readonly blind: boolean;
}

export const CAMERA_DEFAULTS: DeviceCamera = {
  direction: 0,
  angle: 90,
  range: 6,
  motion_entity: null,
};

/** What most motion sensors in a corner of a room notice. */
export const MOTION_DEFAULTS = { angle: 110, range: 8 } as const;

/** 0 looks down the plan, like the front of a piece of furniture. Clockwise. */
export const lookingTo = (direction: number): Point => rotate([0, 1], direction);

/** The direction from one point to another. */
export function directionTo(from: Point, to: Point): number {
  const degrees = (Math.atan2(-(to[0] - from[0]), to[1] - from[1]) * 180) / Math.PI;
  return Math.round((degrees + 360) % 360) % 360;
}

/** Cameras hang in corners and look into the middle of the room, or down the plan outside. */
export function newCamera(floor: Floor, at: Point): DeviceCamera {
  const room = floor.rooms.find((r) => pointInPolygon(at, r.points));
  const middle = room && labelPoint(room.points);
  const direction = middle && distance(middle, at) > 0.3 ? directionTo(at, middle) : 0;
  return { ...CAMERA_DEFAULTS, direction };
}

/** One looks through glass, and through doors that are open or that nobody knows about. */
const seesThrough = (opening: Opening, states: States | null): boolean =>
  opening.type === "window" ||
  opening.type === "sliding_door" ||
  opening.type === "opening" ||
  (openingState(opening, states).open ?? (opening.type === "door" ? 1 : 0)) > 0.3;

/** Out of the wall, in the direction in which the camera looks. */
function inFrontOfWall(geometry: FloorGeometry, at: Point, direction: number): Point {
  const ahead = lookingTo(direction);
  let from = at;
  for (let step = 0; step < 12; step++) {
    const stuck = geometry.walls.some((w) => pointInPolygon(from, w.outline));
    if (!stuck) return step === 0 ? at : along(from, ahead, 0.03);
    from = along(from, ahead, 0.05);
  }
  return at;
}

/** Glass stops the warmth of a person, so a motion sensor notices nothing behind it. */
const noticesThrough = ({ opening, inside }: OpeningGeometry, states: States | null): boolean =>
  opening.type === "opening" ||
  (opening.type !== "window" &&
    (openingState(opening, states).open ?? (opening.type === "door" && inside ? 1 : 0)) > 0.3);

export type Seer = "camera" | "motion";

/** Where something looks, without its sensor. */
export type Look = Pick<DeviceCamera, "direction" | "angle" | "range">;

export interface SeenArea {
  readonly from: Point;
  readonly area: readonly Point[];
}

interface Cache {
  /** Which openings one can look through, for the stored walls and areas. */
  open: string;
  walls: Segment[];
  areas: Map<string, SeenArea>;
}
const cache = new WeakMap<FloorGeometry, Partial<Record<Seer, Cache>>>();

/** Calculates what something at a place sees. The walls are only looked up once. */
export function viewer(
  geometry: FloorGeometry,
  states: States | null,
  kind: Seer,
): (id: string, at: Point, look: Look) => SeenArea {
  const passes = (g: OpeningGeometry): boolean =>
    kind === "camera" ? seesThrough(g.opening, states) : noticesThrough(g, states);
  const passing = new Set(geometry.openings.filter(passes).map((g) => g.opening.id));
  const open = [...passing].join();
  const caches = cache.get(geometry) ?? {};
  cache.set(geometry, caches);
  let known = caches[kind];
  if (known?.open !== open) {
    known = {
      open,
      walls: lightBlockers(geometry, (o) => passing.has(o.id)),
      areas: new Map(),
    };
    caches[kind] = known;
  }
  const { areas, walls } = known;

  return (id, at, { direction, angle, range }) => {
    let seen = areas.get(id);
    if (!seen) {
      const from = inFrontOfWall(geometry, at, direction);
      const ahead = lookingTo(direction);
      seen = {
        from,
        area: lightPolygon(from, range, walls, 48, {
          middle: Math.atan2(ahead[1], ahead[0]),
          half: (Math.min(angle, 359) * Math.PI) / 360,
        }),
      };
      areas.set(id, seen);
    }
    return seen;
  };
}

/**
 * Only the cameras of the home. With `all`, for the editor, also motion sensors that have a
 * direction, and what is planned.
 */
export function sightsOf(geometry: FloorGeometry, states: States | null, all = false): Sight[] {
  const looking = geometry.floor.devices.flatMap((device) =>
    device.camera && (all || domainOf(device.entity_id) === "camera")
      ? [{ device, camera: device.camera }]
      : [],
  );
  if (looking.length === 0) return [];
  const viewers = {
    camera: viewer(geometry, states, "camera"),
    motion: viewer(geometry, states, "motion"),
  };
  return looking.map(({ device, camera }) => {
    const planned = plannedKind(device.entity_id);
    const isCamera = domainOf(device.entity_id) === "camera" || planned === "camera";
    const state = states?.[device.entity_id];
    const { motion_entity: sensor } = camera;
    return {
      device,
      camera,
      ...viewers[isCamera ? "camera" : "motion"](device.id, [device.x, device.y], camera),
      motion: sensor !== null && isActive(states?.[sensor]),
      blind:
        states !== null &&
        !planned &&
        (problemOf(state) !== null || (isCamera && state?.state === "off")),
    };
  });
}
