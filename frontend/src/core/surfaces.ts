/**
 * Floors and walls: which colours they have, and which pattern of planks, tiles or stripes.
 * Both views draw the same pieces. 2D uses them as they are, 3D adds grain and small marks.
 */
import { darken, lighten, luminance, parseHex } from "./colors.ts";
import type { FloorMaterial, Point, WallMaterial } from "./types.ts";

/** A plank, a tile, a stripe. `tone` goes from -1 (darker) to 1 (lighter). */
export interface Cell {
  readonly points: readonly Point[];
  readonly tone: number;
  /** Has the second colour. */
  readonly alt?: boolean;
}

/** A small mark: a thread, a stone, a blade of grass. */
export interface Speck {
  readonly at: Point;
  readonly size: number;
  readonly tone: number;
}

/** What is repeated, in metres. */
export interface Pattern {
  readonly w: number;
  readonly h: number;
  readonly cells: readonly Cell[];
  /** Width of the line around each cell. 0 for none. */
  readonly joint: number;
  /** How different the cells are, 0 to 1. */
  readonly spread: number;
  readonly specks: readonly Speck[];
  readonly grain: "wood" | "marble" | null;
  /** Turned on the floor, in degrees. */
  readonly turn: number;
}

export interface Finish {
  /** The same for finishes that look the same. */
  readonly key: string;
  /** The same for finishes that only differ in how far they are turned. */
  readonly picture: string;
  readonly base: string;
  readonly line: string;
  readonly alt: string;
  readonly pattern: Pattern | null;
}

// ---------------------------------------------------------------------------------------
// Patterns

