/**
 * Own 3D models (.glb files). The plan keeps their shape as a few flat layers, made once
 * when somebody brings the file. The 2D view, the pictures in lists and the 3D view until the
 * file is there all draw these. They never need the file itself.
 */
import { area, boundsOf, hull, isSimplePolygon, signedArea } from "./geometry/polygon.ts";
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

/** glTF is in metres, but many files are in centimetres or millimetres. */
export function metresOf(
  size: readonly [number, number, number],
): readonly [number, number, number] {
  const largest = Math.max(...size);
  const factor = largest > 400 ? 0.001 : largest > 20 ? 0.01 : largest < 0.02 ? 1000 : 1;
  const metres = (value: number): number =>
    Math.max(0.01, Math.round(value * factor * 1000) / 1000);
  return [metres(size[0]), metres(size[1]), metres(size[2])];
}

// ---------------------------------------------------------------------------------------
// From triangles to layers

/** The shape is found on a grid of so many cells in both directions. */
const CELLS = 64;
const WHOLE: ModelLayer = {
  z0: 0,
  z1: 1,
  points: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
};

/**
 * The layers of a model that fits exactly in a room of 1 by 1 by 1. `corners` are its
 * triangles, one number after the other: from the left, from the back, from the bottom.
 */
export function layersOf(corners: Float32Array): ModelLayer[] {
  const heights = seenFromAbove(corners);
  const all = [...heights].filter((z) => z >= 0).sort((a, b) => a - b);
  if (all.length === 0) return [WHOLE];
  const split = splitOf(all);
  const low = split === null ? 1 : round(meanOf(all.filter((z) => z < split)));
  const bottom = outlines(heights, 0, 0).map((points) => ({ z0: 0, z1: low, points }));
  const top =
    split === null
      ? []
      : outlines(heights, split, 0.004).map((points) => ({ z0: low, z1: 1, points }));
  const layers = [...bottom.slice(0, MOST_LAYERS / 2), ...top.slice(0, MOST_LAYERS / 2)];
  return layers.length > 0 ? layers : [WHOLE];
}

const round = (value: number): number => Math.round(value * 1000) / 1000;
const meanOf = (values: readonly number[]): number =>
  values.reduce((sum, v) => sum + v, 0) / Math.max(1, values.length);

/** How high the model is in every cell, or -1 where it is not. */
function seenFromAbove(corners: Float32Array): Float32Array {
  const heights = new Float32Array(CELLS * CELLS).fill(-1);
  const cell = (value: number): number => Math.min(CELLS - 1, Math.max(0, Math.floor(value)));
  const mark = (x: number, y: number, z: number): void => {
    const i = cell(y) * CELLS + cell(x);
    heights[i] = Math.max(heights[i]!, Math.min(1, Math.max(0, z)));
  };
  for (let i = 0; i + 8 < corners.length; i += 9) {
    const at = (k: number): number => corners[i + k]!;
    const [ax, ay, az] = [at(0) * CELLS, at(1) * CELLS, at(2)];
    const [bx, by, bz] = [at(3) * CELLS, at(4) * CELLS, at(5)];
    const [cx, cy, cz] = [at(6) * CELLS, at(7) * CELLS, at(8)];
    // Along the edges, so that legs and poles are not lost between the cells.
    for (const [px, py, pz, qx, qy, qz] of [
      [ax, ay, az, bx, by, bz],
      [bx, by, bz, cx, cy, cz],
      [cx, cy, cz, ax, ay, az],
    ] as const) {
      const steps = Math.min(200, Math.ceil(Math.max(Math.abs(qx - px), Math.abs(qy - py)) * 2));
      for (let k = 0; k <= steps; k++) {
        const t = steps === 0 ? 0 : k / steps;
        // A little inside, so that an edge between two cells does not fill both.
        const [mx, my] = [(ax + bx + cx) / 3, (ay + by + cy) / 3];
        const [x, y] = [px + (qx - px) * t, py + (qy - py) * t];
        mark(x + Math.sign(mx - x) * 1e-3, y + Math.sign(my - y) * 1e-3, pz + (qz - pz) * t);
      }
    }
    const size = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(size) < 1e-9) continue;
    for (let y = cell(Math.min(ay, by, cy)); y <= cell(Math.max(ay, by, cy)); y++) {
      for (let x = cell(Math.min(ax, bx, cx)); x <= cell(Math.max(ax, bx, cx)); x++) {
        const [px, py] = [x + 0.5, y + 0.5];
        const b = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / size;
        const c = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / size;
        if (b >= 0 && c >= 0 && b + c <= 1) mark(px, py, az + b * (bz - az) + c * (cz - az));
      }
    }
  }
  return heights;
}

/**
 * The height between what is low and what is high, such as the seat and the back of a
 * sofa. Null when there is no such difference. `sorted` starts with the lowest.
 */
