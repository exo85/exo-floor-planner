/** Solar modules: where they are on roofs and furniture, and how much they give. */
import { sharedArea } from "./geometry/cut.ts";
import { isRoofWindow, outlineOf } from "./leaning.ts";
import type { Point3 } from "./camera.ts";
import { floorGeometry } from "./floor-geometry.ts";
import { furnitureParts } from "./furniture.ts";
import { pointInPolygon } from "./geometry/polygon.ts";
import { rotate } from "./geometry/vec.ts";
import type { Spot } from "./locate.ts";
import { roofFaces, type RoofFace } from "./roof.ts";
import type { Floor, Furniture, Plan, Point, RoofSide } from "./types.ts";

export const SOLAR_TYPES: readonly string[] = [
  "solar_panels",
  "solar_carport",
  "solar_terrace_roof",
];

export interface SolarPane {
  /** Lower left, lower right, upper right and upper left. `z` is above the floor. */
  readonly corners: readonly [Point3, Point3, Point3, Point3];
  /** Length 1. */
  readonly normal: Point3;
  /** On a roof that one looks through. */
  readonly clear: boolean;
}

/** A usual module, in metres. */
const WIDTH = 1.05;
const HEIGHT = 1.7;
const GAP = 0.03;
/** Free space along the edges of a roof. */
const MARGIN = 0.25;
/** So high above the tiles. */
const ABOVE = 0.08;
const MOST_PANES = 400;
/** What a square metre gives in full sun. */
const WATTS = 200;

type Edge = readonly [Point3, Point3];

/** One side of a roof, from its lower to its upper edge. Its upper edge can be a point. */
interface Slope {
  readonly low: Edge;
  readonly high: Edge;
  readonly normal: Point3;
}

const minus = (a: Point3, b: Point3): Point3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Point3, b: Point3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (p: Point3, u: Point3, s: number, v: Point3, t: number): Point3 => [
  p[0] + u[0] * s + v[0] * t,
  p[1] + u[1] * s + v[1] * t,
  p[2] + u[2] * s + v[2] * t,
];

/** The rows of tiles together again. */
function slopesOf(faces: readonly RoofFace[]): Slope[] {
  const slopes: Slope[] = [];
  for (const { points, normal, tone, row } of faces) {
    if (tone !== "roof") continue;
    const [a, b, c, d = c] = points as [Point3, Point3, Point3, Point3?];
    const high: Edge = [d, c];
    const last = slopes[slopes.length - 1];
    if (row === 0 || !last) slopes.push({ low: [a, b], high, normal });
    else slopes[slopes.length - 1] = { ...last, high };
  }
  return slopes;
}

/** The side of the house to which it leans. A flat one leans to none. */
function sideOf([x, y]: Point3): RoofSide | null {
  if (Math.hypot(x, y) < 0.01) return null;
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? "right" : "left";
  return y > 0 ? "bottom" : "top";
}

/** As many as fit on the chosen sides. */
export function roofPanes(faces: readonly RoofFace[], sides: readonly RoofSide[]): SolarPane[] {
  if (sides.length === 0) return [];
  const slopes = slopesOf(faces);
  return slopes
    .filter(({ normal }) => {
      const side = sideOf(normal);
      return side === null || sides.includes(side);
    })
    .flatMap((slope) => {
      const others = slopes.filter((s) => s !== slope);
      return fill(slope).filter(({ corners }) =>
        [...corners, middleOf(corners)].every((p) => !others.some((o) => isAbove(o, p))),
      );
    })
    .slice(0, MOST_PANES);
}

const middleOf = (corners: SolarPane["corners"]): Point3 => {
  const mean = (k: 0 | 1 | 2): number => corners.reduce((sum, c) => sum + c[k], 0) / 4;
  return [mean(0), mean(1), mean(2)];
};

/** Another roof that crosses this one covers this point. */
function isAbove({ low, high, normal }: Slope, p: Point3): boolean {
  const outline = [low[0], low[1], high[1], high[0]].map(([x, y]): Point => [x, y]);
  if (!pointInPolygon([p[0], p[1]], outline)) return false;
  const [x, y, z] = low[0];
  const height = z - (normal[0] * (p[0] - x) + normal[1] * (p[1] - y)) / normal[2];
  return height > p[2] - ABOVE + 0.01;
}

function fill({ low, high, normal }: Slope): SolarPane[] {
  const line = minus(low[1], low[0]);
  const long = Math.hypot(...line);
  const u: Point3 = [line[0] / long, line[1] / long, line[2] / long];
  // Up the slope: what is left of the way to the upper edge without its part along the lower one.
  const way = minus(high[0], low[0]);
  const aside = dot(way, u);
  const up = along(way, u, -aside, u, 0);
  const tall = Math.hypot(...up);
  const v: Point3 = [up[0] / tall, up[1] / tall, up[2] / tall];
  const right = dot(minus(high[1], low[0]), u);
  const origin = along(low[0], normal, ABOVE, u, 0);
  const count = Math.floor((tall - 2 * MARGIN + GAP) / (HEIGHT + GAP));
  const start = (tall - count * (HEIGHT + GAP) + GAP) / 2;
  const panes: SolarPane[] = [];
  for (let i = 0; i < count; i++) {
    const [t0, t1] = [start + i * (HEIGHT + GAP), start + i * (HEIGHT + GAP) + HEIGHT];
    // Where the roof gets narrower, the upper corners have to fit as well.
    const from = Math.max((aside * t0) / tall, (aside * t1) / tall) + MARGIN;
    const until = (t: number): number => long + ((right - long) * t) / tall;
    const to = Math.min(until(t0), until(t1)) - MARGIN;
    const inRow = Math.floor((to - from + GAP) / (WIDTH + GAP));
    // Rows of a roof with straight sides stand exactly above each other.
    const first = (from + to - inRow * (WIDTH + GAP) + GAP) / 2;
    for (let j = 0; j < inRow; j++) {
      const s = first + j * (WIDTH + GAP);
      panes.push({
        corners: [
          along(origin, u, s, v, t0),
          along(origin, u, s + WIDTH, v, t0),
          along(origin, u, s + WIDTH, v, t1),
          along(origin, u, s, v, t1),
        ],
        normal,
        clear: false,
      });
    }
  }
  return panes;
}

