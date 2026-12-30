/** A kitchen that somebody puts together from units, also around corners. */
import type { KitchenUnit, KitchenUnitKind } from "../types.ts";
import { fridge, hob, sink } from "./home.ts";
import {
  as,
  box,
  cabinet,
  group,
  machine,
  opens,
  place,
  row,
  shelves,
  times,
  type Door,
  type FurnitureType,
  type Part,
} from "./parts.ts";

export const OWN_KITCHEN = "own_kitchen";

/** How deep cabinets on the floor and on the wall are, and where those on the wall begin. */
export const DEEP = 0.62;
const WALL_DEEP = 0.36;
const WALL_FROM = 1.45;
export const WORKTOP = 0.9;
export const TALL = 2.15;

/** What reaches up to the top, so that there is no worktop and nothing above it. */
const TALL_UNITS: ReadonlySet<KitchenUnitKind> = new Set(["tall", "tall_oven", "fridge"]);
export const isTall = ({ kind }: Pick<KitchenUnit, "kind">): boolean => TALL_UNITS.has(kind);
export const isHigh = (unit: KitchenUnit): boolean => isTall(unit) || unit.above !== "none";

export const START_KITCHEN: readonly KitchenUnit[] = [
  { kind: "fridge", w: 0.6, above: "none" },
  { kind: "doors", w: 0.6, above: "cabinet" },
  { kind: "sink", w: 0.8, above: "cabinet" },
  { kind: "hob", w: 0.6, above: "hood" },
  { kind: "drawers", w: 0.6, above: "cabinet" },
];

export const startUnits = (type: string): readonly KitchenUnit[] | null =>
  type === OWN_KITCHEN ? START_KITCHEN : null;

/** The units along each wall. With one corner the back and the right, with two also the left. */
export interface KitchenRuns {
  readonly left: readonly number[];
  readonly back: readonly number[];
  readonly right: readonly number[];
  readonly corners: readonly number[];
}

export function kitchenRuns(units: readonly KitchenUnit[]): KitchenRuns {
  const runs: number[][] = [[]];
  const corners: number[] = [];
  units.forEach(({ kind }, i) => {
    if (kind === "corner" && corners.length < 2) {
      corners.push(i);
      runs.push([]);
    } else runs[runs.length - 1]!.push(i);
  });
  const [a, b = [], c = []] = runs as [number[], number[]?, number[]?];
  return corners.length === 2
    ? { left: a, back: b, right: c, corners }
    : { left: [], back: a, right: b, corners };
}

const widthOf = (units: readonly KitchenUnit[], run: readonly number[]): number =>
  run.reduce((sum, i) => sum + units[i]!.w, 0);

/** How large a kitchen with these units is, when it is this deep. */
export function kitchenSize(units: readonly KitchenUnit[], deep: number): { w: number; d: number } {
  const { left, back, right, corners } = kitchenRuns(units);
  return {
    w: widthOf(units, back) + corners.length * deep,
    d: deep + Math.max(widthOf(units, left), widthOf(units, right)),
  };
}

/** How deep a kitchen of this size is in front of a wall. */
export const depthOf = (units: readonly KitchenUnit[], w: number, d: number): number =>
  units.some((u) => u.kind === "corner") ? Math.min(DEEP, w, d) : d;

/** The units as wide as they are when the whole kitchen has this size. */
export function fitUnits(units: readonly KitchenUnit[], w: number, d: number): KitchenUnit[] {
  const deep = depthOf(units, w, d);
  const { left, back, right, corners } = kitchenRuns(units);
  const side = Math.max(widthOf(units, left), widthOf(units, right));
  const along = widthOf(units, back);
  const scale = {
    back: along > 0 ? Math.max(0.01, w - corners.length * deep) / along : 1,
    side: side > 0 ? Math.max(0.01, d - deep) / side : 1,
  };
  return units.map((unit, i) =>
    corners.includes(i)
      ? { ...unit, w: deep }
      : { ...unit, w: unit.w * (back.includes(i) ? scale.back : scale.side) },
  );
}

const count = (w: number): number => Math.max(1, Math.ceil(w / 0.65));

