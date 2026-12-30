import { describe, expect, test } from "vitest";
import { buildDemoPlan } from "../../../../preview/demo/build-plan.ts";
import { keepRights, seenOf, setSeen } from "../../../src/core/rights.ts";
import type { Floor, Plan } from "../../../src/core/types.ts";

const plan = buildDemoPlan();
const floor = plan.floors[0]!;
const [room, other] = floor.rooms;
const device = floor.devices[0]!;
const refs = [
  { kind: "room", id: room!.id },
  { kind: "device", id: device.id },
  { kind: "wall", id: floor.walls[0]!.id },
] as const;
const withFloor = (next: Floor, rights: Partial<Plan["rights"]> = {}): Plan => ({
  ...plan,
  rights: { ...plan.rights, ...rights },
  floors: [next, ...plan.floors.slice(1)],
});

describe("who sees it", () => {
  test("only the chosen things change, and walls are for everybody", () => {
    const next = setSeen(floor, refs, ["anna"]);
    expect(seenOf(next, refs)).toEqual([["anna"], ["anna"]]);
    expect(next.rooms.find((r) => r.id === other!.id)!.seen_by).toBe(null);
    expect(next.walls).toBe(floor.walls);
    expect(setSeen(next, refs, null)).toEqual(floor);
  });
});

describe("an older version", () => {
  test("does not show again what is hidden now", () => {
    const now = withFloor(
      { ...setSeen(floor, refs, ["anna"]), seen_by: ["anna", "ben"] },
      {
        edit: ["ben"],
        buttons: { alarm: [] },
      },
    );
    const back = keepRights(now, { ...plan, name: "Old" });
    expect(back).toEqual({ ...now, name: "Old" });
  });

  test("does not hide again what everybody may see now", () => {
    const old = withFloor(setSeen(floor, refs, ["anna"]), { open: ["anna"] });
    expect(keepRights(plan, old)).toEqual(plan);
  });

  test("what is gone in the meantime keeps its own, and what moved keeps the one of now", () => {
    const old = withFloor(setSeen(floor, refs, ["anna"]));
    const without = withFloor({ ...floor, devices: floor.devices.slice(1) });
    expect(keepRights(without, old).floors[0]!.devices[0]!.seen_by).toEqual(["anna"]);
    const [ground, upper] = [floor, plan.floors[1]!];
    const moved: Plan = {
      ...plan,
      floors: [
        { ...ground, devices: ground.devices.slice(1) },
        { ...upper, devices: [{ ...device, id: "moved", seen_by: ["ben"] }] },
      ],
    };
    const before: Plan = {
      ...plan,
      floors: [{ ...ground, devices: [{ ...device, id: "moved" }] }, upper],
    };
    expect(keepRights(moved, before).floors[0]!.devices[0]!.seen_by).toEqual(["ben"]);
  });
});
