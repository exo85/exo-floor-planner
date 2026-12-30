/**
 * The 3D camera, without three.js: where it is, what it sees, and how it moves.
 *
 * Works in plan coordinates: `x` right, `y` down the plan, `z` up. The camera looks at
 * `target`. With `azimuth` 0 it stands at the bottom of the plan, so the plan has the same
 * direction as in 2D. `polar` is 0 straight from above and 90 from the side.
 */
import type { Bounds } from "./geometry/polygon.ts";
import type { Point } from "./types.ts";
import type { Size } from "./view.ts";

export type Point3 = readonly [x: number, y: number, z: number];

export interface Camera {
  readonly target: Point3;
  readonly distance: number;
  readonly azimuth: number;
  readonly polar: number;
  /** How much one sees from top to bottom, in degrees. `FIELD_OF_VIEW` when it is missing. */
  readonly view?: number;
}

export type CameraAngles = Pick<Camera, "azimuth" | "polar">;

/** What has to be visible: a box. */
export interface Box3 extends Bounds {
  readonly minZ: number;
  readonly maxZ: number;
}

/** From top to bottom, in degrees. A long lens, so that walls do not lean much. */
export const FIELD_OF_VIEW = 32;
export const MAX_POLAR = 80;
const MIN_DISTANCE = 2.5;

const RAD = Math.PI / 180;
const halfOf = (view = FIELD_OF_VIEW): number => Math.tan((view / 2) * RAD);
const HALF = halfOf();

const dot = (a: Point3, b: Point3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Point3, b: Point3): Point3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const addScaled = (a: Point3, d: Point3, k: number): Point3 => [
  a[0] + d[0] * k,
  a[1] + d[1] * k,
  a[2] + d[2] * k,
];

export interface CameraAxes {
  readonly eye: Point3;
  readonly right: Point3;
  readonly up: Point3;
  readonly forward: Point3;
  /** Half of what one sees from top to bottom, one metre away. */
  readonly half: number;
}

export function cameraAxes({ target, distance, azimuth, polar, view }: Camera): CameraAxes {
  const [sa, ca] = [Math.sin(azimuth * RAD), Math.cos(azimuth * RAD)];
  const [sp, cp] = [Math.sin(polar * RAD), Math.cos(polar * RAD)];
  const forward: Point3 = [-sp * sa, -sp * ca, -cp];
  return {
    eye: addScaled(target, forward, -distance),
    right: [ca, -sa, 0],
    up: [-cp * sa, -cp * ca, sp],
    forward,
    half: halfOf(view),
  };
}

/** Pixels per metre at the distance of the target. The same as `zoom` in 2D. */
export const zoomOf = (camera: Camera, size: Size): number =>
  size.height / 2 / halfOf(camera.view) / camera.distance;

/** Null when the point is behind the camera. */
export function project(axes: CameraAxes, size: Size, p: Point3): Point | null {
  const d = sub(p, axes.eye);
  const depth = dot(d, axes.forward);
  if (depth < 0.1) return null;
  const k = size.height / 2 / axes.half / depth;
  return [size.width / 2 + dot(d, axes.right) * k, size.height / 2 - dot(d, axes.up) * k];
}

/** The point at height `z` under a screen point, or null when one looks into the sky. */
export function pointAtHeight(
  axes: CameraAxes,
  size: Size,
  [x, y]: Point,
  z: number,
): Point | null {
  const k = axes.half / (size.height / 2);
  const ray = addScaled(
    addScaled(axes.forward, axes.right, (x - size.width / 2) * k),
    axes.up,
    -(y - size.height / 2) * k,
  );
  const t = (z - axes.eye[2]) / ray[2];
  if (!Number.isFinite(t) || t <= 0) return null;
  return [axes.eye[0] + ray[0] * t, axes.eye[1] + ray[1] * t];
}

const corners = (b: Box3): Point3[] =>
  [b.minX, b.maxX].flatMap((x) =>
    [b.minY, b.maxY].flatMap((y) => [b.minZ, b.maxZ].map((z): Point3 => [x, y, z])),
  );