/** Doors next to each other, or drawers one above the other. */
const doorRow = (w: number, y: number, z: number, h: number): Part[] =>
  row(count(w), w, (x, each, i) =>
    opens(i % 2 ? "right" : "left", [box(x, y, z, each - 0.015, 0.025, h, "soft", 0)]),
  );

const flap = (w: number, y: number, z: number, h: number, oven: boolean): Part[] =>
  opens("flap", [
    box(0, y, z, w - 0.015, 0.025, h, oven ? "dark" : "soft", 0),
    box(0, y + 0.025, z + h * 0.88, w * 0.8, 0.025, 0.022, "metal", 0),
  ]);

/** One unit. Its back is at `-d / 2`, and it is in the middle of its width. */
function lowUnit(kind: KitchenUnitKind, w: number, d: number, top: number): Part[] {
  const under = top - 0.04;
  const front = d / 2 - 0.03;
  const from = 0.1;
  const high = under - from - 0.015;
  const worktop = as("top", [box(0, 0, under, w, d, 0.04, "wood", 0)]);
  const body = [
    box(0, -0.04, 0, w, d - 0.12, from, "dark", 0),
    box(0, -0.02, from, w, d - 0.05, under - from, "main", 0),
  ];
  switch (kind) {
    case "drawers":
      return [
        ...body,
        ...row(Math.max(1, Math.ceil(w / 1.2)), w, (x, each) =>
          times(3, (i) => {
            const h = high / 3;
            return opens("drawer", [
              box(x, front, from + i * h, each - 0.015, 0.025, h - 0.015, "soft", 0),
              box(x, front + 0.02, from + (i + 0.8) * h, each * 0.4, 0.02, 0.018, "metal", 0),
            ]);
          }),
        ),
        ...worktop,
      ];
    case "open":
      return [...shelves(w, d - 0.04, under, 2), ...worktop];
    case "sink":
      return [
        ...body,
        ...doorRow(w, front, from, high),
        ...worktop,
        ...sink(0, d * 0.06, top, Math.min(w * 0.86, 0.8), d * 0.56),
      ];
    case "hob":
      return [
        ...body,
        ...flap(w, front, from + high * 0.24, high * 0.76, true),
        ...opens("drawer", [box(0, front, from, w - 0.015, 0.025, high * 0.22, "soft", 0)]),
        ...worktop,
        ...hob(0, 0, top, Math.min(w - 0.03, 0.9), d * 0.8),
      ];
    case "dishwasher":
      return [...body, ...flap(w, front, from, high, false), ...worktop];
    case "washer":
      return [...machine(w - 0.02, d - 0.02, under), ...worktop];
    case "space":
      return worktop;
    case "corner":
      return [
        box(0, 0, 0, w - 0.08, d - 0.08, from, "dark", 0),
        box(-0.01, -0.01, from, w - 0.04, d - 0.04, under - from, "main", 0),
        ...worktop,
      ];
    default:
      return [...body, ...doorRow(w, front, from, high), ...worktop];
  }
}

function tallUnit(kind: KitchenUnitKind, w: number, d: number, h: number): Part[] {
  if (kind === "fridge") return fridge(w, d, Math.min(h, 2));
  const front = d / 2 - 0.03;
  const body = [
    box(0, -0.04, 0, w, d - 0.12, 0.08, "dark", 0),
    box(0, -0.02, 0.08, w, d - 0.05, h - 0.08, "main", 0),
  ];
  if (kind === "tall") {
    return [
      ...body,
      ...doorRow(w, front, 0.09, h * 0.56),
      ...doorRow(w, front, h * 0.56 + 0.105, h * 0.44 - 0.12),
    ];
  }
  return [
    ...body,
    ...opens("drawer", [box(0, front, 0.09, w - 0.015, 0.025, h * 0.27, "soft", 0)]),
    ...flap(w, front, h * 0.33, h * 0.26, true),
    ...flap(w, front, h * 0.6, h * 0.17, true),
    ...place(doorRow(w, front, h * 0.785, h * 0.205), 0, 0),
  ];
}

