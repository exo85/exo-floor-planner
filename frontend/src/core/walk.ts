/**
 * Walking through the house in 3D: where somebody can stand and go, and what they see from
 * there. Walls and tall furniture stop them, and doors let them through, open or not.
 */
import { isRoofWindow } from "./leaning.ts";
import { wingShapes } from "./wings.ts";
import type { Camera } from "./camera.ts";
import { isFence, isGate } from "./fences.ts";
import { lightBlockers, type FloorGeometry } from "./floor-geometry.ts";
import { furnitureParts } from "./furniture.ts";
import { isStairs } from "./furniture/stairs.ts";
import { pointInPolygon } from "./geometry/polygon.ts";
import {
  add,
  distance,
  distanceToSegment,
  dot,
  intersectSegments,
  normal,
  rotate,
  scale,
  sub,
  unit,
} from "./geometry/vec.ts";
import { pointOnWall } from "./geometry/walls.ts";
import type { Opening, Point } from "./types.ts";

export interface Walker {
  readonly at: Point;
  /** As for the camera: 0 looks to the upper side of the plan. */
  readonly azimuth: number;
  /** 90 looks straight ahead, less than that to the floor. */
  readonly polar: number;
}

/** Height of the eyes, in metres. */
export const EYE = 1.6;
/** One sees more of a room than from far away. Degrees from top to bottom. */
export const WALK_VIEW = 62;
/** So much space somebody needs around their middle. */
const BODY = 0.2;
/** What ends below this does not hide anything, and one can go past it. */
const LOW = 1.1;
/** Nothing is as thin as this, so nobody jumps over it. */
const STEP = 0.08;
/** Nobody climbs over a railing, but over a border of a flower bed. */
const RAILING = 0.6;
const RAD = Math.PI / 180;

/** Something in the way: a box with its own direction. */
interface Block {
  readonly middle: Point;
  readonly along: Point;
  readonly halfLength: number;
  readonly halfDepth: number;
}

const canPass = ({ sill, height }: Opening): boolean => sill < 0.3 && sill + height > 1.5;

interface Way {
  readonly blocks: readonly Block[];
  /** What one can not look through. Glass and doors are not in it. */
  readonly sight: readonly (readonly [Point, Point])[];
}
const ways = new WeakMap<FloorGeometry, Way>();

function wayOf(geometry: FloorGeometry): Way {
  let way = ways.get(geometry);
  if (way) return way;
  const walls = geometry.walls.flatMap((wall): Block[] => {
    const gaps = geometry.openings
      .filter((o) => o.wall.wall.id === wall.wall.id && canPass(o.opening))
      .flatMap((o) => wingShapes(o).filter(({ kind }) => kind === "left" || kind === "right"))
      .sort((p, q) => p.from - q.from);
    const blocks: Block[] = [];
    const block = (from: number, to: number): void => {
      if (to - from < 0.005) return;
      blocks.push({
        middle: pointOnWall(wall, (from + to) / 2),
        along: wall.direction,
        halfLength: (to - from) / 2,
        halfDepth: wall.wall.thickness / 2,
      });
    };
    let done = 0;
    for (const { from, to } of gaps) {
      block(done, from);
      done = Math.max(done, to);
    }
    block(done, wall.length);
    return blocks;
  });
  const furniture = geometry.floor.furniture
    .filter((f) => !isStairs(f) && !isGate(f) && !isRoofWindow(f))
    .flatMap((f) =>
      furnitureParts(f)
        .filter((p) => f.z + p.z < EYE + 0.1 && f.z + p.z + p.h > LOW)
        .map((p): Block => ({
          middle: add([f.x, f.y], rotate([p.x, p.y], f.rotation)),
          along: rotate([1, 0], f.rotation + p.turn),
          halfLength: p.w / 2,
          halfDepth: p.d / 2,
        })),
    );
  const railings = geometry.floor.furniture
    .filter((f) => isFence(f) && f.z < LOW && f.z + f.h >= RAILING)
    .map((f): Block => ({
      middle: [f.x, f.y],
      along: rotate([1, 0], f.rotation),
      halfLength: f.w / 2,
      halfDepth: f.d / 2,
    }));
  way = {
    blocks: [...walls, ...furniture, ...railings],
    sight: lightBlockers(geometry, () => true),
  };
  ways.set(geometry, way);
  return way;
}

/** Where a point is as seen from a block, and how far it is out of it. */
function away(block: Block, point: Point): { u: number; v: number; du: number; dv: number } {
  const from = sub(point, block.middle);
  const u = dot(from, block.along);
  const v = dot(from, normal(block.along));
  return { u, v, du: Math.abs(u) - block.halfLength, dv: Math.abs(v) - block.halfDepth };
}

const gapTo = (block: Block, point: Point): number => {
  const { du, dv } = away(block, point);
  return du < 0 && dv < 0 ? Math.max(du, dv) : Math.hypot(Math.max(0, du), Math.max(0, dv));
};

