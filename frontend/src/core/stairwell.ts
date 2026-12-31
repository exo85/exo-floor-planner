/** Stairs need a hole in the floor above them. */
import { isStairs } from "./furniture/stairs.ts";
import { ATTIC_LADDER, hatchLength } from "./furniture/hatch.ts";
import { sharedArea } from "./geometry/cut.ts";
import { area } from "./geometry/polygon.ts";
import { rotate, roundPoint } from "./geometry/vec.ts";
import { addHole, updateFloor } from "./ops.ts";
import type { Floor, Furniture, Plan, Point } from "./types.ts";

export { isStairs } from "./furniture/stairs.ts";

/** The shape of the stairs, seen from above. */
export function stairwell({ type, x, y, w, d, rotation, stairs }: Furniture): Point[] {
  const [r, b] = [w / 2, d / 2];
  const wide = Math.min(1, w * 0.45, d * 0.45);
  const shape: Point[] =
    type === "spiral_stairs"
      ? Array.from({ length: 24 }, (_, i): Point => {
          const angle = (i / 24) * Math.PI * 2;
          return [Math.cos(angle) * r, Math.sin(angle) * b];
        })
      : type === "stairs_corner"
        ? [
            [-r, -b],
            [r, -b],
            [r, wide - b],
            [wide - r, wide - b],
            [wide - r, b],
            [-r, b],
          ]
        : [
            [-r, -b],
            [r, -b],
            [r, b],
            [-r, b],
          ];
  if (type === ATTIC_LADDER) {
    // Only the hatch, not the way that the ladder needs below it.
    const front = hatchLength(d) - b;
    for (const i of [2, 3]) shape[i] = [shape[i]![0], front];
  }
  const side = stairs?.turn === "left" ? -1 : 1;
  return shape.map(([px, py]): Point => {
    const [i, j] = rotate([px * side, py], rotation);
    return roundPoint([x + i, y + j]);
  });
}

/** Whether most of this shape is open already. */
export const isOpen = (floor: Floor, shape: readonly Point[]): boolean =>
  floor.holes.reduce((sum, h) => sum + sharedArea(h.points, shape), 0) > area(shape) * 0.5;

/** The floor above another one. */
export const floorAbove = (plan: Plan, id: string): Floor | null => {
  const i = plan.floors.findIndex((f) => f.id === id);
  return i < 0 ? null : (plan.floors[i + 1] ?? null);
};

/** Cuts a hole for these stairs into the floor above. Null when there is nothing to cut. */
export function openAbove(
  plan: Plan,
  floorId: string,
  piece: Furniture,
): { plan: Plan; floor: Floor; hole: string } | null {
  const above = floorAbove(plan, floorId);
  const shape = stairwell(piece);
  if (!above || !isStairs(piece) || isOpen(above, shape)) return null;
  const { floor, id } = addHole(above, shape);
  return { plan: updateFloor(plan, above.id, () => floor), floor, hole: id };
}

/**
 * A drawing of an upper floor shows the stairs that come up from below. There, it is a hole.
 * When stairs go on to the next floor, they stay as well.
 */
export function stairsFromBelow(plan: Plan, ids: readonly string[]): Plan {
  let next = plan;
  plan.floors.forEach((floor, i) => {
    const below = plan.floors[i - 1];
    if (!below || !ids.includes(floor.id)) return;
    const same = (a: Furniture, b: Furniture): boolean => {
      const [p, q] = [stairwell(a), stairwell(b)];
      return sharedArea(p, q) > Math.min(area(p), area(q)) * 0.5;
    };
    const goesOn = (f: Furniture): boolean =>
      plan.floors[i + 1]?.furniture.some((o) => isStairs(o) && same(o, f)) ?? false;
    for (const piece of floor.furniture.filter(isStairs)) {
      const from = below.furniture.find((o) => isStairs(o) && same(o, piece));
      if (!from) continue;
      next = openAbove(next, below.id, from)?.plan ?? next;
      if (goesOn(piece)) continue;
      next = updateFloor(next, floor.id, (f) => ({
        ...f,
        furniture: f.furniture.filter((o) => o.id !== piece.id),
      }));
    }
  });
  return next;
}
