/** Who sees what. The server decides it (`rights.py`), the editor only writes it down. */
import type { ItemKind, ItemRef } from "./ops.ts";
import type { Floor, Plan, SeenBy } from "./types.ts";

/** What can be for some people only. A wall, a hole and a cable are for everybody. */
const LISTS = {
  room: "rooms",
  ground: "grounds",
  opening: "openings",
  furniture: "furniture",
  device: "devices",
} as const satisfies Partial<Record<ItemKind, keyof Floor>>;
type Kind = keyof typeof LISTS;
type List = (typeof LISTS)[Kind];
const ALL = Object.values(LISTS);

const isKind = (kind: ItemKind): kind is Kind => kind in LISTS;

function changeLists(
  floor: Floor,
  seen: (list: List, item: { readonly id: string; readonly seen_by: SeenBy }) => SeenBy,
): Floor {
  const lists = ALL.map((list) => [
    list,
    floor[list].map((item) => ({ ...item, seen_by: seen(list, item) })),
  ]);
  return { ...floor, ...(Object.fromEntries(lists) as Pick<Floor, List>) };
}

/** Which of the selected things can be for some people only, and who sees each of them now. */
export const seenOf = (floor: Floor, refs: readonly ItemRef[]): SeenBy[] =>
  refs.flatMap(({ kind, id }) => {
    if (!isKind(kind)) return [];
    const item = floor[LISTS[kind]].find((i) => i.id === id);
    return item ? [item.seen_by] : [];
  });

export function setSeen(floor: Floor, refs: readonly ItemRef[], seen_by: SeenBy): Floor {
  const chosen = new Set(
    refs.flatMap(({ kind, id }) => (isKind(kind) ? [`${LISTS[kind]} ${id}`] : [])),
  );
  return changeLists(floor, (list, item) =>
    chosen.has(`${list} ${item.id}`) ? seen_by : item.seen_by,
  );
}

/**
 * The new plan with the rights of the old one. For an older version: what is hidden now must not
 * come back by accident. The server does the same for editors who are no administrators.
 */
export function keepRights(old: Plan, plan: Plan): Plan {
  const here = new Map<string, SeenBy>();
  // What was moved to another floor keeps its id.
  const anywhere = new Map<string, SeenBy>();
  for (const floor of old.floors) {
    for (const list of ALL) {
      for (const { id, seen_by } of floor[list]) {
        here.set(`${floor.id} ${list} ${id}`, seen_by);
        if (seen_by) anywhere.set(`${list} ${id}`, seen_by);
      }
    }
  }
  const first = (...found: (SeenBy | undefined)[]): SeenBy =>
    found.find((seen) => seen !== undefined) ?? null;
  return {
    ...plan,
    rights: old.rights,
    floors: plan.floors.map((floor) => ({
      ...changeLists(floor, (list, item) =>
        first(
          here.get(`${floor.id} ${list} ${item.id}`),
          anywhere.get(`${list} ${item.id}`),
          item.seen_by,
        ),
      ),
      seen_by: first(old.floors.find((f) => f.id === floor.id)?.seen_by, floor.seen_by),
    })),
  };
}
