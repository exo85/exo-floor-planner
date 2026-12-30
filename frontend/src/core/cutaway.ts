/** Lowers the walls that are in the way, or makes them clear, so that one can always look into the rooms. */
import type { Point3 } from "./camera.ts";
import { endsOf, isRun } from "./fences.ts";
import { roomAt, type FloorGeometry } from "./floor-geometry.ts";
import { furnitureParts } from "./furniture.ts";
import { boundsOf } from "./geometry/polygon.ts";
import { add, distance, dot, middle, normal, scale, sub, unit } from "./geometry/vec.ts";
import type { Furniture, Point } from "./types.ts";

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

/** A fence, a hedge or a gate in the garden. It is a piece of furniture that stands like a wall. */
export interface OutsideFence {
  readonly piece: Furniture;
  /** Its highest part, in metres above the floor. */
  readonly height: number;
}

/** What encloses something outside, and what one wants to see behind it. */
interface Garden {
  readonly fences: readonly OutsideFence[];
  /** For every wall, then for every fence. Null for walls of rooms. */
  readonly hidden: readonly (readonly Point[] | null)[];
}

/** Ends that are closer than this belong together, in metres. */
const JOINT = 0.03;
/** What is closer to the line of a fence than this is not behind it. */
const BESIDE = 0.4;

const gardens = new WeakMap<FloorGeometry, Garden>();

const centreOf = (points: Iterable<Point>): Point | null => {
  const box = boundsOf(points);
  return box && [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2];
};

function gardenOf(geometry: FloorGeometry): Garden {
  let garden = gardens.get(geometry);
  if (garden) return garden;
  const { walls, rooms, bounds, floor } = geometry;
  const fences = floor.furniture
    .filter((f) => isRun(f) && !roomAt(geometry, [f.x, f.y]))
    .map((piece): OutsideFence => ({
      piece,
      height: Math.max(...furnitureParts(piece).map((p) => piece.z + p.z + p.h + p.rise)),
    }));
  const sides = wallSides(geometry);
  const lines = [
    ...walls.map(({ wall }, i) => (sides[i]!.right || sides[i]!.left ? null : [wall.a, wall.b])),
    ...fences.map(({ piece }) => endsOf(piece)),
  ];
  const home =
    centreOf(rooms.flatMap((r) => r.room.points)) ?? centreOf(bounds ? corners(bounds) : []);
  // What hangs together goes around something: the garden, a terrace, a pool.
  const hidden: (readonly Point[] | null)[] = lines.map(() => null);
  lines.forEach((line, first) => {
    if (!line || hidden[first]) return;
    const group = new Set([first]);
    for (const i of group) {
      lines.forEach((other, k) => {
        const touches = other?.some((p) => lines[i]!.some((q) => distance(p, q) <= JOINT));
        if (touches) group.add(k);
      });
    }
    const own = centreOf([...group].flatMap((i) => lines[i]!));
    const behind = [home, own].filter((p): p is Point => p !== null);
    for (const i of group) hidden[i] = behind;
  });
  garden = { fences, hidden };
  gardens.set(geometry, garden);
  return garden;
}

const corners = ({ minX, minY, maxX, maxY }: NonNullable<FloorGeometry["bounds"]>): Point[] => [
  [minX, minY],
  [maxX, maxY],
];

export const outsideFences = (geometry: FloorGeometry): readonly OutsideFence[] =>
  gardenOf(geometry).fences;

/**
 * How every wall is drawn, and after them every one of `outsideFences`. `before` is what came
 * out the last time: a wall that is low or clear stays so a little longer, so nothing flickers
 * while turning.
 */
export function wallLooks(
  geometry: FloorGeometry,
  style: WallStyle,
  eye: Point3,
  polar: number,
  before: readonly WallLook[] | null = null,
): WallLook[] {
  const sides = wallSides(geometry);
  const { fences, hidden } = gardenOf(geometry);
  const look = (
    i: number,
    at: Point,
    across: Point,
    height: number,
    /** Whether one wants to see what is on this side of it, 1 for where `across` points. */
    isSeen: (side: 1 | -1) => boolean,
    low: number,
  ): WallLook => {
    const whole: WallLook = { height, clear: false };
    if (style === "full") return whole;
    if (style === "low") return { height: Math.min(height, LOW_WALL), clear: false };
    const way: Point = [eye[0] - at[0], eye[1] - at[1]];
    const away = Math.hypot(...way);
    const facing = away > 0.01 ? dot(way, across) / away : 0;
    const last = before?.[i];
    const wasOpen = last !== undefined && (last.clear || last.height < height);
    if (polar < STEEP - (wasOpen ? 3 : 0)) return whole;
    if (Math.abs(facing) < (wasOpen ? 0.12 : 0.2)) return whole;
    // What it hides is on the side that the camera is not on.
    if (!isSeen(facing > 0 ? -1 : 1)) return whole;
    return style === "glass"
      ? { height, clear: true }
      : { height: Math.min(height, low), clear: false };
  };
  const isBehind =
    (i: number, at: Point, across: Point) =>
    (side: 1 | -1): boolean =>
      hidden[i]!.some((p) => dot(sub(p, at), across) * side > BESIDE);

  return [
    ...geometry.walls.map(({ wall, normal: across, height }, i) => {
      const { right, left } = sides[i]!;
      const at = middle(wall.a, wall.b);
      const isSeen = hidden[i]
        ? isBehind(i, at, across)
        : (side: 1 | -1) => (side > 0 ? right : left);
      return look(i, at, across, height, isSeen, right && left ? LOW_WALL : FRONT_WALL);
    }),
    ...fences.map(({ piece, height }, k) => {
      const i = geometry.walls.length + k;
      const [a, b] = endsOf(piece);
      const at = middle(a, b);
      const across = normal(unit(sub(b, a)));
      return look(i, at, across, height, isBehind(i, at, across), piece.z + FRONT_WALL);
    }),
  ];
}
