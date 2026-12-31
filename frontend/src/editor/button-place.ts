/** Where the buttons go: next to what is selected, never on it or under the bars. */
import type { Bounds } from "../core/geometry/polygon.ts";
import type { Point } from "../core/types.ts";

/** From the corner of the selected thing to the middle of the button. Handles need space. */
const GAP = 24;
/** Between two buttons, so that nobody hits the wrong one. */
const SPACE = 4;

/**
 * The middles of `count` buttons side by side, from left to right: at the first free corner around
 * `box`, or at the nearest place in `area` when the thing is as large as the screen. None when one
 * can not see it at all.
 */
export function buttonPlaces(box: Bounds, area: Bounds, radius: number, count: number): Point[] {
  if (
    box.maxX < area.minX ||
    box.minX > area.maxX ||
    box.maxY < area.minY ||
    box.minY > area.maxY
  ) {
    return [];
  }
  const step = 2 * radius + SPACE;
  const more = (count - 1) * step;
  // For the first one.
  const [left, right] = [box.minX - GAP - more, box.maxX + GAP];
  const [above, below] = [box.minY - GAP, box.maxY + GAP];
  const free = (
    [
      [right, above],
      [left, above],
      [right, below],
      [left, below],
    ] as const
  ).find(
    ([x, y]) =>
      x - radius >= area.minX &&
      x + more + radius <= area.maxX &&
      y - radius >= area.minY &&
      y + radius <= area.maxY,
  );
  const clamp = (v: number, min: number, max: number): number =>
    Math.max(min + radius, Math.min(max - radius, v));
  const [x, y] = free ?? [
    clamp(right, area.minX, area.maxX - more),
    clamp(above, area.minY, area.maxY),
  ];
  return Array.from({ length: count }, (_, i): Point => [x + i * step, y]);
}
