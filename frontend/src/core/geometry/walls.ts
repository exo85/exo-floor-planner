import type { Opening, Point, Wall } from "../types.ts";
import {
  EPS,
  add,
  along,
  cross,
  distance,
  intersectLines,
  length,
  normal,
  pointKey,
  scale,
  sub,
  unit,
} from "./vec.ts";

/** A wall with everything the renderers need, worked out once. */
export interface WallGeometry {
  readonly wall: Wall;
  readonly length: number;
  /** From `a` to `b`. */
  readonly direction: Point;
  /** To the right hand side when looking from `a` to `b`. */
  readonly normal: Point;
  /** Corners at both ends, already cut to fit the walls that meet there. */
  readonly corners: { aRight: Point; aLeft: Point; bRight: Point; bLeft: Point };
  /** Closed outline without openings. */
  readonly outline: readonly Point[];
}

interface WallEnd {
  index: number;
  atA: boolean;
  /** Away from the shared corner, along the wall. */
  out: Point;
  angle: number;
  half: number;
  /** Corner on the side where the angle grows, and on the other side. */
  next: Point;
  previous: Point;
}

/** Sharp corners are cut off when they reach further than this many wall thicknesses. */
const MITER_LIMIT = 3;

/**
 * Works out the outlines of all walls so that they meet cleanly in every corner,
 * also when more than two walls or walls of different thickness meet.
 * `joints` fills the small gaps that stay open at very sharp corners.
 */
export function wallGeometry(walls: readonly Wall[]): {
  walls: WallGeometry[];
  joints: Point[][];
} {
  const corners = new Map<string, { point: Point; ends: WallEnd[] }>();
  const ends: [WallEnd, WallEnd][] = [];

  walls.forEach((wall, index) => {
    const direction = unit(sub(wall.b, wall.a));
    const half = wall.thickness / 2;
    const make = (atA: boolean): WallEnd => {
      const point = atA ? wall.a : wall.b;
      const out = atA ? direction : scale(direction, -1);
      const side = scale(normal(out), half);
      const end: WallEnd = {
        index,
        atA,
        out,
        angle: Math.atan2(out[1], out[0]),
        half,
        next: add(point, side),
        previous: sub(point, side),
      };
      const key = pointKey(point);
      const corner = corners.get(key);
      if (corner) corner.ends.push(end);
      else corners.set(key, { point, ends: [end] });
      return end;
    };
    ends.push([make(true), make(false)]);
  });

  const joints: Point[][] = [];
  for (const { point, ends: meeting } of corners.values()) {
    if (meeting.length < 2) continue;
    meeting.sort((p, q) => p.angle - q.angle);
    meeting.forEach((end, i) => {
      const other = meeting[(i + 1) % meeting.length]!;
      const p = add(point, scale(normal(end.out), end.half));
      const q = sub(point, scale(normal(other.out), other.half));
      const limit = MITER_LIMIT * 2 * Math.max(end.half, other.half);
      const hit = intersectLines(p, end.out, q, other.out);
      if (hit && distance(hit, point) <= limit) {
        end.next = hit;
        other.previous = hit;
      } else {
        end.next = p;
        other.previous = q;
        // Nothing to fill between two walls in one line.
        if (Math.abs(cross(end.out, other.out)) > 1e-6) joints.push([point, p, q]);
      }
    });
  }

  return {
    joints,
    walls: walls.map((wall, i) => {
      const [a, b] = ends[i]!;
      const vector = sub(wall.b, wall.a);
      const direction = unit(vector);
      const cut = { aRight: a.next, aLeft: a.previous, bRight: b.previous, bLeft: b.next };
      return {
        wall,
        length: length(vector),
        direction,
        normal: normal(direction),
        corners: cut,
        outline: [wall.a, cut.aRight, cut.bRight, wall.b, cut.bLeft, cut.aLeft],
      };
    }),
  };
}

/** Point on the centre line of a wall. */
export const pointOnWall = (w: WallGeometry, offset: number): Point =>
  along(w.wall.a, w.direction, offset);

/** A piece of a wall that is solid between the heights `z0` and `z1`. */
export interface WallPiece {
  readonly from: number;
  readonly to: number;
  readonly z0: number;
  readonly z1: number;
  readonly outline: readonly Point[];
}

/** The part of the outline between two distances from `a`. */
export function wallSlice(w: WallGeometry, from: number, to: number): Point[] {
  const half = w.wall.thickness / 2;
  const right = scale(w.normal, half);
  const start =
    from <= EPS
      ? [w.corners.aLeft, w.wall.a, w.corners.aRight]
      : [sub(pointOnWall(w, from), right), add(pointOnWall(w, from), right)];
  const end =
    to >= w.length - EPS
      ? [w.corners.bRight, w.wall.b, w.corners.bLeft]
      : [add(pointOnWall(w, to), right), sub(pointOnWall(w, to), right)];
  return [...start, ...end];
}

/** Both sides of an opening along its wall, limited to the wall. */
export function openingSpan(w: WallGeometry, opening: Opening): { from: number; to: number } {
  const half = opening.width / 2;
  return {
    from: Math.max(0, opening.offset - half),
    to: Math.min(w.length, opening.offset + half),
  };
}

/**
 * Cuts the openings out of a wall. The pieces next to an opening reach from floor to
 * ceiling, and there is a piece below a window and one above every opening.
 */
export function wallPieces(
  w: WallGeometry,
  openings: readonly Opening[],
  height: number,
): WallPiece[] {
  const pieces: WallPiece[] = [];
  const push = (from: number, to: number, z0: number, z1: number): void => {
    if (to - from > 1e-4 && z1 - z0 > 1e-4) {
      pieces.push({ from, to, z0, z1, outline: wallSlice(w, from, to) });
    }
  };
  const cuts = openings
    .map((o) => ({ ...openingSpan(w, o), z0: o.sill, z1: Math.min(height, o.sill + o.height) }))
    .filter((c) => c.to > c.from)
    .sort((p, q) => p.from - q.from);

  let done = 0;
  for (const cut of cuts) {
    const from = Math.max(done, cut.from);
    if (cut.to <= from) continue;
    push(done, from, 0, height);
    push(from, cut.to, 0, cut.z0);
    push(from, cut.to, cut.z1, height);
    done = cut.to;
  }
  push(done, w.length, 0, height);
  return pieces;
}