/** Shows the whole box, as large as possible, with `margin` pixels around it. */
export function fitCamera(box: Box3, size: Size, angles: CameraAngles, margin = 24): Camera {
  const points = corners(box);
  let camera: Camera = {
    ...angles,
    target: [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, (box.minZ + box.maxZ) / 2],
    distance: 10,
  };
  if (size.width <= 0 || size.height <= 0) return camera;
  const usable = (length: number): number => Math.max(0.3, 1 - (2 * margin) / length);
  const tanY = HALF * usable(size.height);
  const tanX = HALF * (size.width / size.height) * usable(size.width);
  // The middle of the box is not the middle of its picture, so move the target a few times.
  for (let i = 0; i < 4; i++) {
    const { right, up, forward } = cameraAxes(camera);
    const { target } = camera;
    const seen = points.map((p) => {
      const d = sub(p, target);
      return { x: dot(d, right), y: dot(d, up), near: dot(d, forward) };
    });
    const distance = Math.max(
      MIN_DISTANCE,
      ...seen.map((s) => Math.max(Math.abs(s.x) / tanX, Math.abs(s.y) / tanY) - s.near),
    );
    const at = (axis: "x" | "y"): number => {
      const values = seen.map((s) => s[axis] / (distance + s.near));
      return ((Math.min(...values) + Math.max(...values)) / 2) * distance;
    };
    camera = {
      ...camera,
      distance,
      target: addScaled(addScaled(target, right, at("x")), up, at("y")),
    };
  }
  return onFloor(camera, box.minZ);
}

/** The same picture, with the target on the floor. Turning then feels natural. */
function onFloor(camera: Camera, z: number): Camera {
  const { eye, forward } = cameraAxes(camera);
  if (forward[2] > -0.05) return camera;
  const distance = (z - eye[2]) / forward[2];
  return { ...camera, distance, target: addScaled(eye, forward, distance) };
}

const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));

export interface CameraLimits {
  readonly box: Box3;
  readonly maxDistance: number;
}

/** The home always stays in view, and the camera never goes below the floor. */
export function limitCamera(camera: Camera, { box, maxDistance }: CameraLimits): Camera {
  return {
    target: [
      clamp(camera.target[0], box.minX, box.maxX),
      clamp(camera.target[1], box.minY, box.maxY),
      clamp(camera.target[2], box.minZ, box.maxZ),
    ],
    distance: clamp(camera.distance, MIN_DISTANCE, Math.max(MIN_DISTANCE, maxDistance)),
    azimuth: ((camera.azimuth % 360) + 360) % 360,
    polar: clamp(camera.polar, 0, MAX_POLAR),
  };
}

export const turnCamera = (camera: Camera, azimuth: number, polar: number): Camera => ({
  ...camera,
  azimuth: camera.azimuth + azimuth,
  polar: camera.polar + polar,
});

/** Moves along the floor, so that the point under the finger stays under it. */
export function panCamera(camera: Camera, size: Size, from: Point, to: Point): Camera {
  const axes = cameraAxes(camera);
  const a = pointAtHeight(axes, size, from, camera.target[2]);
  const b = pointAtHeight(axes, size, to, camera.target[2]);
  if (!a || !b) return camera;
  // Near the horizon, a few pixels would be hundreds of metres.
  const reach = camera.distance * 0.5;
  const dx = clamp(a[0] - b[0], -reach, reach);
  const dy = clamp(a[1] - b[1], -reach, reach);
  const [x, y, z] = camera.target;
  return { ...camera, target: [x + dx, y + dy, z] };
}

/** Comes closer to the point under the finger. `factor` above 1 zooms in. */
export function zoomCamera(
  camera: Camera,
  size: Size,
  anchor: Point,
  factor: number,
  { maxDistance }: Pick<CameraLimits, "maxDistance">,
): Camera {
  const distance = clamp(camera.distance / factor, MIN_DISTANCE, maxDistance);
  const k = 1 - distance / camera.distance;
  const under = pointAtHeight(cameraAxes(camera), size, anchor, camera.target[2]);
  const [x, y, z] = camera.target;
  if (!under || Math.hypot(under[0] - x, under[1] - y) > camera.distance * 2) {
    return { ...camera, distance };
  }
  return { ...camera, distance, target: [x + (under[0] - x) * k, y + (under[1] - y) * k, z] };
}

/** Between two cameras, for a flight. `t` goes from 0 to 1. Turns the short way round. */
export function mixCameras(a: Camera, b: Camera, t: number): Camera {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const turn = ((((b.azimuth - a.azimuth) % 360) + 540) % 360) - 180;
  const mix = (p: number, q: number): number => p + (q - p) * t;
  return {
    target: [
      mix(a.target[0], b.target[0]),
      mix(a.target[1], b.target[1]),
      mix(a.target[2], b.target[2]),
    ],
    distance: a.distance * (b.distance / a.distance) ** t,
    azimuth: a.azimuth + turn * t,
    polar: mix(a.polar, b.polar),
    ...(a.view === b.view ? {} : { view: mix(a.view ?? FIELD_OF_VIEW, b.view ?? FIELD_OF_VIEW) }),
  };
}

/** Starts and ends slowly. */
export const ease = (t: number): number => t * t * (3 - 2 * t);
