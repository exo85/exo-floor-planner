/**
 * Reads the lines of a PDF page from the drawing commands of pdf.js.
 *
 * The commands differ between versions of pdf.js. This is written for the version in
 * package.json, and the tests run it with real files, so an update that breaks it is noticed.
 */
import {
  arcFromPoints,
  type LineStyle,
  type RawDrawing,
  type Shape,
} from "../core/import/drawing.ts";
import type { Point } from "../core/types.ts";
import { ImportError } from "./files.ts";

type Matrix = readonly number[];

/** The parts of pdf.js that are used, so that tests can run without a browser. */
export interface PdfPageLike {
  getViewport(options: { scale: number }): { width: number; height: number; transform: Matrix };
  getOperatorList(): Promise<{ fnArray: readonly number[]; argsArray: readonly unknown[] }>;
  getTextContent(): Promise<{ items: readonly unknown[] }>;
}

const MAX_POINTS = 300_000;
/** Path commands inside `constructPath`. */
const MOVE = 0;
const LINE = 1;
const CURVE = 2;
const QUADRATIC = 3;
const CLOSE = 4;

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0]! * n[0]! + m[2]! * n[1]!,
  m[1]! * n[0]! + m[3]! * n[1]!,
  m[0]! * n[2]! + m[2]! * n[3]!,
  m[1]! * n[2]! + m[3]! * n[3]!,
  m[0]! * n[4]! + m[2]! * n[5]! + m[4]!,
  m[1]! * n[4]! + m[3]! * n[5]! + m[5]!,
];

interface State {
  matrix: Matrix;
  width: number;
  stroke: string;
  fill: string;
  dashed: boolean;
}

interface SubPath {
  points: Point[];
  /** `curved[i]` tells about the way from point `i` to the next one. */
  curved: boolean[];
  closed: boolean;
}

const isWhite = (color: string): boolean => {
  const v = Number.parseInt(color.slice(1), 16);
  return ((v >> 16) & 255) > 245 && ((v >> 8) & 255) > 245 && (v & 255) > 245;
};

export async function readPdfPage(
  page: PdfPageLike,
  OPS: Readonly<Record<string, number>>,
): Promise<RawDrawing & { readonly images: number; readonly size: { w: number; h: number } }> {
  const viewport = page.getViewport({ scale: 1 });
  const { fnArray, argsArray } = await page.getOperatorList();
  const reader = new PathReader(viewport.transform, viewport.width, viewport.height);
  let images = 0;
  const imageOps = new Set(
    Object.entries(OPS).flatMap(([name, op]) => (/^paint.*Image/.test(name) ? [op] : [])),
  );
  fnArray.forEach((op, i) => {
    const args = (argsArray[i] ?? []) as unknown[];
    if (op === OPS["constructPath"]) reader.path(args, OPS);
    else if (op === OPS["save"]) reader.save();
    else if (op === OPS["restore"]) reader.restore();
    else if (op === OPS["transform"]) reader.transform(args as number[]);
    else if (op === OPS["paintFormXObjectBegin"]) {
      reader.save();
      if (Array.isArray(args[0])) reader.transform(args[0] as number[]);
    } else if (op === OPS["paintFormXObjectEnd"]) reader.restore();
    else if (op === OPS["setLineWidth"]) reader.state.width = Number(args[0]);
    else if (op === OPS["setDash"]) reader.state.dashed = (args[0] as unknown[]).length > 0;
    else if (op === OPS["setStrokeRGBColor"]) reader.state.stroke = String(args[0]);
    else if (op === OPS["setFillRGBColor"]) reader.state.fill = String(args[0]);
    else if (op === OPS["setFillColorN"]) reader.state.fill = "#808080";
    else if (imageOps.has(op)) images++;
  });

  const { items } = await page.getTextContent();
  const texts = joinTexts(items, viewport.transform);
  const layer = reader.layers.length;
  return {
    layers: [...reader.layers, { name: "", kind: "style", role: "names", color: null }],
    shapes: reader.shapes,
    texts: texts.map((t) => ({ ...t, layer })),
    skipped: {},
    images,
    size: { w: viewport.width, h: viewport.height },
  };
}

class PathReader {
  readonly shapes: Shape[] = [];
  readonly layers: RawDrawing["layers"][number][] = [];
  state: State;
  private readonly stack: State[] = [];
  private readonly byStyle = new Map<string, number>();
  private readonly width: number;
  private readonly height: number;
  private count = 0;