/** Moves the point out of a block, on the shortest way. */
function pushOut(block: Block, point: Point): Point {
  const gap = gapTo(block, point);
  if (gap >= BODY) return point;
  const { u, v, du, dv } = away(block, point);
  const [su, sv] = [u < 0 ? -1 : 1, v < 0 ? -1 : 1];
  const across = normal(block.along);
  if (du >= 0 && dv >= 0 && gap > 1e-6) {
    const out = unit(add(scale(block.along, su * du), scale(across, sv * dv)));
    return add(point, scale(out, BODY - gap));
  }
  return du > dv
    ? add(point, scale(block.along, su * (BODY - du)))
    : add(point, scale(across, sv * (BODY - dv)));
}

const isFree = (blocks: readonly Block[], point: Point): boolean =>
  blocks.every((b) => gapTo(b, point) > BODY - 0.01);

/** One small step. Along a wall, one slides. */
function step({ blocks }: Way, from: Point, by: Point): Point {
  const wanted = add(from, by);
  let to = wanted;
  const close = blocks.filter((b) => gapTo(b, to) < BODY * 2);
  for (let i = 0; i < 4 && !isFree(close, to); i++) {
    for (const block of close) to = pushOut(block, to);
  }
  // In a corner that is too narrow, one stays. Who already stands in something may leave it.
  if (isFree(close, to) && distance(from, to) < STEP * 4) return to;
  return isFree(blocks, from) ? from : wanted;
}

/** `ahead` and `aside` (to the right) in metres. */
export function walk(
  geometry: FloorGeometry,
  walker: Walker,
  ahead: number,
  aside: number,
): Walker {
  const [s, c] = [Math.sin(walker.azimuth * RAD), Math.cos(walker.azimuth * RAD)];
  return move(geometry, walker, [-s * ahead + c * aside, -c * ahead - s * aside]);
}

function move(geometry: FloorGeometry, walker: Walker, by: Point): Walker {
  const count = Math.ceil(Math.hypot(...by) / STEP);
  const way = wayOf(geometry);
  let { at } = walker;
  for (let i = 0; i < count; i++) at = step(way, at, scale(by, 1 / count));
  return { ...walker, at };
}

/** Closer to a point, by `metres`. Null when one is there, or when something is in the way. */
export function walkTo(
  geometry: FloorGeometry,
  walker: Walker,
  to: Point,
  metres: number,
): Walker | null {
  const left = distance(walker.at, to);
  if (left < 0.02) return null;
  const next = move(geometry, walker, scale(unit(sub(to, walker.at)), Math.min(left, metres)));
  return left - distance(next.at, to) > Math.min(left, metres) * 0.1 ? next : null;
}

const [LEAST_POLAR, MOST_POLAR] = [35, 140];

export const turnWalker = (walker: Walker, azimuth: number, polar: number): Walker => ({
  ...walker,
  azimuth: (((walker.azimuth + azimuth) % 360) + 360) % 360,
  polar: Math.min(MOST_POLAR, Math.max(LEAST_POLAR, walker.polar + polar)),
});

/** `ground` is the height on which one stands. */
export function walkCamera({ at, azimuth, polar }: Walker, ground: number): Camera {
  const [sa, ca] = [Math.sin(azimuth * RAD), Math.cos(azimuth * RAD)];
  const [sp, cp] = [Math.sin(polar * RAD), Math.cos(polar * RAD)];
  // The camera knows what it looks at, and that is one metre in front of the eyes.
  const target = [at[0] - sp * sa, at[1] - sp * ca, ground + EYE - cp] as const;
  return { target, distance: 1, azimuth, polar, view: WALK_VIEW };
}

/** Above a hole in the floor, or with a foot over its edge. */
const isOver = (hole: readonly Point[], p: Point): boolean =>
  pointInPolygon(p, hole) ||
  hole.some((a, i) => distanceToSegment(p, a, hole[(i + 1) % hole.length]!) < BODY);

/** Where one can stand: here, or else as close as possible in a room. Null in an empty plan. */
export function standAt(geometry: FloorGeometry, wanted: Point): Point | null {
  const { blocks } = wayOf(geometry);
  const { holes } = geometry.floor;
  const isGood = (p: Point, room: readonly Point[]): boolean =>
    pointInPolygon(p, room) && isFree(blocks, p) && !holes.some((h) => isOver(h.points, p));
  if (geometry.rooms.some(({ room }) => isGood(wanted, room.points))) return wanted;
  let best: Point | null = null;
  for (const { room, bounds, label } of geometry.rooms) {
    const { minX, minY, maxX, maxY } = bounds;
    // In a large room, not more places than in a small one.
    const gap = Math.max(0.2, Math.max(maxX - minX, maxY - minY) / 25);
    const places: Point[] = [label];
    for (let x = minX + gap / 2; x < maxX; x += gap) {
      for (let y = minY + gap / 2; y < maxY; y += gap) places.push([x, y]);
    }
    for (const place of places) {
      if (best && distance(place, wanted) >= distance(best, wanted)) continue;
      if (isGood(place, room.points)) best = place;
    }
  }
  return best;
}

