/**
 * Windows in a roof. They are pieces of furniture that lie in the slope: the roof says how high
 * they are, how much they lean and where they look. The plan stores this, so everything that
 * draws or finds them does not have to know the roof.
 */
import type { Point3 } from "./camera.ts";
import { floorGeometry } from "./floor-geometry.ts";
import { cutOut, triangles } from "./geometry/cut.ts";
import { pointInPolygon } from "./geometry/polygon.ts";
import { isRoofWindow, outlineOf } from "./leaning.ts";
import { roofFaces, type RoofFace } from "./roof.ts";
import type { Floor, Furniture, Plan, Point } from "./types.ts";

/** How far a window stands out of the tiles, in metres. */
const OUT = 0.05;
const RAD = Math.PI / 180;
const rounded = (value: number): number => Math.round(value * 1000) / 1000;

const flat = (points: readonly Point3[]): Point[] => points.map(([x, y]): Point => [x, y]);

const heightOn = ({ points, normal }: RoofFace, [x, y]: Point): number => {
  const [px, py, pz] = points[0]!;
  return pz - (normal[0] * (x - px) + normal[1] * (y - py)) / normal[2];
};

export interface Slope {
  /** The upper side of the roof there. */
  readonly z: number;
  /** In degrees. */
  readonly tilt: number;
  /** For a piece whose front looks down the roof. `null`: the roof is flat. */
  readonly rotation: number | null;
}

/** Where valleys are, one roof is hidden below another one. The upper one counts. */
export function slopeAt(faces: readonly RoofFace[], at: Point): Slope | null {
  let best: RoofFace | null = null;
  let z = -Infinity;
  for (const face of faces) {
    if (face.tone !== "roof" || !pointInPolygon(at, flat(face.points))) continue;
    const height = heightOn(face, at);
    if (height > z) [best, z] = [face, height];
  }
  if (!best) return null;
  const [nx, ny, nz] = best.normal;
  const down = Math.hypot(nx, ny);
  if (down < 0.01) return { z, tilt: 0, rotation: null };
  return { z, tilt: Math.atan2(down, nz) / RAD, rotation: Math.atan2(-nx, ny) / RAD };
}

function layOn(floor: Floor, faces: readonly RoofFace[]): Floor {
  let changed = false;
  const furniture = floor.furniture.map((f) => {
    const slope = isRoofWindow(f) ? slopeAt(faces, [f.x, f.y]) : null;
    if (!slope) return f;
    const next = {
      z: rounded(Math.max(0, slope.z + OUT - f.h)),
      tilt: rounded(slope.tilt),
      rotation: rounded(slope.rotation ?? f.rotation),
    };
    if (next.z === f.z && next.tilt === f.tilt && next.rotation === f.rotation) return f;
    changed = true;
    return { ...f, ...next };
  });
  return changed ? { ...floor, furniture } : floor;
}

const near = (floor: Floor | undefined) => (floor ? floorGeometry(floor) : null);

function facesOver({ floors }: Plan, i: number): RoofFace[] {
  const floor = floors[i];
  if (!floor?.roof) return [];
  return roofFaces(floorGeometry(floor), floor.roof, near(floors[i + 1]), near(floors[i - 1]));
}

/** The roof over a piece. `null`: there is none. */
export const slopeOver = (
  plan: Plan,
  { x, y }: Pick<Furniture, "x" | "y">,
  floorId: string,
): Slope | null =>
  slopeAt(
    facesOver(
      plan,
      plan.floors.findIndex((f) => f.id === floorId),
    ),
    [x, y],
  );

/** Puts all windows into the roof as it is now. The same plan when they are there already. */
export function layRoofWindows(plan: Plan): Plan {
  let changed = false;
  const floors = plan.floors.map((floor, i) => {
    if (!floor.roof || !floor.furniture.some(isRoofWindow)) return floor;
    const next = layOn(floor, facesOver(plan, i));
    if (next !== floor) changed = true;
    return next;
  });
  return changed ? { ...plan, floors } : plan;
}

/** The roof with holes where its windows are. */
export function cutRoofWindows(
  faces: readonly RoofFace[],
  floor: Pick<Floor, "furniture">,
): readonly RoofFace[] {
  const holes = floor.furniture.filter(isRoofWindow).map(outlineOf);
  if (holes.length === 0) return faces;
  return faces.flatMap((face): RoofFace[] => {
    // Boards and walls stand upright.
    if (Math.abs(face.normal[2]) < 0.05) return [face];
    const outline = flat(face.points);
    const parts = cutOut(outline, holes);
    if (parts.length === 1 && parts[0] === outline) return [face];
    return parts.flatMap(triangles).map((corners) => ({
      ...face,
      points: corners.map((p): Point3 => [...p, heightOn(face, p)]),
    }));
  });
}
