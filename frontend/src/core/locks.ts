/**
 * What is locked stays where it is, as it is, until somebody unlocks it. What belongs together is
 * locked as one: a group, or a fence, whose parts end at the same posts.
 */
import { isRun, wholeFence } from "./fences.ts";
import { isMovable, withGroups } from "./groups.ts";
import { sameRef, type ItemRef } from "./ops.ts";
import type { Floor } from "./types.ts";

/** These, and everything that is locked together with them. */
function together(floor: Floor, refs: readonly ItemRef[]): ItemRef[] {
  let all = [...refs];
  for (;;) {
    const posts = all.flatMap((ref): ItemRef[] => {
      const piece = ref.kind === "furniture" && floor.furniture.find((f) => f.id === ref.id);
      return piece && isRun(piece)
        ? wholeFence(floor, piece.id).map(({ id }) => ({ kind: "furniture", id }))
        : [];
    });
    const more = withGroups(floor, [...all, ...posts.filter((p) => !all.some(sameAs(p)))]);
    if (more.length === all.length) return all;
    all = more;
  }
}

const sameAs =
  (one: ItemRef) =>
  (other: ItemRef): boolean =>
    sameRef(one, other);

/** Only furniture and devices can be locked. */
export function isLocked(floor: Floor, ref: ItemRef): boolean {
  if (!isMovable(ref)) return false;
  return together(floor, [ref]).some(({ kind, id }) =>
    (kind === "furniture" ? floor.furniture : floor.devices).some((i) => i.id === id && i.locked),
  );
}

/** What of it can be moved, turned and deleted. */
export const freeOf = (floor: Floor, refs: readonly ItemRef[]): ItemRef[] =>
  refs.filter((ref) => !isLocked(floor, ref));

export function setLocked(floor: Floor, refs: readonly ItemRef[], locked: boolean): Floor {
  const chosen = together(floor, refs.filter(isMovable));
  const put = <T extends { readonly id: string; readonly locked: boolean }>(
    kind: ItemRef["kind"],
    items: readonly T[],
  ): readonly T[] =>
    items.map((i) => (chosen.some(sameAs({ kind, id: i.id })) ? { ...i, locked } : i));
  return {
    ...floor,
    furniture: put("furniture", floor.furniture),
    devices: put("device", floor.devices),
  };
}
