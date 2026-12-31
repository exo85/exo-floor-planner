/** Collects many simple shapes in one mesh, so that a whole floor is only a few draw calls. */
import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from "three";
import type { Part } from "../core/furniture.ts";
import type { Vertex } from "../core/piece-doors.ts";
import { rotate } from "../core/geometry/vec.ts";
import { signedArea } from "../core/geometry/polygon.ts";
import type { Point } from "../core/types.ts";

/** How a shape behaves. Sent to the graphics chip with every corner. */
export interface Surface {
  /** Number of the wall that this belongs to. It is cut together with it. */
  readonly wall?: number;
  /** How much lamps shine on it, 0 to 1. */
  readonly lit?: number;
  /** How much it shines by itself, 0 to 1. */
  readonly shine?: number;
}

const NO_WALL = -1;

const parsed = new Map<string, readonly [number, number, number]>();

/** Colours are written as people see them, and calculated in linear light. */
function linear(color: string): readonly [number, number, number] {
  let rgb = parsed.get(color);
  if (!rgb) {
    const c = new Color(color);
    rgb = [c.r, c.g, c.b];
    parsed.set(color, rgb);
  }
  return rgb;
}

/** Below this height, in metres, nobody looks at things from below. */
const SEEN_FROM_BELOW = 1.2;

/**
 * Takes plan coordinates (`y` down the plan, `z` up) and writes three.js coordinates
 * (`y` up). This is the only place where they are exchanged.
 */
