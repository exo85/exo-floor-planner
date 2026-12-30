/**
 * Fences, hedges and railings. Each straight part is a piece of furniture, and parts that touch
 * with their ends belong together: like walls, they are pulled at their corners, and a gate
 * is set into them.
 */
import { furnitureType } from "./furniture.ts";
import { FENCES, GATES } from "./furniture/fences.ts";
import { edgeInside } from "./geometry/cut.ts";
import { area, edges, signedArea } from "./geometry/polygon.ts";
import {
  add,
  along,
  degrees,
  distance,
  dot,
  middle,
  normal,
  normalizeDegrees,
  rotate,
  roundMm,
  sub,
  unit,
} from "./geometry/vec.ts";
import { idMaker } from "./ids.ts";
import { USUAL_LOOK, type Floor, type Furniture, type Ground, type Point } from "./types.ts";

const FENCE_TYPES: ReadonlySet<string> = new Set(FENCES.map((f) => f.type));
const GATE_TYPES: ReadonlySet<string> = new Set(GATES.map((f) => f.type));

export const isFence = ({ type }: Pick<Furniture, "type">): boolean => FENCE_TYPES.has(type);
export const isGate = ({ type }: Pick<Furniture, "type">): boolean => GATE_TYPES.has(type);
/** Something long that stands in a line with others. */
export const isRun = (f: Pick<Furniture, "type">): boolean => isFence(f) || isGate(f);

/** Ends that are closer than this belong together. */
const JOINT = 0.03;
/** Shorter parts are not worth a post. */
const SHORTEST = 0.12;

export function endsOf({ x, y, w, rotation }: Furniture): [Point, Point] {
  const half = rotate([w / 2, 0], rotation);
  return [
    [x - half[0], y - half[1]],
    [x + half[0], y + half[1]],
  ];
}

/** The same piece from one point to another. */
function between<T extends Furniture>(piece: T, a: Point, b: Point): T {
  const [x, y] = middle(a, b);
  const rotation = Math.round(normalizeDegrees(degrees(sub(b, a))) * 100) / 100;
  return {
    ...piece,
    x: roundMm(x),
    y: roundMm(y),
    w: Math.max(0.05, roundMm(distance(a, b))),
    rotation: rotation === 360 ? 0 : rotation,
  };
}

const newPart = (id: string, type: string, a: Point, b: Point): Furniture => {
  const { d, h, z } = furnitureType(type)!;
  const plain = { id, type, x: 0, y: 0, w: 1, d, h, z, rotation: 0 };
  const look = { color: null, wood_color: null, ...USUAL_LOOK };
  const links = { entity: null, door_entities: [], light: null };
  return between({ ...plain, ...look, ...links }, a, b);
};

/** A fence from corner to corner. */
export function addFence(
  floor: Floor,
  type: string,
  points: readonly Point[],
): { floor: Floor; ids: string[] } {
  const next = idMaker("f", floor.furniture);
  const parts = points
    .slice(1)
    .flatMap((b, i) =>
      distance(points[i]!, b) >= SHORTEST ? [newPart(next(), type, points[i]!, b)] : [],
    );
  return {
    floor: { ...floor, furniture: [...floor.furniture, ...parts] },
    ids: parts.map((p) => p.id),
  };
}

/** Corners and ends of all fences, for new ones to start there. */
export const fenceEnds = (floor: Floor): Point[] =>
  floor.furniture.filter(isRun).flatMap((f) => endsOf(f));

const touches = (f: Furniture, p: Point): boolean =>
  endsOf(f).some((end) => distance(end, p) <= JOINT);

/** All parts that hang together with this one, itself included. */
export function wholeFence(floor: Floor, id: string): Furniture[] {
  const runs = floor.furniture.filter(isRun);
  const found = runs.filter((f) => f.id === id);
  for (const part of found) {
    for (const p of endsOf(part)) {
      found.push(...runs.filter((f) => !found.includes(f) && touches(f, p)));
    }
  }
  return found;
}

/** Moves a corner. Every part that ends there follows. */
export function moveJoint(floor: Floor, from: Point, to: Point): Floor {
  return {
    ...floor,
    furniture: floor.furniture.map((f) => {
      if (!isRun(f)) return f;
      const [a, b] = endsOf(f);
      const [p, q] = [a, b].map((end) => (distance(end, from) <= JOINT ? to : end)) as [
        Point,
        Point,
      ];
      if ((p === a && q === b) || distance(p, q) < 0.05) return f;
      return between(f, p, q);
    }),
  };
}

const isStraight = (a: Furniture, b: Furniture): boolean =>
  Math.abs(dot(rotate([1, 0], a.rotation), rotate([1, 0], b.rotation))) > 0.9995;

