/** Collects many simple shapes in one mesh, so that a whole floor is only a few draw calls. */
import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from "three";
import { rotate } from "../core/geometry/vec.ts";
import { signedArea } from "../core/geometry/polygon.ts";
import type { Point } from "../core/types.ts";

/** How a shape behaves. Sent to the graphics chip with every corner. */
export interface Surface {
  /** Number of the wall that this belongs to. It is cut together with it. */
  readonly wall?: number;
  /** How much lamps shine on it, 0 to 1. */
  readonly lit?: number;
}

type Vertex = readonly [x: number, y: number, z: number];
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

/**
 * Takes plan coordinates (`y` down the plan, `z` up) and writes three.js coordinates
 * (`y` up). This is the only place where they are exchanged.
 */
export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  /** Wall, bottom of the shape, and how much lamps shine on it. */
  private readonly surfaces: number[] = [];

  get isEmpty(): boolean {
    return this.positions.length === 0;
  }

  private triangle(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    normal: Vertex,
    color: string,
    bottom: number,
    { wall = NO_WALL, lit = 1 }: Surface,
  ): void {
    // The front side is where the normal points.
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const facing =
      (uz * vy - uy * vz) * normal[0] +
      (ux * vz - uz * vx) * normal[1] +
      (uy * vx - ux * vy) * normal[2];
    const rgb = linear(color);
    for (const p of facing >= 0 ? [a, b, c] : [a, c, b]) {
      this.positions.push(p[0], p[2], p[1]);
      this.normals.push(normal[0], normal[2], normal[1]);
      this.colors.push(...rgb);
      this.surfaces.push(wall, bottom, lit);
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

  /** A box that stands at `at` and is turned around it, with its middle moved by `offset`. */
  box(
    at: Point,
    rotation: number,
    offset: Point,
    size: readonly [w: number, d: number],
    z0: number,
    z1: number,
    color: string,
    surface: Surface = {},
  ): void {
    const [w, d] = [size[0] / 2, size[1] / 2];
    const outline = (
      [
        [-w, -d],
        [w, -d],
        [w, d],
        [-w, d],
      ] as const
    ).map((p): Point => {
      const [x, y] = rotate([p[0] + offset[0], p[1] + offset[1]], rotation);
      return [at[0] + x, at[1] + y];
    });
    this.prism(outline, z0, z1, { top: color, side: () => color }, surface);
  }

  /** Like a box, but round. Narrow ones need fewer sides. */
  cylinder(
    at: Point,
    rotation: number,
    offset: Point,
    size: readonly [w: number, d: number],
    z0: number,
    z1: number,
    color: string,
    surface: Surface = {},
  ): void {
    const sides = Math.max(size[0], size[1]) < 0.12 ? 6 : 20;
    const ring = Array.from({ length: sides }, (_, i): { p: Point; n: Point } => {
      const angle = (i / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const [x, y] = rotate(
        [offset[0] + (c * size[0]) / 2, offset[1] + (s * size[1]) / 2],
        rotation,
      );
      return { p: [at[0] + x, at[1] + y], n: rotate([c / size[0], s / size[1]], rotation) };
    });
    const rgb = color;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % sides]!;
      const n: Vertex = [(a.n[0] + b.n[0]) / 2, (a.n[1] + b.n[1]) / 2, 0];
      const length = Math.hypot(n[0], n[1]) || 1;
      this.quad(
        [...a.p, z0],
        [...b.p, z0],
        [...b.p, z1],
        [...a.p, z1],
        [n[0] / length, n[1] / length, 0],
        rgb,
        surface,
        z0,
      );
    });
    const top = ring.map((r) => r.p);
    for (let i = 1; i + 1 < sides; i++) {
      const corner = (p: Point): Vertex => [p[0], p[1], z1];
      this.triangle(
        corner(top[0]!),
        corner(top[i]!),
        corner(top[i + 1]!),
        [0, 0, 1],
        rgb,
        z0,
        surface,
      );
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
    geometry.setAttribute("surface", new BufferAttribute(new Float32Array(this.surfaces), 3));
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
