/**
 * Ways for energy on one floor. They follow the walls like real cables, so they do not
 * cross rooms, and many of them lie on top of each other.
 */
import { closestOnSegment, distance, pointKey, samePoint } from "./geometry/vec.ts";
import type { Point } from "./types.ts";

type Line = readonly [Point, Point];

/** A part of the way that some places share. */
export interface CablePiece {
  /** `a` is nearer to the start. */
  readonly a: Point;
  readonly b: Point;
  readonly ids: readonly string[];
}

export interface Cables {
  /** From the start to each place. */
  readonly ways: ReadonlyMap<string, readonly Point[]>;
  readonly pieces: readonly CablePiece[];
}

interface Node {
  readonly point: Point;
  readonly next: Map<string, number>;
  /** Length of the way from the start. */
  far: number;
  before: string | null;
  done: boolean;
}

export function cablesOf(
  walls: readonly { readonly a: Point; readonly b: Point }[],
  start: Point,
  places: readonly { readonly id: string; readonly at: Point }[],
): Cables {
  const lines = walls.map((w): Line => [w.a, w.b]);
  // Where a cable goes into the wall: straight to the nearest one.
  const cuts = lines.map((): Point[] => []);
  const enter = (p: Point): Point | null => {
    let best = -1;
    let at = p;
    let gap = Infinity;
    lines.forEach(([a, b], i) => {
      const q = closestOnSegment(p, a, b);
      const d = distance(p, q);
      if (d < gap - 1e-6) [best, at, gap] = [i, q, d];
    });
    cuts[best]?.push(at);
    return best < 0 ? null : at;
  };
  const first = enter(start);
  const entries = places.map(({ id, at }) => ({ id, at, wall: enter(at) }));
  const nodes = connect(lines, cuts);
  if (first) measure(nodes, pointKey(first));

  const ways = new Map<string, Point[]>();
  const pieces = new Map<string, { a: Point; b: Point; ids: string[] }>();
  for (const { id, at, wall } of entries) {
    const inside: Point[] = [];
    for (let key = wall && pointKey(wall); key; key = nodes.get(key)!.before) {
      inside.unshift(nodes.get(key)!.point);
    }
    // A shed in the garden has its own walls. Its cable goes straight through the ground.
    const reached = first && inside[0] && samePoint(inside[0], first);
    const way = [start, ...(first && !reached ? [first] : []), ...inside, at].filter(
      (p, i, all) => i === 0 || !samePoint(p, all[i - 1]!),
    );
    ways.set(id, way);
    way.slice(1).forEach((b, i) => {
      const a = way[i]!;
      const key = `${pointKey(a)}>${pointKey(b)}`;
      const known = pieces.get(key);
      if (known) known.ids.push(id);
      else pieces.set(key, { a, b, ids: [id] });
    });
  }
  return { ways, pieces: [...pieces.values()] };
}

/** All ends of walls and all places where a cable goes in, and how far they are apart. */
function connect(lines: readonly Line[], cuts: readonly (readonly Point[])[]): Map<string, Node> {
  const nodes = new Map<string, Node>();
  const nodeAt = (point: Point): Node => {
    const key = pointKey(point);
    let node = nodes.get(key);
    if (!node) {
      node = { point, next: new Map(), far: Infinity, before: null, done: false };
      nodes.set(key, node);
    }
    return node;
  };
  lines.forEach(([a, b], i) => {
    const points = [a, ...cuts[i]!, b];
    points.sort((p, q) => distance(a, p) - distance(a, q));
    points.slice(1).forEach((q, k) => {
      const p = points[k]!;
      if (samePoint(p, q)) return;
      const d = distance(p, q);
      nodeAt(p).next.set(pointKey(q), d);
      nodeAt(q).next.set(pointKey(p), d);
    });
  });
  return nodes;
}

/** The shortest ways from one node to all others (Dijkstra). A home has few walls. */
function measure(nodes: Map<string, Node>, start: string): void {
  const from = nodes.get(start);
  if (!from) return;
  from.far = 0;
  for (;;) {
    let key: string | null = null;
    for (const [k, n] of nodes) {
      if (!n.done && n.far < (key === null ? Infinity : nodes.get(key)!.far)) key = k;
    }
    if (key === null) return;
    const node = nodes.get(key)!;
    node.done = true;
    for (const [k, d] of node.next) {
      const other = nodes.get(k)!;
      if (node.far + d < other.far - 1e-9) {
        other.far = node.far + d;
        other.before = key;
      }
    }
  }
}