/** The parts at both ends of this one, when they go on in the same direction. */
function inLine(floor: Floor, piece: Furniture): [Furniture, Furniture] | null {
  const [a, b] = endsOf(piece).map((p) =>
    floor.furniture.filter((f) => f.id !== piece.id && isRun(f) && touches(f, p)),
  );
  const [before, after] = [a?.[0], b?.[0]];
  return before &&
    after &&
    a!.length + b!.length === 2 &&
    isStraight(before, piece) &&
    isStraight(after, piece)
    ? [before, after]
    : null;
}

/** Moves a part, and the ends of its neighbours with it. A gate in a fence slides along. */
export function moveRun(floor: Floor, id: string, by: Point): Floor {
  const piece = floor.furniture.find((f) => f.id === id);
  if (!piece) return floor;
  const [a, b] = endsOf(piece);
  const neighbours = isGate(piece) ? inLine(floor, piece) : null;
  let way = by;
  if (neighbours) {
    const u = unit(sub(b, a));
    const room = neighbours.map((n) => Math.max(0, n.w - SHORTEST)) as [number, number];
    const far = Math.min(room[1], Math.max(-room[0], dot(by, u)));
    way = [u[0] * far, u[1] * far];
  }
  const others = { ...floor, furniture: floor.furniture.filter((f) => f.id !== id) };
  const moved = moveJoint(moveJoint(others, a, add(a, way)), b, add(b, way));
  const parts = new Map(moved.furniture.map((f) => [f.id, f]));
  return {
    ...floor,
    furniture: floor.furniture.map((f) =>
      f.id === id ? between(f, add(a, way), add(b, way)) : parts.get(f.id)!,
    ),
  };
}

/** The part of a fence that is closest to a point, and where on it. */
export function fenceAt(
  floor: Floor,
  point: Point,
  reach: number,
): { fence: Furniture; offset: number } | null {
  let best: { fence: Furniture; offset: number; way: number } | null = null;
  for (const fence of floor.furniture) {
    if (!isFence(fence)) continue;
    const [x, y] = rotate(sub(point, [fence.x, fence.y]), -fence.rotation);
    const beyond = Math.max(0, Math.abs(x) - fence.w / 2);
    const way = Math.hypot(beyond, Math.max(0, Math.abs(y) - fence.d / 2));
    if (way <= reach && (!best || way < best.way)) {
      best = { fence, way, offset: Math.min(fence.w, Math.max(0, x + fence.w / 2)) };
    }
  }
  return best;
}

/** Sets a gate into a fence. What is left on both sides stays a fence. */
export function insertGate(
  floor: Floor,
  fenceId: string,
  offset: number,
  type: string,
  width = furnitureType(type)?.w ?? 1,
): { floor: Floor; id: string } | null {
  const fence = floor.furniture.find((f) => f.id === fenceId);
  if (!fence || !isFence(fence) || !GATE_TYPES.has(type) || fence.w < 0.5) return null;
  const w = Math.min(width, fence.w);
  let from = Math.min(fence.w - w, Math.max(0, offset - w / 2));
  // A small rest would only be a post.
  if (from < SHORTEST) from = 0;
  else if (fence.w - w - from < SHORTEST) from = fence.w - w;
  const [a, b] = endsOf(fence);
  const u = unit(sub(b, a));
  const [p, q] = [along(a, u, from), along(a, u, from + w)];
  const next = idMaker("f", floor.furniture);
  const gate = {
    ...newPart(next(), type, p, q),
    h: fence.h >= 0.6 ? fence.h : furnitureType(type)!.h,
    color: fence.color,
    wood_color: fence.wood_color,
  };
  const before = from > 0 ? [between(fence, a, p)] : [];
  const rest = fence.w - from - w > 1e-6 ? [between(fence, q, b)] : [];
  const parts = [...before, gate, ...rest.map((f) => (before.length ? { ...f, id: next() } : f))];
  return {
    id: gate.id,
    floor: { ...floor, furniture: floor.furniture.flatMap((f) => (f === fence ? parts : [f])) },
  };
}

/** Where gates were taken away, the fence closes again. */
export function closeGaps(before: Floor, after: Floor): Floor {
  const left = new Set(after.furniture.map((f) => f.id));
  let next = after;
  for (const gate of before.furniture) {
    if (left.has(gate.id) || !isGate(gate)) continue;
    const sides = inLine({ ...next, furniture: [...next.furniture, gate] }, gate);
    if (!sides || !sides.every(isFence) || sides[0].type !== sides[1].type) continue;
    const [one, two] = sides;
    const [a, b] = endsOf(gate);
    const end = (f: Furniture, at: Point): Point => endsOf(f).find((p) => distance(p, at) > JOINT)!;
    next = {
      ...next,
      furniture: next.furniture.flatMap((f) =>
        f.id === two.id ? [] : [f.id === one.id ? between(f, end(one, a), end(two, b)) : f],
      ),
    };
  }
  return next;
}