/** The same numbers every time, so a floor does not change its look. */
export function randomNumbers(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

const rect = (x: number, y: number, w: number, h: number): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

const pattern = (
  w: number,
  h: number,
  cells: readonly Cell[],
  more: Partial<Omit<Pattern, "w" | "h" | "cells">> = {},
): Pattern => ({
  w,
  h,
  cells,
  joint: 0.004,
  spread: 0.08,
  specks: [],
  grain: null,
  turn: 0,
  ...more,
});

/** Boards or bricks in rows. Every row is moved, by chance or always by half. */
function rows(
  count: number,
  height: number,
  across: number,
  length: number,
  shift: "chance" | "half" | "none",
  seed = 7,
): Cell[] {
  const random = randomNumbers(seed);
  return Array.from({ length: count }, (_, row) => {
    const move =
      shift === "none" ? 0 : shift === "half" ? (row % 2) / 2 : Math.floor(random() * 4) / 4;
    return Array.from({ length: across }, (_x, i): Cell => ({
      points: rect((i + move) * length, row * height, length, height),
      tone: random() * 2 - 1,
    }));
  }).flat();
}

const specks = (count: number, w: number, h: number, size: number, seed = 3): Speck[] => {
  const random = randomNumbers(seed);
  return Array.from({ length: count }, () => ({
    at: [random() * w, random() * h] as const,
    size: size * (0.6 + random() * 0.8),
    tone: random() * 2 - 1,
  }));
};

/** Boards of length `l` and width `b`, each with its end at the side of the next one. */
function herringbone(l: number, b: number): Cell[] {
  const random = randomNumbers(11);
  const n = Math.round(l / b);
  const cells: Cell[] = [];
  const side = 2 * l;
  for (let i = 0; i < 2 * n; i++) {
    // One step is (b, b), and after n of them the row next to it begins at (l, -l).
    const [x, y] = [i * b, i * b];
    for (const [cx, cy, w, h] of [
      [x, y, l, b],
      [x + l, y + b - l, b, l],
    ] as const) {
      const [px, py] = [((cx % side) + side) % side, ((cy % side) + side) % side];
      cells.push({ points: rect(px, py, w, h), tone: random() * 2 - 1 });
    }
  }
  return cells;
}

function chevron(width: number, board: number, slant: number, count: number): Cell[] {
  const random = randomNumbers(5);
  return Array.from({ length: count }, (_, i) => {
    const y = i * board;
    const column = (x: number, from: number, to: number): Cell => ({
      points: [
        [x, y + from],
        [x + width, y + to],
        [x + width, y + to + board],
        [x, y + from + board],
      ],
      tone: random() * 2 - 1,
    });
    return [column(0, slant, 0), column(width, 0, slant)];
  }).flat();
}

/** Squares of boards that change their direction. */
function parquet(square: number, boards: number): Cell[] {
  const random = randomNumbers(9);
  const b = square / boards;
  return [0, 1, 2, 3].flatMap((k) => {
    const [i, j] = [k % 2, Math.floor(k / 2)];
    return Array.from({ length: boards }, (_, n): Cell => {
      const [x, y] = [i * square, j * square];
      return {
        points: (i + j) % 2 ? rect(x + n * b, y, b, square) : rect(x, y + n * b, square, b),
        tone: random() * 2 - 1,
      };
    });
  });
}

function hexagons(side: number): Cell[] {
  const random = randomNumbers(4);
  const w = Math.sqrt(3) * side;
  const at = (cx: number, cy: number): Cell => ({
    points: Array.from({ length: 6 }, (_, i): Point => {
      const a = (i * Math.PI) / 3 + Math.PI / 6;
      return [cx + Math.cos(a) * side, cy + Math.sin(a) * side];
    }),
    tone: random() * 2 - 1,
  });
  // Several, so that not all of them look the same.
  return [0, 1, 2].flatMap((i) => [
    at((i + 0.5) * w, side),
    at((i + 1) * w, 2.5 * side),
    at((i + 0.5) * w, 4 * side),
    at((i + 1) * w, 5.5 * side),
  ]);
}

const grid = (n: number, m: number, w: number, h: number): Cell[] => rows(m, h, n, w, "none", 13);

/** Narrow boards that stand next to each other, with something else between them. */
function slats(count: number, step: number, width: number, height: number): Cell[] {
  const random = randomNumbers(59);
  return Array.from({ length: count }, (_, i): Cell[] => [
    { points: rect(i * step, 0, width, height), tone: random() * 2 - 1 },
    { points: rect(i * step + width, 0, step - width, height), tone: 0, alt: true },
  ]).flat();
}

interface Design {
  readonly base: string;
  readonly line?: string;
  readonly alt?: string;
  readonly pattern: Pattern | null;
}

const FLOORS: Readonly<Record<FloorMaterial, Design>> = {
  wood: {
    base: "#ead9c0",
    pattern: pattern(2.4, 2.4, rows(16, 0.15, 2, 1.2, "chance"), { grain: "wood" }),
  },
  dark_wood: {
    base: "#a9805f",
    pattern: pattern(2.4, 2.4, rows(16, 0.15, 2, 1.2, "chance", 17), { grain: "wood" }),
  },
  wide_planks: {
    base: "#d6bd9b",
    pattern: pattern(4, 2, rows(8, 0.25, 2, 2, "chance", 5), { grain: "wood", spread: 0.1 }),
  },
  herringbone: {
    base: "#dcc09a",
    pattern: pattern(1.2, 1.2, herringbone(0.6, 0.1), { grain: "wood", turn: 45, spread: 0.12 }),
  },
  chevron: {
    base: "#d9bd97",
    pattern: pattern(1, 1, chevron(0.5, 0.1, 0.35, 10), { grain: "wood", spread: 0.12 }),
  },
  parquet: {
    base: "#cfa777",
    pattern: pattern(0.96, 0.96, parquet(0.48, 5), { grain: "wood", spread: 0.12 }),
  },
  tile: {
    base: "#e9edf0",
    line: "#cdd5da",
    pattern: pattern(1.6, 1.6, grid(4, 4, 0.4, 0.4), { spread: 0.015, joint: 0.006 }),
  },
  large_tile: {
    base: "#dfe0df",
    line: "#c4c5c4",
    pattern: pattern(2.4, 2.4, grid(2, 4, 1.2, 0.6), { spread: 0.03, joint: 0.004 }),
  },
  small_tile: {
    base: "#dfe8ea",
    line: "#ffffff",
    pattern: pattern(0.8, 0.8, grid(8, 8, 0.1, 0.1), { spread: 0.07, joint: 0.007 }),
  },
  hexagon: {
    base: "#e7e4de",
    line: "#c5c0b6",
    pattern: pattern(3 * Math.sqrt(3) * 0.12, 0.72, hexagons(0.12), { spread: 0.1, joint: 0.006 }),
  },
  checker: {
    base: "#f1f1ee",
    line: "#b9bbbb",
    alt: "#3d4247",
    pattern: pattern(
      0.8,
      0.8,
      grid(2, 2, 0.4, 0.4).map((c, i) => ({ ...c, alt: i === 1 || i === 2 })),
      { spread: 0.03 },
    ),
  },
  marble: {
    base: "#f1f0ee",
    line: "#d5d3cf",
    alt: "#a9a7a5",
    pattern: pattern(2.4, 2.4, grid(2, 2, 1.2, 1.2), {
      spread: 0.02,
      joint: 0.003,
      grain: "marble",
    }),
  },
  terrazzo: {
    base: "#e9e5de",
    pattern: pattern(1.2, 1.2, [], { specks: specks(420, 1.2, 1.2, 0.022, 21), spread: 0.45 }),
  },
  stone: {
    base: "#dcd6cb",
    line: "#bdb6a9",
    pattern: pattern(2.4, 2.4, rows(6, 0.4, 3, 0.8, "chance", 23), { spread: 0.1, joint: 0.009 }),
  },
  slate: {
    base: "#6f777d",
    line: "#535a5f",
    pattern: pattern(2.4, 1.8, rows(6, 0.3, 4, 0.6, "half", 3), { spread: 0.13, joint: 0.006 }),
  },
  brick: {
    base: "#b87a60",
    line: "#d3c6b8",
    pattern: pattern(1.6, 0.8, rows(8, 0.1, 8, 0.2, "half", 19), { spread: 0.16, joint: 0.009 }),
  },
  concrete: {
    base: "#dddfe1",
    line: "#cfd2d5",
    pattern: pattern(2.4, 2.4, grid(1, 1, 2.4, 2.4), {
      specks: specks(260, 2.4, 2.4, 0.026),
      spread: 0.05,
    }),
  },
  carpet: {
    base: "#dcd8e3",
    pattern: pattern(0.6, 0.6, [], { specks: specks(1400, 0.6, 0.6, 0.0075), spread: 0.12 }),
  },
  grass: {
    base: "#abcb93",
    pattern: pattern(1.5, 1.5, [], { specks: specks(1800, 1.5, 1.5, 0.019), spread: 0.22 }),
  },
  decking: {
    base: "#b08d69",
    line: "#6d5640",
    pattern: pattern(3, 1.4, rows(10, 0.14, 1, 3, "chance", 29), {
      grain: "wood",
      spread: 0.1,
      joint: 0.012,
    }),
  },
  paving: {
    base: "#c9c8c3",
    line: "#a3a29c",
    pattern: pattern(2, 2, grid(5, 5, 0.4, 0.4), { spread: 0.08, joint: 0.012 }),
  },
  gravel: {
    base: "#cfcac0",
    pattern: pattern(1, 1, [], { specks: specks(1500, 1, 1, 0.026, 31), spread: 0.32 }),
  },
  sand: {
    base: "#ead9ae",
    pattern: pattern(1, 1, [], { specks: specks(1200, 1, 1, 0.009, 37), spread: 0.16 }),
  },
  water: {
    base: "#8fcbe0",
    pattern: pattern(2, 2, [], { specks: specks(90, 2, 2, 0.1, 41), spread: 0.12 }),
  },
  none: { base: "#eff1f3", pattern: null },
};

/** Higher than any wall, so what belongs to the bottom is there only once. */
const HIGH = 12;

const WALLS: Readonly<Record<WallMaterial, Design>> = {
  paint: { base: "#f1efeb", pattern: null },
  plaster: {
    base: "#ebe5da",
    pattern: pattern(1.2, 1.2, [], { specks: specks(420, 1.2, 1.2, 0.03, 43), spread: 0.06 }),
  },
  stripes: {
    base: "#eef0ee",
    alt: "#c9d3cf",
    pattern: pattern(
      0.24,
      1,
      [
        { points: rect(0, 0, 0.12, 1), tone: 0 },
        { points: rect(0.12, 0, 0.12, 1), tone: 0, alt: true },
      ],
      { joint: 0 },
    ),
  },
  dots: {
    base: "#efece6",
    alt: "#b9c4cc",
    pattern: pattern(
      0.24,
      0.24,
      [
        [0.06, 0.06],
        [0.18, 0.18],
      ].map(([x, y]) => ({
        points: Array.from({ length: 12 }, (_, i): Point => [
          x! + Math.cos((i * Math.PI) / 6) * 0.022,
          y! + Math.sin((i * Math.PI) / 6) * 0.022,
        ]),
        tone: 0,
        alt: true,
      })),
      { joint: 0 },
    ),
  },
  panels: {
    base: "#e6e3dc",
    pattern: pattern(
      0.9,
      HIGH,
      [
        [0.2, 0.62],
        [0.96, 1.3],
      ].flatMap(([y, h]): Cell[] => [
        { points: rect(0.08, y!, 0.74, h!), tone: -1 },
        { points: rect(0.105, y! + 0.025, 0.69, h! - 0.05), tone: 0.5 },
      ]),
      { joint: 0.004, spread: 0.12 },
    ),
  },
  wainscot: {
    base: "#d9dfd9",
    alt: "#f7f6f2",
    line: "#d5d2ca",
    pattern: pattern(
      0.6,
      HIGH,
      [
        ...Array.from({ length: 6 }, (_, i): Cell => ({
          points: rect(i * 0.1, 0, 0.1, 1),
          tone: 0,
          alt: true,
        })),
        { points: rect(0, 1, 0.6, 0.06), tone: 1, alt: true },
      ],
      { joint: 0.006, spread: 0.05 },
    ),
  },
  acoustic: {
    base: "#c49a6c",
    // The felt stays dark, whatever colour the wood has.
    line: "#2b2a29",
    alt: "#2b2a29",
    pattern: pattern(0.6, 2.4, slats(15, 0.04, 0.027, 2.4), {
      grain: "wood",
      spread: 0.14,
      joint: 0,
    }),
  },
  wood: {
    base: "#c9a57a",
    pattern: pattern(1.2, 2.4, grid(10, 1, 0.12, 2.4), {
      grain: "wood",
      spread: 0.12,
      joint: 0.006,
    }),
  },
  tile: {
    base: "#eef2f3",
    line: "#cfd8dc",
    pattern: pattern(0.9, 0.9, grid(3, 3, 0.3, 0.3), { spread: 0.02, joint: 0.005 }),
  },
  metro: {
    base: "#f4f6f6",
    line: "#c9d0d3",
    pattern: pattern(0.8, 0.4, rows(4, 0.1, 4, 0.2, "half", 47), { spread: 0.03, joint: 0.006 }),
  },
  brick: {
    base: "#b4705a",
    line: "#d8cfc4",
    pattern: pattern(1, 0.6, rows(8, 0.075, 4, 0.25, "half", 53), { spread: 0.18, joint: 0.01 }),
  },
  stone: {
    base: "#c8bfae",
    line: "#a69d8d",
    pattern: pattern(1.8, 1.2, rows(6, 0.2, 4, 0.45, "chance", 59), { spread: 0.18, joint: 0.012 }),
  },
  concrete: {
    base: "#cfd1d2",
    line: "#b8babc",
    pattern: pattern(2.4, 1.2, grid(2, 1, 1.2, 1.2), {
      specks: specks(160, 2.4, 1.2, 0.03, 61),
      spread: 0.06,
    }),
  },
};

// ---------------------------------------------------------------------------------------
// With a colour

/** Lines between pieces: darker on light floors, and also on dark ones, but less. */
const lineOf = (base: string): string =>
  darken(base, luminance(parseHex(base)) > 0.35 ? 0.13 : 0.28);

/** Boards and tiles have a direction. Grass has none, and panels stand on the floor. */
const hasDirection = ({ pattern: p }: Design): boolean =>
  p !== null && p.cells.length > 0 && p.h < HIGH;

export const canTurn = (
  ...[kind, material]: ["floor", FloorMaterial] | ["wall", WallMaterial]
): boolean => hasDirection(kind === "floor" ? FLOORS[material] : WALLS[material]);

/** `turn` is clockwise for who looks at it, in degrees. */
function finish(
  kind: "floor" | "wall",
  name: string,
  design: Design,
  color: string | null,
  turn: number,
): Finish {
  const base = color ?? design.base;
  const own = color !== null && color !== design.base;
  const picture = `${kind}-${name}-${base.slice(1)}`;
  const { pattern: usual } = design;
  // On a floor, `y` goes down, and on a wall it goes up.
  const by = kind === "floor" ? turn : -turn;
  return {
    key: turn ? `${picture}-${String(turn).replace(".", "_")}` : picture,
    picture,
    base,
    // What has a colour of its own, such as mortar, keeps it.
    line:
      design.line && (!own || design.alt)
        ? design.line
        : design.line && kind === "wall"
          ? design.line
          : lineOf(base),
    alt: !design.alt ? base : own && !design.line ? lighten(base, 0.45) : design.alt,
    pattern: usual && turn ? { ...usual, turn: usual.turn + by } : usual,
  };
}

const known = new Map<string, Finish>();
function remember(key: string, make: () => Finish): Finish {
  let found = known.get(key);
  if (!found) {
    // Somebody drags a colour slider: do not keep all colours in between for ever.
    if (known.size > 300) known.clear();
    found = make();
    known.set(key, found);
  }
  return found;
}

const turnOf = (design: Design, turn: number): number =>
  hasDirection(design) ? ((turn % 360) + 360) % 360 : 0;

export function floorFinish(material: FloorMaterial, color: string | null, turn = 0): Finish {
  const design = FLOORS[material];
  const by = turnOf(design, turn);
  return remember(`f${material}${color}/${by}`, () => finish("floor", material, design, color, by));
}

export function wallFinish(material: WallMaterial, color: string | null, turn = 0): Finish {
  const design = WALLS[material];
  const by = turnOf(design, turn);
  return remember(`w${material}${color}/${by}`, () => finish("wall", material, design, color, by));
}

/** The same pieces in other colours, for themes. */
export const recolor = (f: Finish, base: string, line: string, alt = base): Finish =>
  remember(`r${f.key}${base}${line}${alt}`, () => ({
    ...f,
    key: `${f.key}-${base.slice(1)}${line.slice(1)}${alt.slice(1)}`,
    picture: `${f.picture}-${base.slice(1)}${line.slice(1)}${alt.slice(1)}`,
    base,
    line,
    alt,
  }));

/** The colour of one piece. */
export const cellColor = ({ base, alt, pattern: p }: Finish, cell: Cell): string => {
  const color = cell.alt ? alt : base;
  const by = Math.abs(cell.tone) * (p?.spread ?? 0);
  return cell.tone > 0 ? lighten(color, by) : darken(color, by * 0.75);
};

/**
 * Pieces that go over the edge come in again on the other side. Returns all copies that one
 * sees inside of the repeated area.
 */
export function wrapped({ w, h, cells }: Pattern): Cell[] {
  return cells.flatMap((cell) => {
    const xs = cell.points.map((p) => p[0]);
    const ys = cell.points.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const copies: Cell[] = [];
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        const [dx, dy] = [i * w, j * h];
        if (x1 + dx <= 1e-6 || x0 + dx >= w - 1e-6 || y1 + dy <= 1e-6 || y0 + dy >= h - 1e-6) {
          continue;
        }
        copies.push(
          i === 0 && j === 0
            ? cell
            : { ...cell, points: cell.points.map((p): Point => [p[0] + dx, p[1] + dy]) },
        );
      }
    }
    return copies;
  });
}
