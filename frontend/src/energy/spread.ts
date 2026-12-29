/** Moves numbers on the plan apart that would lie on top of each other. */
import type { Box } from "../core/labels.ts";
import type { Point } from "../core/types.ts";

export interface Label {
  readonly id: string;
  readonly at: Point;
  readonly w: number;
  readonly h: number;
}

/** A little space between two of them. */
const SPACE = 3;

/** What a pixel of distance costs, compared to a covered square pixel. */
const FAR = 0.6;

/** One step, two steps, or none, in this order. */
const TRIES: readonly Point[] = [
  [0, 0],
  [0, -1],
  [0, 1],
  [1, 0],
  [-1, 0],
  [0.75, -1],
  [-0.75, -1],
  [0.75, 1],
  [-0.75, 1],
  [0, -2],
  [0, 2],
];

export const boxAt = ([x, y]: Point, { w, h }: Label): Box => ({
  x: x - w / 2,
  y: y - h / 2,
  w,
  h,
});

const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + SPACE) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + SPACE);

/**
 * How far each label moves from its place, in pixels. The first ones stay where they are,
 * and nothing goes to a `covered` place.
 * One that finds no free place goes where it covers the least.
 */
export function spread(labels: readonly Label[], covered: readonly Box[] = []): Map<string, Point> {
  const placed = [...covered];
  return new Map(
    labels.map((label) => {
      let best: Point = [0, 0];
      let least = Infinity;
      for (const [kx, ky] of TRIES) {
        const move: Point = [kx * (label.w + SPACE), ky * (label.h + SPACE)];
        const box = boxAt([label.at[0] + move[0], label.at[1] + move[1]], label);
        const covers = placed.reduce((sum, p) => sum + overlap(box, p), 0);
        // Two corners that almost touch are no reason to go far away.
        const cost = covers + Math.hypot(...move) * FAR;
        if (cost < least - 0.5) [best, least] = [move, cost];
        if (covers === 0) break;
      }
      placed.push(boxAt([label.at[0] + best[0], label.at[1] + best[1]], label));
      return [label.id, best] as const;
    }),
  );
}
