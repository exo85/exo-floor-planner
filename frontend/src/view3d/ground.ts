/** Pictures for floors and walls, painted in code: planks, tiles, bricks, and soft shadows. */
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";
import { darken, lighten } from "../core/colors.ts";
import type { FloorGeometry } from "../core/floor-geometry.ts";
import { furnitureParts, type Part } from "../core/furniture.ts";
import { canLeave, stayingParts } from "../core/travel.ts";
import { add, rotate } from "../core/geometry/vec.ts";
import type { Bounds } from "../core/geometry/polygon.ts";
import { rectangle } from "../core/geometry/polygon.ts";
import { cellColor, randomNumbers, wrapped, type Cell, type Finish } from "../core/surfaces.ts";
import type { Furniture, Point } from "../core/types.ts";

/** Fine lines along a board. */
function paintGrain(
  c: CanvasRenderingContext2D,
  { points }: Cell,
  color: string,
  seed: number,
): void {
  const random = randomNumbers(seed);
  const [p, q, , r] = points as [Point, Point, Point, Point];
  const [u, v] = [
    [q[0] - p[0], q[1] - p[1]],
    [r[0] - p[0], r[1] - p[1]],
  ] as const;
  const [long, short] = Math.hypot(...u) > Math.hypot(...v) ? [u, v] : [v, u];
  c.strokeStyle = darken(color, 0.3);
  for (let i = 0; i < 7; i++) {
    const at = random();
    const bend = (random() - 0.5) * 0.12;
    const [from, to] = [random() * 0.5, 0.5 + random() * 0.5];
    const point = (along: number, across: number): Point => [
      p[0] + long[0] * along + short[0] * across,
      p[1] + long[1] * along + short[1] * across,
    ];
    c.globalAlpha = 0.08 + random() * 0.1;
    c.beginPath();
    c.moveTo(...point(from, at));
    c.quadraticCurveTo(...point((from + to) / 2, at + bend), ...point(to, at));
    c.stroke();
  }
  c.globalAlpha = 1;
}

/** Veins that wander over a slab. */
function paintVeins(
  c: CanvasRenderingContext2D,
  { points }: Cell,
  color: string,
  seed: number,
): void {
  const random = randomNumbers(seed);
  const [x0, y0] = points[0]!;
  const [w, h] = [points[2]![0] - x0, points[2]![1] - y0];
  c.strokeStyle = color;
  for (let i = 0; i < 6; i++) {
    let [x, y] = [x0 + random() * w, y0];
    c.globalAlpha = 0.12 + random() * 0.3;
    c.lineWidth = 0.003 + random() * 0.009;
    c.beginPath();
    c.moveTo(x, y);
    while (y < y0 + h) {
      x += (random() - 0.42) * w * 0.17;
      y += h * (0.04 + random() * 0.08);
      c.lineTo(x, y);
    }
    c.stroke();
  }
  c.globalAlpha = 1;
}

