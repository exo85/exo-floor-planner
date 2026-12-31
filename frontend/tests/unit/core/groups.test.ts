import { describe, expect, test } from "vitest";
import {
  canGroup,
  groupItems,
  groupOf,
  turnItems,
  ungroupItems,
  withGroups,
} from "../../../src/core/groups.ts";
import {
  addDevice,
  addFurniture,
  copyItems,
  deleteItems,
  emptyPlan,
  pasteItems,
  sendToFloor,
  addFloor,
  type ItemRef,
} from "../../../src/core/ops.ts";
import type { Floor } from "../../../src/core/types.ts";
import { floor } from "./helpers.ts";

const piece = (id: string): ItemRef => ({ kind: "furniture", id });
const device = (id: string): ItemRef => ({ kind: "device", id });

/** A table with two chairs, a lamp above it, and a sofa far away. */
function room(): { f: Floor; table: ItemRef; chairs: ItemRef[]; lamp: ItemRef; sofa: ItemRef } {
  let f = floor();
  const put = (type: string, x: number, y: number, rotation = 0): ItemRef => {
    const added = addFurniture(f, type, [x, y], rotation);
    f = added.floor;
    return piece(added.id);
  };
  const table = put("dining_table", 2, 2);
  const chairs = [put("chair", 1, 2, 90), put("chair", 3, 2, 270)];
  const sofa = put("sofa", 8, 8);
  const lamp = addDevice(f, "light.table", [2, 2]);
  return { f: lamp.floor, table, chairs, lamp: device(lamp.id), sofa };
}
const at = (f: Floor, { kind, id }: ItemRef): number[] => {
  const item = (kind === "device" ? f.devices : f.furniture).find((i) => i.id === id)!;
  return [item.x, item.y, "rotation" in item ? item.rotation : 0];
};

describe("groups", () => {
  test("things that belong together are found from any one of them", () => {
    const { f, table, chairs, lamp, sofa } = room();
    const all = [table, ...chairs, lamp];
    const grouped = groupItems(f, all);
    for (const one of all) {
      expect(new Set(withGroups(grouped, [one]).map((r) => r.id))).toEqual(
        new Set(all.map((r) => r.id)),
      );
    }
    expect(withGroups(grouped, [sofa])).toEqual([sofa]);
    expect(withGroups(grouped, [table, sofa])).toHaveLength(5);
    expect(withGroups(f, [table])).toEqual([table]);
  });

  test("only two or more things that are no group yet can become one", () => {
    const { f, table, chairs, sofa } = room();
    expect(canGroup(f, [table])).toBe(false);
    expect(canGroup(f, [table, sofa])).toBe(true);
    const grouped = groupItems(f, [table, ...chairs]);
    expect(canGroup(grouped, [table, ...chairs])).toBe(false);
    expect(canGroup(grouped, [table, ...chairs, sofa])).toBe(true);
    // Walls and rooms stay where they are.
    expect(canGroup(f, [table, { kind: "wall", id: "w1" }])).toBe(false);
  });

  test("two groups become one", () => {
    const { f, table, chairs, lamp, sofa } = room();
    let grouped = groupItems(f, [table, lamp]);
    grouped = groupItems(grouped, chairs);
    expect(groupOf(grouped, table)).not.toBe(groupOf(grouped, chairs[0]!));
    grouped = groupItems(grouped, withGroups(grouped, [table, chairs[0]!, sofa]));
    expect(withGroups(grouped, [lamp])).toHaveLength(5);
  });

  test("a group can be taken apart again", () => {
    const { f, table, chairs } = room();
    const grouped = groupItems(f, [table, ...chairs]);
    expect(ungroupItems(grouped, [table, ...chairs])).toEqual(f);
  });

  test("what is left alone is no group any more", () => {
    const { f, table, chairs } = room();
    const left = deleteItems(groupItems(f, [table, chairs[0]!]), [table]);
    expect(groupOf(left, chairs[0]!)).toBeNull();
  });

  test("a copy is a group of its own", () => {
    const { f, table, chairs, lamp } = room();
    const all = [table, ...chairs, lamp];
    const grouped = groupItems(f, all);
    const { floor: both, refs } = pasteItems(grouped, copyItems(grouped, all)!, [5, 5]);
    expect(refs).toHaveLength(4);
    expect(new Set(withGroups(both, [refs[0]!]).map((r) => r.id))).toEqual(
      new Set(refs.map((r) => r.id)),
    );
    expect(withGroups(both, [table])).toHaveLength(4);
  });

  test("the copy of one piece belongs to no group", () => {
    const { f, table, chairs } = room();
    const grouped = groupItems(f, [table, ...chairs]);
    const { floor: both, refs } = pasteItems(grouped, copyItems(grouped, [table])!, [5, 5]);
    expect(groupOf(both, refs[0]!)).toBeNull();
    expect(withGroups(both, [table])).toHaveLength(3);
  });

  test("a group stays one on another floor, and does not mix with the ones there", () => {
    const { f, table, chairs, sofa } = room();
    const grouped = groupItems(f, [table, ...chairs]);
    let plan = emptyPlan("Home", "Ground");
    const { plan: two, id } = addFloor(plan, "First", { above: plan.floors[0]!.id });
    plan = {
      ...two,
      floors: two.floors.map((g) =>
        g.id === id ? { ...g, furniture: grouped.furniture } : { ...grouped, id: g.id },
      ),
    };
    const from = plan.floors.find((g) => g.id !== id)!.id;
    const sent = sendToFloor(plan, from, [table, ...chairs], id, false)!;
    const there = sent.plan.floors.find((g) => g.id === id)!;
    expect(withGroups(there, [sent.refs[0]!])).toHaveLength(3);
    expect(withGroups(there, [table])).toHaveLength(3);
    expect(sofa.id).toBeTruthy();
  });
});

describe("turning several things", () => {
  test("they turn around their common middle", () => {
    const { f, table, chairs, lamp } = room();
    const turned = turnItems(f, [table, ...chairs, lamp], 90);
    expect(at(turned, table)).toEqual([2, 2, 90]);
    // What was on the left is above now, and still looks at the table.
    expect(at(turned, chairs[0]!)).toEqual([2, 1, 180]);
    expect(at(turned, chairs[1]!)).toEqual([2, 3, 0]);
    expect(at(turned, lamp)).toEqual([2, 2, 0]);
  });

  test("four quarter turns change nothing", () => {
    const { f, table, chairs, sofa } = room();
    const all = [table, ...chairs, sofa];
    let turned = f;
    for (let i = 0; i < 4; i++) turned = turnItems(turned, all, 90);
    for (const ref of all) {
      at(turned, ref).forEach((v, i) => expect(v).toBeCloseTo(at(f, ref)[i]!, 2));
    }
  });

  test("a camera looks into the new direction", () => {
    const added = addDevice(floor(), "camera.garden", [1, 1]);
    const camera = { direction: 350, angle: 90, range: 6, motion_entity: null };
    const f = { ...added.floor, devices: added.floor.devices.map((d) => ({ ...d, camera })) };
    expect(turnItems(f, [device(added.id)], 20).devices[0]!.camera!.direction).toBe(10);
  });

  test("everything else stays", () => {
    const { f, table, sofa } = room();
    expect(at(turnItems(f, [table], 45), sofa)).toEqual(at(f, sofa));
  });
});
