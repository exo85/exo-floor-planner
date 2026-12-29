/**
 * Paints the light of all lamps into one small picture of the floor, seen from above. It
 * uses the same light areas as the 2D view, so light stops at the same walls and doors.
 */
import { CanvasTexture, ClampToEdgeWrapping, LinearFilter, SRGBColorSpace } from "three";
import type { Bounds } from "../core/geometry/polygon.ts";
import type { Lamp } from "../core/lamps.ts";
import type { FloorUniforms } from "./materials.ts";

/** For each metre, but never less or more than this. A large garden needs a larger picture. */
const PIXELS_PER_METRE = 26;
const [MIN_PIXELS, MAX_PIXELS] = [512, 2048];
/** Light gets weaker with the distance. Softer than in 2D, because walls catch it as well. */
const FALLOFF: readonly (readonly [offset: number, strength: number])[] = [
  [0, 1],
  [0.2, 0.86],
  [0.45, 0.5],
  [0.7, 0.2],
  [0.88, 0.05],
  [1, 0],
];

export class LampMap {
  readonly texture: CanvasTexture;
  private readonly canvas = document.createElement("canvas");
  private readonly bounds: Bounds;
  private readonly scale: number;
  private painted = "";

  constructor(bounds: Bounds, uniforms: FloorUniforms) {
    this.bounds = bounds;
    const w = Math.max(1, bounds.maxX - bounds.minX);
    const h = Math.max(1, bounds.maxY - bounds.minY);
    const size = Math.max(w, h);
    this.scale = Math.min(MAX_PIXELS, Math.max(MIN_PIXELS, size * PIXELS_PER_METRE)) / size;
    this.canvas.width = Math.ceil(w * this.scale);
    this.canvas.height = Math.ceil(h * this.scale);
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.flipY = false;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = LinearFilter;
    this.texture.magFilter = LinearFilter;
    this.texture.wrapS = ClampToEdgeWrapping;
    this.texture.wrapT = ClampToEdgeWrapping;
    uniforms.lamps.value = this.texture;
    uniforms.lampArea.value.set(
      bounds.minX,
      bounds.minY,
      this.scale / this.canvas.width,
      this.scale / this.canvas.height,
    );
  }

  /** Returns whether something changed. */
  paint(lamps: readonly Lamp[]): boolean {
    const key = lamps
      .map((l) => `${l.device.id}:${l.color.join()}:${l.brightness.toFixed(2)}:${l.area.length}`)
      .join("|");
    if (key === this.painted) return false;
    this.painted = key;
    const context = this.canvas.getContext("2d")!;
    const { scale, bounds } = this;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalCompositeOperation = "source-over";
    context.fillStyle = "#000";
    context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    context.setTransform(scale, 0, 0, scale, -bounds.minX * scale, -bounds.minY * scale);
    // Light of several lamps adds up.
    context.globalCompositeOperation = "lighter";
    for (const { device, glow, brightness, radius, area } of lamps) {
      const gradient = context.createRadialGradient(
        device.x,
        device.y,
        0,
        device.x,
        device.y,
        radius,
      );
      const strength = 0.35 + 0.65 * brightness;
      for (const [offset, k] of FALLOFF) {
        const c = glow.map((v) => Math.round(v * k * strength));
        gradient.addColorStop(offset, `rgb(${c.join()})`);
      }
      context.fillStyle = gradient;
      context.beginPath();
      area.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
      context.fill();
    }
    this.texture.needsUpdate = true;
    return true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
