/**
 * Fronts of cabinets with as many doors and drawers as somebody wants. They take the place of
 * those that a piece usually has, and look like them.
 */
import type { DrawerPlace } from "../types.ts";
import { box, opens, place, type DoorKind, type Part } from "./parts.ts";

export interface FrontChoice {
  readonly doors: number | null;
  readonly drawers: number | null;
  readonly drawers_at: DrawerPlace | null;
}

interface FrontRule {
  /** Only what is near the floor. The cabinets on the wall above it stay. */
  readonly low?: true;
  /** Doors that already have a handle belong to something else, such as a tall cabinet. */
  readonly bare?: true;
  /** Too low for doors, or under a bed. */
  readonly onlyDrawers?: true;
  /** One opens it without handles. */
  readonly plain?: true;
}

/** Pieces that can have another number. For all others it would be wrong, such as a fridge. */
export const FRONTS: Readonly<Record<string, FrontRule>> = {
  display_cabinet: {},
  sideboard: {},
  aquarium: {},
  console_table: { onlyDrawers: true },
  tv_board: {},
  media_wall: { low: true },
  bar_cabinet: {},
  china_cabinet: { low: true },
  filing_cabinet: {},
  drawer_unit: {},
  wardrobe: {},
  sliding_wardrobe: { plain: true },
  mirror_wardrobe: { plain: true },
  dresser: {},
  tall_dresser: {},
  nightstand: {},
  storage_bed: { onlyDrawers: true },
  changing_table: {},
  kids_desk: { onlyDrawers: true },
  kitchen_counter: {},
  kitchen_sink: {},
  hob_counter: {},
  kitchen_island: {},
  wall_cabinet: {},
  tall_cabinet: {},
  coffee_counter: {},
  kitchen_row: { low: true, bare: true },
  kitchen_l: { low: true },
  kitchen_u: { low: true },
  kitchenette: { low: true },
  handleless_counter: { plain: true },
  country_counter: {},
  stone_counter: {},
  stone_island: {},
  island_with_sink: {},
  island_with_hob: {},
  island_with_table: {},
  farmhouse_sink: {},
  round_sink: {},
  gas_hob_counter: {},
  downdraft_hob: {},
  drawer_counter: {},
  double_sink: {},
  kitchen_dresser: {},
  glass_wall_cabinet: {},
  pantry: {},
  washbasin: {},
  double_washbasin: {},
  vanity_unit: {},
  bathroom_cabinet: {},
  mirror_cabinet: {},
  linen_cabinet: {},
  tool_cabinet: {},
  broom_closet: {},
  terrarium: {},
  outdoor_kitchen: {},
};

const KINDS: ReadonlySet<DoorKind> = new Set([
  "left",
  "right",
  "drawer",
  "slide_left",
  "slide_right",
]);

/** The doors and drawers that can have another number. The first part of each is the door. */
export function frontDoors(type: string, parts: readonly Part[]): (readonly Part[])[] {
  const rule = FRONTS[type];
  if (!rule) return [];
  const groups = new Map<object, Part[]>();
  for (const part of parts) {
    if (!part.door || !KINDS.has(part.door.kind)) continue;
    const group = groups.get(part.door);
    if (group) group.push(part);
    else groups.set(part.door, [part]);
  }
  const all = [...groups.values()];
  const chosen = all.filter(([door]) => door!.door!.chosen);
  if (chosen.length > 0) return chosen;
  return all.filter(
    (group) => !(rule.low && group[0]!.z > 0.3) && !(rule.bare && group.length > 1),
  );
}

/** Space between two doors. */
const GAP = 0.02;

interface Rect {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
}

/** `count` equal pieces side by side. */
const columns = ({ x, z, w, h }: Rect, count: number): Rect[] =>
  Array.from({ length: count }, (_, i) => ({ x: x + (i * w) / count, z, w: w / count, h }));

