/** What the editor does with the units of a kitchen. */
import { furnitureParts } from "./furniture.ts";
import {
  DEEP,
  START_KITCHEN,
  TALL,
  WORKTOP,
  fitUnits,
  isHigh,
  kitchenSize,
} from "./furniture/own-kitchen.ts";
import { rotate, roundMm, roundPoint } from "./geometry/vec.ts";
import { doorsOf } from "./piece-doors.ts";
import { MOST_UNITS, UNIT_WIDTH, type Furniture, type KitchenUnit } from "./types.ts";

export { START_KITCHEN, isTall } from "./furniture/own-kitchen.ts";

const isCorner = (u: KitchenUnit): boolean => u.kind === "corner";
const corners = (units: readonly KitchenUnit[]): number => units.filter(isCorner).length;

/** The units with the width that they have on the plan. */
export const unitsOf = (f: Furniture): KitchenUnit[] =>
  fitUnits(f.units ?? START_KITCHEN, f.w, f.d).map((u) => ({ ...u, w: roundMm(u.w) }));

/**
 * The same kitchen with other units. It gets the size of them, and its corner on the left at the
 * wall stays where it is. `from` tells which unit it was before, so that sensors stay at their
 * doors.
 */
export function changeUnits(
  f: Furniture,
  units: readonly KitchenUnit[],
  from: readonly (number | null)[] = units.map(() => null),
): Partial<Furniture> {
  const wasStraight = corners(f.units ?? START_KITCHEN) === 0;
  const deep = corners(units) === 0 && wasStraight ? f.d : DEEP;
  const size = kitchenSize(units, deep);
  const [w, d] = [roundMm(size.w), roundMm(size.d)];
  const h = units.some(isHigh) ? (f.h > 1.4 ? f.h : TALL) : f.h > 1.2 ? WORKTOP : f.h;
  const [dx, dy] = rotate([(w - f.w) / 2, (d - f.d) / 2], f.rotation);
  const [x, y] = roundPoint([f.x + dx, f.y + dy]);
  const patch = { units, w, d, h, x, y };
  if (!f.door_entities.some(Boolean)) return patch;

  // The third door of a unit is still its third door.
  const known = new Map<string, string>();
  const eachDoor = (piece: Furniture, visit: (unit: number, door: number, i: number) => void) => {
    const seen = new Map<number, number>();
    doorsOf(furnitureParts(piece)).forEach(({ unit = -1 }, i) => {
      const door = seen.get(unit) ?? 0;
      seen.set(unit, door + 1);
      visit(unit, door, i);
    });
  };
  eachDoor(f, (unit, door, i) => {
    const sensor = f.door_entities[i];
    if (sensor) known.set(`${unit}:${door}`, sensor);
  });
  const door_entities: (string | null)[] = [];
  eachDoor({ ...f, ...patch }, (unit, door, i) => {
    door_entities[i] = known.get(`${from[unit] ?? ""}:${door}`) ?? null;
  });
  while (door_entities.length > 0 && door_entities[door_entities.length - 1] === null) {
    door_entities.pop();
  }
  return { ...patch, door_entities };
}

const numbers = (units: readonly unknown[]): (number | null)[] => units.map((_, i) => i);

export const canAdd = (units: readonly KitchenUnit[], unit: Pick<KitchenUnit, "kind">): boolean =>
  units.length < MOST_UNITS && (unit.kind !== "corner" || corners(units) < 2);

/** One more, before the one that is there now. Nothing changes when there is no space for it. */
export function addUnit(f: Furniture, at: number, unit: KitchenUnit): Partial<Furniture> {
  const units = unitsOf(f);
  if (!canAdd(units, unit)) return {};
  const from = numbers(units);
  units.splice(at, 0, unit);
  from.splice(at, 0, null);
  return changeUnits(f, units, from);
}

export function removeUnit(f: Furniture, at: number): Partial<Furniture> {
  const units = unitsOf(f);
  if (units.length < 2) return {};
  const from = numbers(units);
  units.splice(at, 1);
  from.splice(at, 1);
  return changeUnits(f, units, from);
}

export function moveUnit(f: Furniture, at: number, by: -1 | 1): Partial<Furniture> {
  const units = unitsOf(f);
  const to = at + by;
  if (!units[at] || !units[to]) return {};
  const from = numbers(units);
  [units[at], units[to]] = [units[to], units[at]];
  [from[at], from[to]] = [from[to]!, from[at]!];
  return changeUnits(f, units, from);
}

export function setUnit(f: Furniture, at: number, patch: Partial<KitchenUnit>): Partial<Furniture> {
  const units = unitsOf(f);
  const old = units[at];
  if (!old) return {};
  const next = { ...old, ...patch };
  const others = units.filter((_, i) => i !== at);
  if (isCorner(next) && corners(others) > 1) return {};
  // What was a corner is as wide as a usual unit now.
  const w = isCorner(old) && !isCorner(next) && patch.w === undefined ? 0.6 : next.w;
  units[at] = { ...next, w: Math.min(UNIT_WIDTH[1], Math.max(UNIT_WIDTH[0], w)) };
  const from = numbers(units);
  if (next.kind !== old.kind) from[at] = null;
  return changeUnits(f, units, from);
}
