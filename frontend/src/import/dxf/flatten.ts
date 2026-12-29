/**
 * Turns the entities of a DXF file into simple lines. Blocks are opened, also blocks in
 * blocks, because many plans keep their doors, windows and even walls in them.
 */
import {
  arcFromPoints,
  type Arc,
  type DrawnSymbol,
  type RawDrawing,
  type Role,
  type Shape,
} from "../../core/import/drawing.ts";
import { pieceKind } from "../../core/import/furniture/names.ts";
import { suggestRole } from "../../core/import/roles.ts";
import type { Point } from "../../core/types.ts";
import { ImportError } from "../files.ts";
import { num, text, type Block, type DxfFile, type Entity, type Tick } from "./parse.ts";
import { decodeCodes, plainMtext } from "./text.ts";

export const MAX_LINES = 300_000;
const MAX_DEPTH = 12;
const RAD = Math.PI / 180;

/** `x' = a x + c y + e`, `y' = b x + d y + f` */
type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: Matrix, x: number, y: number): Point => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];

/** Colours of the first numbers in a CAD program. Others are shown in grey. */
const COLORS: Readonly<Record<number, string>> = {
  1: "#e53935",
  2: "#c0a000",
  3: "#43a047",
  4: "#00a5b5",
  5: "#3f51f5",
  6: "#c2185b",
  7: "#444444",
};

type LayerInfo = RawDrawing["layers"][number];

class Flattener {
  readonly shapes: Shape[] = [];
  readonly symbols: DrawnSymbol[] = [];
  readonly texts: RawDrawing["texts"][number][] = [];
  readonly layers: LayerInfo[] = [];
  readonly skipped: Record<string, number> = {};
  private readonly file: DxfFile;
  private readonly tick: Tick;
  private readonly byName = new Map<string, number>();
  private readonly hidden: ReadonlySet<string>;
  private readonly colors: ReadonlyMap<string, number>;
  private lines = 0;
  /** The piece of furniture that is being read. */
  private symbol: number | null = null;

  constructor(file: DxfFile, tick: Tick) {
    this.file = file;
    this.tick = tick;
    this.hidden = new Set(file.layers.filter((l) => l.hidden).map((l) => l.name.toLowerCase()));
    this.colors = new Map(file.layers.map((l) => [l.name.toLowerCase(), l.color]));
  }

  run(entities: readonly Entity[]): void {
    this.all(entities, IDENTITY, null, null, []);
  }

  private skip(what: string): void {
    this.skipped[what] = (this.skipped[what] ?? 0) + 1;
  }

  /** The number of a layer in our list. */
  private layer(name: string, kind: LayerInfo["kind"], role: Role | null): number {
    const key = `${kind}/${name.toLowerCase()}`;
    let index = this.byName.get(key);
    if (index === undefined) {
      const off = kind !== "block" && this.hidden.has(name.toLowerCase());
      index = this.layers.length;
      this.layers.push({
        name,
        kind,
        role: off ? "ignore" : (role ?? "other"),
        color: COLORS[this.colors.get(name.toLowerCase()) ?? 7] ?? null,
      });
      this.byName.set(key, index);
    }
    return index;
  }

