/**
 * Finds furniture in a drawing. Blocks say with their name what they are. Loose lines are
 * recognised by their shape: four rings in a box are a hob, an oval next to a small box is a
 * toilet. What is only a guess is marked, so that a person looks at it.
 */
import { dot, normal, sub } from "../../geometry/vec.ts";
import type { Furniture, Point } from "../../types.ts";
import type { DrawnSymbol } from "../drawing.ts";
import { findBasins, findShowers, findToilets } from "./bathroom.ts";
import { Finder, type FinderInput } from "./finder.ts";
import { findClosets, findKitchens, isHob, type Fitting } from "./kitchen.ts";
import { pieceKinds, typeFor, type PieceKind } from "./names.ts";
import {
  findBeds,
  findNightstands,
  findRadiators,
  findSofas,
  findTables,
  guessTheRest,
  turnChairs,
} from "./rooms.ts";
import { boxAround, inBox, type Box, type Part } from "./shapes.ts";
import { findStairs } from "./stairs.ts";

export type { Part } from "./shapes.ts";

export interface FurnitureInput extends FinderInput {
  /** Blocks with a telling name. Their lines are not in `parts`. */
  readonly symbols: readonly (DrawnSymbol & { readonly parts: readonly Part[] })[];
}

export interface FoundFurniture {
  readonly furniture: readonly Furniture[];
  /** Ids of those that are only a guess. */
  readonly unsure: readonly string[];
}

interface Block {
  readonly kind: PieceKind;
  readonly type: string;
  readonly box: Box;
  readonly angle: number;
}

function isInCorner(p: Point, { center, u, long, short }: Box): boolean {
  const off = sub(p, center);
  return (
    Math.abs(dot(off, u)) > long / 2 - 0.12 && Math.abs(dot(off, normal(u))) > short / 2 - 0.12
  );
}

/** A block of a table often has its chairs with it. Then its corners are empty. */
function tableSet(box: Box, parts: readonly Part[]): string | null {
  if (box.short < 1.2) return null;
  const corner = parts.some(({ points }) => points.some((p) => isInCorner(p, box)));
  if (corner) return null;
  const isRound = parts.some(
    ({ closed, points }) => closed && points.length > 8 && (boxAround(points)?.short ?? 0) > 0.7,
  );
  if (isRound) return "round_set_4";
  return box.long < 1.9 ? "dining_set_4" : box.long < 2.5 ? "dining_set_6" : "dining_set_8";
}

/** Null when the size can not be right. Then only the lines of the block count. */
function readBlock({ name, angle, parts }: FurnitureInput["symbols"][number]): Block | null {
  const points = parts.flatMap((p) => [...p.points]);
  const box = boxAround(points, angle);
  if (!box) return null;
  for (const kind of pieceKinds(name)) {
    if (kind === "stairs") return null;
    const type =
      (kind === "table" ? tableSet(box, parts) : null) ?? typeFor(kind, box.long, box.short);
    if (type) return { kind, type, box, angle };
  }
  return null;
}

/** Puts blocks on the plan. Sinks and hobs wait for a counter around them. */
function placeBlocks(f: Finder, blocks: readonly Block[]): Fitting[] {
  const fittings: Fitting[] = [];
  for (const { kind, type, box, angle } of blocks) {
    if (kind === "sink" || kind === "stove") {
      fittings.push({ kind, box });
      continue;
    }
    // A basin in a cabinet, or a bathtub with a frame.
    const around = f
      .clear((b) => b.shape === "box" && b.long < box.long + 1.2 && inBox(box.center, b))
      .reverse()
      .find((b) => b.area >= box.long * box.short * 0.9 && typeFor(kind, b.long, b.short) !== null);
    if (around) f.use(around);
    f.stand(type, around ?? box, { angle });
  }
  return fittings;
}

/**
 * The lines of a PDF have no names. When there is a toilet or a basin among the ones with the
 * same look, all of them are probably furniture.
 */
function clearLayers(input: FinderInput): ReadonlySet<number> {
  const clear = new Set<number>();
  for (const layer of new Set(input.parts.filter((p) => p.vague).map((p) => p.layer))) {
    const parts = input.parts.filter((p) => p.layer === layer);
    if (parts.length > 5000) continue;
    const f = new Finder({ ...input, parts });
    findToilets(f);
    findBasins(f);
    if (f.furniture.length > 0 || f.free(isHob).length > 0) clear.add(layer);
  }
  return clear;
}

export function findFurniture({ symbols, ...input }: FurnitureInput): FoundFurniture {
  const read = symbols.map((symbol) => ({ symbol, block: readBlock(symbol) }));
  const all = [
    ...input.parts,
    ...read.flatMap(({ symbol, block }) => (block ? [] : [...symbol.parts])),
  ];
  const clear = clearLayers(input);
  const parts = all.map((p) => (p.vague && clear.has(p.layer) ? { ...p, vague: false } : p));

  const f = new Finder({ ...input, parts });
  const fittings = placeBlocks(
    f,
    read.flatMap(({ block }) => (block ? [block] : [])),
  );
  for (const { type, center, w, d, rotation, area } of findStairs(parts)) {
    f.useAll(
      ({ center: [x, y] }) => x > area.minX && x < area.maxX && y > area.minY && y < area.maxY,
    );
    f.add(type, center, { w, d }, rotation);
  }
  findToilets(f);
  findKitchens(f, fittings);
  findClosets(f);
  findBasins(f);
  findShowers(f);
  findRadiators(f);
  findBeds(f);
  findNightstands(f);
  findSofas(f);
  findTables(f);
  guessTheRest(f);
  turnChairs(f);
  f.lineUp();
  return { furniture: f.furniture, unsure: f.unsure };
}