/** How far one looks in this direction until a wall or a cupboard is in the way. */
function free(geometry: FloorGeometry, eye: Point, azimuth: number, most = 12): number {
  const { blocks } = wayOf(geometry);
  const by: Point = [-Math.sin(azimuth * RAD), -Math.cos(azimuth * RAD)];
  let far = 0.25;
  // As far as there is space: a sphere of that size can not touch anything.
  while (far < most) {
    const at = add(eye, scale(by, far));
    const gap = Math.min(...blocks.map((b) => gapTo(b, at)));
    if (gap < 0.03) return far;
    far += gap;
  }
  return most;
}

/** Into the room, and not at the wall in front of the nose. */
export function bestLook(geometry: FloorGeometry, at: Point): number {
  let best = { azimuth: 0, far: -1 };
  for (let azimuth = 0; azimuth < 360; azimuth += 30) {
    const far = [-20, 0, 20].reduce((sum, by) => sum + free(geometry, at, azimuth + by), 0);
    if (far > best.far + 0.01) best = { azimuth, far };
  }
  return best.azimuth;
}

/** Where a walk begins: in this room or in the largest one, with much space around. */
export function startPlace(geometry: FloorGeometry, roomId: string | null): Point | null {
  const { blocks } = wayOf(geometry);
  const { rooms } = geometry;
  const most = Math.max(...rooms.map((r) => r.area));
  const wanted = rooms.filter((r) => r.room.id === roomId);
  let best: { at: Point; space: number } | null = null;
  for (const { bounds, label, room } of wanted.length
    ? wanted
    : rooms.filter((r) => r.area > most * 0.9)) {
    const { minX, minY, maxX, maxY } = bounds;
    const places: Point[] = [label];
    for (let i = 1; i < 12; i++) {
      for (let k = 1; k < 12; k++) {
        places.push([minX + ((maxX - minX) * i) / 12, minY + ((maxY - minY) * k) / 12]);
      }
    }
    for (const place of places) {
      if (!pointInPolygon(place, room.points)) continue;
      const at = standAt(geometry, place);
      if (at !== place) continue;
      const space = Math.min(...blocks.map((b) => gapTo(b, at)));
      if (!best || space > best.space + 0.02) best = { at, space };
    }
  }
  return best?.at ?? (rooms[0] ? standAt(geometry, wanted[0]?.label ?? rooms[0].label) : null);
}

/** The direction from one point to another. */
export const lookAt = (from: Point, to: Point): number =>
  ((Math.atan2(from[0] - to[0], from[1] - to[1]) / RAD) % 360) + (to[0] > from[0] ? 360 : 0);

/** Whether no wall is between the eyes and a thing. What hangs on a wall is in front of it. */
export function canSee(geometry: FloorGeometry, eye: Point, thing: Point): boolean {
  if (distance(eye, thing) < 0.3) return true;
  // Ends a little before the thing, or the wall in which it is would hide it.
  const end = add(thing, scale(unit(sub(eye, thing)), 0.02));
  return !wayOf(geometry).sight.some(([a, b]) => intersectSegments(eye, end, a, b));
}

/** Whether one stands on stairs, or close to them. */
export const isAtStairs = ({ floor }: FloorGeometry, at: Point): boolean =>
  floor.furniture.some((f) => {
    if (!isStairs(f)) return false;
    const [x, y] = rotate(sub(at, [f.x, f.y]), -f.rotation);
    return Math.abs(x) < f.w / 2 + 0.8 && Math.abs(y) < f.d / 2 + 0.8;
  });

/** How high one stands at a point: on the floor, or on a step of the stairs. */
export function groundHeight({ floor }: FloorGeometry, at: Point): number {
  let height = 0;
  for (const f of floor.furniture) {
    if (!isStairs(f)) continue;
    const inside = rotate(sub(at, [f.x, f.y]), -f.rotation);
    for (const p of furnitureParts(f)) {
      // A handrail is not a step.
      if (p.shape !== "box" || Math.min(p.w, p.d) < 0.12 || p.h > f.h) continue;
      const [x, y] = rotate(sub(inside, [p.x, p.y]), -p.turn);
      if (Math.abs(x) <= p.w / 2 && Math.abs(y) <= p.d / 2) {
        height = Math.max(height, f.z + p.z + p.h);
      }
    }
  }
  // Nobody looks out above the ceiling. From there on, the next floor begins.
  return Math.min(height, Math.max(0, floor.height - EYE - 0.15));
}
