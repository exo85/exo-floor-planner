/** Where the delete button goes: next to what is selected, never on it or under the bars. */
import type { Bounds } from "../core/geometry/polygon.ts";
import type { Point } from "../core/types.ts";

/** From the corner of the selected thing to the middle of the button. Handles need space. */
const GAP = 24;

/**
 * The first free corner around `box`, or the nearest place in `area` when the thing is as
 * large as the screen. Null when one can not see it at all.
 */
export function buttonPlace(box: Bounds, area: Bounds, radius: number): Point | null {
  if (
    box.maxX < area.minX ||
    box.minX > area.maxX ||
    box.maxY < area.minY ||
    box.minY > area.maxY
  ) {
    return null;
  }
  const [left, right] = [box.minX - GAP, box.maxX + GAP];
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
      x + radius <= area.maxX &&
      y - radius >= area.minY &&
      y + radius <= area.maxY,
  );
  if (free) return free;
  const clamp = (v: number, min: number, max: number): number =>
    Math.max(min + radius, Math.min(max - radius, v));
  return [clamp(right, area.minX, area.maxX), clamp(above, area.minY, area.maxY)];
}
