/** Between the sheet that was imported and the floors that come out of it. */
import type { Floor, Point } from "../types.ts";
import type { Bounds } from "../geometry/polygon.ts";
import { boundsOf } from "../geometry/polygon.ts";
import { rotate, roundPoint } from "../geometry/vec.ts";
import { emptyFloor } from "../ops.ts";
import type { Detected } from "./detect.ts";

/** From units of the drawing to metres on the floor. */
export const toFloor =
  ({ origin, turned }: Pick<Detected, "origin" | "turned">, metresPerUnit: number) =>
  ([x, y]: Point): Point => {
    const p: Point = [(x - origin[0]) * metresPerUnit, (y - origin[1]) * metresPerUnit];
    return turned === 0 ? p : rotate(p, -turned);
  };

/** All found floors in one, at the place where they are on the sheet, in metres. */
export function sheetFloor(id: string, found: readonly Detected[], metresPerUnit: number): Floor {
  const all = emptyFloor(id, "");
  return {
    ...all,
    ...found.reduce<Pick<Floor, "rooms" | "walls" | "openings" | "furniture">>(
      (sum, { floor, origin, turned }, i) => {
        const key = (part: string): string => `${i}.${part}`;
        const place = (p: Point): Point => {
          const [x, y] = turned === 0 ? p : rotate(p, turned);
          return roundPoint([x + origin[0] * metresPerUnit, y + origin[1] * metresPerUnit]);
        };
        return {
          rooms: [
            ...sum.rooms,
            ...floor.rooms.map((r) => ({ ...r, id: key(r.id), points: r.points.map(place) })),
          ],
          walls: [
            ...sum.walls,
            ...floor.walls.map((w) => ({ ...w, id: key(w.id), a: place(w.a), b: place(w.b) })),
          ],
          openings: [
            ...sum.openings,
            ...floor.openings.map((o) => ({ ...o, id: key(o.id), wall_id: key(o.wall_id) })),
          ],
          furniture: [
            ...sum.furniture,
            ...floor.furniture.map((f) => {
              const [x, y] = place([f.x, f.y]);
              return { ...f, id: key(f.id), x, y, rotation: f.rotation + turned };
            }),
          ],
        };
      },
      { rooms: [], walls: [], openings: [], furniture: [] },
    ),
  };
}

/** Outside of the walls. This is the size that people know from their home. */
export function outerSize(floor: Floor): { width: number; depth: number } | null {
  const box = outerBox(floor);
  return box && { width: box.maxX - box.minX, depth: box.maxY - box.minY };
}

export function outerBox(floor: Floor): Bounds | null {
  return boundsOf(
    floor.walls.flatMap(({ a, b, thickness }) => {
      const t = thickness / 2;
      return [a, b].flatMap(([x, y]): Point[] => [
        [x - t, y - t],
        [x + t, y + t],
      ]);
    }),
  );
}