/** What one walks or drives on. */
const SOFT = new Set<Ground["material"]>(["grass", "water", "sand", "none"]);
const GATE_OF: Readonly<Record<string, string>> = {
  plank_fence: "plank_gate",
  slat_fence: "plank_gate",
  bamboo_fence: "plank_gate",
  metal_fence: "metal_gate",
  mesh_fence: "metal_gate",
  garden_wall: "metal_gate",
  gabion_wall: "metal_gate",
  glass_fence: "metal_gate",
};
export function gateFor(fence: string, width = 1): string {
  const gate = GATE_OF[fence] ?? "garden_gate";
  if (width <= 1.8) return gate;
  return gate === "metal_gate" ? "metal_driveway_gate" : "driveway_gate";
}

/**
 * A fence around the garden, along the edge of its largest area. Where a path or a driveway
 * reaches the edge, there is a gate, and where the house stands on it, there is nothing.
 */
export function fenceAround(floor: Floor, type: string): { floor: Floor; ids: string[] } | null {
  const garden = [...floor.grounds].sort((a, b) => area(b.points) - area(a.points))[0];
  if (!garden) return null;
  // The front of a fence looks out of the garden.
  const outline = signedArea(garden.points) > 0 ? [...garden.points].reverse() : garden.points;
  const inwards = -1;
  const ways = floor.grounds.filter((g) => g !== garden && !SOFT.has(g.material));
  let next = floor;
  const ids: string[] = [];
  for (const [a, b] of edges(outline)) {
    const long = distance(a, b);
    if (long < SHORTEST) continue;
    const u = unit(sub(b, a));
    const inside = (p: Point): Point => along(p, normal(u), inwards * 0.1);
    const parts = (areas: readonly (readonly Point[])[]): [number, number][] =>
      edgeInside(inside(a), inside(b), areas).map(([p, q]) => [
        dot(sub(p, inside(a)), u),
        dot(sub(q, inside(a)), u),
      ]);
    const house = parts(floor.rooms.map((r) => r.points));
    // The parts of the edge without the house.
    let from = 0;
    const free: [number, number][] = [];
    for (const [s, t] of [...house, [long, long] as const]) {
      if (s - from > SHORTEST) free.push([from, s]);
      from = Math.max(from, t);
    }
    const gates = joined(parts(ways.map((g) => g.points))).filter(([s, t]) => t - s >= 0.7);
    for (const [s, t] of free) {
      const added = addFence(next, type, [along(a, u, s), along(a, u, t)]);
      ({ floor: next } = added);
      ids.push(...added.ids);
      let [part] = added.ids;
      let start = s;
      for (const [p, q] of gates) {
        if (!part || p < start - 0.05 || q > t + 0.05) continue;
        const w = Math.min(q - p, 5);
        const at = (p + q) / 2 - start;
        const set = insertGate(next, part, at, gateFor(type, w), w);
        if (!set) continue;
        ({ floor: next } = set);
        ids.push(set.id);
        // Goes on with the part behind the gate.
        const i = next.furniture.findIndex((f) => f.id === set.id);
        const rest = next.furniture[i + 1];
        const end = along(a, u, t);
        part = rest && isFence(rest) && touches(rest, end) ? rest.id : undefined;
        if (part) ids.push(part);
        start = start + at + w / 2;
      }
    }
  }
  return {
    floor: next,
    ids: [...new Set(ids)].filter((id) => next.furniture.some((f) => f.id === id)),
  };
}

const joined = (parts: readonly [number, number][]): [number, number][] => {
  const result: [number, number][] = [];
  for (const [s, t] of [...parts].sort((a, b) => a[0] - b[0])) {
    const last = result[result.length - 1];
    if (last && s - last[1] < 0.05) last[1] = Math.max(last[1], t);
    else result.push([s, t]);
  }
  return result;
};

/** All parts of a fence get the look of one of them. Gates only get its colours and height. */
export function sameLook(floor: Floor, id: string): Floor {
  const model = floor.furniture.find((f) => f.id === id);
  if (!model) return floor;
  const ids = new Set(wholeFence(floor, id).map((f) => f.id));
  const { type, d, h, color, wood_color } = model;
  return {
    ...floor,
    furniture: floor.furniture.map((f) => {
      if (!ids.has(f.id)) return f;
      const colors = { h, color, wood_color };
      return isFence(f) && isFence(model) ? { ...f, type, d, ...colors } : { ...f, ...colors };
    }),
  };
}