  constructor(matrix: Matrix, width: number, height: number) {
    this.width = width;
    this.height = height;
    this.state = { matrix, width: 1, stroke: "#000000", fill: "#000000", dashed: false };
  }

  save(): void {
    this.stack.push({ ...this.state });
  }

  restore(): void {
    this.state = this.stack.pop() ?? this.state;
  }

  transform(m: readonly number[]): void {
    this.state.matrix = multiply(this.state.matrix, m);
  }

  path(args: unknown[], OPS: Readonly<Record<string, number>>): void {
    const [paint, data] = args as [number, unknown[] | undefined];
    const strokes = [
      OPS["stroke"],
      OPS["closeStroke"],
      OPS["fillStroke"],
      OPS["eoFillStroke"],
      OPS["closeFillStroke"],
      OPS["closeEOFillStroke"],
    ].includes(paint);
    const fills = [
      OPS["fill"],
      OPS["eoFill"],
      OPS["fillStroke"],
      OPS["eoFillStroke"],
      OPS["closeFillStroke"],
      OPS["closeEOFillStroke"],
    ].includes(paint);
    if (!strokes && !fills) return; // Only cuts something off.
    const numbers = data?.[0] as ArrayLike<number> | null | undefined;
    if (!numbers || typeof numbers.length !== "number") return;

    const { state } = this;
    const painted = fills && !isWhite(state.fill);
    // White areas only hide something. With a line around them, the line counts.
    if (!strokes && !painted) return;
    const scale = Math.sqrt(
      Math.abs(state.matrix[0]! * state.matrix[3]! - state.matrix[1]! * state.matrix[2]!),
    );
    const style: LineStyle = {
      width: strokes ? Math.round(state.width * scale * 20) / 20 : 0,
      dashed: strokes && state.dashed,
      fill: painted ? state.fill : null,
    };
    const layer = this.layer(style, strokes ? state.stroke : state.fill);
    for (const sub of this.subPaths(numbers)) this.add(layer, sub, painted);
  }

  private layer(style: LineStyle, color: string): number {
    const key = `${style.width}/${style.dashed}/${style.fill}/${color}`;
    let index = this.byStyle.get(key);
    if (index === undefined) {
      index = this.layers.length;
      this.layers.push({ name: "", kind: "style", role: "other", color, style });
      this.byStyle.set(key, index);
    }
    return index;
  }

  /** `y` points up here, as in the file. */
  private at(x: number, y: number): Point {
    const m = this.state.matrix;
    return [m[0]! * x + m[2]! * y + m[4]!, -(m[1]! * x + m[3]! * y + m[5]!)];
  }

  private subPaths(n: ArrayLike<number>): SubPath[] {
    const result: SubPath[] = [];
    let now: SubPath | null = null;
    let last: Point = [0, 0];
    const to = (p: Point, curved: boolean): void => {
      if (!now) return;
      now.points.push(p);
      now.curved.push(curved);
      last = p;
    };
    const curve = (c1: Point, c2: Point, end: Point): void => {
      const from = last;
      for (let i = 1; i <= 8; i++) {
        const t = i / 8;
        const s = 1 - t;
        const mix = (k: 0 | 1): number =>
          s ** 3 * from[k] + 3 * s * s * t * c1[k] + 3 * s * t * t * c2[k] + t ** 3 * end[k];
        to([mix(0), mix(1)], true);
      }
      last = end;
    };
    for (let i = 0; i < n.length;) {
      const command = n[i++];
      const point = (): Point => this.at(n[i++]!, n[i++]!);
      if (command === MOVE) {
        last = point();
        now = { points: [last], curved: [], closed: false };
        result.push(now);
      } else if (command === LINE) to(point(), false);
      else if (command === CURVE) curve(point(), point(), point());
      else if (command === QUADRATIC) {
        const c = point();
        const end = point();
        const from = last;
        const third = (p: Point, q: Point): Point => [
          p[0] + ((q[0] - p[0]) * 2) / 3,
          p[1] + ((q[1] - p[1]) * 2) / 3,
        ];
        curve(third(from, c), third(end, c), end);
      } else if (command === CLOSE) {
        if (now) now.closed = true;
        now = null;
      } else break; // Not the format that we know.
    }
    return result.filter((s) => s.points.length > 1);
  }

