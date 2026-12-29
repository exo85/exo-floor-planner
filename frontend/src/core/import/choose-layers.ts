/**
 * Finds out which layers are the walls when no name tells it. This is normal for PDF files,
 * which only have line styles. Tries the likely ones and compares what comes out.
 */
import type { Bounds } from "../geometry/polygon.ts";
import { distance } from "../geometry/vec.ts";
import { floorGeometry } from "../floor-geometry.ts";
import { detectFloor, type Detected } from "./detect.ts";
import type { Drawing, Role } from "./drawing.ts";

const MAX_TRIES = 10;
/** A layer with more lines than this is hatching or a picture made of lines. */
const MAX_SHAPES = 20_000;

/** Many real rooms with a name are good, open questions are bad. */
export function rate({ floor, notes }: Detected): number {
  let score = 0;
  for (const { room, area } of floorGeometry(floor).rooms) {
    if (area > 250) continue;
    score += room.name ? 3 : 1;
  }
  const walls = floor.walls.reduce((sum, w) => sum + distance(w.a, w.b), 0);
  score += Math.min(1.5, walls / 40);
  score -= notes.gaps.length * 0.15;
  return score;
}

export function chooseRoles(drawing: Drawing, metresPerUnit: number, crop?: Bounds): Role[] {
  const roles = drawing.layers.map((l) => l.role);
  if (roles.includes("walls")) return roles;

  const lengths = drawing.layers.map(() => 0);
  const filled = drawing.layers.map(() => false);
  for (const s of drawing.shapes) {
    for (let i = 1; i < s.points.length; i++) {
      lengths[s.layer]! += distance(s.points[i - 1]!, s.points[i]!);
    }
    filled[s.layer] ||= s.filled;
  }
  const candidates = drawing.layers
    .map((l, i) => ({ l, i }))
    .filter(
      ({ l, i }) =>
        l.role === "other" &&
        l.shapes > 0 &&
        l.shapes < MAX_SHAPES &&
        lengths[i]! * metresPerUnit > 4,
    )
    // Painted walls are the clearest sign, then thick lines, then many lines.
    .sort(
      (p, q) =>
        Number(filled[q.i]) - Number(filled[p.i]) ||
        (q.l.style?.width ?? 0) - (p.l.style?.width ?? 0) ||
        lengths[q.i]! - lengths[p.i]!,
    )
    .slice(0, MAX_TRIES)
    .map(({ i }) => i);

  const withWalls = (walls: readonly number[]): Role[] =>
    roles.map((role, i) => (walls.includes(i) ? "walls" : role));
  const test = (walls: readonly number[]): number =>
    rate(detectFloor(drawing, { roles: withWalls(walls), metresPerUnit, crop }));

  let best: number[] = [];
  let bestScore = 1.6; // Less than this is not a home.
  for (const i of candidates) {
    const score = test([i]);
    if (score > bestScore) {
      best = [i];
      bestScore = score;
    }
  }
  if (best.length === 0) return roles;
  // Outer and inner walls can have a different style.
  for (const i of candidates) {
    if (best.includes(i)) continue;
    const score = test([...best, i]);
    if (score > bestScore + 0.9) {
      best = [...best, i];
      bestScore = score;
    }
  }
  return withWalls(best);
}