  private add(layer: number, points: Point[], options: Partial<Shape> = {}): void {
    if (points.length < 2) return;
    if (!points.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))) return;
    this.lines += points.length;
    if (this.lines > MAX_LINES) throw new ImportError("error_too_many");
    this.shapes.push({
      layer,
      points,
      closed: false,
      filled: false,
      arc: options.arc ?? (options.closed ? null : arcFromPoints(points)),
      ...(this.symbol === null ? {} : { symbol: this.symbol }),
      ...options,
    });
    if (this.shapes.length % 5000 === 0) this.tick(this.lines / MAX_LINES);
  }

  /**
   * @param parentLayer things on layer "0" in a block belong to the layer of the block
   * @param block the outermost block with a telling name, like "DOOR 90"
   */
  private all(
    entities: readonly Entity[],
    matrix: Matrix,
    parentLayer: string | null,
    block: { name: string; role: Role } | null,
    path: readonly string[],
  ): void {
    for (const e of entities) {
      // Things on the paper, like a frame, are not part of the model.
      if (num(e, 67) === 1 || num(e, 60) === 1) continue;
      const own = text(e, 8) ?? "0";
      const layerName = own === "0" && parentLayer !== null ? parentLayer : own;
      // Entities can be drawn from below, which mirrors them.
      const m = num(e, 230, 1) < 0 ? multiply(matrix, [-1, 0, 0, 1, 0, 0]) : matrix;
      if (e.type === "INSERT") {
        this.insert(e, m, layerName, block, path);
        continue;
      }
      const layer = block
        ? this.layer(block.name, "block", block.role)
        : this.layer(layerName, "layer", suggestRole(layerName));
      this.entity(e, m, layer, layerName);
    }
  }

  private insert(
    e: Entity,
    matrix: Matrix,
    layerName: string,
    parent: { name: string; role: Role } | null,
    path: readonly string[],
  ): void {
    const name = text(e, 2) ?? "";
    const block: Block | undefined = this.file.blocks.get(name.toLowerCase());
    if (!block) return;
    if (path.length >= MAX_DEPTH || path.includes(name)) {
      this.skip("BLOCK");
      return;
    }
    const telling = !name.startsWith("*");
    const role = telling ? suggestRole(name) : null;
    const named = parent ?? (role ? { name, role } : null);
    // Cushions are a part of their sofa.
    const isPiece = telling && this.symbol === null && pieceKind(name) !== null;
    const angle = num(e, 50) * RAD;
    const sx = num(e, 41, 1) || 1;
    const sy = num(e, 42, 1) || 1;
    const columns = Math.min(200, Math.max(1, num(e, 70, 1)));
    const rows = Math.min(200, Math.max(1, num(e, 71, 1)));
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (let i = 0; i < columns; i++) {
      for (let j = 0; j < rows; j++) {
        const place: Matrix = [
          cos * sx,
          sin * sx,
          -sin * sy,
          cos * sy,
          num(e, 10) + cos * i * num(e, 44) - sin * j * num(e, 45),
          num(e, 20) + sin * i * num(e, 44) + cos * j * num(e, 45),
        ];
        const m = multiply(multiply(matrix, place), [1, 0, 0, 1, -block.x, -block.y]);
        if (isPiece) {
          this.symbol = this.symbols.length;
          this.symbols.push({ name, angle: Math.atan2(m[1], m[0]) / RAD });
        }
        this.all(block.entities, m, layerName, named, [...path, name]);
        if (isPiece) this.symbol = null;
      }
    }
    // Texts that were filled in for this block, for example a room name.
    for (const child of e.children) {
      if ((num(child, 70) & 1) === 1) continue;
      const layer = this.layer(layerName, "layer", suggestRole(layerName));
      this.entity({ ...child, type: "TEXT" }, matrix, layer, layerName);
    }
  }

  private entity(e: Entity, m: Matrix, layer: number, layerName: string): void {
    switch (e.type) {
      case "LINE":
        this.add(layer, [apply(m, num(e, 10), num(e, 20)), apply(m, num(e, 11), num(e, 21))]);
        break;
      case "LWPOLYLINE":
        this.polyline(e, m, layer);
        break;
      case "POLYLINE":
        this.oldPolyline(e, m, layer);
        break;
      case "ARC":
        this.arc(m, layer, num(e, 10), num(e, 20), num(e, 40), num(e, 50), num(e, 51));
        break;
      case "CIRCLE":
        this.arc(m, layer, num(e, 10), num(e, 20), num(e, 40), 0, 360);
        break;
      case "ELLIPSE":
        this.ellipse(e, m, layer);
        break;
      case "SPLINE":
        this.spline(e, m, layer);
        break;
      case "SOLID":
      case "TRACE": {
        // The third and fourth corner are swapped in the file.
        const corners = [
          [10, 20],
          [11, 21],
          [13, 23],
          [12, 22],
        ].flatMap(([x, y]) =>
          text(e, x!) === undefined ? [] : [apply(m, num(e, x!), num(e, y!))],
        );
        this.add(layer, corners, { closed: true, filled: true });
        break;
      }
      case "HATCH":
        this.hatch(e, m, layerName);
        break;
      case "TEXT":
        this.text(e, m, layer, decodeCodes(text(e, 1) ?? ""));
        break;
      case "MTEXT": {
        const words = e.codes
          .map((code, i) => (code === 3 || code === 1 ? e.values[i]! : ""))
          .join("");
        this.text(e, m, layer, plainMtext(words));
        break;
      }
      default:
        this.skip(e.type);
    }
  }

  private polyline(e: Entity, m: Matrix, layer: number): void {
    const corners: { x: number; y: number; bulge: number }[] = [];
    e.codes.forEach((code, i) => {
      const value = Number.parseFloat(e.values[i]!);
      const last = corners[corners.length - 1];
      if (code === 10) corners.push({ x: value, y: 0, bulge: 0 });
      else if (code === 20 && last) last.y = value;
      else if (code === 42 && last) last.bulge = value;
    });
    this.bulged(corners, (num(e, 70) & 1) === 1, m, layer);
  }

  private oldPolyline(e: Entity, m: Matrix, layer: number): void {
    const flags = num(e, 70);
    // Surfaces and meshes are not lines.
    if (flags & (16 | 64)) {
      this.skip("MESH");
      return;
    }
    const corners = e.children
      .filter((v) => (num(v, 70) & 16) === 0)
      .map((v) => ({ x: num(v, 10), y: num(v, 20), bulge: num(v, 42) }));
    this.bulged(corners, (flags & 1) === 1, m, layer);
  }

  /** A "bulge" says how much a side of a polyline is curved. */
  private bulged(
    corners: readonly { x: number; y: number; bulge: number }[],
    closed: boolean,
    m: Matrix,
    layer: number,
  ): void {
    const curved = corners.some((c) => Math.abs(c.bulge) > 1e-6);
    if (!curved) {
      const points = corners.map((c) => apply(m, c.x, c.y));
      const [first] = points;
      const last = points[points.length - 1];
      // Many programs repeat the first corner instead of setting the flag.
      const same =
        first && last && points.length > 3 && first[0] === last[0] && first[1] === last[1];
      this.add(layer, same ? points.slice(0, -1) : points, { closed: closed || Boolean(same) });
      return;
    }
    // Straight parts and arcs become shapes of their own, so that a door swing stays an arc.
    const count = closed ? corners.length : corners.length - 1;
    let straight: Point[] = [];
    const flush = (): void => {
      if (straight.length > 1) this.add(layer, straight);
      straight = [];
    };
    for (let i = 0; i < count; i++) {
      const a = corners[i]!;
      const b = corners[(i + 1) % corners.length]!;
      if (Math.abs(a.bulge) <= 1e-6) {
        if (straight.length === 0) straight.push(apply(m, a.x, a.y));
        straight.push(apply(m, b.x, b.y));
        continue;
      }
      flush();
      const angle = 4 * Math.atan(a.bulge);
      const chord = Math.hypot(b.x - a.x, b.y - a.y);
      const radius = chord / 2 / Math.sin(Math.abs(angle) / 2);
      const middle = Math.atan2(b.y - a.y, b.x - a.x);
      const toCenter = middle + (a.bulge > 0 ? 1 : -1) * (Math.PI / 2 - Math.abs(angle) / 2);
      const cx = a.x + radius * Math.cos(toCenter);
      const cy = a.y + radius * Math.sin(toCenter);
      const start = Math.atan2(a.y - cy, a.x - cx);
      this.curve(m, layer, cx, cy, radius, start, angle);
    }
    flush();
  }

  private arc(
    m: Matrix,
    layer: number,
    x: number,
    y: number,
    r: number,
    from: number,
    to: number,
  ): void {
    if (!(r > 0)) return;
    let sweep = to - from;
    while (sweep <= 0) sweep += 360;
    this.curve(m, layer, x, y, r, from * RAD, Math.min(360, sweep) * RAD);
  }

  /** An arc as short lines. Remembers that it is an arc, unless a block stretches it. */
  private curve(
    m: Matrix,
    layer: number,
    x: number,
    y: number,
    r: number,
    start: number,
    sweep: number,
  ): void {
    const steps = Math.max(4, Math.ceil(Math.abs(sweep) / (7.5 * RAD)));
    const full = Math.abs(sweep) > 359.9 * RAD;
    const points = Array.from({ length: full ? steps : steps + 1 }, (_, i) => {
      const angle = start + (sweep * i) / steps;
      return apply(m, x + r * Math.cos(angle), y + r * Math.sin(angle));
    });
    const sx = Math.hypot(m[0], m[1]);
    const sy = Math.hypot(m[2], m[3]);
    const round = Math.abs(sx - sy) < 0.01 * sx;
    const arc: Arc | null = round
      ? { center: apply(m, x, y), radius: r * sx, sweep: Math.abs(sweep) / RAD }
      : null;
    this.add(layer, points, { closed: full, arc: full ? null : arc });
  }

  private ellipse(e: Entity, m: Matrix, layer: number): void {
    const [x, y, ax, ay] = [num(e, 10), num(e, 20), num(e, 11), num(e, 21)];
    const ratio = num(e, 40, 1);
    const from = num(e, 41);
    let to = num(e, 42, 2 * Math.PI);
    while (to <= from) to += 2 * Math.PI;
    const full = to - from > 2 * Math.PI - 1e-3;
    const steps = Math.max(6, Math.ceil((to - from) / (10 * RAD)));
    const points = Array.from({ length: full ? steps : steps + 1 }, (_, i) => {
      const t = from + ((to - from) * i) / steps;
      const [c, s] = [Math.cos(t), Math.sin(t) * ratio];
      return apply(m, x + ax * c - ay * s, y + ay * c + ax * s);
    });
    this.add(layer, points, { closed: full, arc: full ? null : arcFromPoints(points) });
  }

  private spline(e: Entity, m: Matrix, layer: number): void {
    const list = (xCode: number, yCode: number): Point[] => {
      const points: [number, number][] = [];
      e.codes.forEach((code, i) => {
        const value = Number.parseFloat(e.values[i]!);
        if (code === xCode) points.push([value, 0]);
        else if (code === yCode && points.length) points[points.length - 1]![1] = value;
      });
      return points;
    };
    const control = list(10, 20);
    const knots = e.codes.flatMap((code, i) =>
      code === 40 ? [Number.parseFloat(e.values[i]!)] : [],
    );
    const degree = num(e, 71, 3);
    let points = list(11, 21);
    if (control.length > degree && knots.length >= control.length + degree + 1) {
      points = evaluateSpline(control, knots, degree);
    }
    this.add(
      layer,
      points.map((p) => apply(m, p[0], p[1])),
      { closed: (num(e, 70) & 1) === 1 },
    );
  }

  /** Only the outline. The hatched area can be the inside of a wall. */
  private hatch(e: Entity, m: Matrix, layerName: string): void {
    const layer = this.layer(layerName, "hatch", "ignore");
    for (const points of hatchOutlines(e)) {
      this.add(
        layer,
        points.map((p) => apply(m, p[0], p[1])),
        { closed: true, filled: true, arc: null },
      );
    }
  }

  private text(e: Entity, m: Matrix, layer: number, words: string): void {
    const clean = words.trim();
    if (!clean) return;
    const height = num(e, 40, 1);
    const angle = num(e, 50) * RAD;
    const lines = clean.split("\n").map((l) => l.trim());
    const spacing = height * 1.6;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    lines.forEach((label, i) => {
      if (!label) return;
      const width = label.length * height * 0.6;
      let x = num(e, 10);
      let y = num(e, 20);
      // From the corner or the side where the text is attached, to its middle.
      let dx = width / 2;
      let dy = height / 2;
      if (e.type === "MTEXT") {
        const attach = num(e, 71, 1) - 1;
        dx = [width / 2, 0, -width / 2][attach % 3]!;
        const total = (lines.length - 1) * spacing;
        const first = [-height / 2, total / 2, total + height / 2][Math.floor(attach / 3)] ?? 0;
        dy = first - i * spacing;
      } else {
        const across = num(e, 72);
        const up = num(e, 73);
        if ((across !== 0 || up !== 0) && text(e, 11) !== undefined) {
          x = num(e, 11);
          y = num(e, 21);
          dx = across === 2 ? -width / 2 : across === 0 ? width / 2 : 0;
          dy = up === 3 ? -height / 2 : up === 2 || across === 4 ? 0 : height / 2;
        }
      }
      this.texts.push({
        layer,
        text: label.slice(0, 200),
        at: apply(m, x + dx * cos - dy * sin, y + dx * sin + dy * cos),
        height: height * Math.hypot(m[2], m[3]),
      });
    });
  }
}

