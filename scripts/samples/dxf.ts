/** Writes simple DXF files, for the tests only. */
import type { Point } from "../../frontend/src/core/types.ts";

type Pair = readonly [code: number, value: string | number];

export class DxfWriter {
  private readonly blocks: Pair[][] = [];
  private readonly entities: Pair[][] = [];
  private readonly options: {
    readonly units?: number;
    readonly version?: string;
    readonly codepage?: string;
    readonly layers?: readonly string[];
  };

  constructor(options: DxfWriter["options"] = {}) {
    this.options = options;
  }

  add(...entities: readonly Pair[][]): this {
    this.entities.push(...entities);
    return this;
  }

  block(name: string, entities: readonly Pair[][]): this {
    this.blocks.push([
      [0, "BLOCK"],
      [8, "0"],
      [2, name],
      [70, 0],
      [10, 0],
      [20, 0],
      ...entities.flat(),
      [0, "ENDBLK"],
    ]);
    return this;
  }

  toString(): string {
    const { units, version = "AC1024", codepage = "ANSI_1252", layers = [] } = this.options;
    const pairs: Pair[] = [
      [0, "SECTION"],
      [2, "HEADER"],
      [9, "$ACADVER"],
      [1, version],
      [9, "$DWGCODEPAGE"],
      [3, codepage],
      ...(units === undefined
        ? []
        : ([
            [9, "$INSUNITS"],
            [70, units],
          ] as Pair[])),
      [0, "ENDSEC"],
      [0, "SECTION"],
      [2, "TABLES"],
      [0, "TABLE"],
      [2, "LAYER"],
      ...layers.flatMap((name): Pair[] => [
        [0, "LAYER"],
        [2, name],
        [70, 0],
        [62, 7],
      ]),
      [0, "ENDTAB"],
      [0, "ENDSEC"],
      [0, "SECTION"],
      [2, "BLOCKS"],
      ...this.blocks.flat(),
      [0, "ENDSEC"],
      [0, "SECTION"],
      [2, "ENTITIES"],
      ...this.entities.flat(),
      [0, "ENDSEC"],
      [0, "EOF"],
    ];
    const write = (v: string | number): string =>
      typeof v === "number" ? String(+v.toFixed(5)) : v;
    return pairs.map(([code, value]) => `${String(code).padStart(3)}\n${write(value)}\n`).join("");
  }
}

export const line = (layer: string, a: Point, b: Point): Pair[] => [
  [0, "LINE"],
  [8, layer],
  [10, a[0]],
  [20, a[1]],
  [11, b[0]],
  [21, b[1]],
];

export const polyline = (layer: string, points: readonly Point[], closed = true): Pair[] => [
  [0, "LWPOLYLINE"],
  [8, layer],
  [90, points.length],
  [70, closed ? 1 : 0],
  ...points.flatMap(([x, y]): Pair[] => [
    [10, x],
    [20, y],
  ]),
];

/** A quarter circle as one side of a polyline with a bulge. */
export const bulge = (layer: string, a: Point, b: Point, value: number): Pair[] => [
  [0, "LWPOLYLINE"],
  [8, layer],
  [90, 2],
  [70, 0],
  [10, a[0]],
  [20, a[1]],
  [42, value],
  [10, b[0]],
  [20, b[1]],
];

export const hatch = (layer: string, points: readonly Point[]): Pair[] => [
  [0, "HATCH"],
  [8, layer],
  [10, 0],
  [20, 0],
  [2, "SOLID"],
  [70, 1],
  [91, 1],
  [92, 3],
  [72, 0],
  [73, 1],
  [93, points.length],
  ...points.flatMap(([x, y]): Pair[] => [
    [10, x],
    [20, y],
  ]),
  [97, 0],
  [75, 0],
  [76, 1],
  [98, 0],
];

export const arc = (layer: string, c: Point, r: number, from: number, to: number): Pair[] => [
  [0, "ARC"],
  [8, layer],
  [10, c[0]],
  [20, c[1]],
  [40, r],
  [50, from],
  [51, to],
];

/** Centred on `at`. */
export const label = (layer: string, at: Point, height: number, text: string): Pair[] => [
  [0, "TEXT"],
  [8, layer],
  [10, at[0]],
  [20, at[1]],
  [40, height],
  [1, text],
  [72, 1],
  [11, at[0]],
  [21, at[1]],
  [73, 2],
];

export const mtext = (layer: string, at: Point, height: number, text: string): Pair[] => [
  [0, "MTEXT"],
  [8, layer],
  [10, at[0]],
  [20, at[1]],
  [40, height],
  [71, 5],
  [1, text],
];

export const insert = (
  layer: string,
  name: string,
  at: Point,
  options: { sx?: number; sy?: number; rotation?: number } = {},
): Pair[] => [
  [0, "INSERT"],
  [8, layer],
  [2, name],
  [10, at[0]],
  [20, at[1]],
  [41, options.sx ?? 1],
  [42, options.sy ?? 1],
  [50, options.rotation ?? 0],
];
