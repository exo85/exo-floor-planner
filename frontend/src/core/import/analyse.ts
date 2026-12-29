/** The first look at a drawing: how large it is, which layers are what, and what is on it. */
import type { Point } from "../types.ts";
import { boundsOf } from "../geometry/polygon.ts";
import { distance } from "../geometry/vec.ts";
import { chooseRoles, rate } from "./choose-layers.ts";
import { detectFloor } from "./detect.ts";
import { toPlanAxes, type Drawing, type RawDrawing, type Role } from "./drawing.ts";
import { floorTitle } from "./names.ts";
import { findParts, wallBounds, withMargin, type Part } from "./parts.ts";
import { METRES_PER_POINT, chooseUnit, dxfUnit, findScale, isHomeSize } from "./units.ts";

export interface NamedPart extends Part {
  /** A title next to it, for example "First floor". */
  readonly title: string | null;
}

export interface Analysis {
  readonly drawing: Drawing;
  readonly roles: readonly Role[];
  readonly parts: readonly NamedPart[];
}

/** Space around a part that belongs to it: open doors and texts, in metres. */
export const PART_MARGIN = 1.2;

/** @param unit `$INSUNITS` of a DXF file */
export function analyseDxf(raw: RawDrawing, unit: number | undefined): Analysis {
  const base = toPlanAxes(raw);
  const plain: Drawing = {
    ...base,
    metresPerUnit: 1,
    scaleSource: "none",
    scaleText: null,
    skipped: raw.skipped,
  };
  const known = plain.layers.map((l) => l.role);
  const measure = (roles: readonly Role[]): Drawing => {
    const { metresPerUnit, source } = chooseUnit(
      wallBounds(plain, roles) ?? plain.bounds,
      dxfUnit(unit),
    );
    return { ...plain, metresPerUnit, scaleSource: source };
  };
  let drawing = measure(known);
  let roles = chooseRoles(drawing, drawing.metresPerUnit);
  // Without the frame and the title, the size can say something else.
  const again = measure(roles);
  if (again.metresPerUnit !== drawing.metresPerUnit) {
    drawing = again;
    roles = chooseRoles(drawing, drawing.metresPerUnit);
  }
  return { drawing, roles, parts: partsOf(drawing, roles, drawing.metresPerUnit) };
}

const USUAL_SCALES = [100, 50, 75, 200, 25, 20];

export function analysePdf(raw: RawDrawing): Analysis {
  const plain: Drawing = {
    ...toPlanAxes(raw),
    metresPerUnit: METRES_PER_POINT * 100,
    scaleSource: "none",
    scaleText: null,
    skipped: raw.skipped,
  };
  const written = findScale(raw.texts.map((t) => t.text));
  if (written) {
    const metresPerUnit = METRES_PER_POINT * written.scale;
    const drawing: Drawing = {
      ...plain,
      metresPerUnit,
      scaleSource: "text",
      scaleText: written.text,
    };
    const roles = chooseRoles(drawing, metresPerUnit);
    const walls = wallBounds(drawing, roles);
    // The scale of a detail, or a page that was printed much smaller.
    if (!walls || isHomeSize(walls, metresPerUnit)) {
      return { drawing, roles, parts: partsOf(drawing, roles, metresPerUnit) };
    }
  }
  // Try the usual ones. Doors tell which one is right.
  let best: { drawing: Drawing; roles: readonly Role[]; score: number } | null = null;
  for (const scale of USUAL_SCALES) {
    const metresPerUnit = METRES_PER_POINT * scale;
    const drawing: Drawing = { ...plain, metresPerUnit, scaleSource: "guess" };
    const roles = chooseRoles(drawing, metresPerUnit);
    if (!roles.includes("walls")) continue;
    const found = detectFloor(drawing, { roles, metresPerUnit });
    const score = rate(found) + looksReal(found.floor);
    if (!best || score > best.score) best = { drawing, roles, score };
  }
  if (!best) return { drawing: plain, roles: plain.layers.map((l) => l.role), parts: [] };
  const { drawing, roles } = best;
  return { drawing, roles, parts: partsOf(drawing, roles, drawing.metresPerUnit) };
}

/** Doors are about 80 cm wide everywhere, and walls between 6 and 45 cm thick. */
function looksReal(floor: ReturnType<typeof detectFloor>["floor"]): number {
  const middle = (values: number[]): number | null =>
    values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? null;
  const door = middle(floor.openings.filter((o) => o.type === "door").map((o) => o.width));
  const wall = middle(floor.walls.map((w) => w.thickness));
  let score = 0;
  if (door !== null) score += door > 0.62 && door < 1.12 ? 8 : -4;
  if (wall !== null) score += wall > 0.055 && wall < 0.45 ? 2 : -2;
  const box = boundsOf(floor.walls.flatMap((w) => [w.a, w.b]));
  if (box) {
    // Like in `chooseUnit`: a home is about 11 m long.
    const size = Math.max(box.maxX - box.minX, box.maxY - box.minY);
    score -= Math.abs(Math.log(size / 11)) * 2;
  }
  return score;
}

/** The separate drawings with their titles. Called again when a person changes something. */
export function partsOf(
  drawing: Drawing,
  roles: readonly Role[],
  metresPerUnit: number,
): NamedPart[] {
  const parts = findParts(drawing, roles, metresPerUnit);
  const middle = (p: Part): Point => [
    (p.bounds.minX + p.bounds.maxX) / 2,
    (p.bounds.minY + p.bounds.maxY) / 2,
  ];
  // Every title belongs to the drawing that is closest to it.
  const near = parts.map((): Drawing["texts"][number][] => []);
  for (const text of drawing.texts) {
    let best = -1;
    let bestDistance = Infinity;
    parts.forEach((p, i) => {
      const box = withMargin(p.bounds, PART_MARGIN / metresPerUnit);
      const [x, y] = text.at;
      const dx = Math.max(box.minX - x, 0, x - box.maxX);
      const dy = Math.max(box.minY - y, 0, y - box.maxY);
      const far = Math.hypot(dx, dy) + distance(middle(p), text.at) * 1e-3;
      if (far < bestDistance) {
        bestDistance = far;
        best = i;
      }
    });
    near[best]?.push(text);
  }
  return parts.map((p, i) => ({ ...p, title: floorTitle(near[i]!) }));
}
