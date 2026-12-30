/** Finds out how large a drawing really is. */
import type { Bounds } from "../geometry/polygon.ts";
import type { ScaleSource } from "./drawing.ts";

/** `$INSUNITS` in a DXF file: metres per unit. */
const DXF_UNITS: Readonly<Record<number, number>> = {
  1: 0.0254, // inch
  2: 0.3048, // foot
  4: 0.001, // millimetre
  5: 0.01, // centimetre
  6: 1, // metre
  10: 0.9144, // yard
  14: 0.1, // decimetre
};

export const dxfUnit = (code: number | undefined): number | null =>
  code === undefined ? null : (DXF_UNITS[code] ?? null);

/** A point in a PDF, on paper. */
export const METRES_PER_POINT = 0.0254 / 72;

/** Finds "1:50", "M 1 : 100" or "Scale 1/75" in a text. */
export function findScale(texts: Iterable<string>): { text: string; scale: number } | null {
  let found: { text: string; scale: number; score: number } | null = null;
  for (const text of texts) {
    for (const match of text.matchAll(/(?:^|[^\d.,:])1\s*[:/]\s*(\d{2,4})(?![\d.,:])/g)) {
      const scale = Number(match[1]);
      if (scale < 10 || scale > 1000) continue;
      const usual = [20, 25, 50, 75, 100, 125, 150, 200, 250, 500].includes(scale) ? 1 : 0;
      const named =
        /scale|ma[sß]+stab|echelle|échelle|scala|escala|schaal|skala|měřítko|\bM\b/i.test(text)
          ? 2
          : 0;
      const score = usual + named;
      if (!found || score > found.score) found = { text: `1:${scale}`, scale, score };
    }
  }
  return found && { text: found.text, scale: found.scale };
}

/** A home, or one floor of it, is about this large. */
const possible = (metres: number): boolean => metres >= 2.5 && metres <= 120;

export const isHomeSize = (box: Bounds, metresPerUnit: number): boolean =>
  possible(Math.max(box.maxX - box.minX, box.maxY - box.minY) * metresPerUnit);

export function chooseUnit(
  walls: Bounds | null,
  fromFile: number | null,
): { metresPerUnit: number; source: ScaleSource } {
  const size = walls ? Math.max(walls.maxX - walls.minX, walls.maxY - walls.minY) : 0;
  if (fromFile !== null && (size === 0 || possible(size * fromFile))) {
    return { metresPerUnit: fromFile, source: "file" };
  }
  if (size === 0) return { metresPerUnit: 0.001, source: "none" };
  // Take the unit that makes it most like a home. 11 m is a normal length.
  let best = 0.001;
  let bestScore = Infinity;
  for (const unit of [0.001, 0.01, 1, 0.0254, 0.3048]) {
    // Inches and feet are rare without saying so.
    const rare = unit === 0.0254 || unit === 0.3048 ? 0.8 : 0;
    const score = Math.abs(Math.log((size * unit) / 11)) + rare;
    if (score < bestScore) {
      best = unit;
      bestScore = score;
    }
  }
  return { metresPerUnit: best, source: "guess" };
}
