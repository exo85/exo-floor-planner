/** Finds the names of rooms among all the texts of a drawing. */
import type { Point } from "../types.ts";
import { pointInPolygon } from "../geometry/polygon.ts";

export interface PlacedText {
  readonly text: string;
  readonly at: Point;
  readonly height: number;
}

/** Sizes, areas and dimensions: "3.42 x 4.10", "12,5 m²", "width 90", "+0.00", "h=2.50". */
const NOT_A_NAME =
  /\d\s*(m²|m2|qm|m\b|cm|mm|ft|sq)|\d\s*[x×*]\s*\d|^[\s\d.,:;=+\-±/()'"°%]*$|^(width|depth|height|breite|tiefe|höhe|hoehe|largeur|breedte|larghezza|ancho|szer|area|fläche|scale|ma[sß]+stab)\b|^(ok|uk|rd|rfb|ffb|fok|bh|br|lh|dn|ok|okff)\b/i;

/** Letters for a machine or a cupboard: "D", "W1", "TV". But "WC" and "HWR" are rooms. */
const SHORT_ROOMS = new Set([
  "wc",
  "hwr",
  "bad",
  "hall",
  "bed",
  "spa",
  "gym",
  "k",
  "wz",
  "sz",
  "kz",
]);

export function isRoomName(text: string): boolean {
  const clean = text.trim();
  if (clean.length > 40 || NOT_A_NAME.test(clean)) return false;
  const letters = clean.replace(/[^\p{L}]/gu, "");
  if (letters.length >= 4) return true;
  return letters.length >= 2 && SHORT_ROOMS.has(letters.toLowerCase());
}

/** "LIVING ROOM" becomes "Living room". Short ones like "WC" stay. */
export function tidyName(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 3 || clean !== clean.toUpperCase()) return clean;
  const lower = clean.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * All names that are written inside an outline, the most important one first. Lines of one
 * label belong together: the first line is the name.
 */
export function namesInside(outline: readonly Point[], texts: readonly PlacedText[]): string[] {
  const inside = texts.filter((t) => isRoomName(t.text) && pointInPolygon(t.at, outline));
  if (inside.length === 0) return [];
  const largest = Math.max(...inside.map((t) => t.height));
  const names: string[] = [];
  for (const t of [...inside].sort((p, q) => q.height - p.height)) {
    // Remarks are written smaller than names.
    if (t.height < largest * 0.75) continue;
    const name = tidyName(t.text.split("\n")[0]!);
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

const simple = (name: string): string =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "");

/** An area of Home Assistant with the same name, whatever the spelling of small things. */
export function matchArea(
  name: string,
  areas: readonly { readonly area_id: string; readonly name: string }[],
): string | null {
  const wanted = simple(name);
  if (wanted.length < 2) return null;
  const exact = areas.find((a) => simple(a.name) === wanted);
  if (exact) return exact.area_id;
  if (wanted.length < 4) return null;
  // "Kitchen" and "Kitchen area". Only when there is exactly one.
  const similar = areas.filter((a) => {
    const other = simple(a.name);
    return other.length >= 4 && (other.startsWith(wanted) || wanted.startsWith(other));
  });
  return similar.length === 1 ? similar[0]!.area_id : null;
}

const FLOOR_WORDS =
  /floor|ground|upper|lower|basement|cellar|attic|loft|storey|level|geschoss|erdgeschoß|keller|\b[ukedo]g\b|\d\.\s?og|etage|étage|rez-de|sous-sol|combles|piano|seminterrato|mansarda|planta|sótano|ático|verdieping|begane|kelder|zolder|piętro|parter|piwnica|poddasze|patro|přízemí|sklep|podkroví|våning|etasje|kjeller/i;

/** The title of a floor, for example "Ground floor", from the largest text that says so. */
export function floorTitle(texts: readonly PlacedText[]): string | null {
  let best: PlacedText | null = null;
  for (const t of texts) {
    const words = t.text.trim();
    if (words.length > 40 || !FLOOR_WORDS.test(words) || !/\p{L}{2}/u.test(words)) continue;
    if (!best || t.height > best.height) best = t;
  }
  return best && tidyName(best.text.split("\n")[0]!);
}
