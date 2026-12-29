/** Draws the lines of an import into a picture, to put it under the plan. */
import type { Drawing, Role } from "../core/import/drawing.ts";
import type { Bounds } from "../core/geometry/polygon.ts";
import type { Point } from "../core/types.ts";
import { MAX_SIDE } from "./picture.ts";

/** Each role has its own colour. They are clear on a light and a dark plan, and on walls. */
export const ROLE_COLORS: Readonly<Record<Role, string>> = {
  walls: "#e91e63",
  doors: "#f57c00",
  windows: "#039be5",
  furniture: "#7e57c2",
  names: "#43a047",
  other: "#8d6e63",
  ignore: "#9e9e9e",
};
const PLAIN = "#546e7a";
const MAX_PIXELS_PER_METRE = 200;

export interface DrawingPicture {
  readonly canvas: HTMLCanvasElement;
  readonly metresPerPixel: number;
}

export function renderDrawing(
  drawing: Drawing,
  options: {
    /** What to show, in metres after `place`. */
    readonly view: Bounds;
    /** From units of the drawing to metres on the floor. */
    readonly place: (p: Point) => Point;
    readonly metresPerUnit: number;
    readonly roles: readonly Role[];
    /**
     * `overlay`: a colour for each role and no paper, to lie on top of the found plan.
     * `paper`: grey on white, without what is ignored, to draw on top of.
     */
    readonly look: "overlay" | "paper";
    /** Names that the plan shows already. */
    readonly withoutTexts?: (text: string) => boolean;
    /** Smaller while something is still being chosen. */
    readonly side?: number;
  },
): DrawingPicture {
  const { view, place, metresPerUnit, roles, look, withoutTexts, side = MAX_SIDE } = options;
  const width = view.maxX - view.minX;
  const height = view.maxY - view.minY;
  const k = Math.min(side / Math.max(width, height), MAX_PIXELS_PER_METRE);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width * k));
  canvas.height = Math.max(1, Math.ceil(height * k));
  const context = canvas.getContext("2d")!;
  const colored = look === "overlay";
  if (!colored) {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.lineJoin = "round";
  const line = Math.max(1, Math.min(2.5, k * 0.012));
  const pixel = (p: Point): Point => {
    const [x, y] = place(p);
    return [(x - view.minX) * k, (y - view.minY) * k];
  };

  // Less important things first, so that walls are on top.
  const order: Role[] = ["ignore", "other", "furniture", "names", "windows", "doors", "walls"];
  for (const role of order) {
    if (role === "ignore" && !colored) continue;
    context.globalAlpha = role === "ignore" ? 0.4 : 1;
    context.strokeStyle = colored ? ROLE_COLORS[role] : PLAIN;
    context.fillStyle = context.strokeStyle;
    context.lineWidth = role === "walls" ? line * 1.5 : line;
    for (const shape of drawing.shapes) {
      if ((roles[shape.layer] ?? "ignore") !== role) continue;
      const path = new Path2D();
      shape.points.forEach((p, i) => {
        const [x, y] = pixel(p);
        if (i === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      });
      if (shape.closed) path.closePath();
      if (shape.filled && role === "walls" && !colored) {
        context.globalAlpha = 0.25;
        // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- not an array
        context.fill(path);
        context.globalAlpha = 1;
      }
      context.stroke(path);
    }
    context.textAlign = "center";
    context.textBaseline = "middle";
    for (const text of drawing.texts) {
      if ((roles[text.layer] ?? "ignore") !== role || withoutTexts?.(text.text)) continue;
      const size = text.height * metresPerUnit * k;
      if (size < 3) continue;
      const [x, y] = pixel(text.at);
      if (x < -500 || y < -500 || x > canvas.width + 500 || y > canvas.height + 500) continue;
      context.font = `${Math.min(size * 1.3, 300)}px sans-serif`;
      context.fillText(text.text, x, y);
    }
  }
  return { canvas, metresPerPixel: 1 / k };
}