function aboveUnit({ kind, above }: KitchenUnit, w: number, d: number, h: number): Part[] {
  if (h < WALL_FROM + 0.2 || isTall({ kind })) return [];
  const back = -d / 2;
  const deep = Math.min(WALL_DEEP, d * 0.7);
  const high = h - WALL_FROM;
  if (above === "none" || (kind === "corner" && above === "hood")) return [];
  if (above === "hood") {
    const wide = Math.min(w, 0.9);
    return [
      box(0, back + 0.24, WALL_FROM + 0.1, wide, Math.min(0.48, d), 0.06, "metal", 0.01),
      box(0, back + 0.14, WALL_FROM + 0.16, 0.26, 0.26, high - 0.16, "metal", 0),
    ];
  }
  if (above === "shelf") {
    const board = (z: number): Part[] => [
      box(0, back + 0.13, z, w, 0.26, 0.03, "wood", 0),
      ...(kind === "corner" ? [box(w / 2 - 0.13, 0.13, z, 0.26, d - 0.26, 0.03, "wood", 0)] : []),
    ];
    return [WALL_FROM, WALL_FROM + high * 0.5].flatMap(board);
  }
  if (kind === "corner") {
    return [
      box(0, back + deep / 2, WALL_FROM, w, deep, high, "main", 0),
      box(w / 2 - deep / 2, deep / 2, WALL_FROM, deep, d - deep, high, "main", 0),
    ];
  }
  return place(cabinet(w, deep, high, 0.6), 0, back + deep / 2, 0, WALL_FROM);
}

/** So that one knows later which unit a door belongs to. */
function ofUnit(parts: readonly Part[], unit: number): Part[] {
  const doors = new Map<Door, Door>();
  return parts.map((p) => {
    if (!p.door) return p;
    const door = doors.get(p.door) ?? { ...p.door, unit };
    doors.set(p.door, door);
    return { ...p, door };
  });
}

export function kitchenParts(
  units: readonly KitchenUnit[],
  w: number,
  d: number,
  h: number,
): Part[] {
  const deep = depthOf(units, w, d);
  const fitted = fitUnits(units, w, d);
  const { left, back, right, corners } = kitchenRuns(units);
  const top = h > 1.2 ? WORKTOP : h;
  const make = (i: number): Part[] => {
    const unit = fitted[i]!;
    const parts = isTall(unit)
      ? tallUnit(unit.kind, unit.w, deep, h)
      : [...lowUnit(unit.kind, unit.w, deep, top), ...aboveUnit(unit, unit.w, deep, h)];
    return ofUnit(parts, i);
  };
  /** From one point on, unit after unit. */
  const run = (all: readonly number[], x: number, y: number, turn: number): Part[] => {
    let along = 0;
    const [dx, dy] = turn === 0 ? [1, 0] : [0, Math.sign(turn)];
    return all.flatMap((i) => {
      const middle = along + fitted[i]!.w / 2;
      along += fitted[i]!.w;
      return place(make(i), x + dx * middle, y + dy * middle, turn);
    });
  };
  const wall = -d / 2 + deep / 2;
  const [first, second] = corners;
  const [leftCorner, rightCorner] = second === undefined ? [undefined, first] : [first, second];
  return [
    ...run(left, -w / 2 + deep / 2, -d / 2 + deep + widthOf(fitted, left), -90),
    // The corner on the left is the one on the right, turned.
    ...(leftCorner === undefined ? [] : place(make(leftCorner), -w / 2 + deep / 2, wall, -90)),
    ...run(back, -w / 2 + (leftCorner === undefined ? 0 : deep), wall, 0),
    ...(rightCorner === undefined ? [] : place(make(rightCorner), w / 2 - deep / 2, wall)),
    ...run(right, w / 2 - deep / 2, -d / 2 + deep, 90),
  ];
}

const { w, d } = kitchenSize(START_KITCHEN, DEEP);

export const OWN_KITCHENS: readonly FurnitureType[] = [
  group("kitchen").wall(OWN_KITCHEN, [w, d, TALL], (...size) =>
    kitchenParts(START_KITCHEN, ...size),
  ),
];
