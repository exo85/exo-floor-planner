/**
 * A drawing from outside, before it becomes a plan. DXF and PDF files are both turned into
 * this, so everything after it is shared.
 *
 * Coordinates are in the units of the file, moved close to zero, with `y` pointing down.
 */
import type { Point } from "../types.ts";
import { boundsOf, type Bounds } from "../geometry/polygon.ts";
import { distance } from "../geometry/vec.ts";

/** What the shapes of a layer mean. `other`: not a wall, but helps to find doors and windows. */
export const ROLES = [
  "walls",
  "doors",
  "windows",
  "furniture",
  "names",
  "other",
  "ignore",
] as const;
export type Role = (typeof ROLES)[number];

export interface Arc {
  readonly center: Point;
  readonly radius: number;
  /** Degrees between both ends, always positive. */
  readonly sweep: number;
}

export interface Shape {
  readonly layer: number;
  readonly points: readonly Point[];
  readonly closed: boolean;
  /** Painted, like the inside of a wall. */
  readonly filled: boolean;
  readonly arc: Arc | null;
  /** Shapes with the same number were one block in the file, for example a bed. */
  readonly symbol?: number;
}

/** A block whose name tells which piece of furniture it is. */
export interface DrawnSymbol {
  readonly name: string;
  /** How far it was turned, in degrees. Clockwise, once `y` points down. */
  readonly angle: number;
}

export interface DrawnText {
  readonly layer: number;
  readonly text: string;
  /** Middle of the text. */
  readonly at: Point;
  readonly height: number;
}

/** PDF files have no layers. Lines that look the same are treated as one. */
export interface LineStyle {
  /** In points, 0 for areas without a line around them. */
  readonly width: number;
  readonly dashed: boolean;
  readonly fill: string | null;
}

export interface DrawingLayer {
  /** Name of a layer, a block or a line style. Plain text from the file. */
  readonly name: string;
  readonly kind: "layer" | "block" | "hatch" | "style";
  /** First idea of what it is. */
  readonly role: Role;
  /** Colour in the drawing, for the list. */
  readonly color: string | null;
  readonly style?: LineStyle;
  readonly shapes: number;
  readonly texts: number;
}

export type ScaleSource = "file" | "text" | "guess" | "none";

export interface Drawing {
  readonly layers: readonly DrawingLayer[];
  readonly shapes: readonly Shape[];
  readonly symbols: readonly DrawnSymbol[];
  readonly texts: readonly DrawnText[];
  readonly bounds: Bounds;
  /** Size of one unit, and where we know it from. A `guess` has to be checked by a person. */
  readonly metresPerUnit: number;
  readonly scaleSource: ScaleSource;
  /** For PDF: "1:50". */
  readonly scaleText: string | null;
  /** Things that were left out, with how many. */
  readonly skipped: Readonly<Record<string, number>>;
}

/** What a reader collects. `y` points up, as in DXF and PDF. */
export interface RawDrawing {
  readonly layers: readonly Omit<DrawingLayer, "shapes" | "texts">[];
  readonly shapes: readonly Shape[];
  readonly symbols?: readonly DrawnSymbol[];
  readonly texts: readonly DrawnText[];
  readonly skipped: Readonly<Record<string, number>>;
}

/** The only place where `y` is turned around. Also moves drawings that are far away to zero. */
export function toPlanAxes(
  raw: RawDrawing,
): Pick<Drawing, "layers" | "shapes" | "symbols" | "texts" | "bounds"> {
  const box = boundsOf(
    (function* () {
      for (const s of raw.shapes) yield* s.points;
    })(),
  ) ?? { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  const flip = ([x, y]: Point): Point => [x - box.minX, box.maxY - y];
  const shapesOf = raw.layers.map(() => 0);
  const textsOf = raw.layers.map(() => 0);
  for (const s of raw.shapes) shapesOf[s.layer]!++;
  for (const t of raw.texts) textsOf[t.layer]!++;
  return {
    layers: raw.layers.map((l, i) => ({ ...l, shapes: shapesOf[i]!, texts: textsOf[i]! })),
    shapes: raw.shapes.map((s) => ({
      ...s,
      points: s.points.map(flip),
      arc: s.arc && { ...s.arc, center: flip(s.arc.center) },
    })),
    symbols: (raw.symbols ?? []).map((s) => ({ ...s, angle: -s.angle })),
    texts: raw.texts.map((t) => ({ ...t, at: flip(t.at) })),
    bounds: { minX: 0, minY: 0, maxX: box.maxX - box.minX, maxY: box.maxY - box.minY },
  };
}

/**
 * Recognizes a circle arc that was drawn as many short lines, which most programs do when
 * they export. Returns null for anything else.
 */
export function arcFromPoints(points: readonly Point[]): Arc | null {
  const n = points.length;
  if (n < 6) return null;
  const a = points[0]!;
  const b = points[Math.floor(n / 2)]!;
  const c = points[n - 1]!;
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  const size = distance(a, c) + distance(a, b);
  if (Math.abs(d) < size * size * 1e-3) return null;
  const sq = (p: Point): number => p[0] * p[0] + p[1] * p[1];
  const center: Point = [
    (sq(a) * (b[1] - c[1]) + sq(b) * (c[1] - a[1]) + sq(c) * (a[1] - b[1])) / d,
    (sq(a) * (c[0] - b[0]) + sq(b) * (a[0] - c[0]) + sq(c) * (b[0] - a[0])) / d,
  ];
  const radius = distance(center, a);
  let sweep = 0;
  for (let i = 0; i < n; i++) {
    if (Math.abs(distance(points[i]!, center) - radius) > radius * 0.02) return null;
    if (i > 0) {
      const chord = distance(points[i - 1]!, points[i]!);
      sweep += 2 * Math.asin(Math.min(1, chord / (2 * radius)));
    }
  }
  return { center, radius, sweep: (sweep * 180) / Math.PI };
}

/** Turns a drawing by quarters to the right, for pages that lie on their side. */
export function turnDrawing(drawing: Drawing, quarters: number): Drawing {
  const n = ((quarters % 4) + 4) % 4;
  if (n === 0) return drawing;
  const { maxX, maxY } = drawing.bounds;
  const turn = ([x, y]: Point): Point =>
    n === 1 ? [maxY - y, x] : n === 2 ? [maxX - x, maxY - y] : [y, maxX - x];
  return {
    ...drawing,
    shapes: drawing.shapes.map((s) => ({
      ...s,
      points: s.points.map(turn),
      arc: s.arc && { ...s.arc, center: turn(s.arc.center) },
    })),
    symbols: drawing.symbols.map((s) => ({ ...s, angle: s.angle + 90 * n })),
    texts: drawing.texts.map((t) => ({ ...t, at: turn(t.at) })),
    bounds: n === 2 ? drawing.bounds : { minX: 0, minY: 0, maxX: maxY, maxY: maxX },
  };
}