/** `count` equal pieces one above the other, the highest first. */
const levels = ({ x, z, w, h }: Rect, count: number): Rect[] =>
  Array.from({ length: count }, (_, i) => ({
    x,
    z: z + ((count - 1 - i) * h) / count,
    w,
    h: h / count,
  }));

/** Drawers in levels, with up to `across` next to each other. */
function drawerCells(at: Rect, count: number, across: number): Rect[] {
  const rows = Math.ceil(count / across);
  return levels(at, rows).flatMap((level, i) => {
    // When they can not be shared out evenly, the upper levels have one more.
    const here = Math.floor(count / rows) + (i < count % rows ? 1 : 0);
    return columns(level, here);
  });
}

/** How many drawers next to each other look best: each about three times as wide as high. */
function bestAcross({ w, h }: Rect, count: number): number {
  let [best, least] = [1, Infinity];
  for (let across = 1; across <= count; across++) {
    const shape = w / across / (h / Math.ceil(count / across));
    const wrong = Math.abs(Math.log(shape / 3)) + (count % across ? 0.4 : 0);
    if (wrong < least) [best, least] = [across, wrong];
  }
  return best;
}

/** Shares out the front. */
function layout(
  at: Rect,
  doors: number,
  drawers: number,
  where: DrawerPlace | null,
): { doors: Rect[]; drawers: Rect[] } {
  if (drawers === 0) return { doors: columns(at, doors), drawers: [] };
  if (doors === 0) return { doors: [], drawers: drawerCells(at, drawers, bestAcross(at, drawers)) };
  // Nobody wants to look into a drawer from below.
  const place = where ?? (at.h > 1.2 ? "below" : "above");
  const { x, z, w, h } = at;
  if (place === "left" || place === "right") {
    const wide = Math.min(w / 2, w / (doors + 1));
    const [left, right] = place === "left" ? [wide, w - wide] : [w - wide, wide];
    const parts = [
      { x, z, w: left, h },
      { x: x + left, z, w: right, h },
    ] as const;
    const [mine, others] = place === "left" ? parts : [parts[1], parts[0]];
    return { doors: columns(others, doors), drawers: levels(mine, drawers) };
  }
  const across = Math.min(drawers, Math.max(doors, 1));
  const rows = Math.ceil(drawers / across);
  const high = Math.min(h * 0.65, rows * Math.min(0.24, h * 0.3));
  const below = place === "below";
  return {
    doors: columns({ x, z: below ? z + high : z, w, h: h - high }, doors),
    drawers: drawerCells({ x, z: below ? z : z + h - high, w, h: high }, drawers, across),
  };
}

/** A door like another one, in another size. What is made of metal does not grow with it. */
function like(model: readonly Part[], { x, z, w, h }: Rect): Part[] {
  const [door, ...on] = model as [Part, ...Part[]];
  const [cx, wide, high] = [x + w / 2, w - GAP, h - GAP];
  const [sx, sz] = [wide / door.w, high / door.h];
  return [
    { ...door, x: cx, z: z + GAP / 2, w: wide, h: high },
    ...on.map((p) => {
      const isHandle = p.tone === "metal" || p.tone === "dark";
      const [pw, ph] = isHandle
        ? [Math.min(p.w, p.w * sx), Math.min(p.h, p.h * sz)]
        : [p.w * sx, p.h * sz];
      const middle = (p.z + p.h / 2 - door.z) * sz;
      return {
        ...p,
        x: cx + (p.x - door.x) * sx,
        z: z + GAP / 2 + middle - ph / 2,
        w: pw,
        h: ph,
      };
    }),
  ];
}

const hasHandle = (group: readonly Part[]): boolean =>
  group.some((p, i) => i > 0 && (p.tone === "metal" || p.tone === "dark"));

/** Glass and mirrors are only for doors. */
const SEEN_THROUGH = new Set(["glass", "water"]);