  private add(layer: number, sub: SubPath, filled: boolean): void {
    let { points } = sub;
    const [first] = points;
    const end = points[points.length - 1]!;
    const back = Math.hypot(first![0] - end[0], first![1] - end[1]) < 0.01;
    const closed = (sub.closed || back) && points.length > 3 - (sub.closed ? 1 : 0);
    if (back && points.length > 3) points = points.slice(0, -1);

    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => -p[1]);
    const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
    const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
    if (maxX < 0 || maxY < 0 || minX > this.width || minY > this.height) return;
    // The paper itself.
    if (filled && (maxX - minX) * (maxY - minY) > 0.9 * this.width * this.height) return;

    this.count += points.length;
    if (this.count > MAX_POINTS) throw new ImportError("error_too_many");
    const push = (list: Point[], isClosed: boolean, arc: Shape["arc"]): void => {
      if (list.length > 1) this.shapes.push({ layer, points: list, closed: isClosed, filled, arc });
    };
    if (closed || filled || !sub.curved.includes(true)) {
      push(points, closed || filled, closed ? null : arcFromPoints(points));
      return;
    }
    // A door is often one path: the leaf and its swing. Take the swing out.
    let part: Point[] = [points[0]!];
    let curved = sub.curved[0]!;
    for (let i = 0; i < sub.curved.length && i + 1 < sub.points.length; i++) {
      if (sub.curved[i] !== curved) {
        push(part, false, curved ? arcFromPoints(part) : null);
        part = [part[part.length - 1]!];
        curved = sub.curved[i]!;
      }
      part.push(sub.points[i + 1]!);
    }
    push(part, false, curved ? arcFromPoints(part) : null);
  }
}

interface TextItem {
  readonly str: string;
  readonly transform: Matrix;
  readonly width: number;
}

const isText = (item: unknown): item is TextItem =>
  typeof (item as TextItem | null)?.str === "string" && Array.isArray((item as TextItem).transform);

/** Puts pieces of a line together again: some programs write every letter on its own. */
function joinTexts(
  items: readonly unknown[],
  page: Matrix,
): { text: string; at: Point; height: number }[] {
  interface Line {
    text: string;
    start: Point;
    end: Point;
    height: number;
    direction: Point;
  }
  const lines: Line[] = [];
  let now: Line | null = null;
  for (const item of items) {
    if (!isText(item)) continue;
    const m = multiply(page, item.transform);
    const height = Math.hypot(m[2]!, m[3]!);
    if (height < 0.5) continue;
    const start: Point = [m[4]!, -m[5]!];
    const l = Math.hypot(m[0]!, m[1]!) || 1;
    const direction: Point = [m[0]! / l, -m[1]! / l];
    const scale = Math.hypot(page[0]!, page[1]!);
    const end: Point = [
      start[0] + direction[0] * item.width * scale,
      start[1] + direction[1] * item.width * scale,
    ];
    if (!item.str.trim()) {
      // A wide space starts a new column.
      if (item.width * scale > height * 1.2) now = null;
      else if (now && !now.text.endsWith(" ")) now.text += " ";
      continue;
    }
    if (now) {
      const dx = start[0] - now.end[0];
      const dy = start[1] - now.end[1];
      const along = dx * now.direction[0] + dy * now.direction[1];
      const beside = Math.abs(-dx * now.direction[1] + dy * now.direction[0]);
      const fits =
        Math.abs(height - now.height) < now.height * 0.15 &&
        direction[0] * now.direction[0] + direction[1] * now.direction[1] > 0.99 &&
        beside < height * 0.3 &&
        along > -height * 0.4 &&
        along < height * 1.2;
      if (fits) {
        const gap = along > height * 0.22 && !now.text.endsWith(" ") && !item.str.startsWith(" ");
        now.text += (gap ? " " : "") + item.str;
        now.end = end;
        continue;
      }
    }
    now = { text: item.str, start, end, height, direction };
    lines.push(now);
  }
  return lines.map(({ text, start, end, height, direction }) => ({
    text: text.trim().slice(0, 200),
    height: height * 0.72, // Height of a capital letter, as in DXF.
    at: [
      (start[0] + end[0]) / 2 - direction[1] * height * 0.35,
      (start[1] + end[1]) / 2 + direction[0] * height * 0.35,
    ],
  }));
}
