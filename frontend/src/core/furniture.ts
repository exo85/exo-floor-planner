/**
 * The built-in furniture, made of boxes, cylinders and balls in code (furniture/).
 * The same parts are the 2D symbol (seen from above), the 3D model, and the small picture
 * in the list.
 */
import { BATH, BUILDING, HOBBY, KITCHEN, OUTDOOR, UTILITY, VEHICLES } from "./furniture/home.ts";
import { box, type FurnitureType, type Part } from "./furniture/parts.ts";
import { DINING, KIDS, LIVING, SLEEPING, WORK } from "./furniture/rooms.ts";
import type { Furniture } from "./types.ts";

export { FURNITURE_GROUPS, TONES } from "./furniture/parts.ts";
export type { FurnitureGroup, FurnitureType, Part, Tone } from "./furniture/parts.ts";

export const FURNITURE: readonly FurnitureType[] = [
  ...LIVING,
  ...DINING,
  ...WORK,
  ...SLEEPING,
  ...KIDS,
  ...KITCHEN,
  ...BATH,
  ...UTILITY,
  ...HOBBY,
  ...OUTDOOR,
  ...VEHICLES,
  ...BUILDING,
];

const byType = new Map(FURNITURE.map((f) => [f.type, f]));

export const furnitureType = (type: string): FurnitureType | undefined => byType.get(type);

/** The parts of a piece. An unknown type from a newer version becomes a plain box. */
export function furnitureParts(f: Pick<Furniture, "type" | "w" | "d" | "h">): Part[] {
  const known = byType.get(f.type);
  return known ? known.parts(f.w, f.d, f.h) : [box(0, 0, 0, f.w, f.d, f.h, "main", 0.02)];
}
