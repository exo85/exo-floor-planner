/** The wings of doors and windows: what opens on its own, side by side. */
import type { OpeningGeometry } from "./floor-geometry.ts";
import { pointOnWall } from "./geometry/walls.ts";
import type { Opening, Point, Wall, Wing, WingKind } from "./types.ts";

export interface WingShape {
  readonly kind: WingKind;
  /** Along the wall, in metres. */
  readonly from: number;
  readonly to: number;
  readonly hinge: Point;
  readonly latch: Point;
  /** To where it opens. */
  readonly swing: Point;
}

export interface ContactPlace {
  readonly entity: string;
  readonly at: Point;
}

/** Only what turns can have them. */
export const canHaveWings = ({ type }: Pick<Opening, "type">): boolean =>
  type === "door" || type === "window";

/** Its own list, or none: then it is one wing, with the hinge of the opening. */
export const ownWings = (opening: Opening): readonly Wing[] =>
  canHaveWings(opening) ? opening.wings : [];

/** At least one, from the end `a` of the wall to `b`. */
export function wingShapes(g: OpeningGeometry): WingShape[] {
  const { opening, wall, from, to, swing } = g;
  const wings = ownWings(opening);
  if (wings.length === 0) {
    return [{ kind: opening.hinge, from, to, hinge: g.hinge, latch: g.latch, swing }];
  }
  const all = wings.reduce((sum, w) => sum + w.share, 0);
  let start = from;
  let done = 0;
  return wings.map(({ kind, share }) => {
    done += share;
    const end = from + ((to - from) * done) / all;
    const [a, b] = [pointOnWall(wall, start), pointOnWall(wall, end)];
    const [hinge, latch] = kind === "right" ? [b, a] : [a, b];
    const shape: WingShape = { kind, from: start, to: end, hinge, latch, swing };
    start = end;
    return shape;
  });
}

/** Every sensor that tells whether something of it is open. */
export const contactsOf = (opening: Opening): string[] => [
  ...new Set(
    [opening.contact_entity, ...ownWings(opening).map((w) => w.contact_entity)].filter(
      (id) => id !== null,
    ),
  ),
];

/** Where each sensor is. */
export function contactPlaces(g: OpeningGeometry): ContactPlace[] {
  const { opening, wall, center } = g;
  const wings = ownWings(opening);
  const shapes = wingShapes(g);
  return contactsOf(opening).map((entity) => {
    const shape = shapes[wings.findIndex((w) => w.contact_entity === entity)];
    return {
      entity,
      at:
        shape && entity !== opening.contact_entity
          ? pointOnWall(wall, (shape.from + shape.to) / 2)
          : center,
    };
  });
}

/**
 * The wings of an opening that gets this many. Those that are there stay. New ones open from
 * the middle, as most windows do, and what is between them is fixed.
 */
export function setWings(opening: Opening, count: number): readonly Wing[] {
  if (count < 2) return [];
  const known = ownWings(opening);
  return Array.from({ length: count }, (_, i): Wing => {
    const kind = i === 0 ? "left" : i === count - 1 ? "right" : "fixed";
    return known[i] ?? { kind, share: 1, contact_entity: null };
  });
}

/** The narrowest wing that one can still see and tap, in metres. */
const NARROWEST = 0.1;

/** The width of one wing in metres. The others share what is left, as they did before. */
export function resizeWing(opening: Opening, index: number, metres: number): readonly Wing[] {
  const wings = ownWings(opening);
  const others = wings.reduce((sum, w, i) => (i === index ? sum : sum + w.share), 0);
  const smallest = Math.min(...wings.flatMap((w, i) => (i === index ? [] : [w.share])));
  // The narrowest of the others has to stay wide enough.
  const most = opening.width - (NARROWEST * others) / smallest;
  const width = Math.min(Math.max(metres, NARROWEST), Math.max(most, NARROWEST));
  const left = Math.max(opening.width - width, NARROWEST);
  const round = (n: number): number => Math.min(20, Math.max(0.05, Math.round(n * 1000) / 1000));
  return wings.map((w, i) => ({
    ...w,
    share: round(i === index ? width : (w.share * left) / others),
  }));
}

const OTHER_SIDE = { left: "right", right: "left", tilt: "tilt", fixed: "fixed" } as const;

/** Seen in a mirror: everything that was on the left is on the right. */
export const mirrored = (o: Opening): Pick<Opening, "hinge" | "wings"> => ({
  hinge: OTHER_SIDE[o.hinge],
  wings: o.wings.map((w) => ({ ...w, kind: OTHER_SIDE[w.kind] })).reverse(),
});

export type Side = "left" | "right" | "top" | "bottom";

/**
 * How people see wings on the plan: from the left, or from the top. A wall can also run the
 * other way, and nobody remembers how it was drawn.
 */
export function asSeen(
  { a, b }: Pick<Wall, "a" | "b">,
  count: number,
): { readonly sides: Readonly<Record<"left" | "right", Side>>; readonly order: readonly number[] } {
  const [x, y] = [b[0] - a[0], b[1] - a[1]];
  const isUpright = Math.abs(y) > Math.abs(x);
  const [first, last]: [Side, Side] = isUpright ? ["top", "bottom"] : ["left", "right"];
  const order = Array.from({ length: count }, (_, i) => i);
  return (isUpright ? y : x) < 0
    ? { sides: { left: last, right: first }, order: order.reverse() }
    : { sides: { left: first, right: last }, order };
}