/** Paints one repetition of a finish. */
export function finishTexture(finish: Finish, anisotropy: number): Texture {
  const { base, line, alt, pattern } = finish;
  const canvas = document.createElement("canvas");
  const [w, h] = pattern ? [pattern.w, pattern.h] : [1, 1];
  const scale = pattern ? Math.min(320, 2048 / Math.max(w, h)) : 4;
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const c = canvas.getContext("2d")!;
  c.fillStyle = base;
  c.fillRect(0, 0, canvas.width, canvas.height);
  if (pattern) {
    // From here on in metres.
    c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    c.lineJoin = "miter";
    wrapped(pattern).forEach((cell, i) => {
      const color = cellColor(finish, cell);
      c.save();
      c.beginPath();
      trace(c, cell.points);
      c.fillStyle = color;
      c.fill();
      c.clip();
      c.lineWidth = 0.0035;
      if (pattern.grain === "wood") paintGrain(c, cell, color, 101 + i * 37);
      if (pattern.grain === "marble") paintVeins(c, cell, alt, 211 + i * 53);
      c.restore();
      if (pattern.joint > 0) {
        c.strokeStyle = line;
        c.lineWidth = pattern.joint;
        c.stroke();
      }
    });
    for (const { at, size, tone } of pattern.specks) {
      const by = Math.abs(tone) * pattern.spread;
      c.fillStyle = tone > 0 ? lighten(base, by) : darken(base, by);
      c.globalAlpha = 0.75;
      // Marks at the edge come in again on the other side.
      for (const x of at[0] + size > w ? [at[0], at[0] - w] : [at[0]]) {
        for (const y of at[1] + size > h ? [at[1], at[1] - h] : [at[1]]) {
          c.beginPath();
          c.ellipse(x + size / 2, y + size / 2, size / 2, size * 0.36, tone * 3, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
    c.globalAlpha = 1;
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.flipY = false;
  texture.anisotropy = anisotropy;
  return texture;
}

const trace = (c: CanvasRenderingContext2D, points: readonly Point[]): void => {
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
};

/** Of a part of a piece, on the plan. Always in the same direction, so that they add up. */
function footprint(f: Furniture, { x, y, w, d, turn, shape, outline: own }: Part): Point[] {
  const outline = own
    ? own.map((p) => add([x, y], rotate(p, turn)))
    : shape === "box"
      ? rectangle([x, y], w, d, turn)
      : Array.from({ length: 14 }, (_, i): Point => {
          const angle = (i / 14) * Math.PI * 2;
          return [x + (Math.cos(angle) * w) / 2, y + (Math.sin(angle) * d) / 2];
        });
  return outline.map((p) => add([f.x, f.y], rotate(p, f.rotation)));
}

/**
 * Soft dark edges where walls and furniture stand on the floor, and around the house. Eyes
 * need them to see that things do not float. Black, only the transparency changes.
 */
export function shadeTexture(geometry: FloorGeometry, bounds: Bounds): CanvasTexture {
  const w = bounds.maxX - bounds.minX;
  const h = bounds.maxY - bounds.minY;
  const scale = 768 / Math.max(w, h);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const c = canvas.getContext("2d")!;
  // Only the blurred shadow is wanted. The shape itself is drawn far outside.
  const far = canvas.width * 2;
  const blurred = (radius: number, alpha: number, draw: () => void): void => {
    c.shadowColor = `rgb(0 0 0 / ${alpha})`;
    c.shadowBlur = radius * scale;
    c.shadowOffsetX = far;
    c.fillStyle = "#000";
    c.setTransform(scale, 0, 0, scale, -bounds.minX * scale - far, -bounds.minY * scale);
    c.beginPath();
    draw();
    c.fill();
  };
  const walls = (): void => geometry.walls.forEach((wall) => trace(c, wall.outline));
  blurred(0.5, 0.3, walls);
  for (const f of geometry.floor.furniture) {
    // Flat things, and what hangs on the wall.
    if (f.h < 0.05 || f.z > 0.3) continue;
    // A car that leaves would leave its dark spot behind.
    const parts = canLeave(f) ? stayingParts(f) : furnitureParts(f);
    const outlines = parts.map((part) => footprint(f, part));
    blurred(0.22, 0.42, () => outlines.forEach((outline) => trace(c, outline)));
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  return texture;
}

/** Thin lines on the ground, every metre. They fade out around the house. */
export function groundGrid({ minX, minY, maxX, maxY }: Bounds, color: string): BufferGeometry {
  const center: Point = [(minX + maxX) / 2, (minY + maxY) / 2];
  const reach = Math.ceil(Math.max(maxX - minX, maxY - minY) * 1.1) + 6;
  const { r, g, b } = new Color(color);
  const [positions, colors]: [number[], number[]] = [[], []];
  const corner = (x: number, y: number): void => {
    const far = Math.min(1, Math.hypot(x, y) / reach);
    positions.push(center[0] + x, 0, center[1] + y);
    colors.push(r, g, b, 0.55 * (1 - far) ** 1.5);
  };
  const step = reach / 10;
  for (let i = -reach; i <= reach; i++) {
    for (let k = -10; k < 10; k++) {
      corner(i, k * step);
      corner(i, (k + 1) * step);
      corner(k * step, i);
      corner((k + 1) * step, i);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(colors), 4));
  return geometry;
}
