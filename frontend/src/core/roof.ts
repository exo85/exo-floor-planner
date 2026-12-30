/**
 * Roofs. Nobody has to draw them: they follow the rooms of a floor, where no other floor is above.
 * An outline with corners is covered with rectangles that go through the whole house. Each has a
 * roof of its own, and where two of them cross, one sees a valley as on a real house.
 */
import type { Point3 } from "./camera.ts";
import type { FloorGeometry } from "./floor-geometry.ts";
import { pointInPolygon } from "./geometry/polygon.ts";
import { rotate } from "./geometry/vec.ts";
import type { Point, Roof } from "./types.ts";

/** When nobody chose one: clay tiles. */
export const ROOF_COLOR = "#9a4f3c";

export const PLAIN_ROOF: Roof = {
  style: "gable",
  pitch: 35,
  overhang: 0.4,
  turn: 0,
  eaves: null,
  color: null,
  solar: [],
};

/** One rectangle with a roof. `turn` is the direction of its width, in degrees. */
export interface RoofArea {
  readonly center: Point;
  readonly w: number;
  readonly d: number;
  readonly turn: number;
  /** Whether nothing is beside it: above, right, below and left of it. */
  readonly open: readonly [boolean, boolean, boolean, boolean];
}

export interface RoofFace {
  readonly points: readonly Point3[];
  /** Outwards, length 1. */
  readonly normal: Point3;
  readonly tone: "roof" | "edge" | "wall";
  /** Rows of tiles are a little lighter and darker in turn. */
  readonly row: number;
}

/** Corners that are closer than this are the same, in metres. */
const SAME = 0.15;
/** Smaller parts have no roof of their own, in square metres. */
const SMALL = 1;
const MOST_AREAS = 10;
const THICK = 0.16;
/** Height of a row of tiles, in metres. */
const ROW = 0.42;
const RAD = Math.PI / 180;

/** The direction of most walls, from 0 to 90 degrees. */
function mainTurn(geometry: FloorGeometry): number {
  const sums = new Map<number, number>();
  for (const { room } of geometry.rooms) {
    room.points.forEach(([x, y], i) => {
      const [u, v] = room.points[(i + 1) % room.points.length]!;
      const angle = (Math.atan2(v - y, u - x) / RAD + 360) % 90;
      const key = Math.round(angle * 2) % 180;
      sums.set(key, (sums.get(key) ?? 0) + Math.hypot(u - x, v - y));
    });
  }
  let best = 0;
  let most = 0;
  for (const [key, sum] of sums) if (sum > most) [best, most] = [key / 2, sum];
  return best;
}

function linesOf(values: readonly number[]): number[] {
  const lines: number[] = [];
  for (const v of [...values].sort((a, b) => a - b)) {
    if (lines.length === 0 || v - lines[lines.length - 1]! > SAME) lines.push(v);
  }
  return lines;
}

