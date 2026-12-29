/** Turns a floor into the lines that a draughtsman would draw. In metres, `y` points down. */
import { doorLeafEnd, floorGeometry } from "../../frontend/src/core/floor-geometry.ts";
import { edges, insetPolygon } from "../../frontend/src/core/geometry/polygon.ts";
import {
  add,
  distance,
  distanceToSegment,
  dot,
  pointKey,
  scale,
  sub,
  unit,
} from "../../frontend/src/core/geometry/vec.ts";
import { edgeKey } from "../../frontend/src/core/topology.ts";
import type { Floor, Point } from "../../frontend/src/core/types.ts";

export type Line = readonly [Point, Point];
export interface DoorDrawing {
  readonly hinge: Point;
  /** Where the leaf ends when the door is closed and open. */
  readonly closed: Point;
  readonly open: Point;
}

export interface FloorDrawing {
  /** Both faces of every wall, with gaps for doors and windows. */
  readonly faces: Line[];
  /** The same walls as closed areas. */
  readonly bodies: (readonly Point[])[];
  /** The middle of every wall, with gaps. */
  readonly middles: Line[];
  readonly doors: DoorDrawing[];
  /** Doorways without a door: a box in the wall. */
  readonly passages: (readonly Point[])[];
  readonly windows: { readonly box: readonly Point[]; readonly lines: readonly Line[] }[];
  readonly names: { readonly text: string; readonly at: Point }[];
}

export function drawFloor(floor: Floor): FloorDrawing {
  const g = floorGeometry(floor);

  /** The part of a line that is not in front of an opening. */
  const cut = ([a, b]: Line): Line[] => {
    const direction = unit(sub(b, a));
    const length = distance(a, b);
    const holes = g.openings
      .filter(
        (o) =>
          distanceToSegment(o.center, a, b) < o.wall.wall.thickness / 2 + 0.02 &&
          Math.abs(dot(o.wall.direction, direction)) > 0.99,
      )
      .map((o) => {
        const ends = [o.hinge, o.latch].map((p) => dot(sub(p, a), direction));
        return [Math.min(...ends), Math.max(...ends)] as const;
      })
      .sort((p, q) => p[0] - q[0]);
    const result: Line[] = [];
    let done = 0;
    const at = (t: number): Point => add(a, scale(direction, t));
    for (const [from, to] of holes) {
      if (from > done) result.push([at(done), at(from)]);
      done = Math.max(done, to);
    }
    if (done < length) result.push([at(done), b]);
    return result;
  };

  // Outline of the whole house: the room edges that only one room has.
  const uses = new Map<string, Line[]>();
  for (const { room } of g.rooms) {
    for (const [a, b] of edges(room.points)) {
      const key = edgeKey(a, b);
      uses.set(key, [...(uses.get(key) ?? []), [a, b]]);
    }
  }
  const border = new Map(
    [...uses.values()].flatMap((l) =>
      l.length === 1 ? [[pointKey(l[0]![0]), l[0]!] as const] : [],
    ),
  );
  const loop: Point[] = [];
  let [start] = [...border.values()][0]!;
  while (border.size) {
    const next = border.get(pointKey(start));
    if (!next) break;
    border.delete(pointKey(start));
    loop.push(next[0]);
    [, start] = next;
  }
  const outer = insetPolygon(
    loop,
    loop.map(() => -0.15),
  );

  const jambs = g.openings.flatMap((o): Line[] => {
    const [p, q, r, s] = o.outline as readonly [Point, Point, Point, Point];
    return [
      [p, q],
      [r, s],
    ];
  });
  return {
    faces: [
      ...[...edges(outer)].flatMap(([a, b]) => cut([a, b])),
      ...g.rooms.flatMap((r) => [...edges(r.inner)].flatMap(([a, b]) => cut([a, b]))),
      ...jambs,
    ].filter(([a, b]) => distance(a, b) > 0.001),
    bodies: g.walls.flatMap((w) =>
      w.pieces.filter((p) => p.z0 === 0 && p.z1 >= w.height - 1e-6).map((p) => p.outline),
    ),
    middles: g.walls.flatMap((w) => cut([w.wall.a, w.wall.b])),
    doors: g.openings
      .filter((o) => o.opening.type === "door")
      .map((o) => ({ hinge: o.hinge, closed: o.latch, open: doorLeafEnd(o, 1) })),
    passages: g.openings.filter((o) => o.opening.type === "opening").map((o) => o.outline),
    windows: g.openings
      .filter((o) => o.opening.type === "window")
      .map((o) => {
        const shift = (k: number): Line => [
          add(o.hinge, scale(o.wall.normal, k)),
          add(o.latch, scale(o.wall.normal, k)),
        ];
        return { box: o.outline, lines: [shift(-0.03), shift(0.03)] };
      }),
    names: g.rooms.map((r) => ({ text: r.room.name, at: r.label })),
  };
}
