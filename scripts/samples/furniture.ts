/**
 * Invented furniture for the sample flat, as draughtsmen draw it: some of it as loose lines,
 * some as blocks with a name. The tests compare what the import finds with `EXPECTED`.
 */
import type { Point } from "../../frontend/src/core/types.ts";

export interface LooseLine {
  readonly points: readonly Point[];
  readonly closed: boolean;
}

const box = (x0: number, y0: number, x1: number, y1: number): LooseLine => ({
  points: [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ],
  closed: true,
});
const oval = (x: number, y: number, w: number, h: number): LooseLine => ({
  points: Array.from({ length: 32 }, (_, i): Point => {
    const angle = (i / 32) * Math.PI * 2;
    return [x + (Math.cos(angle) * w) / 2, y + (Math.sin(angle) * h) / 2];
  }),
  closed: true,
});
const open = (...points: Point[]): LooseLine => ({ points, closed: false });

export const LOOSE: readonly LooseLine[] = [
  // Bathroom: toilet on the right, washbasin on the left, bathtub below.
  box(6.56, 6.7, 6.74, 7.06),
  oval(6.31, 6.88, 0.5, 0.36),
  box(4.66, 6.6, 5.11, 7.2),
  oval(4.89, 6.9, 0.3, 0.42),
  box(4.66, 7.7, 6.36, 8.45),
  oval(5.51, 8.07, 1.5, 0.55),
  // Kitchen: a counter with sink and hob, and a line for the cupboards above it.
  box(6, 0.15, 8.85, 0.77),
  box(6.5, 0.22, 7.3, 0.67),
  box(6.6, 0.27, 7, 0.62),
  box(7.91, 0.2, 8.49, 0.71),
  ...[8.05, 8.35].flatMap((x) => [0.33, 0.58].map((y) => oval(x, y, 0.18, 0.18))),
  open([7.6, 0.5], [8.85, 0.5]),
  // Fridge. The letters are in `LOOSE_TEXTS`.
  box(5.26, 0.15, 5.86, 0.75),
  // Living room: a radiator below the window, and a table with four chairs.
  box(1.6, 0.2, 3.2, 0.29),
  box(0.9, 2.15, 2.5, 3.05),
  ...[1.3, 2.1].flatMap((x) =>
    [1.92, 3.28].map((y) => box(x - 0.21, y - 0.21, x + 0.21, y + 0.21)),
  ),
  // Study: a box that can be anything.
  box(7.2, 8.05, 8.4, 8.45),
];

/** Nine lines are eight steps. The arrow points to the right, so one goes up there. */
export const STAIRS: readonly LooseLine[] = [
  ...Array.from({ length: 9 }, (_, i) => open([6 + i * 0.27, 3.5], [6 + i * 0.27, 4.35])),
  open([6, 3.92], [8.1, 3.92]),
  open([7.95, 3.84], [8.1, 3.92], [7.95, 4]),
];

export const LOOSE_TEXTS = [{ text: "REF", at: [5.56, 0.45] as Point }] as const;

/** Blocks are drawn around their middle, with the back at the top. `turn` is clockwise. */
export const BLOCKS: readonly {
  readonly name: string;
  readonly at: Point;
  readonly turn: number;
  readonly lines: readonly LooseLine[];
}[] = [
  {
    name: "BED_160x200",
    at: [1.15, 7],
    turn: 270,
    lines: [
      box(-0.8, -1, 0.8, 1),
      box(-0.7, -0.95, -0.05, -0.5),
      box(0.05, -0.95, 0.7, -0.5),
      open([-0.8, -0.3], [0.8, -0.3]),
    ],
  },
  { name: "Kleiderschrank 2T", at: [4.24, 7.6], turn: 90, lines: [box(-0.6, -0.3, 0.6, 0.3)] },
  {
    name: "Canapé-3",
    at: [4.15, 3.89],
    turn: 180,
    lines: [box(-0.95, -0.45, 0.95, 0.45), box(-0.75, -0.2, 0.75, 0.45)],
  },
];

/** Type, middle, width, depth and rotation of everything that is there. */
export const EXPECTED: readonly (readonly [string, number, number, number, number, number])[] = [
  ["toilet", 6.4, 6.88, 0.36, 0.68, 90],
  ["washbasin", 4.885, 6.9, 0.6, 0.45, 270],
  ["bathtub", 5.51, 8.075, 1.7, 0.75, 180],
  ["kitchen_counter", 6.2, 0.46, 0.4, 0.62, 0],
  ["kitchen_sink", 6.9, 0.46, 1, 0.62, 0],
  ["kitchen_counter", 7.63, 0.46, 0.46, 0.62, 0],
  ["hob_counter", 8.2, 0.46, 0.68, 0.62, 0],
  ["kitchen_counter", 8.695, 0.46, 0.31, 0.62, 0],
  ["wall_cabinet", 8.225, 0.325, 1.25, 0.35, 0],
  ["fridge", 5.56, 0.45, 0.6, 0.6, 0],
  ["radiator", 2.4, 0.245, 1.6, 0.09, 0],
  ["dining_table", 1.7, 2.6, 1.6, 0.9, 0],
  ["chair", 1.3, 1.92, 0.42, 0.42, 0],
  ["chair", 2.1, 1.92, 0.42, 0.42, 0],
  ["chair", 1.3, 3.28, 0.42, 0.42, 180],
  ["chair", 2.1, 3.28, 0.42, 0.42, 180],
  ["sideboard", 7.8, 8.25, 1.2, 0.4, 180],
  ["stairs", 7.08, 3.925, 0.85, 2.16, 90],
  ["double_bed", 1.15, 7, 1.6, 2, 270],
  ["wardrobe", 4.24, 7.6, 1.2, 0.6, 90],
  ["sofa", 4.15, 3.89, 1.9, 0.9, 180],
];
/** Only this one is a guess. */
export const UNSURE = "sideboard";
