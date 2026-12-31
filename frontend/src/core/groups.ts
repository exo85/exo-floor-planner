/**
 * Things that belong together: a table with its chairs and its lamp. All members have the same
 * `group`. One that is alone, because the others are gone, counts as none.
 */
import { add, normalizeDegrees, rotate, roundPoint, sub } from "./geometry/vec.ts";
import { idMaker } from "./ids.ts";
import type { ItemRef } from "./ops.ts";
import type { Device, Floor, Furniture, Point } from "./types.ts";

type Member = Furniture | Device;
type MemberKind = "furniture" | "device";

/** What can be in a group, and what can turn together with others. */
export const isMovable = (ref: ItemRef): ref is ItemRef & { readonly kind: MemberKind } =>
  ref.kind === "furniture" || ref.kind === "device";

const itemOf = (floor: Floor, ref: ItemRef): Member | undefined =>
  ref.kind === "furniture"
    ? floor.furniture.find((f) => f.id === ref.id)
    : ref.kind === "device"
      ? floor.devices.find((d) => d.id === ref.id)
      : undefined;

function membersOf(floor: Floor, group: string): ItemRef[] {
  const inGroup = (kind: MemberKind, items: readonly Member[]): ItemRef[] =>
    items.filter((i) => i.group === group).map(({ id }) => ({ kind, id }));
  return [...inGroup("furniture", floor.furniture), ...inGroup("device", floor.devices)];
}

export function groupOf(floor: Floor, ref: ItemRef): string | null {
  const group = itemOf(floor, ref)?.group ?? null;
  return group !== null && membersOf(floor, group).length > 1 ? group : null;
}

/** The same things, and whatever is in a group with them. */
export function withGroups(floor: Floor, refs: readonly ItemRef[]): ItemRef[] {
  const all = new Map(refs.map((ref) => [`${ref.kind} ${ref.id}`, ref]));
  for (const group of new Set(refs.map((ref) => groupOf(floor, ref)))) {
    if (group === null) continue;
    for (const ref of membersOf(floor, group)) {
      const key = `${ref.kind} ${ref.id}`;
      if (!all.has(key)) all.set(key, ref);
    }
  }
  return [...all.values()];
}

/** Walls and rooms belong to the house. And what is a group already does not become one again. */
export function canGroup(floor: Floor, refs: readonly ItemRef[]): boolean {
  if (refs.length < 2 || !refs.every(isMovable)) return false;
  const groups = new Set(refs.map((ref) => groupOf(floor, ref)));
  return groups.size > 1 || groups.has(null);
}

function setGroup(floor: Floor, refs: readonly ItemRef[], group: string | null): Floor {
  const chosen = new Set(refs.map((ref) => `${ref.kind} ${ref.id}`));
  const put = <T extends Member>(kind: MemberKind, items: readonly T[]): readonly T[] =>
    items.map((i) => (chosen.has(`${kind} ${i.id}`) ? { ...i, group } : i));
  return {
    ...floor,
    furniture: put("furniture", floor.furniture),
    devices: put("device", floor.devices),
  };
}

/** Group ids that are in use on this floor, as `idMaker` wants them. */
export const groupsOn = (floor: Floor): { id: string }[] =>
  [...floor.furniture, ...floor.devices].flatMap(({ group }) => (group ? [{ id: group }] : []));

export const groupItems = (floor: Floor, refs: readonly ItemRef[]): Floor =>
  setGroup(floor, refs, idMaker("k", groupsOn(floor))());

export const ungroupItems = (floor: Floor, refs: readonly ItemRef[]): Floor =>
  setGroup(floor, refs, null);

/** New groups for copies. The copy of a single member belongs to none. */
export function renewGroups(
  floor: Floor,
  copies: readonly Member[],
): (group: string | null) => string | null {
  const next = idMaker("k", groupsOn(floor));
  const ids = new Map<string, string>();
  for (const { group } of copies) {
    if (group === null || ids.has(group)) continue;
    if (copies.filter((c) => c.group === group).length > 1) ids.set(group, next());
  }
  return (group) => (group === null ? null : (ids.get(group) ?? null));
}

/** Around it, several things turn. It stays the same however often they do. */
export function middleOf(floor: Floor, refs: readonly ItemRef[]): Point | null {
  const items = refs.flatMap((ref) => itemOf(floor, ref) ?? []);
  if (items.length === 0) return null;
  const sum = items.reduce((all, { x, y }) => add(all, [x, y]), [0, 0] as Point);
  return [sum[0] / items.length, sum[1] / items.length];
}

/** Clockwise, around the middle of all of them. */
export function turnItems(floor: Floor, refs: readonly ItemRef[], degrees: number): Floor {
  const center = middleOf(floor, refs);
  if (!center) return floor;
  const has = (kind: MemberKind, id: string): boolean =>
    refs.some((r) => r.kind === kind && r.id === id);
  const moved = ({ x, y }: Member): { x: number; y: number } => {
    const [nx, ny] = roundPoint(add(center, rotate(sub([x, y], center), degrees)));
    return { x: nx, y: ny };
  };
  const turned = (v: number): number => normalizeDegrees(v + degrees);
  return {
    ...floor,
    furniture: floor.furniture.map((f) =>
      has("furniture", f.id) ? { ...f, ...moved(f), rotation: turned(f.rotation) } : f,
    ),
    devices: floor.devices.map((d) =>
      has("device", d.id)
        ? {
            ...d,
            ...moved(d),
            camera: d.camera && { ...d.camera, direction: turned(d.camera.direction) },
          }
        : d,
    ),
  };
}
