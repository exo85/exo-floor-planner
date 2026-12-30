/** Where the sun shines into rooms, and the shadows outside. 3D has a real sun for that. */
import { openingState, type States } from "./device-state.ts";
import { roomAt, type FloorGeometry } from "./floor-geometry.ts";
import { clipTo } from "./geometry/cut.ts";
import { area, hull } from "./geometry/polygon.ts";
import { add, rotate, scale } from "./geometry/vec.ts";
import type { Daylight } from "./sun.ts";
import type { Furniture, Point } from "./types.ts";

/** Weaker than this, one does not see it. */
const FAINT = 0.04;
/** What is lower throws no shadow that one would miss, in metres. */
const LOW = 0.5;

/** How far a shadow goes for every metre of height, or null when there is no sun. */
function perMetre({ direction: [x, y, z], sun }: Daylight): Point | null {
  if (sun < FAINT || Math.hypot(x, y) < 0.02 || z <= 0) return null;
  return [-x / z, -y / z];
}

/** Light on the floor, behind windows and doors made of glass. */
export function sunPatches(
  geometry: FloorGeometry,
  states: States | null,
  light: Daylight,
): Point[][] {
  const way = perMetre(light);
  if (!way) return [];
  return geometry.openings.flatMap(({ opening, wall, from, to, center }) => {
    const { type, sill, height } = opening;
    const { open, shade } = openingState(opening, states);
    const isGlass = type === "window" || type === "sliding_door";
    if (!isGlass && type !== "opening" && (open ?? 0) < 0.3) return [];
    // The light goes in on one side. There has to be a room, and none on the other.
    const { normal, direction, wall: line } = wall;
    const side = Math.sign(way[0] * normal[0] + way[1] * normal[1]);
    const beside = (s: number): Point =>
      add(center, scale(normal, s * side * (line.thickness / 2 + 0.05)));
    const room = roomAt(geometry, beside(1));
    if (!side || !room || roomAt(geometry, beside(-1))) return [];
    // A blind comes down from the top.
    const top = sill + height * (shade ?? 1);
    if (top - sill < 0.03) return [];
    const at = (along: number, z: number): Point =>
      add(add(line.a, scale(direction, along)), scale(way, z));
    const patch = [at(from, sill), at(to, sill), at(to, top), at(from, top)];
    const lit = clipTo(room.inner, patch);
    return area(lit) > 0.005 ? [lit] : [];
  });
}

const CORNERS = Array.from({ length: 12 }, (_, i): Point => {
  const angle = (i / 12) * Math.PI * 2;
  return [Math.cos(angle) / 2, Math.sin(angle) / 2];
});
const around = ({ x, y, w, d, rotation }: Furniture): Point[] =>
  CORNERS.map(([i, j]) => add([x, y], rotate([i * w, j * d], rotation)));

/** Of the walls, and of what stands outside. They lie on top of each other. */
export function shadows(geometry: FloorGeometry, light: Daylight): Point[][] {
  const way = perMetre(light);
  if (!way) return [];
  const thrown = (outline: readonly Point[], z0: number, z1: number): Point[] =>
    hull(outline.flatMap((p) => [add(p, scale(way, z0)), add(p, scale(way, z1))]));
  return [
    ...geometry.walls.map((w) => thrown(w.outline, 0, w.height)),
    ...geometry.floor.furniture
      .filter((f) => f.z + f.h > LOW && !roomAt(geometry, [f.x, f.y]))
      .map((f) => thrown(around(f), f.z, f.z + f.h)),
  ];
}
