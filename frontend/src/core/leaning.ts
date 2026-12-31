/** Windows in a roof: pieces of furniture that lean like it. `roof-windows.ts` puts them there. */
import type { Point3 } from "./camera.ts";
import { rectangle } from "./geometry/polygon.ts";
import { rotate } from "./geometry/vec.ts";
import type { Furniture, Opening, Point } from "./types.ts";

const TYPES: ReadonlySet<string> = new Set(["roof_window", "roof_dome"]);

export const isRoofWindow = ({ type }: Pick<Furniture, "type">): boolean => TYPES.has(type);

const RAD = Math.PI / 180;

/** What it covers from above. */
export const outlineOf = (f: Furniture): Point[] => rectangle([f.x, f.y], f.w, f.d, f.rotation);

/** Moves the points of a piece that lies flat to where they are when it leans. */
export function leanOf(
  f: Pick<Furniture, "x" | "y" | "rotation" | "tilt">,
): ((p: Point3) => Point3) | null {
  if (!f.tilt) return null;
  const rise = Math.tan(f.tilt * RAD);
  const [dx, dy] = rotate([0, 1], f.rotation);
  return ([x, y, z]) => [x, y, z - ((x - f.x) * dx + (y - f.y) * dy) * rise];
}

/** The same window for everything that counts windows in walls. */
export const roofOpening = (f: Furniture): Opening => ({
  id: f.id,
  wall_id: "",
  type: "window",
  offset: 0,
  width: f.w,
  height: f.d,
  sill: f.z,
  hinge: "left",
  swing: "in",
  wings: [],
  contact_entity: f.door_entities[0] ?? null,
  cover_entity: null,
  lock_entity: null,
  seen_by: f.seen_by,
});
