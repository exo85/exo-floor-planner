/** Finds places for room names where they do not cover devices. */
import type { Point } from "./types.ts";

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface LabelRequest {
  readonly id: string;
  /** Best place, in screen pixels. */
  readonly at: Point;
  readonly w: number;
  readonly h: number;
  /** Space of the room on the screen. */
  readonly room: Box;
}

const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Returns the middle of every label, or null when the room is too small for it.
 * Tries places around the best one and takes the one that covers the least.
 */
export function placeLabels(
  labels: readonly LabelRequest[],
  devices: readonly Box[],
): Map<string, Point | null> {
  const result = new Map<string, Point | null>();
  const taken: Box[] = [...devices];
  for (const label of labels) {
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