const panesOfPiece = (piece: Furniture): SolarPane[] =>
  furnitureParts(piece)
    .filter((part) => part.tone === "screen" && part.shape === "box")
    .map(({ x, y, z, w, d, h, rise, turn, clear }): SolarPane => {
      const at = (i: number, j: number): Point3 => {
        const [dx, dy] = rotate([(i * w) / 2, (j * d) / 2], turn);
        const [px, py] = rotate([x + dx, y + dy], piece.rotation);
        const height = z + h + (0.5 - j / 2) * rise;
        return [piece.x + px, piece.y + py, piece.z + height + 0.006];
      };
      const size = Math.hypot(rise, d);
      const [nx, ny] = rotate([0, rise / size], turn + piece.rotation);
      return {
        corners: [at(-1, 1), at(1, 1), at(1, -1), at(-1, -1)],
        normal: [nx, ny, d / size],
        clear,
      };
    });

/** The modules of furniture, for example on a carport. */
export const piecePanes = (floor: Floor): SolarPane[] =>
  floor.furniture.filter((f) => SOLAR_TYPES.includes(f.type)).flatMap(panesOfPiece);

/** The floors next to one. */
export interface Neighbours {
  readonly above?: Floor | undefined;
  readonly below?: Floor | undefined;
}

export const neighboursOf = (floors: readonly Floor[], i: number): Neighbours => ({
  above: floors[i + 1],
  below: floors[i - 1],
});

const known = new WeakMap<Floor, Neighbours & { panes: readonly SolarPane[] }>();

/** The modules on the roof of a floor. */
export function roofPanesOf(floor: Floor, { above, below }: Neighbours): readonly SolarPane[] {
  const { roof } = floor;
  if (!roof || roof.solar.length === 0) return [];
  const before = known.get(floor);
  if (before && before.above === above && before.below === below) return before.panes;
  const geometryOf = (f: Floor | undefined) => (f ? floorGeometry(f) : null);
  const faces = roofFaces(floorGeometry(floor), roof, geometryOf(above), geometryOf(below));
  const windows = floor.furniture.filter(isRoofWindow).map(outlineOf);
  const panes = roofPanes(faces, roof.solar).filter(({ corners }) => {
    const pane = corners.map(([x, y]): Point => [x, y]);
    return !windows.some((w) => sharedArea(pane, w) > 0.001);
  });
  known.set(floor, { above, below, panes });
  return panes;
}

const areaOf = ({ corners: [a, b, c] }: SolarPane): number =>
  Math.hypot(...minus(b, a)) * Math.hypot(...minus(c, b));

const most = new WeakMap<Plan, number>();

/** What all modules of the home can give, about. */
export function solarWatts(plan: Plan): number {
  let watts = most.get(plan);
  if (watts === undefined) {
    const { floors } = plan;
    watts = floors
      .flatMap((floor, i) => [...roofPanesOf(floor, neighboursOf(floors, i)), ...piecePanes(floor)])
      .reduce((sum, pane) => sum + areaOf(pane) * WATTS, 0);
    most.set(plan, watts);
  }
  return watts;
}

/** From 0 to 1, in steps, so that a small cloud does not draw the house again. */
export function solarPart(watts: number | null, full: number): number {
  if (watts === null || watts < 5 || full <= 0) return 0;
  return Math.max(1, Math.round(Math.min(1, watts / full) * 12)) / 12;
}

/** Where the energy of the sun comes from, when nobody has linked its sensor. */
export function solarSpot({ floors }: Plan): Spot | null {
  for (const type of SOLAR_TYPES) {
    for (const floor of floors) {
      const f = floor.furniture.find((piece) => piece.type === type);
      if (f) return { floorId: floor.id, at: [f.x, f.y], z: f.z + f.h };
    }
  }
  for (const [i, floor] of floors.entries()) {
    const middles = roofPanesOf(floor, neighboursOf(floors, i)).map((pane) =>
      middleOf(pane.corners),
    );
    if (middles.length === 0) continue;
    const mean = (k: 0 | 1 | 2): number =>
      middles.reduce((sum, m) => sum + m[k], 0) / middles.length;
    const [x, y] = [mean(0), mean(1)];
    // On a real module, also when they are on two sides.
    const best = middles.reduce((a, b) =>
      Math.hypot(b[0] - x, b[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? b : a,
    );
    return { floorId: floor.id, at: [best[0], best[1]], z: best[2] };
  }
  return null;
}
