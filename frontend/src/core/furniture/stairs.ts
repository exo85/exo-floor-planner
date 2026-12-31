/** Stairs: how many steps they have, on which side one can hold on, and where they turn. */
import { USUAL_STAIRS, type Furniture, type StairsBuild } from "../types.ts";
import { ATTIC_LADDER } from "./hatch.ts";
import { box, mirror, place, rod, round, slope, times, type Part } from "./parts.ts";

export const STAIR_TYPES = ["stairs", "stairs_corner", "stairs_u", "spiral_stairs"] as const;
type StairType = (typeof STAIR_TYPES)[number];
/** One can choose their steps and their railing. */
export const hasStairsBuild = <T extends Pick<Furniture, "type">>(f: T): boolean =>
  (STAIR_TYPES as readonly string[]).includes(f.type);
/** Everything on which one goes up to the next floor. */
export const isStairs = <T extends Pick<Furniture, "type">>(f: T): boolean =>
  hasStairsBuild(f) || f.type === ATTIC_LADDER;

/** How high a railing is above a step, and how thick. */
const RAIL = 0.9;
const THICK = 0.045;
/** How far from the edge. */
const IN = 0.035;

/** As many steps as are easy to walk. */
export const usualSteps = ({ type, h }: Pick<Furniture, "type" | "h">): number =>
  type === "spiral_stairs"
    ? Math.max(8, Math.round(h / 0.2))
    : Math.max(type === "stairs" ? 3 : 6, Math.round(h / 0.19));

/** Steps that go up from the front (+y) to the back. */
export const steps = (
  count: number,
  w: number,
  d: number,
  from: number,
  rise: number,
  closed = false,
): Part[] =>
  times(count, (i) => {
    const top = from + (i + 1) * rise;
    const at = d / 2 - (d / count) * (i + 0.5);
    return closed
      ? box(0, at, 0, w, d / count, top, "wood", 0)
      : box(
          0,
          at,
          Math.max(0, from + i * rise - 0.12),
          w,
          d / count,
          Math.min(rise + 0.12, top),
          "wood",
          0,
        );
  });

interface Sides {
  readonly left: boolean;
  readonly right: boolean;
}

/** Straight steps with their railings. */
function flight(
  count: number,
  w: number,
  d: number,
  from: number,
  rise: number,
  closed: boolean,
  { left, right }: Sides,
): Part[] {
  const sides = [...(left ? [-1] : []), ...(right ? [1] : [])];
  return [
    ...steps(count, w, d, from, rise, closed),
    ...sides.flatMap((side) => {
      const x = side * (w / 2 - IN);
      return [
        slope(x, 0, from + rise + RAIL, THICK, d, THICK, (count - 1) * rise, "metal"),
        ...times(count, (i) =>
          i % 2 && i < count - 1
            ? []
            : [rod(x, d / 2 - (d / count) * (i + 0.5), from + (i + 1) * rise, RAIL, 0.022)],
        ),
      ];
    }),
  ];
}

/** A railing along a landing, from one point to another. */
const level = (x: number, y: number, w: number, d: number, z: number): Part[] => [
  box(x, y, z + RAIL, Math.max(w, THICK), Math.max(d, THICK), THICK, "metal", 0),
  ...[-1, 1].map((i) => rod(x + (i * w) / 2, y + (i * d) / 2, z, RAIL, 0.022)),
];

const landing = (
  x: number,
  y: number,
  w: number,
  d: number,
  below: number,
  rise: number,
  closed: boolean,
): Part =>
  closed
    ? box(x, y, 0, w, d, below + rise, "wood", 0)
    : box(x, y, Math.max(0, below - 0.12), w, d, rise + 0.12, "wood", 0);

type MakeStairs = (
  w: number,
  d: number,
  h: number,
  count: number,
  closed: boolean,
  sides: Sides,
) => Part[];

/** All of them turn to the right. */
const MAKE: Readonly<Record<StairType, MakeStairs>> = {
  stairs: (w, d, h, count, closed, sides) => flight(count, w, d, 0, h / count, closed, sides),
  stairs_corner: (w, d, h, count, closed, sides) => {
    const wide = Math.min(1, w * 0.45, d * 0.45);
    const first = Math.round(count * 0.5);
    const rise = h / count;
    const [x, y] = [-w / 2 + wide / 2, -d / 2 + wide / 2];
    const top = (first + 1) * rise;
    return [
      ...place(flight(first, wide, d - wide, 0, rise, closed, sides), x, wide / 2),
      landing(x, y, wide, wide, first * rise, rise, closed),
      ...(sides.left
        ? [
            ...level(-w / 2 + IN, y, 0, wide - IN * 2, top),
            ...level(x, -d / 2 + IN, wide - IN * 2, 0, top),
          ]
        : []),
      ...place(
        flight(count - first - 1, wide, w - wide, top, rise, closed, sides),
        wide / 2,
        y,
        90,
      ),
    ];
  },
  stairs_u: (w, d, h, count, closed, sides) => {
    const wide = w / 2 - 0.04;
    const deep = Math.min(wide, d * 0.4);
    const first = Math.floor((count - 1) / 2);
    const rise = h / count;
    const top = (first + 1) * rise;
    const y = -d / 2 + deep / 2;
    return [
      ...place(flight(first, wide, d - deep, 0, rise, closed, sides), -w / 2 + wide / 2, deep / 2),
      landing(0, y, w, deep, first * rise, rise, closed),
      ...(sides.left
        ? [
            ...[-1, 1].flatMap((i) => level(i * (w / 2 - IN), y, 0, deep - IN * 2, top)),
            ...level(0, -d / 2 + IN, w - IN * 2, 0, top),
          ]
        : []),
      ...place(
        flight(count - first - 1, wide, d - deep, top, rise, closed, sides),
        w / 2 - wide / 2,
        deep / 2,
        180,
      ),
    ];
  },
  // On its right side is the pole in the middle.
  spiral_stairs: (w, d, h, count, _closed, { left }) => {
    const r = Math.min(w, d) / 2;
    const [each, rise] = [330 / count, h / count];
    const long = 2 * (r - IN) * Math.tan((each * Math.PI) / 360);
    return [
      round(0, 0, 0, 0.14, 0.14, h, "metal"),
      ...times(count, (i) =>
        place(
          [box(0, r * 0.5, ((i + 0.6) * h) / count, r * 0.42, r * 0.86, 0.05, "wood", 0.04)],
          0,
          0,
          (i * 330) / count,
        ),
      ),
      ...(left
        ? times(count, (i) => {
            const z = (i + 0.6) * rise + 0.05;
            return place(
              [
                slope(-r + IN, 0, z + RAIL - rise / 2, THICK, long, THICK, rise, "metal"),
                rod(-r + IN, 0, z, RAIL, 0.022),
              ],
              0,
              0,
              i * each - 90,
            );
          })
        : []),
    ];
  },
};

export function stairParts(
  { type, w, d, h }: Pick<Furniture, "type" | "w" | "d" | "h">,
  build: StairsBuild | null = null,
): Part[] {
  const { steps: chosen, railing, closed, turn } = build ?? USUAL_STAIRS;
  const count = chosen ?? usualSteps({ type, h });
  const make = MAKE[type as StairType];
  const [left, right] = [
    railing === "left" || railing === "both",
    railing === "right" || railing === "both",
  ];
  return turn === "left"
    ? mirror(make(w, d, h, count, closed, { left: right, right: left }))
    : make(w, d, h, count, closed, { left, right });
}