export function roofAreas(geometry: FloorGeometry, above: FloorGeometry | null): RoofArea[] {
  const turn = mainTurn(geometry);
  const turned = (g: FloorGeometry | null): Point[][] =>
    (g?.rooms ?? []).map(({ room }) => room.points.map((p) => rotate(p, -turn)));
  const [rooms, upper] = [turned(geometry), turned(above)];
  const corners = [...rooms, ...upper].flat();
  const [xs, ys] = [linesOf(corners.map((p) => p[0])), linesOf(corners.map((p) => p[1]))];
  const [columns, rows] = [xs.length - 1, ys.length - 1];
  if (columns < 1 || rows < 1) return [];

  const cell = (i: number, j: number): "free" | "above" | null => {
    if (i < 0 || j < 0 || i >= columns || j >= rows) return null;
    const p: Point = [(xs[i]! + xs[i + 1]!) / 2, (ys[j]! + ys[j + 1]!) / 2];
    if (upper.some((o) => pointInPolygon(p, o))) return "above";
    return rooms.some((o) => pointInPolygon(p, o)) ? "free" : null;
  };
  const cells = Array.from({ length: rows }, (_, j) =>
    Array.from({ length: columns }, (_, i) => cell(i, j)),
  );
  const covered = cells.map((row) => row.map(() => false));
  const found: RoofArea[] = [];
  while (found.length < MOST_AREAS) {
    let best: { i0: number; i1: number; j0: number; j1: number } | null = null;
    let most = SMALL;
    let largest = 0;
    for (let j0 = 0; j0 < rows; j0++) {
      for (let i0 = 0; i0 < columns; i0++) {
        let right = columns;
        let fresh = 0;
        /** What is not covered yet, by column, from `j0` down to `j1`. */
        const open = Array.from<number>({ length: columns }).fill(0);
        for (let j1 = j0; j1 < rows && right > i0; j1++) {
          const height = ys[j1 + 1]! - ys[j1]!;
          let i = i0;
          while (i < right && cells[j1]![i] === "free") {
            if (!covered[j1]![i]) open[i]! += (xs[i + 1]! - xs[i]!) * height;
            i++;
          }
          right = i;
          fresh = 0;
          for (let i1 = i0; i1 < right; i1++) {
            fresh += open[i1]!;
            const size = (xs[i1 + 1]! - xs[i0]!) * (ys[j1 + 1]! - ys[j0]!);
            if (fresh > most + 1e-6 || (best && fresh > most - 1e-6 && size > largest)) {
              best = { i0, i1, j0, j1 };
              most = fresh;
              largest = size;
            }
          }
        }
      }
    }
    if (!best) break;
    const { i0, i1, j0, j1 } = best;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) covered[j]![i] = true;
    const [x0, x1, y0, y1] = [xs[i0]!, xs[i1 + 1]!, ys[j0]!, ys[j1 + 1]!];
    const free = (list: readonly (string | null | undefined)[]): boolean => !list.includes("above");
    const across = (j: number) => cells[j]?.slice(i0, i1 + 1) ?? [];
    const down = (i: number) => cells.slice(j0, j1 + 1).map((row) => row[i]);
    found.push({
      center: rotate([(x0 + x1) / 2, (y0 + y1) / 2], turn),
      w: Math.round((x1 - x0) * 1000) / 1000,
      d: Math.round((y1 - y0) * 1000) / 1000,
      turn,
      open: [free(across(j0 - 1)), free(down(i1 + 1)), free(across(j1 + 1)), free(down(i0 - 1))],
    });
  }
  return found;
}

/** The height of the walls below the roof. */
export const eavesOf = (geometry: FloorGeometry, roof: Roof): number =>
  Math.min(geometry.floor.height, roof.eaves ?? geometry.floor.height);

/** All faces of the roof of a floor. `z` is above this floor. */
export function roofFaces(
  geometry: FloorGeometry,
  roof: Roof,
  above: FloorGeometry | null,
): RoofFace[] {
  const eaves = eavesOf(geometry, roof);
  // Out to the outer side of the walls.
  const wall = Math.max(0, ...geometry.walls.map((w) => w.wall.thickness)) / 2;
  return roofAreas(geometry, above).flatMap((area) => facesOf(area, roof, eaves, wall));
}

