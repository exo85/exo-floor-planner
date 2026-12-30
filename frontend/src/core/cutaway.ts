/** Lowers the walls that are in the way, or makes them clear, so that one can always look into the rooms. */
import type { Point3 } from "./camera.ts";
import { roomAt, type FloorGeometry } from "./floor-geometry.ts";
import { add, middle, scale } from "./geometry/vec.ts";

/** What people can choose. With `auto`, the theme decides between `cut` and `glass`. */
export const WALL_MODES = ["auto", "glass", "low", "full"] as const;
export type WallMode = (typeof WALL_MODES)[number];
/** What happens: walls in front go down, or one looks through them, or all are the same. */
export type WallStyle = "cut" | Exclude<WallMode, "auto">;

export interface WallLook {
  /** How high it is drawn, in metres. */
  readonly height: number;
  /** One looks through it. */
  readonly clear: boolean;
}

/** What stays of a wall, in metres. */
export const LOW_WALL = 1;
const FRONT_WALL = 0.35;
/** Steeper than this, walls hide so little that they can stay. Degrees from above. */
const STEEP = 20;

interface Sides {
  /** Is there a room in the direction of the normal, and on the other side? */
  readonly right: boolean;
  readonly left: boolean;
}

const cache = new WeakMap<FloorGeometry, readonly Sides[]>();

export function wallSides(geometry: FloorGeometry): readonly Sides[] {
  let sides = cache.get(geometry);
  if (!sides) {
    sides = geometry.walls.map(({ wall, normal }) => {
      const at = middle(wall.a, wall.b);
      const beside = wall.thickness / 2 + 0.08;
      const hasRoom = (side: number): boolean =>
        roomAt(geometry, add(at, scale(normal, side * beside))) !== null;
      return { right: hasRoom(1), left: hasRoom(-1) };
    });
    cache.set(geometry, sides);
  }
  return sides;
}

/**
 * How every wall is drawn. `before` is what came out the last time: a wall that is low or clear
 * stays so a little longer, so nothing flickers while turning.
 */
export function wallLooks(
  geometry: FloorGeometry,
  style: WallStyle,
  eye: Point3,
  polar: number,
  before: readonly WallLook[] | null = null,
): WallLook[] {
  const sides = wallSides(geometry);
  return geometry.walls.map(({ wall, normal, height }, i) => {
    const whole: WallLook = { height, clear: false };
    if (style === "full") return whole;
    if (style === "low") return { height: Math.min(height, LOW_WALL), clear: false };
    const at = middle(wall.a, wall.b);
    const [dx, dy] = [eye[0] - at[0], eye[1] - at[1]];
    const away = Math.hypot(dx, dy);
    const facing = away > 0.01 ? (dx * normal[0] + dy * normal[1]) / away : 0;
    const last = before?.[i];
    const wasOpen = last !== undefined && (last.clear || last.height < height);
    if (polar < STEEP - (wasOpen ? 3 : 0)) return whole;
    if (Math.abs(facing) < (wasOpen ? 0.12 : 0.2)) return whole;
    const { right, left } = sides[i]!;
    // The room behind the wall is on the side that the camera is not on.
    const hides = facing > 0 ? left : right;
    if (!hides) return whole;
    if (style === "glass") return { height, clear: true };
    const isOuter = !(right && left);
    return { height: Math.min(height, isOuter ? FRONT_WALL : LOW_WALL), clear: false };
  });
}