export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  /** Wall, bottom of the shape, how much lamps shine on it, and how much it shines. */
  private readonly surfaces: number[] = [];
  /** Only for sides of walls that have a picture. */
  private readonly uvs: number[] = [];
  private move: ((p: Vertex) => Vertex) | null = null;

  get isEmpty(): boolean {
    return this.positions.length === 0;
  }

  /** Moves everything that `draw` adds, for doors that are open. Shapes stay as they are. */
  moved(move: (p: Vertex) => Vertex, draw: () => void): void {
    this.move = move;
    draw();
    this.move = null;
  }

  /** `normal` is the same for the whole triangle, or one for each corner. */
  private triangle(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    normal: Vertex | readonly [Vertex, Vertex, Vertex],
    color: string,
    bottom: number,
    { wall = NO_WALL, lit = 1, shine = 0 }: Surface,
  ): void {
    const [na, nb, nc] =
      typeof normal[0] === "number"
        ? [normal as Vertex, normal as Vertex, normal as Vertex]
        : (normal as readonly [Vertex, Vertex, Vertex]);
    // The front side is where the normal points.
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const facing =
      (uz * vy - uy * vz) * na[0] + (ux * vz - uz * vx) * na[1] + (uy * vx - ux * vy) * na[2];
    const rgb = linear(color);
    const corners = [
      [a, na],
      [b, nb],
      [c, nc],
    ] as const;
    for (const i of facing >= 0 ? [0, 1, 2] : [0, 2, 1]) {
      let [p, n] = corners[i]!;
      if (this.move) {
        const from = this.move(p);
        const to = this.move([p[0] + n[0], p[1] + n[1], p[2] + n[2]]);
        [p, n] = [from, [to[0] - from[0], to[1] - from[1], to[2] - from[2]]];
      }
      this.positions.push(p[0], p[2], p[1]);
      this.normals.push(n[0], n[2], n[1]);
      this.colors.push(...rgb);
      this.surfaces.push(wall, bottom, lit, shine);
    }
  }

  quad(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    d: Vertex,
    normal: Vertex,
    color: string,
    surface: Surface = {},
    bottom = Math.min(a[2], b[2], c[2], d[2]),
  ): void {
    this.triangle(a, b, c, normal, color, bottom, surface);
    this.triangle(a, c, d, normal, color, bottom, surface);
  }

  /** A flat area that looks up. */
  area(outline: readonly Point[], z: number, color: string, surface: Surface = {}): void {
    for (const [a, b, c] of triangulate(outline)) {
      const at = (p: Point): Vertex => [p[0], p[1], z];
      this.triangle(at(a), at(b), at(c), [0, 0, 1], color, z, surface);
    }
  }

  /**
   * An outline that is pulled up from `z0` to `z1`. `side` gives the colour of the side
   * between two corners, or null to leave it out.
   */
  prism(
    outline: readonly Point[],
    z0: number,
    z1: number,
    colors: { readonly top: string | null; readonly side: (a: Point, b: Point) => string | null },
    surface: Surface = {},
    topSurface: Surface = surface,
  ): void {
    const inwards = signedArea(outline) >= 0 ? 1 : -1;
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length]!;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const color = length > 1e-5 ? colors.side(a, b) : null;
      if (!color) return;
      const normal: Vertex = [
        ((b[1] - a[1]) / length) * inwards,
        (-(b[0] - a[0]) / length) * inwards,
        0,
      ];
      this.quad([...a, z0], [...b, z0], [...b, z1], [...a, z1], normal, color, surface, z0);
    });
    if (!colors.top) return;
    for (const [a, b, c] of triangulate(outline)) {
      const at = (p: Point): Vertex => [p[0], p[1], z1];
      this.triangle(at(a), at(b), at(c), [0, 0, 1], colors.top, z0, topSurface);
    }
  }

  /** One part of a piece of furniture that stands at `at` and is turned around it. */
  part(at: Point, rotation: number, part: Part, color: string, surface: Surface = {}): void {
    const z0 = part.z;
    // Parts that end at the same height would flicker.
    const z1 = Math.max(part.z + 0.004, part.z + part.h) + 0.005;
    /** From the middle of the part into the plan. */
    const move = (p: Point): Point => {
      const [x, y] = rotate(p, part.turn);
      const [px, py] = rotate([x + part.x, y + part.y], rotation);
      return [at[0] + px, at[1] + py];
    };
    const turn = (p: Point): Point => rotate(p, part.turn + rotation);
    // One looks into the roof of a tent, so that stays open.
    const isTent = part.shape === "box" && part.taper !== 1;
    if (part.shape !== "ball" && !isTent && z0 + part.rise >= SEEN_FROM_BELOW) {
      this.underside(part, move, turn, z0, color, surface);
    }
    if (part.shape === "box" && (part.rise > 0 || part.taper !== 1)) {
      this.roof(part, move, turn, z0, z1, color, surface);
    } else if (part.shape === "box") {
      const outline = (part.outline ?? roundedBox(part.w, part.d, part.r)).map(move);
      this.prism(outline, z0, z1, { top: color, side: () => color }, surface);
    } else if (part.shape === "cylinder") {
      this.cylinder(part, move, turn, z0, z1, color, surface);
    } else {
      this.ball(part, move, turn, z0, z1, color, surface);
    }
  }

  /** Somebody who walks through the house sees this of what hangs high. */
  private underside(
    { shape, outline, w, d, r, rise }: Part,
    move: (p: Point) => Point,
    turn: (p: Point) => Point,
    z0: number,
    color: string,
    surface: Surface,
  ): void {
    const sides = Math.max(w, d) < 0.12 ? 6 : 20;
    const edge =
      shape === "cylinder"
        ? Array.from({ length: sides }, (_, i): Point => {
            const angle = (i / sides) * Math.PI * 2;
            return [(Math.cos(angle) * w) / 2, (Math.sin(angle) * d) / 2];
          })
        : (outline ?? roundedBox(w, d, r));
    const at = (p: Point): Vertex => [...move(p), z0 + (rise > 0 ? 0.5 - p[1] / d : 0) * rise];
    const long = Math.hypot(rise / d, 1);
    const normal: Vertex = [...turn([0, -rise / d / long]), -1 / long];
    for (const [a, b, c] of triangulate(edge)) {
      this.triangle(at(a), at(b), at(c), normal, color, z0, surface);
    }
  }

  /** A box that is higher at its back, or that gets smaller towards its top. */
  private roof(
    { w, d, r, rise, taper }: Part,
    move: (p: Point) => Point,
    turn: (p: Point) => Point,
    z0: number,
    z1: number,
    color: string,
    surface: Surface,
  ): void {
    const outline = roundedBox(w, d, r);
    const at = ([x, y]: Point, size: number, z: number): Vertex => [
      ...move([x * size, y * size]),
      z + (0.5 - (y * size) / d) * rise,
    ];
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length]!;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 1e-5) return;
      const [x, y] = [(b[1] - a[1]) / length, (a[0] - b[0]) / length];
      const out = a[0] * x + a[1] * y;
      const side = Math.sign(out);
      // Sides that lean towards the middle also look up.
      const up = ((1 - taper) * Math.abs(out)) / (z1 - z0);
      const long = Math.hypot(1, up) * side;
      const [nx, ny] = turn([x / long, y / long]);
      const normal: Vertex = [nx, ny, up / Math.hypot(1, up)];
      const [low, next] = [at(a, 1, z0), at(b, 1, z0)];
      this.triangle(low, next, at(b, taper, z1), normal, color, z0, surface);
      if (taper > 0.02) {
        this.triangle(low, at(b, taper, z1), at(a, taper, z1), normal, color, z0, surface);
      }
    });
    if (taper <= 0.02) return;
    const long = Math.hypot(rise / d, 1);
    const normal: Vertex = [...turn([0, rise / d / long]), 1 / long];
    for (const [a, b, c] of triangulate(outline)) {
      const [p, q, s] = [a, b, c].map((corner) => at(corner, taper, z1));
      this.triangle(p!, q!, s!, normal, color, z0, surface);
    }
  }

  private cylinder(
    { w, d, taper }: Part,
    move: (p: Point) => Point,
    turn: (p: Point) => Point,
    z0: number,
    z1: number,
    color: string,
    surface: Surface,
  ): void {
    const sides = Math.max(w, d) < 0.12 ? 6 : 20;
    // Cones look a little up or down.
    const slope = ((1 - taper) * Math.max(w, d)) / 2 / (z1 - z0);
    const ring = Array.from({ length: sides }, (_, i) => {
      const angle = (i / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const [nx, ny] = turn([c / w, s / d]);
      const length = Math.hypot(nx, ny) * Math.hypot(1, slope);
      return {
        low: move([(c * w) / 2, (s * d) / 2]),
        high: move([(c * w * taper) / 2, (s * d * taper) / 2]),
        normal: [nx / length, ny / length, slope / Math.hypot(1, slope)] as Vertex,
      };
    });
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % sides]!;
      const corners = [a.normal, b.normal, b.normal] as const;
      this.triangle([...a.low, z0], [...b.low, z0], [...b.high, z1], corners, color, z0, surface);
      if (taper > 0.02) {
        const upper = [a.normal, b.normal, a.normal] as const;
        this.triangle([...a.low, z0], [...b.high, z1], [...a.high, z1], upper, color, z0, surface);
      }
    });
    if (taper <= 0.02) return;
    const corner = (i: number): Vertex => [...ring[i]!.high, z1];
    for (let i = 1; i + 1 < sides; i++) {
      this.triangle(corner(0), corner(i), corner(i + 1), [0, 0, 1], color, z0, surface);
    }
  }

  private ball(
    { w, d }: Part,
    move: (p: Point) => Point,
    turn: (p: Point) => Point,
    z0: number,
    z1: number,
    color: string,
    surface: Surface,
  ): void {
    const small = Math.max(w, d, z1 - z0) < 0.15;
    const [around, up] = small ? [6, 4] : [14, 8];
    const at = (i: number, j: number): { p: Vertex; n: Vertex } => {
      const angle = (i / around) * Math.PI * 2;
      const tilt = (j / up - 0.5) * Math.PI;
      const [c, s, v] = [
        Math.cos(angle) * Math.cos(tilt),
        Math.sin(angle) * Math.cos(tilt),
        Math.sin(tilt),
      ];
      const [nx, ny] = turn([c / w, s / d]);
      const nz = v / (z1 - z0);
      const length = Math.hypot(nx, ny, nz) || 1;
      return {
        p: [...move([(c * w) / 2, (s * d) / 2]), (z0 + z1) / 2 + (v * (z1 - z0)) / 2],
        n: [nx / length, ny / length, nz / length],
      };
    };
    for (let i = 0; i < around; i++) {
      for (let j = 0; j < up; j++) {
        const [a, b, c, e] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        if (j > 0) this.triangle(a.p, b.p, c.p, [a.n, b.n, c.n], color, z0, surface);
        if (j < up - 1) this.triangle(a.p, c.p, e.p, [a.n, c.n, e.n], color, z0, surface);
      }
    }
  }

  /** A strip between two points on the ground, `thick` wide. */
  strip(
    from: Point,
    to: Point,
    thick: number,
    z0: number,
    z1: number,
    color: string,
    surface: Surface = {},
  ): void {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length < 1e-4 || z1 - z0 < 1e-4) return;
    const [nx, ny] = [
      (-(to[1] - from[1]) / length) * (thick / 2),
      ((to[0] - from[0]) / length) * (thick / 2),
    ];
    this.prism(
      [
        [from[0] - nx, from[1] - ny],
        [to[0] - nx, to[1] - ny],
        [to[0] + nx, to[1] + ny],
        [from[0] + nx, from[1] + ny],
      ],
      z0,
      z1,
      { top: color, side: () => color },
      surface,
    );
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute("normal", new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(this.colors), 3));
    geometry.setAttribute("surface", new BufferAttribute(new Float32Array(this.surfaces), 4));
    if (this.uvs.length > 0) {
      geometry.setAttribute("uv", new BufferAttribute(new Float32Array(this.uvs), 2));
    }
    return geometry;
  }

  /**
   * One side of a wall with a picture on it. `u` tells where a point is along the picture;
   * the height is added on the graphics chip.
   */
  side(
    a: Point,
    b: Point,
    [z0, z1]: readonly [number, number],
    normal: Point,
    u: (p: Point) => number,
    surface: Surface,
  ): void {
    const before = this.positions.length;
    this.quad([...a, z0], [...b, z0], [...b, z1], [...a, z1], [...normal, 0], "#ffffff", surface);
    for (let i = before; i < this.positions.length; i += 3) {
      this.uvs.push(u([this.positions[i]!, this.positions[i + 2]!]), 0);
    }
  }
}