export function withFront(
  type: string,
  all: Part[],
  { doors, drawers, drawers_at }: FrontChoice,
): Part[] {
  const usual = frontDoors(type, all);
  if (usual.length === 0) return all;
  const { onlyDrawers, plain } = FRONTS[type]!;
  // The front of an island can be at its back. Everything is made for one that looks down.
  const turn = usual[0]![0]!.turn;
  const models = usual.map((group) => place(group, 0, 0, -turn));
  const boxes = models.map(([door]) => door!);
  const [left, low] = [
    Math.min(...boxes.map((p) => p.x - p.w / 2)),
    Math.min(...boxes.map((p) => p.z)),
  ];
  const at: Rect = {
    x: left - GAP / 2,
    z: low - GAP / 2,
    w: Math.max(...boxes.map((p) => p.x + p.w / 2)) - left + GAP,
    h: Math.max(...boxes.map((p) => p.z + p.h)) - low + GAP,
  };
  const isDrawer = (group: readonly Part[]): boolean => group[0]!.door!.kind === "drawer";
  const [usualDrawers, usualDoors] = [models.filter(isDrawer), models.filter((g) => !isDrawer(g))];
  const cells = layout(
    at,
    onlyDrawers ? 0 : (doors ?? usualDoors.length),
    drawers ?? usualDrawers.length,
    drawers_at,
  );
  const inside = models[0]![0]!.door!.inside;

  const doorAt = (cell: Rect, i: number): Part[] => {
    const own = usualDoors[i % Math.max(1, usualDoors.length)];
    const [first] = own ?? usualDrawers[0]!;
    const slides = first!.door!.kind.startsWith("slide");
    // Two doors next to each other open away from each other. The last of an odd number
    // has its hinges at the right side.
    const right = i % 2 === 1 || (i > 0 && i === cells.doors.length - 1);
    const kind: DoorKind = slides
      ? i === 0
        ? "slide_right"
        : "slide_left"
      : right
        ? "right"
        : "left";
    const parts = like(own ?? [first!], cell).map((p) =>
      // Handles are on the other side of the hinges.
      own && kind !== own[0]!.door!.kind && !slides
        ? { ...p, x: 2 * (cell.x + cell.w / 2) - p.x }
        : p,
    );
    const [door] = parts as [Part];
    const long = Math.min(0.5, door.h * 0.35);
    const side = kind === "left" ? 1 : -1;
    // High up one reaches for the lower end of a handle, and low down for the upper one.
    const handle = box(
      door.x + side * (door.w / 2 - Math.min(0.05, door.w * 0.2)),
      door.y + door.d / 2 + 0.01,
      door.z + (door.h - long) * (door.h > 1.2 ? 0.45 : low > 1 ? 0.15 : 0.8),
      0.02,
      0.02,
      long,
      "metal",
      0,
    );
    const withHandle = plain || hasHandle(parts) ? parts : [...parts, handle];
    return opens(kind, withHandle, first!.door!.inside, true);
  };

  const drawerAt = (cell: Rect, i: number): Part[] => {
    const own = usualDrawers[i % Math.max(1, usualDrawers.length)];
    const [first] = own ?? usualDoors[0]!;
    const model = own ?? [
      { ...first!, tone: SEEN_THROUGH.has(first!.tone) ? "soft" : first!.tone },
    ];
    const parts = like(model, cell);
    const [door] = parts as [Part];
    const handle = box(
      door.x,
      door.y + door.d / 2 + 0.01,
      door.z + door.h * 0.55,
      Math.min(0.4, door.w * 0.4),
      0.02,
      0.02,
      "metal",
      0,
    );
    const withHandle = plain || hasHandle(parts) ? parts : [...parts, handle];
    return opens("drawer", withHandle, inside, true);
  };

  const gone = new Set(usual.flat());
  const made = [...cells.doors.flatMap(doorAt), ...cells.drawers.flatMap(drawerAt)];
  return [...all.filter((p) => !gone.has(p)), ...place(made, 0, 0, turn)];
}