function splitOf(sorted: readonly number[]): number | null {
  const total = sorted.reduce((sum, z) => sum + z, 0);
  let [best, at, below] = [0, 0, 0];
  for (let i = 1; i < sorted.length; i++) {
    below += sorted[i - 1]!;
    const apart = (total - below) / (sorted.length - i) - below / i;
    const score = i * (sorted.length - i) * apart * apart;
    if (score > best && sorted[i]! > sorted[i - 1]!) [best, at] = [score, i];
  }
  if (at === 0) return null;
  const [low, high] = [meanOf(sorted.slice(0, at)), meanOf(sorted.slice(at))];
  const share = (sorted.length - at) / sorted.length;
  return high - low > 0.18 && share > 0.02 && share < 0.92 ? sorted[at]! : null;
}

/** Around all cells that are at least so high, the largest first. */
function outlines(heights: Float32Array, from: number, least: number): Point[][] {
  const has = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < CELLS && y < CELLS && heights[y * CELLS + x]! >= from;
  // Every side between a full and an empty cell, with the full one on the same hand.
  const next = new Map<number, number[]>();
  const key = (x: number, y: number): number => y * (CELLS + 1) + x;
  const side = (x0: number, y0: number, x1: number, y1: number): void => {
    const start = key(x0, y0);
    next.set(start, [...(next.get(start) ?? []), key(x1, y1)]);
  };
  for (let y = 0; y < CELLS; y++) {
    for (let x = 0; x < CELLS; x++) {
      if (!has(x, y)) continue;
      if (!has(x, y - 1)) side(x, y, x + 1, y);
      if (!has(x + 1, y)) side(x + 1, y, x + 1, y + 1);
      if (!has(x, y + 1)) side(x + 1, y + 1, x, y + 1);
      if (!has(x - 1, y)) side(x, y + 1, x, y);
    }
  }
  const loops: Point[][] = [];
  for (const start of next.keys()) {
    while (next.get(start)?.length) {
      const loop: Point[] = [];
      let [at, before] = [start, -1];
      do {
        loop.push([(at % (CELLS + 1)) / CELLS, Math.floor(at / (CELLS + 1)) / CELLS]);
        const ways = next.get(at)!;
        // Two cells that touch in one corner are two things: turn towards the own one.
        const turned = ways.findIndex((to) => before >= 0 && isRightTurn(before, at, to));
        const [to] = ways.splice(Math.max(0, turned), 1);
        [before, at] = [at, to!];
      } while (at !== start);
      loops.push(loop);
    }
  }
  // Holes go the other way round. Nobody misses them in a symbol.
  return loops
    .filter((loop) => signedArea(loop) > least)
    .map(fewerPoints)
    .sort((a, b) => area(b) - area(a));
}

function isRightTurn(a: number, b: number, c: number): boolean {
  const at = (key: number): Point => [key % (CELLS + 1), Math.floor(key / (CELLS + 1))];
  const [[ax, ay], [bx, by], [cx, cy]] = [at(a), at(b), at(c)];
  return (bx - ax) * (cy - by) - (by - ay) * (cx - bx) > 0;
}

/** Leaves out the small steps of the grid. */
function fewerPoints(loop: Point[]): Point[] {
  for (let allowed = 1.1 / CELLS; allowed < 0.5; allowed *= 1.4) {
    const points = simplify(loop, allowed);
    if (points.length <= MOST_LAYER_POINTS && points.length >= 3 && isSimplePolygon(points)) {
      return points.map(([x, y]) => [round(x), round(y)]);
    }
  }
  return hull(loop)
    .map(([x, y]): Point => [round(x), round(y)])
    .slice(0, MOST_LAYER_POINTS);
}

/** Douglas-Peucker, from the two points that are furthest away from each other. */
function simplify(loop: readonly Point[], allowed: number): Point[] {
  const from = (p: Point): number =>
    loop.reduce(
      (best, q, i) =>
        Math.hypot(q[0] - p[0], q[1] - p[1]) >
        Math.hypot(loop[best]![0] - p[0], loop[best]![1] - p[1])
          ? i
          : best,
      0,
    );
  const start = from(loop[0]!);
  const turned = [...loop.slice(start), ...loop.slice(0, start)];
  const far = (from(loop[start]!) - start + loop.length) % loop.length;
  const closed = [...turned, turned[0]!];
  const keep = (a: number, b: number): Point[] => {
    const [p, q] = [closed[a]!, closed[b]!];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    let [worst, at] = [allowed, -1];
    for (let i = a + 1; i < b; i++) {
      const [x, y] = closed[i]!;
      const away = Math.abs((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / length;
      if (away > worst) [worst, at] = [away, i];
    }
    return at < 0 ? [p] : [...keep(a, at), ...keep(at, b)];
  };
  return [...keep(0, far), ...keep(far, turned.length)];
}
