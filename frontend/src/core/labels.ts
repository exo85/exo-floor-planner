/** Finds places for room names where they do not cover devices. */
import { pointInPolygon } from "./geometry/polygon.ts";
import type { Place, Point } from "./types.ts";

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Where the name is after the shape of its room has changed. A name that somebody has placed
 * stays there. Only when a wall was moved over it, it goes back to where it fits best.
 */
export const nameAfter = ({ name_at, points }: Place, next: readonly Point[]): Point | null =>
  name_at && pointInPolygon(name_at, points) && !pointInPolygon(name_at, next) ? null : name_at;

export interface LabelRequest {
  readonly id: string;
  /** Best place, in screen pixels. */
  readonly at: Point;
  /** Somebody has put it there. It does not move out of the way of devices. */
  readonly fixed: boolean;
  readonly w: number;
  readonly h: number;
  /** Space of the room on the screen. */
  readonly room: Box;
}

const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** 1 and more when the middle of one of them is hidden, else how much of the smaller one is. */
function hides(a: Box, b: Box): number {
  const area = overlap(a, b);
  if (area === 0) return 0;
  const over = (c: Box, d: Box): boolean => {
    const [x, y] = [d.x + d.w / 2, d.y + d.h / 2];
    return x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h;
  };
  return area / Math.min(a.w * a.h, b.w * b.h) + (over(a, b) || over(b, a) ? 1 : 0);
}

/**
 * To the side by half of the text, and up or down by one row, so that the picture stays close to
 * its place. The last number is what it costs: another row is worse than to cover a small part.
 */
const PLACES = [
  [0, 0, 0],
  [1, 0, 0.05],
  [-1, 0, 0.06],
  [0, -1, 0.35],
  [0, 1, 0.36],
  [1, -1, 0.4],
  [-1, -1, 0.41],
  [1, 1, 0.42],
  [-1, 1, 0.43],
] as const;

/**
 * Finds a place for a picture with a text, so that it hides no other device. `last` is the place
 * that it had: it stays there if it can, so that it does not jump while the plan turns. A higher
 * `weight` is for a text that nobody can read any more when a part of it is hidden.
 */
export function besides(
  box: Box,
  others: readonly Box[],
  screen: number,
  last = 0,
  weight = 1,
): { readonly place: number; readonly box: Box } {
  const middle = box.x + box.w / 2;
  // At the edge it moves in, but only while its own place can be seen.
  const inside = middle >= 0 && middle <= screen && box.w + 8 < screen;
  const at = (place: number): Box => {
    const [side, row] = PLACES[place]!;
    const x = box.x + (side * (box.w - box.h)) / 2;
    return {
      ...box,
      x: inside ? Math.min(screen - box.w - 4, Math.max(4, x)) : x,
      y: box.y + row * (box.h + 4),
    };
  };
  let best = { place: 0, box: at(0) };
  let least = Infinity;
  for (const place of PLACES.keys()) {
    const there = at(place);
    const cost = others.reduce(
      (sum, other) => sum + weight * hides(there, other),
      PLACES[place]![2] - (place === last && place !== 0 ? 0.2 : 0),
    );
    if (cost < least) [best, least] = [{ place, box: there }, cost];
  }
  return best;
}

const boxOf = ({ at: [x, y], w, h }: LabelRequest): Box => ({ x: x - w / 2, y: y - h / 2, w, h });

/**
 * Returns the middle of every label, or null when the room is too small for it.
 * Tries places around the best one and takes the one that covers the least. Names that somebody
 * has placed only disappear when they would cover the one of a larger room, unless `all`.
 */
export function placeLabels(
  labels: readonly LabelRequest[],
  devices: readonly Box[],
  all = false,
): Map<string, Point | null> {
  const result = new Map<string, Point | null>();
  const fixed: Box[] = [];
  const size = ({ room }: LabelRequest): number => room.w * room.h;
  for (const label of labels.filter((l) => l.fixed).sort((a, b) => size(b) - size(a))) {
    const box = boxOf(label);
    const covers = !all && fixed.some((other) => overlap(box, other) > 0);
    result.set(label.id, covers ? null : label.at);
    if (!covers) fixed.push(box);
  }
  const taken: Box[] = [...devices, ...fixed];
  for (const label of labels.filter((l) => !l.fixed)) {
    const { room, w, h, at } = label;
    if (w > room.w - 6 || h > room.h - 6) {
      result.set(label.id, null);
      continue;
    }
    let best: Point = at;
    let bestCost = Infinity;
    const stepX = Math.max(w * 0.5, 14);
    const stepY = Math.max(h * 0.75, 12);
    for (let j = 0; j <= 10; j++) {
      const dy = (j % 2 ? 1 : -1) * Math.ceil(j / 2) * stepY;
      for (let i = 0; i <= 6; i++) {
        const dx = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * stepX;
        const box = { x: at[0] + dx - w / 2, y: at[1] + dy - h / 2, w, h };
        const inside =
          box.x >= room.x + 3 &&
          box.y >= room.y + 3 &&
          box.x + w <= room.x + room.w - 3 &&
          box.y + h <= room.y + room.h - 3;
        if (!inside) continue;
        const covered = taken.reduce((sum, other) => sum + overlap(box, other), 0);
        const cost = covered * 10 + Math.hypot(dx, dy * 1.2);
        if (cost < bestCost) {
          bestCost = cost;
          best = [at[0] + dx, at[1] + dy];
        }
      }
    }
    result.set(label.id, best);
    taken.push({ x: best[0] - w / 2, y: best[1] - h / 2, w, h });
  }
  return result;
}