/** Collects lines in one mesh. */
export class LineBuilder {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly surfaces: number[] = [];

  get isEmpty(): boolean {
    return this.positions.length === 0;
  }

  constructor(private readonly strength = 1) {}

  line(
    a: Vertex,
    b: Vertex,
    color: string,
    wall = NO_WALL,
    bottom = Math.min(a[2], b[2]),
    strength = this.strength,
  ): void {
    for (const p of [a, b]) {
      this.positions.push(p[0], p[2], p[1]);
      this.colors.push(...linear(color), strength);
      this.surfaces.push(wall, bottom, 0, 1);
    }
  }

  loop(points: readonly Point[], z: number, color: string, wall = NO_WALL, bottom = z): void {
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]!;
      this.line([...a, z], [...b, z], color, wall, bottom);
    });
  }

  /** The edges of a part of a piece of furniture. */
  part(at: Point, rotation: number, part: Part, color: string, wall = NO_WALL): void {
    const move = (p: Point): Point => {
      const [x, y] = rotate(p, part.turn);
      const [px, py] = rotate([x + part.x, y + part.y], rotation);
      return [at[0] + px, at[1] + py];
    };
    const { w, d, z, h, taper, shape, rise } = part;
    const top = z + Math.max(h, 0.004) + 0.008;
    if (shape === "box" && (rise > 0 || taper !== 1)) {
      const corners = roundedBox(w, d, 0);
      const at = ([x, y]: Point, size: number, height: number): Vertex => [
        ...move([x * size, y * size]),
        height + (0.5 - (y * size) / d) * rise,
      ];
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % 4]!;
        if (taper !== 1) this.line(at(a, 1, z), at(b, 1, z), color, wall, z);
        if (taper !== 1) this.line(at(a, 1, z), at(a, taper, top), color, wall, z);
        if (taper > 0.02) this.line(at(a, taper, top), at(b, taper, top), color, wall, z);
      });
      return;
    }
    if (part.outline) {
      const outline = part.outline.map(move);
      this.loop(outline, top, color, wall, z);
      if (h >= 0.05) this.loop(outline, z, color, wall, z);
      return;
    }
    if (shape === "box") {
      const outline = roundedBox(w, d, part.r).map(move);
      this.loop(outline, top, color, wall, z);
      if (h < 0.05) return;
      this.loop(outline, z, color, wall, z);
      const step = outline.length / 4;
      for (let i = 0; i < 4; i++) {
        const p = outline[Math.floor((i + 0.5) * step)]!;
        this.line([...p, z], [...p, top], color, wall, z);
      }
      return;
    }
    if (Math.max(w, d) < 0.1) return;
    const ring = (size: number): Point[] =>
      Array.from({ length: 20 }, (_, i) => {
        const angle = (i / 20) * Math.PI * 2;
        return move([(Math.cos(angle) * w * size) / 2, (Math.sin(angle) * d * size) / 2]);
      });
    if (shape === "ball") {
      this.loop(ring(1), z + h / 2, color, wall, z);
      this.loop(ring(0.72), z + h * 0.85, color, wall, z);
      return;
    }
    if (taper > 0.02) this.loop(ring(taper), top, color, wall, z);
    if (h >= 0.05) this.loop(ring(1), z, color, wall, z);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(this.colors), 4));
    geometry.setAttribute("surface", new BufferAttribute(new Float32Array(this.surfaces), 4));
    // The shader wants to know where things face. Lines face nowhere.
    geometry.setAttribute(
      "normal",
      new BufferAttribute(new Float32Array(this.positions.length), 3),
    );
    return geometry;
  }
}

/** Triangles of a simple outline. */
export function triangulate(outline: readonly Point[]): [Point, Point, Point][] {
  if (outline.length < 3) return [];
  const contour = outline.map(([x, y]) => new Vector2(x, y));
  return ShapeUtils.triangulateShape(contour, []).map(
    (t) => t.map((i) => outline[i!]!) as unknown as [Point, Point, Point],
  );
}

/** A rectangle around zero. Large radii get more corners, tiny ones none. */
function roundedBox(w: number, d: number, radius: number): Point[] {
  const r = Math.min(radius, w / 2, d / 2);
  const steps = r < 0.03 ? 0 : r < 0.12 ? 2 : 5;
  return [
    [1, 1, 0],
    [-1, 1, 90],
    [-1, -1, 180],
    [1, -1, 270],
  ].flatMap(([i, j, start]) =>
    steps === 0
      ? [[(i! * w) / 2, (j! * d) / 2] as Point]
      : Array.from({ length: steps + 1 }, (_, k): Point => {
          const angle = ((start! + (k * 90) / steps) * Math.PI) / 180;
          return [i! * (w / 2 - r) + Math.cos(angle) * r, j! * (d / 2 - r) + Math.sin(angle) * r];
        }),
  );
}