function facesOf(area: RoofArea, roof: Roof, eaves: number, wall: number): RoofFace[] {
  // Here, the ridge goes along x, and the roof leans to both sides of it.
  const isLong = area.w >= area.d;
  const quarter = ((((isLong ? 0 : 90) + Math.round(roof.turn / 90) * 90) % 360) + 360) % 360;
  const isAcross = quarter % 180 !== 0;
  const [long, wide] = isAcross ? [area.d, area.w] : [area.w, area.d];
  const steps = Math.round(quarter / 90) % 4;
  /** Is it open above, right, below and left, after turning? */
  const isOpen = (side: number): boolean => area.open[(side + steps) % 4]!;
  const reach = (side: number): number => wall + (isOpen(side) ? roof.overhang : 0);
  const [a, b] = [long / 2, wide / 2];
  const [top, right, bottom, left] = [-b - reach(0), a + reach(1), b + reach(2), -a - reach(3)];
  const [cos, sin] = [Math.cos((area.turn + quarter) * RAD), Math.sin((area.turn + quarter) * RAD)];
  const put = ([x, y, z]: Point3): Point3 => [
    area.center[0] + x * cos - y * sin,
    area.center[1] + x * sin + y * cos,
    z,
  ];
  const faces: RoofFace[] = [];
  /** `out` is any direction away from the house. */
  const face = (points: readonly Point3[], tone: RoofFace["tone"], out: Point3, row = 0): void => {
    const all = points.map(put);
    const [p, q] = all as [Point3, Point3];
    const r = all[all.length - 1]!;
    const from = (o: Point3): Point3 => [o[0] - p[0], o[1] - p[1], o[2] - p[2]];
    const [u, v] = [from(q), from(r)];
    const n: Point3 = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
    const size = Math.hypot(...n);
    if (size < 1e-6) return;
    const [ox, oy] = [out[0] * cos - out[1] * sin, out[0] * sin + out[1] * cos];
    const sign = n[0] * ox + n[1] * oy + n[2] * out[2] >= 0 ? size : -size;
    faces.push({ points: all, normal: [n[0] / sign, n[1] / sign, n[2] / sign], tone, row });
  };
  /**
   * A slope from its lower edge to its upper one, in rows of tiles. Both go in the same direction,
   * and the upper one can be a point.
   */
  const slope = (low: readonly [Point3, Point3], high: readonly [Point3, Point3]): void => {
    const between = (p: Point3, q: Point3, t: number): Point3 => [
      p[0] + (q[0] - p[0]) * t,
      p[1] + (q[1] - p[1]) * t,
      p[2] + (q[2] - p[2]) * t,
    ];
    const length = Math.hypot(...between(low[0], high[0], 1).map((v, i) => v - low[0][i]!));
    const count = Math.max(1, Math.min(60, Math.round(length / ROW)));
    for (let i = 0; i < count; i++) {
      const [s, t] = [i / count, (i + 1) / count];
      const line = (at: number): [Point3, Point3] => [
        between(low[0], high[0], at),
        between(low[1], high[1], at),
      ];
      const [p, q] = [line(s), line(t)];
      const isPoint = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) < 1e-6;
      face(isPoint ? [p[0], p[1], q[0]] : [p[0], p[1], q[1], q[0]], "roof", [0, 0, 1], i);
    }
  };
  /** The board along an edge, and the side of the roof that one sees from below. */
  const board = (p: Point3, q: Point3, out: Point3): void => {
    const down = ([x, y, z]: Point3): Point3 => [x, y, z - THICK];
    face([p, q, down(q), down(p)], "edge", out);
  };

  if (roof.style === "flat") {
    const z = eaves + THICK * 1.5;
    const corner: Point3[] = [
      [left, top, z],
      [right, top, z],
      [right, bottom, z],
      [left, bottom, z],
    ];
    face(corner, "roof", [0, 0, 1]);
    const under = corner.map(([x, y]): Point3 => [x, y, eaves + 0.005]);
    face(under, "edge", [0, 0, -1]);
    const outs: Point3[] = [
      [0, -1, 0],
      [1, 0, 0],
      [0, 1, 0],
      [-1, 0, 0],
    ];
    corner.forEach((p, i) => {
      const k = (i + 1) % 4;
      face([p, corner[k]!, under[k]!, under[i]!], "edge", outs[i]!);
    });
    return faces;
  }

  const tan = Math.tan(roof.pitch * RAD);
  // On the outer side of the wall, the lower side of the roof is as high as the wall.
  const start = eaves + THICK;
  const [half, end] = [b + wall, a + wall];

  if (roof.style === "shed") {
    const at = (y: number): number => start + (half - y) * tan;
    const [low, high] = [at(bottom), at(top)];
    slope(
      [
        [left, bottom, low],
        [right, bottom, low],
      ],
      [
        [left, top, high],
        [right, top, high],
      ],
    );
    const under = (y: number): number => at(y) - THICK;
    face(
      [
        [left, bottom, under(bottom)],
        [right, bottom, under(bottom)],
        [right, top, under(top)],
        [left, top, under(top)],
      ],
      "edge",
      [0, 0, -1],
    );
    board([left, bottom, low], [right, bottom, low], [0, 1, 0]);
    board([left, top, high], [right, top, high], [0, -1, 0]);
    board([left, bottom, low], [left, top, high], [-1, 0, 0]);
    board([right, bottom, low], [right, top, high], [1, 0, 0]);
    face(
      [
        [-end, -half, eaves],
        [end, -half, eaves],
        [end, -half, under(-half)],
        [-end, -half, under(-half)],
      ],
      "wall",
      [0, -1, 0],
    );
    for (const side of [-1, 1]) {
      face(
        [
          [side * end, half, eaves],
          [side * end, -half, eaves],
          [side * end, -half, under(-half)],
        ],
        "wall",
        [side, 0, 0],
      );
    }
    return faces;
  }

  const ridge = start + half * tan;
  const lowAt = (y: number): number => ridge - Math.abs(y) * tan;
  const under = (z: number): number => z - THICK;
  // With the ridge along the short side, a hip roof is a pyramid.
  const isHip = roof.style === "hip";
  const inset = isHip ? Math.min(half, end) : 0;
  const sides = [
    { y: top, out: -1 },
    { y: bottom, out: 1 },
  ];
  if (!isHip) {
    for (const { y, out } of sides) {
      const z = lowAt(y);
      slope(
        [
          [left, y, z],
          [right, y, z],
        ],
        [
          [left, 0, ridge],
          [right, 0, ridge],
        ],
      );
      face(
        [
          [left, y, under(z)],
          [right, y, under(z)],
          [right, 0, under(ridge)],
          [left, 0, under(ridge)],
        ],
        "edge",
        [0, 0, -1],
      );
      board([left, y, z], [right, y, z], [0, out, 0]);
      board([left, y, z], [left, 0, ridge], [-1, 0, 0]);
      board([right, y, z], [right, 0, ridge], [1, 0, 0]);
    }
    for (const side of [-1, 1]) {
      face(
        [
          [side * end, -half, eaves],
          [side * end, half, eaves],
          [side * end, 0, under(ridge)],
        ],
        "wall",
        [side, 0, 0],
      );
    }
    return faces;
  }

  // All four sides lean equally. The ridge is as far from the short walls as from the long ones.
  // Next to a higher floor, its edge is hidden in the wall there.
  const peak = start + inset * tan;
  const [from, to] = [-end + inset, end - inset];
  const [near, far] = [-half + inset, half - inset];
  const [x, y, low] = [end + roof.overhang, half + roof.overhang, start - roof.overhang * tan];
  const corner: Point3[] = [
    [-x, -y, low],
    [x, -y, low],
    [x, y, low],
    [-x, y, low],
  ];
  const [p0, p1, p2, p3] = corner as [Point3, Point3, Point3, Point3];
  slope(
    [p0, p1],
    [
      [from, near, peak],
      [to, near, peak],
    ],
  );
  slope(
    [p2, p3],
    [
      [to, far, peak],
      [from, far, peak],
    ],
  );
  slope(
    [p1, p2],
    [
      [to, near, peak],
      [to, far, peak],
    ],
  );
  slope(
    [p3, p0],
    [
      [from, far, peak],
      [from, near, peak],
    ],
  );
  const outs: Point3[] = [
    [0, -1, 0],
    [1, 0, 0],
    [0, 1, 0],
    [-1, 0, 0],
  ];
  corner.forEach((p, i) => board(p, corner[(i + 1) % 4]!, outs[i]!));
  const below = corner.map((p): Point3 => [p[0], p[1], under(low)]);
  face(below, "edge", [0, 0, -1]);
  return faces;
}
