/**
 * The built-in furniture, made of boxes, cylinders and balls in code (furniture/).
 * The same parts are the 2D symbol (seen from above), the 3D model, and the small picture
 * in the list.
 */
import { BATH, BUILDING, HOBBY, KITCHEN, OUTDOOR, UTILITY, VEHICLES } from "./furniture/home.ts";
import { DECOR } from "./furniture/decor.ts";
import { FENCES, GATES } from "./furniture/fences.ts";
import { GARDEN } from "./furniture/garden.ts";
import { MORE_DINING, MORE_KIDS, MORE_LIVING, MORE_SLEEPING } from "./furniture/more-living.ts";
import { KITCHEN_THINGS, WHOLE_KITCHEN } from "./furniture/kitchen.ts";
import {
  MORE_BATH,
  MORE_BUILDING,
  MORE_HOBBY,
  MORE_KITCHEN,
  MORE_UTILITY,
  MORE_VEHICLES,
  MORE_WORK,
} from "./furniture/more-rooms.ts";
import { LAMPS, OUTDOOR_LAMPS } from "./furniture/lamps.ts";
import { box, type FurnitureType, type Part } from "./furniture/parts.ts";
import { PLANTS } from "./furniture/plants.ts";
import { ROOFS } from "./furniture/roofs.ts";
import { DINING, KIDS, LIVING, SLEEPING, WORK } from "./furniture/rooms.ts";
import { WATER } from "./furniture/water.ts";
import { OWN_KITCHEN, OWN_KITCHENS, kitchenParts } from "./furniture/own-kitchen.ts";
import { isStairs, stairParts } from "./furniture/stairs.ts";
import { withFront } from "./furniture/fronts.ts";
import { withRoles } from "./furniture/roles.ts";
import { PART_ROLES, type Furniture, type PartRole } from "./types.ts";

export { PART_ROLES } from "./types.ts";
export { FURNITURE_GROUPS, TONES } from "./furniture/parts.ts";
export type { FurnitureGroup, FurnitureType, Part, Tone } from "./furniture/parts.ts";

export const FURNITURE: readonly FurnitureType[] = [
  ...LIVING,
  ...MORE_LIVING,
  ...LAMPS,
  ...DINING,
  ...MORE_DINING,
  ...WORK,
  ...MORE_WORK,
  ...SLEEPING,
  ...MORE_SLEEPING,
  ...KIDS,
  ...MORE_KIDS,
  ...OWN_KITCHENS,
  ...KITCHEN,
  ...WHOLE_KITCHEN,
  ...MORE_KITCHEN,
  ...KITCHEN_THINGS,
  ...BATH,
  ...MORE_BATH,
  ...UTILITY,
  ...MORE_UTILITY,
  ...HOBBY,
  ...MORE_HOBBY,
  ...OUTDOOR,
  ...GARDEN,
  ...DECOR,
  ...OUTDOOR_LAMPS,
  ...ROOFS,
  ...PLANTS,
  ...WATER,
  ...FENCES,
  ...GATES,
  ...VEHICLES,
  ...MORE_VEHICLES,
  ...BUILDING,
  ...MORE_BUILDING,
];

const byType = new Map(FURNITURE.map((f) => [f.type, f]));

export const furnitureType = (type: string): FurnitureType | undefined => byType.get(type);

/** The parts of a piece. An unknown type from a newer version becomes a plain box. */
export function furnitureParts({
  type,
  w,
  d,
  h,
  doors = null,
  drawers = null,
  drawers_at = null,
  stairs = null,
  units = null,
}: Pick<Furniture, "type" | "w" | "d" | "h"> &
  Partial<Pick<Furniture, "doors" | "drawers" | "drawers_at" | "stairs" | "units">>): Part[] {
  const known = byType.get(type);
  if (!known) return [box(0, 0, 0, w, d, h, "main", 0.02)];
  const usual =
    stairs && isStairs(known)
      ? stairParts({ type, w, d, h }, stairs)
      : units && type === OWN_KITCHEN
        ? kitchenParts(units, w, d, h)
        : known.parts(w, d, h);
  const parts =
    doors === null && drawers === null
      ? usual
      : withFront(type, usual, { doors, drawers, drawers_at });
  return withRoles(known, parts, [w, d, h]);
}

/** What can have a colour of its own, always in the same order. */
export function rolesOf(parts: readonly Part[]): PartRole[] {
  const found = new Set(parts.map((p) => p.role));
  return PART_ROLES.filter((role) => found.has(role));
}
