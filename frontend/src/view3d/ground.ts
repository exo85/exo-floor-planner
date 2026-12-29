/** Pictures for floors and walls, painted in code: planks, tiles, bricks, and soft shadows. */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import { darken, lighten } from "../core/colors.ts";
import type { FloorGeometry } from "../core/floor-geometry.ts";
import type { Bounds } from "../core/geometry/polygon.ts";
import { rectangle } from "../core/geometry/polygon.ts";
import { cellColor, randomNumbers, wrapped, type Cell, type Finish } from "../core/surfaces.ts";
import type { Point } from "../core/types.ts";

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

/**
 * Soft dark edges where walls and furniture stand on the floor, and around the house. Eyes
 * need them to see that things do not float. Black, only the transparency changes.
 * With a `glow`, light of this colour comes from the foot of the walls instead.
 */
export function shadeTexture(
  geometry: FloorGeometry,
  bounds: Bounds,
  glow: string | null,
): CanvasTexture {
  const w = bounds.maxX - bounds.minX;
  const h = bounds.maxY - bounds.minY;
  const scale = 768 / Math.max(w, h);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const c = canvas.getContext("2d")!;
  // Only the blurred shadow is wanted. The shape itself is drawn far outside.
  const far = canvas.width * 2;
  const blurred = (radius: number, alpha: number, draw: () => void, color = "#000000"): void => {
    c.shadowColor = `${color}${Math.round(alpha * 255)
      .toString(16)
      .padStart(2, "0")}`;
    c.shadowBlur = radius * scale;
    c.shadowOffsetX = far;
    c.fillStyle = "#000";
    c.setTransform(scale, 0, 0, scale, -bounds.minX * scale - far, -bounds.minY * scale);
    c.beginPath();
    draw();
    c.fill();
  };
  const walls = (): void => geometry.walls.forEach((wall) => trace(c, wall.outline));
  if (glow) {
    blurred(0.9, 0.5, walls, glow);
    blurred(0.3, 0.55, walls, glow);
  } else blurred(0.5, 0.3, walls);
  for (const f of geometry.floor.furniture) {
    // Flat things, and what hangs on the wall.
    if (f.h < 0.05 || f.z > 0.3) continue;
    blurred(0.22, 0.42, () => trace(c, rectangle([f.x, f.y], f.w, f.d, f.rotation)));
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  return texture;
}