/** Points on a spline, with the usual method of de Boor. */
function evaluateSpline(
  control: readonly Point[],
  knots: readonly number[],
  degree: number,
): Point[] {
  const from = knots[degree]!;
  const to = knots[control.length]!;
  const steps = Math.min(200, control.length * 8);
  return Array.from({ length: steps + 1 }, (_, step): Point => {
    const t = from + ((to - from) * step) / steps;
    let k = degree;
    while (k < control.length - 1 && t >= knots[k + 1]!) k++;
    const d = Array.from(
      { length: degree + 1 },
      (_v, j) => [...control[j + k - degree]!] as [number, number],
    );
    for (let r = 1; r <= degree; r++) {
      for (let j = degree; j >= r; j--) {
        const low = knots[j + k - degree]!;
        const high = knots[j + 1 + k - r]!;
        const a = high === low ? 0 : (t - low) / (high - low);
        d[j]![0] = (1 - a) * d[j - 1]![0] + a * d[j]![0];
        d[j]![1] = (1 - a) * d[j - 1]![1] + a * d[j]![1];
      }
    }
    return d[degree]!;
  });
}

/** The outlines of a HATCH made of polylines, lines and arcs. Others are left out. */
function hatchOutlines(e: Entity): Point[][] {
  const { codes, values } = e;
  const result: Point[][] = [];
  let i = codes.indexOf(91);
  if (i < 0) return result;
  const value = (): number => Number.parseFloat(values[i] ?? "");
  const count = Math.min(10_000, value());
  /** Moves forward to a code and returns its value. */
  const seek = (code: number): number => {
    i++;
    while (i < codes.length && codes[i] !== code) i++;
    return i < codes.length ? value() : Number.NaN;
  };
  for (let path = 0; path < count && i < codes.length; path++) {
    const flags = seek(92);
    if (Number.isNaN(flags)) break;
    const points: Point[] = [];
    if (flags & 2) {
      const corners = seek(93);
      for (let c = 0; c < corners && i < codes.length; c++) points.push([seek(10), seek(20)]);
    } else {
      const sides = seek(93);
      for (let s = 0; s < sides && i < codes.length; s++) {
        const kind = seek(72);
        if (kind === 1) {
          points.push([seek(10), seek(20)]);
        } else if (kind === 2) {
          const [x, y, r, from, to] = [seek(10), seek(20), seek(40), seek(50), seek(51)];
          for (let k = 0; k <= 6; k++) {
            const angle = (from + ((to - from) * k) / 6) * RAD;
            points.push([x + r * Math.cos(angle), y + r * Math.sin(angle)]);
          }
        } else {
          points.length = 0;
          break;
        }
      }
    }
    if (points.length > 2 && points.every((p) => p.every(Number.isFinite))) result.push(points);
  }
  return result;
}

/** DXF entities as a simple drawing, with `y` still pointing up. */
export function flattenDxf(file: DxfFile, tick: Tick = () => undefined): RawDrawing {
  const flat = new Flattener(file, tick);
  flat.run(file.entities);
  const { shapes, symbols, texts, skipped } = flat;
  let { layers } = flat;
  // Without any lines on the wall layers, their hatching is the only drawing of the walls.
  const lines = new Set(shapes.filter((s) => !s.filled).map((s) => s.layer));
  const hasWallLines = layers.some((l, i) => l.role === "walls" && lines.has(i));
  if (!hasWallLines) {
    layers = layers.map((l) =>
      l.kind === "hatch" && suggestRole(l.name) === "walls" ? { ...l, role: "walls" } : l,
    );
  }
  return { layers, shapes, symbols, texts, skipped };
}
