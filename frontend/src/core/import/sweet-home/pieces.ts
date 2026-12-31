/** Which piece of our furniture is meant by a piece of a home. */
import { ATTIC_LADDER } from "../../furniture/hatch.ts";
import { addFurniture } from "../../ops.ts";
import { FURNITURE, furnitureType } from "../../furniture.ts";
import type { Floor } from "../../types.ts";
import { pieceKinds, typeFor } from "../furniture/names.ts";
import { clamp, colorOf, degrees, metres, nameOf } from "./values.ts";
import type { XmlElement } from "./xml.ts";

/** Names in the user's language, in small letters, and their pieces. */
export type PieceNames = ReadonlyMap<string, string>;

const simple = (name: string): string => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const byId = new Map(FURNITURE.map(({ type }) => [simple(type), type]));

/** More exact than a kind, and lamps. The first one that fits counts. */
const WORDS: readonly (readonly [string, RegExp])[] = [
  ["office_chair", /office ?chair|b(ü|ue)rostuhl|kontorsstol|krzes[lł]o biurowe|chaise de bureau/i],
  ["spiral_stairs", /spiral|wendeltreppe|colima[cç]on|kr[eę]con/i],
  ["bunk_bed", /bunk|etagenbett|superpos|v[aå]ningss[aä]ng|pi[eę]trow/i],
  ["corner_sofa", /corner ?sofa|ecksofa|h[oö]rnsoffa|naro[zż]n/i],
  ["floor_lamp", /floor ?(lamp|light|uplight)|stehl|lampadaire|golvlamp|pod[lł]ogow/i],
  ["wall_lamp", /wall ?(lamp|light|uplight)|wandl|applique|v[aä]gglamp|kinkiet/i],
  ["pendant_lamp", /pendant|hanging ?lamp|h[aä]ngel|suspension|wisz[aą]c/i],
  ["table_lamp", /(table|desk|bedside|work) ?(lamp|light)|tischl|bordslamp|biurkow|lampe de/i],
  ["recessed_spot", /spot|halogen/i],
  ["ceiling_lamp", /ceiling ?(lamp|light)|deckenl|plafon|taklamp|sufitow/i],
  ["ceiling_fan", /ceiling ?fan/i],
  ["microwave", /micro/i],
  ["hood", /hood|dunstabzug|hotte|okap|fl[aä]kt/i],
  ["oven_tower", /oven|backofen|\bfour\b|ugn|piekarnik/i],
  ["laptop", /laptop|notebook/i],
  ["computer", /computer|\bpc\b|desktop/i],
  ["bath_mirror", /mirror|spiegel|miroir|spegel|lustro/i],
  ["curtain", /curtain|vorhang|gardine|rideau|gardin|zas[lł]on|blind/i],
  ["picture", /picture|painting|\bframe\b|gem[aä]lde|tableau|tavla|obraz/i],
  ["column", /column|s[aä]ule|colonne|kolumna|pelare/i],
  ["pillar", /pillar|post\b/i],
  ["bench", /bench|bank\b|\bbanc\b|[lł]awka/i],
  ["bush", /bush|shrub|strauch|buisson|krzew|buske/i],
  ["bicycle", /bicycle|bike|fahrrad|v[eé]lo|rower|cykel/i],
  ["wall_clock", /clock|uhr\b|horloge|zegar|klocka/i],
  ["aquarium", /aquarium|akwarium|akvarium/i],
  ["wall_cabinet", /upper ?cabinet|wall ?cabinet|h[aä]ngeschrank|v[aä]ggsk[aå]p/i],
  ["parasol", /parasol|sonnenschirm|umbrella/i],
  ["bin", /trash|waste|\bbin\b|m[uü]lleimer|poubelle/i],
];

function typeOf(e: XmlElement, w: number, d: number, names: PieceNames): string | null {
  const name = nameOf(e);
  const catalog = (e.attributes["catalogId"] ?? "").replace(/^.*#/, "");
  const known =
    names.get(name.toLowerCase()) ?? byId.get(simple(catalog)) ?? byId.get(simple(name));
  if (known) return known;
  // First what people see. The id in the catalogue stays when somebody gives it another name.
  for (const words of [name, catalog.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")]) {
    const word = WORDS.find(([, pattern]) => pattern.test(words))?.[0];
    if (word) return word;
    for (const kind of pieceKinds(words)) {
      const type = typeFor(kind, w, d);
      if (type) return type;
    }
  }
  if (e.attributes["staircaseCutOutShape"]) return "stairs";
  if (e.name !== "light") return null;
  return (metres(e, "elevation") ?? 0) > 1.6 ? "ceiling_lamp" : "table_lamp";
}

/** Null when we have nothing like it. */
export function placePiece(floor: Floor, e: XmlElement, names: PieceNames): Floor | null {
  const [x, y, w, d] = ["x", "y", "width", "depth"].map((n) => metres(e, n));
  if (x == null || y == null || w == null || d == null || w < 0.01 || d < 0.01) return null;
  const type = typeOf(e, w, d, names);
  if (!type || !furnitureType(type) || type === ATTIC_LADDER) return null;
  return addFurniture(floor, type, [x, y], degrees(e, "angle"), {
    w: Math.min(100, w),
    d: Math.min(100, d),
    h: clamp(metres(e, "height") ?? 0, 0.01, 100),
    z: clamp(metres(e, "elevation") ?? 0, 0, 100),
    color: colorOf(e, "color"),
  }).floor;
}
