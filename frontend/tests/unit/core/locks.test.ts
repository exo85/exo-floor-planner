import { describe, expect, test } from "vitest";
import { addFence } from "../../../src/core/fences.ts";
import { groupItems } from "../../../src/core/groups.ts";
import { freeOf, isLocked, setLocked } from "../../../src/core/locks.ts";
import {
  addDevice,
  addFurniture,
  copyItems,
  pasteItems,
  type ItemRef,
} from "../../../src/core/ops.ts";
import type { Floor } from "../../../src/core/types.ts";
import { floor } from "./helpers.ts";

const piece = (id: string): ItemRef => ({ kind: "furniture", id });

function room(): { f: Floor; sofa: ItemRef; table: ItemRef; lamp: ItemRef } {
  const sofa = addFurniture(floor(), "sofa", [2, 2]);
  const table = addFurniture(sofa.floor, "coffee_table", [2, 4]);
  const lamp = addDevice(table.floor, "light.table", [2, 4]);
  return {
    f: lamp.floor,
    sofa: piece(sofa.id),
    table: piece(table.id),
    lamp: { kind: "device", id: lamp.id },
  };
}

describe("locks", () => {
  test("furniture and devices can be locked and unlocked", () => {
    const { f, sofa, table, lamp } = room();
    expect([sofa, table, lamp].map((ref) => isLocked(f, ref))).toEqual([false, false, false]);
    const locked = setLocked(f, [sofa, lamp], true);
    expect([sofa, table, lamp].map((ref) => isLocked(locked, ref))).toEqual([true, false, true]);
    expect(freeOf(locked, [sofa, table, lamp])).toEqual([table]);
    expect(setLocked(locked, [sofa, lamp], false)).toEqual(f);
  });

  test("walls and rooms are never locked", () => {
    const { f } = room();
    const refs: ItemRef[] = [
      { kind: "room", id: "r1" },
      { kind: "wall", id: "w1" },
    ];
    expect(setLocked(f, refs, true)).toEqual(f);
    expect(freeOf(f, refs)).toEqual(refs);
  });

  test("a group is locked as one, also when one of it was locked before", () => {
    const { f, sofa, table, lamp } = room();
    const grouped = groupItems(setLocked(f, [table], true), [table, lamp]);
    expect([sofa, table, lamp].map((ref) => isLocked(grouped, ref))).toEqual([false, true, true]);
    const open = setLocked(grouped, [lamp], false);
    expect(freeOf(open, [table, lamp])).toEqual([table, lamp]);
  });

  test("a fence is locked as one, because its parts end at the same posts", () => {
    const fence = addFence(floor(), "plank_fence", [
      [0, 0],
      [3, 0],
      [3, 3],
    ]);
    const [one, two] = fence.ids.map(piece);
    const locked = setLocked(fence.floor, [one!], true);
    expect(isLocked(locked, two!)).toBe(true);
    expect(isLocked(setLocked(locked, [two!], false), one!)).toBe(false);
  });

  test("a copy is not locked, because somebody wants to put it somewhere", () => {
    const { f, sofa, lamp } = room();
    const locked = setLocked(f, [sofa, lamp], true);
    const clip = copyItems(locked, [sofa, lamp])!;
    const copied = pasteItems(locked, clip, [6, 6]);
    expect(copied.refs.map((ref) => isLocked(copied.floor, ref))).toEqual([false, false]);
    expect(isLocked(copied.floor, sofa)).toBe(true);
    // On another floor, they are still the same things.
    const moved = pasteItems(floor(), clip, [6, 6], null);
    expect(moved.refs.map((ref) => isLocked(moved.floor, ref))).toEqual([true, true]);
  });
});
