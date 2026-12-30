/**
 * Own 3D models (.glb files). The plan keeps their shape as a few flat layers, made once
 * when somebody brings the file. The 2D view, the pictures in lists and the 3D view until the
 * file is there all draw these. They never need the file itself.
 */
import { boundsOf } from "./geometry/polygon.ts";
import { box, type FurnitureType, type Part } from "./furniture/parts.ts";
import type { Floor, Furniture, ModelLayer, Point } from "./types.ts";

export const OWN_MODEL = "own_model";
export const MOST_LAYERS = 8;
export const MOST_LAYER_POINTS = 40;

/** What it is as long as its file is not known. */
export const OWN_MODEL_TYPE: FurnitureType = {
  type: OWN_MODEL,
  group: "living",
  w: 1,
  d: 1,
  h: 1,
  z: 0,
  againstWall: false,
  parts: (w, d, h) => [box(0, 0, 0, w, d, h, "main", 0.02)],
};

export function modelParts(layers: readonly ModelLayer[], w: number, d: number, h: number): Part[] {
  return layers.map(({ z0, z1, points }) => {
    const { minX, minY, maxX, maxY } = boundsOf(points)!;
    const [cx, cy] = [(minX + maxX) / 2, (minY + maxY) / 2];
    return {
      ...box(
        (cx - 0.5) * w,
        (cy - 0.5) * d,
        z0 * h,
        (maxX - minX) * w,
        (maxY - minY) * d,
        0,
        "main",
        0,
      ),
      h: Math.max(0.001, (z1 - z0) * h),
      outline: points.map(([x, y]): Point => [(x - cx) * w, (y - cy) * d]),
    };
  });
}

/** The models of a plan, each one once, as somebody last changed them. */
export function ownModels(floors: readonly Floor[]): Furniture[] {
  const found = new Map<string, Furniture>();
  for (const piece of floors.flatMap((f) => f.furniture)) {
    if (piece.model && !found.has(piece.model.id)) found.set(piece.model.id, piece);
  }
  return [...found.values()];
}
