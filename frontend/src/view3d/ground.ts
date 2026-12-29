/** Pictures for the floors, painted in code: planks, tiles, and soft shadows in corners. */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import { FLOOR_COLORS, darken, lighten } from "../core/colors.ts";
import type { FloorGeometry } from "../core/floor-geometry.ts";
import type { Bounds } from "../core/geometry/polygon.ts";
import { rectangle } from "../core/geometry/polygon.ts";
import type { FloorMaterial, Point } from "../core/types.ts";

/** Metres that one picture covers, before it repeats. */
export const TILE_SIZE: Readonly<Record<FloorMaterial, number>> = {
  wood: 2.4,
  dark_wood: 2.4,
  tile: 1.6,
  stone: 2.4,
  carpet: 0.6,
  concrete: 2.4,
  grass: 1.5,
  none: 1,
};

/** The same numbers every time, so a floor does not change its look. */
function randomNumbers(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

type Painter = (c: CanvasRenderingContext2D, base: string, line: string, size: number) => void;

/** Planks or stones in rows, each a little lighter or darker. */
const rows =
  (count: number, across: number, spread: number): Painter =>
  (c, base, line, size) => {
    const random = randomNumbers(7);
    const h = size / count;
    const w = size / across;
    for (let row = 0; row < count; row++) {
      const shift = Math.floor(random() * 4) * (w / 4);
      for (let i = -1; i <= across; i++) {
        const tone = random() * 2 - 1;
        c.fillStyle = tone > 0 ? lighten(base, tone * spread) : darken(base, -tone * spread * 0.6);
        c.fillRect(i * w + shift, row * h, w, h);
        c.fillStyle = line;
        c.fillRect(i * w + shift, row * h, Math.max(1, size / 340), h);
      }
      c.fillStyle = line;
      c.fillRect(0, row * h, size, Math.max(1, size / 340));
    }
  };

const dots =
  (count: number, spread: number): Painter =>
  (c, base, line, size) => {
    const random = randomNumbers(3);
    for (let i = 0; i < count; i++) {
      const tone = random();
      c.fillStyle = tone > 0.5 ? line : lighten(base, spread);
      c.globalAlpha = 0.55;
      c.fillRect(random() * size, random() * size, size / 90, size / 90);
    }
    c.globalAlpha = 1;
  };

const PAINTERS: Readonly<Record<FloorMaterial, Painter | null>> = {
  wood: rows(16, 2, 0.09),
  dark_wood: rows(16, 2, 0.08),
  tile: rows(4, 4, 0),
  stone: rows(6, 3, 0.07),
  carpet: dots(1400, 0.1),
  concrete: dots(260, 0.05),
  grass: dots(1800, 0.14),
  none: null,
};

export function groundTexture(material: FloorMaterial, anisotropy: number): Texture {
  const size = 512;
  const { base, line } = FLOOR_COLORS[material].light;
  const canvas = document.createElement("canvas");
  canvas.width = PAINTERS[material] ? size : 4;
  canvas.height = canvas.width;
  const context = canvas.getContext("2d")!;
  context.fillStyle = base;
  context.fillRect(0, 0, canvas.width, canvas.height);
  // Tiles in straight lines, planks not.
  if (material === "tile") {
    context.fillStyle = line;
    for (let i = 0; i < 4; i++) {
      context.fillRect(0, (i * size) / 4, size, 3);
      context.fillRect((i * size) / 4, 0, 3, size);
    }
  } else PAINTERS[material]?.(context, base, line, size);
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
    c.shadowColor = `rgba(0,0,0,${alpha})`;
    c.shadowBlur = radius * scale;
    c.shadowOffsetX = far;
    c.fillStyle = "#000";
    c.setTransform(scale, 0, 0, scale, -bounds.minX * scale - far, -bounds.minY * scale);
    c.beginPath();
    draw();
    c.fill();
  };
  blurred(0.5, 0.3, () => geometry.walls.forEach((wall) => trace(c, wall.outline)));
  for (const f of geometry.floor.furniture) {
    if (f.h < 0.05) continue;
    blurred(0.22, 0.42, () => trace(c, rectangle([f.x, f.y], f.w, f.d, f.rotation)));
  }
  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  return texture;
}
