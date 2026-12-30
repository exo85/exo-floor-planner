/** Which parts of a piece belong together, so that they can have a colour of their own. */
import { isCloth } from "./rolled.ts";
import type { PartRole } from "../types.ts";
import type { FurnitureGroup, Part, Tone } from "./parts.ts";

/** Plants, cars and water have only one colour that makes sense. */
const WITHOUT: ReadonlySet<FurnitureGroup> = new Set([
  "roofs",
  "plants",
  "water",
  "fences",
  "vehicles",
  "building",
]);

/** What can be painted. Glass, a screen or a fire can not. */
const PAINTED: ReadonlySet<Tone> = new Set(["main", "soft", "wood", "white", "metal", "sand"]);

/** What one sits or lies on. A set with a table is none of these. */
const SEAT =
  /(sofa|chair|armchair_dining|stool|(?:^|[^k])bench|pouf|_bed|lounger|recliner|chesterfield|chaise.*|two_seater|ottoman|hammock|swing_seat|floor_cushion|sun_shell|daybed.*)$/;

/** Their boards are not what one would call a top, or their parts belong together. */
const PLAIN =
  /^(projector_screen|wall_toilet|whirlpool|infrared_cabin|plate_rack|spice_rack|guitar|picnic_blanket|walk_in_rack|shoe_rack|low_bookshelf|pizza_oven|dj_desk|record_player|fireplace)$/;

/** Outside there are lamps, houses for birds and so on. Only tables have a top there. */
const hasTop = (group: FurnitureGroup, type: string): boolean =>
  !SEAT.test(type) &&
  group !== "lamps" &&
  group !== "outdoor_lamps" &&
  (group !== "outdoor" || /table|garden_set|garden_lounge|kitchen/.test(type));

function frontRole(part: Part, isDoor: boolean): PartRole | null {
  if (isDoor) return PAINTED.has(part.tone) ? "front" : null;
  if (part.tone === "metal" || part.tone === "dark") return "handle";
  return PAINTED.has(part.tone) ? "front" : null;
}

/** A board over the whole piece. */
const coversAll = (p: Part, w: number, d: number, h: number): boolean =>
  p.shape !== "ball" &&
  !p.door &&
  p.turn % 90 === 0 &&
  p.h >= 0.015 &&
  p.h <= 0.09 &&
  p.w >= w * 0.9 &&
  p.d >= d * 0.86 &&
  p.z >= Math.max(0.2, h * 0.35);

export function withRoles(
  { group, type }: { readonly group: FurnitureGroup; readonly type: string },
  parts: readonly Part[],
  [w, d, h]: readonly [w: number, d: number, h: number],
): Part[] {
  if (WITHOUT.has(group) || PLAIN.test(type))
    return parts.map((p) => (p.role ? { ...p, role: null } : p));
  const seen = new Set<object>();
  let next = parts.map((p): Part => {
    if (p.role) return p;
    if (p.door) {
      if (isCloth(p.door.kind)) return p;
      const isDoor = !seen.has(p.door);
      seen.add(p.door);
      return { ...p, role: frontRole(p, isDoor) };
    }
    return p;
  });
  const hasDoors = next.some((p) => p.door);
  if (hasTop(group, type) && !next.some((p) => p.role === "top")) {
    // A shelf has many boards. None of them is its top.
    const boards = next.filter((p) => !p.role && coversAll(p, w, d, h));
    const top = boards.length <= 2 ? boards.reduce<Part | null>(higher, null) : null;
    if (top) next = next.map((p) => (p === top ? { ...p, role: "top" } : p));
  }
  const top = next.find((p) => p.role === "top");
  const largest = Math.max(w, d);
  return next.map((p): Part => {
    if (p.role || p.door || !PAINTED.has(p.tone)) return p;
    if (hasDoors) {
      // Large enough to be a side or a back, and not something that stands on it.
      const isBig = p.shape === "box" && Math.max(p.w, p.d, p.h) >= Math.min(largest, h) * 0.5;
      const isOn = top && p.z >= top.z && p.z < top.z + 0.35;
      return isBig && !isOn && p.tone !== "metal" ? { ...p, role: "body" } : p;
    }
    if (p.tone === "soft" && SEAT.test(type)) return { ...p, role: "cushion" };
    if (top && p.z + p.h <= top.z + 0.01 && p.tone !== "soft") {
      return { ...p, role: group === "kitchen" ? "body" : "legs" };
    }
    return p;
  });
}

const higher = (a: Part | null, b: Part): Part => (a && a.z >= b.z ? a : b);
