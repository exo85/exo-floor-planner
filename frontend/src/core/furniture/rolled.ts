/** Cloth that rolls or folds up: awnings, and the cloth of a pergola. */
import { rotate } from "../geometry/vec.ts";
import type { Door, DoorKind, Part } from "./parts.ts";

/** What is left of the cloth when it is rolled up, and when it is folded. */
const ROLL = 0.03;
const FOLD = 0.08;

export const isCloth = (kind: DoorKind): boolean => kind === "roll" || kind === "fold";

/** Where a point of the cloth is, from the wall to the front, and its height. */
type Motion = (y: number, z: number) => readonly [y: number, z: number];

/**
 * `parts` are drawn as they are when the cloth is out. `y` goes from the wall to the front, in
 * the direction and from the middle of the first part. `open` is 0 to 1.
 */
export function clothMotion(kind: DoorKind, parts: readonly Part[], open: number): Motion {
  const first = parts[0]!;
  const ends = parts.map((p) => {
    const y = rotate([p.x - first.x, p.y - first.y], -first.turn)[1];
    return [y - p.d / 2, y + p.d / 2] as const;
  });
  const back = Math.min(...ends.map(([from]) => from));
  const deep = Math.max(...ends.map(([, to]) => to)) - back;
  if (kind === "fold") {
    const out = Math.max(FOLD, open);
    const top = Math.max(...parts.map((p) => p.z + p.h + p.rise));
    return (y, z) => [back + (y - back) * out, top - (top - z) * out];
  }
  const out = Math.max(ROLL, open);
  // The first part is the whole cloth. Its front comes up to where its back is.
  return (y, z) => [
    back + (y - back) * out,
    z + first.rise * Math.min(1, (y - back) / deep) * (1 - out),
  ];
}

/** The same parts when all cloth is only so far out, 0 to 1. */
export function rolledIn(all: readonly Part[], open: number): Part[] {
  const cloths = new Map<Door, Part[]>();
  for (const part of all) {
    if (part.door && isCloth(part.door.kind)) {
      cloths.set(part.door, [...(cloths.get(part.door) ?? []), part]);
    }
  }
  const motions = new Map(
    [...cloths].map(([door, parts]) => [
      door,
      { first: parts[0]!, move: clothMotion(door.kind, parts, open) },
    ]),
  );
  return all.map((part) => {
    const motion = part.door && motions.get(part.door);
    if (!motion) return part;
    const { first, move } = motion;
    const [x, y] = rotate([part.x - first.x, part.y - first.y], -first.turn);
    const [from, high] = move(y - part.d / 2, part.z + part.rise);
    const [to, low] = move(y + part.d / 2, part.z);
    const [, top] = move(y + part.d / 2, part.z + part.h);
    // Rods and hems stay as thick as they are.
    const d = Math.max(Math.min(part.d, 0.03), to - from);
    const [px, py] = rotate([x, from + d / 2], first.turn);
    return {
      ...part,
      x: first.x + px,
      y: first.y + py,
      z: low,
      d,
      h: top - low,
      rise: Math.max(0, high - low),
    };
  });
}
