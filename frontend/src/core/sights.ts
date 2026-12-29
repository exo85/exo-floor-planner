/** What the cameras on a floor can see. For both views. */
import { isActive, openingState, problemOf, type States } from "./device-state.ts";
import { lightBlockers, type FloorGeometry } from "./floor-geometry.ts";
import { lightPolygon, type Segment } from "./geometry/light.ts";
import { pointInPolygon } from "./geometry/polygon.ts";
import { along, rotate } from "./geometry/vec.ts";
import type { Device, DeviceCamera, Opening, Point } from "./types.ts";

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

/** 0 looks down the plan, like the front of a piece of furniture. Clockwise. */
export const lookingTo = (direction: number): Point => rotate([0, 1], direction);

/** The direction from one point to another. */
export function directionTo(from: Point, to: Point): number {
  const degrees = (Math.atan2(-(to[0] - from[0]), to[1] - from[1]) * 180) / Math.PI;
  return Math.round((degrees + 360) % 360) % 360;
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

interface Cache {
  /** Which openings one can look through, for the stored walls and areas. */
  open: string;
  walls: Segment[];
  areas: Map<string, { from: Point; area: readonly Point[] }>;
}
const cache = new WeakMap<FloorGeometry, Cache>();

export function sightsOf(geometry: FloorGeometry, states: States | null): Sight[] {
  const cameras = geometry.floor.devices.flatMap((device) =>
    device.camera ? [{ device, camera: device.camera }] : [],
  );
  if (cameras.length === 0) return [];

  const passing = new Set(
    geometry.openings.flatMap(({ opening }) => (seesThrough(opening, states) ? [opening.id] : [])),
  );
  const open = [...passing].join();
  let known = cache.get(geometry);
  if (known?.open !== open) {
    known = {
      open,
      walls: lightBlockers(geometry, (o) => passing.has(o.id)),
      areas: new Map(),
    };
    cache.set(geometry, known);
  }

  return cameras.map(({ device, camera }) => {
    let seen = known.areas.get(device.id);
    if (!seen) {
      const from = inFrontOfWall(geometry, [device.x, device.y], camera.direction);
      const ahead = lookingTo(camera.direction);
      seen = {
        from,
        area: lightPolygon(from, camera.range, known.walls, 48, {
          middle: Math.atan2(ahead[1], ahead[0]),
          half: (Math.min(camera.angle, 359) * Math.PI) / 360,
        }),
      };
      known.areas.set(device.id, seen);
    }
    const state = states?.[device.entity_id];
    const { motion_entity: sensor } = camera;
    return {
      device,
      camera,
      ...seen,
      motion: sensor !== null && isActive(states?.[sensor]),
      blind: states !== null && (problemOf(state) !== null || state?.state === "off"),
    };
  });
}
