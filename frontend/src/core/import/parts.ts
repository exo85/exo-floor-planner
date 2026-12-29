/** Finds the separate drawings on one sheet, for example two floors next to each other. */
import type { Point } from "../types.ts";
import { boundsOf, type Bounds } from "../geometry/polygon.ts";
import type { Drawing, Role, Shape } from "./drawing.ts";

export interface Part {
  /** In units of the drawing. */
  readonly bounds: Bounds;
  /** Looks like a floor of a home, not like a detail or a frame. */
  readonly likely: boolean;
}

const touches = (a: Bounds, b: Bounds, gap: number): boolean =>
  a.minX - gap <= b.maxX &&
  b.minX - gap <= a.maxX &&
  a.minY - gap <= b.maxY &&
  b.minY - gap <= a.maxY;

const join = (a: Bounds, b: Bounds): Bounds => ({
  minX: Math.min(a.minX, b.minX),
  minY: Math.min(a.minY, b.minY),
  maxX: Math.max(a.maxX, b.maxX),
  maxY: Math.max(a.maxY, b.maxY),
});

const areaOf = (b: Bounds): number => (b.maxX - b.minX) * (b.maxY - b.minY);

/** The box around all wall lines, without anything else. */
export function wallBounds(drawing: Drawing, roles: readonly Role[]): Bounds | null {
  return boundsOf(
    (function* () {
      for (const s of drawing.shapes) if (roles[s.layer] === "walls") yield* s.points;
    })(),
  );
}

export function findParts(drawing: Drawing, roles: readonly Role[], metresPerUnit: number): Part[] {
  const shapes = drawing.shapes.filter((s) => {
    const role = roles[s.layer];
    return role === "walls" || role === "doors" || role === "windows";
  });
  // Two homes on one sheet are further apart than this. Doors and windows are bridged.
  const gap = 1.3 / metresPerUnit;
  let groups: { box: Bounds; walls: number }[] = [];
  for (const s of shapes) {
    const box = boxOf(s);
    if (!box) continue;
    const isWall = roles[s.layer] === "walls";
    let merged = { box, walls: isWall ? 1 : 0 };
    const rest: typeof groups = [];
    for (const g of groups) {
      if (touches(g.box, merged.box, gap)) {
        merged = { box: join(g.box, merged.box), walls: g.walls + merged.walls };
      } else rest.push(g);
    }
    groups = [...rest, merged];
  }
  // Joining makes boxes larger, so others can touch now.
  for (let changed = true; changed;) {
    changed = false;
    outer: for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const [a, b] = [groups[i]!, groups[j]!];
        if (!touches(a.box, b.box, gap)) continue;
        groups.splice(j, 1);
        groups[i] = { box: join(a.box, b.box), walls: a.walls + b.walls };
        changed = true;
        break outer;
      }
    }
  }
  const min = 2 / metresPerUnit;
  const homes = groups.filter(
    ({ box, walls }) => walls > 0 && box.maxX - box.minX > min && box.maxY - box.minY > min,
  );
  const largest = Math.max(0, ...homes.map((h) => areaOf(h.box)));
  // From left to right, then from top to bottom, as people read.
  return homes
    .map(({ box }) => ({ bounds: box, likely: areaOf(box) > largest * 0.35 }))
    .sort((p, q) => {
      const sameRow = p.bounds.minY < q.bounds.maxY && q.bounds.minY < p.bounds.maxY;
      return sameRow ? p.bounds.minX - q.bounds.minX : p.bounds.minY - q.bounds.minY;
    });
}

function boxOf(shape: Shape): Bounds | null {
  return boundsOf(shape.points as readonly Point[]);
}

/** With some space around it, so that door swings and texts are inside. */
export function withMargin(box: Bounds, margin: number): Bounds {
  return {
    minX: box.minX - margin,
    minY: box.minY - margin,
    maxX: box.maxX + margin,
    maxY: box.maxY + margin,
  };
}

/**
 * The area to read for every part: with some space for open doors and texts, but nothing of
 * the drawing next to it.
 */
export function cropsOf(parts: readonly Pick<Part, "bounds">[], margin: number): Bounds[] {
  return parts.map(({ bounds: a }, i) => {
    let space = margin;
    parts.forEach(({ bounds: b }, j) => {
      if (i === j) return;
      const dx = Math.max(a.minX - b.maxX, b.minX - a.maxX);
      const dy = Math.max(a.minY - b.maxY, b.minY - a.maxY);
      space = Math.min(space, Math.max(0, Math.max(dx, dy) / 2));
    });
    return withMargin(a, space);
  });
}
