import { describe, expect, test } from "vitest";
import {
  addFence,
  endsOf,
  fenceAround,
  fenceAt,
  gateFor,
  insertGate,
  isGate,
  moveJoint,
  moveRun,
  sameLook,
  wholeFence,
} from "../../../src/core/fences.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { furnitureType } from "../../../src/core/furniture.ts";
import { FENCES, GATES } from "../../../src/core/furniture/fences.ts";
import { distance } from "../../../src/core/geometry/vec.ts";
import { hitTest } from "../../../src/core/hit-test.ts";
import { addGround, addRoom, deleteItems, emptyFloor, swapPiece } from "../../../src/core/ops.ts";
import { withoutSurroundings } from "../../../src/core/part.ts";
import type { Floor, Furniture, Point } from "../../../src/core/types.ts";

const box = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const empty = emptyFloor("floor1", "Ground floor");
/** 6 m to the right, then 4 m down. */
const corner = (): Floor =>
  addFence(empty, "fence", [
    [0, 0],
    [6, 0],
    [6, 4],
  ]).floor;
const find = (floor: Floor, id: string): Furniture => floor.furniture.find((f) => f.id === id)!;
const near = (a: Point, b: Point): boolean => distance(a, b) < 0.002;
const expectEnds = (f: Furniture, a: Point, b: Point): void => {
  const [p, q] = endsOf(f);
  expect((near(p, a) && near(q, b)) || (near(p, b) && near(q, a)), `${p} – ${q}`).toBe(true);
};

test("every side is one piece, as long as it was drawn", () => {
  const { floor, ids } = addFence(empty, "hedge", [
    [0, 0],
    [6, 0],
    [6, 0.05],
    [9, 4.05],
  ]);
  expect(ids).toEqual(["f1", "f2"]);
  expect(floor.furniture.map((f) => [f.type, f.w, f.rotation])).toEqual([
    ["hedge", 6, 0],
    ["hedge", 5, 53.13],
  ]);
  expectEnds(find(floor, "f2"), [6, 0.05], [9, 4.05]);
});

test("a corner takes both sides along, and one side its neighbours", () => {
  const pulled = moveJoint(corner(), [6, 0], [7, 1]);
  expectEnds(find(pulled, "f1"), [0, 0], [7, 1]);
  expectEnds(find(pulled, "f2"), [7, 1], [6, 4]);
  const pushed = moveRun(corner(), "f2", [1, 0]);
  expectEnds(find(pushed, "f1"), [0, 0], [7, 0]);
  expectEnds(find(pushed, "f2"), [7, 0], [7, 4]);
  expect(wholeFence(pushed, "f1").map((f) => f.id)).toEqual(["f1", "f2"]);
});

describe("a gate", () => {
  const withGate = (offset = 3, type = "garden_gate"): Floor =>
    insertGate(corner(), "f1", offset, type)!.floor;

  test("is set into the fence, and has its height and colours", () => {
    const start = corner();
    const painted = {
      ...start,
      furniture: start.furniture.map((f) => ({ ...f, h: 1.3, color: "#ffffff" })),
    };
    const { floor, id } = insertGate(painted, "f1", 3, "garden_gate")!;
    expect(find(floor, id)).toMatchObject({
      w: 1.1,
      h: 1.3,
      color: "#ffffff",
      type: "garden_gate",
    });
    expectEnds(find(floor, "f1"), [0, 0], [2.45, 0]);
    expectEnds(find(floor, id), [2.45, 0], [3.55, 0]);
    expect(floor.furniture).toHaveLength(4);
    expect(new Set(floor.furniture.map((f) => f.id)).size).toBe(4);
    expect(wholeFence(floor, "f2")).toHaveLength(4);
  });

  test("at the end there is no small rest, and a short fence becomes a gate", () => {
    const floor = withGate(0.2);
    expect(floor.furniture).toHaveLength(3);
    expectEnds(floor.furniture.find(isGate)!, [0, 0], [1.1, 0]);
    const short = addFence(empty, "fence", [
      [0, 0],
      [0.9, 0],
    ]).floor;
    const only = insertGate(short, "f1", 0.4, "garden_gate")!.floor;
    expect(only.furniture.map((f) => [f.type, f.w])).toEqual([["garden_gate", 0.9]]);
    expect(insertGate(short, "f1", 0.4, "sofa")).toBeNull();
  });

  test("slides along the fence, but not out of it", () => {
    const floor = withGate();
    const gate = floor.furniture.find(isGate)!;
    const slid = moveRun(floor, gate.id, [1, 5]);
    expectEnds(find(slid, gate.id), [3.45, 0], [4.55, 0]);
    expectEnds(find(slid, "f1"), [0, 0], [3.45, 0]);
    const far = moveRun(floor, gate.id, [50, 0]);
    expect(endsOf(find(far, gate.id))[1][0]).toBeCloseTo(6 - 0.12);
  });

  test("leaves a closed fence when it is deleted", () => {
    const floor = withGate();
    const gate = floor.furniture.find(isGate)!;
    const closed = deleteItems(floor, [{ kind: "furniture", id: gate.id }]);
    expect(closed.furniture).toHaveLength(2);
    expectEnds(find(closed, "f1"), [0, 0], [6, 0]);
    // A part of the fence that is deleted leaves its gap.
    expect(deleteItems(floor, [{ kind: "furniture", id: "f1" }]).furniture).toHaveLength(3);
  });

  test("the fence under the pointer", () => {
    expect(fenceAt(corner(), [2, 0.3], 0.4)).toMatchObject({ fence: { id: "f1" }, offset: 2 });
    expect(fenceAt(corner(), [2, 1], 0.4)).toBeNull();
    expect(hitTest(corner(), [2, 0.12], 0.3)).toEqual({ kind: "furniture", id: "f1" });
  });
});

test("one look for the whole fence: the gate stays a gate", () => {
  const floor = insertGate(corner(), "f1", 3, "garden_gate")!.floor;
  const swapped = swapPiece(floor, "f2", "hedge");
  // It stays as long as it was.
  expect(find(swapped, "f2")).toMatchObject({ type: "hedge", w: 4, d: 0.5, h: 1.4 });
  const all = sameLook(swapped, "f2");
  expect(all.furniture.map((f) => f.type).sort()).toEqual([
    "garden_gate",
    "hedge",
    "hedge",
    "hedge",
  ]);
  expect(all.furniture.every((f) => f.h === 1.4)).toBe(true);
});

describe("around the garden", () => {
  const garden = (): Floor => {
    let { floor } = addGround(empty, box(0, 0, 20, 14), { material: "grass" });
    ({ floor } = addGround(floor, box(4, 8, 5.2, 14.5), { material: "gravel" }));
    ({ floor } = addGround(floor, box(12, 8, 15, 14), { material: "paving" }));
    ({ floor } = addGround(floor, box(1, 12, 3, 14), { material: "water" }));
    return floor;
  };

  test("with a gate for the path and a wide one for the driveway", () => {
    const { floor, ids } = fenceAround(garden(), "metal_fence")!;
    const gates = floor.furniture.filter(isGate).sort((a, b) => a.x - b.x);
    expect(gates.map((g) => [g.type, g.w])).toEqual([
      ["metal_gate", 1.2],
      ["metal_driveway_gate", 3],
    ]);
    expectEnds(gates[0]!, [4, 14], [5.2, 14]);
    expectEnds(gates[1]!, [12, 14], [15, 14]);
    // Closed all around: it is as long as the edge.
    expect(floor.furniture.reduce((sum, f) => sum + f.w, 0)).toBeCloseTo(68);
    expect(wholeFence(floor, floor.furniture[0]!.id)).toHaveLength(floor.furniture.length);
    expect(ids.sort()).toEqual(floor.furniture.map((f) => f.id).sort());
    // The front looks to the outside.
    expect(floor.furniture.find((f) => f.w === 20)!.rotation).toBe(180);
  });

  test("not where the house stands on the edge", () => {
    const { floor } = addRoom(garden(), box(5, -0.5, 11, 6));
    const { floor: fenced } = fenceAround(floor, "fence")!;
    const top = fenced.furniture.filter((f) => Math.abs(f.y) < 0.01).map((f) => f.w);
    expect(top.sort()).toEqual([5, 9]);
    // It belongs to the garden: a card without the garden does not have it.
    expect(withoutSurroundings(fenced).furniture).toEqual([]);
    expect(floorGeometry(fenced).bounds!.maxX).toBeCloseTo(20);
  });

  test("nothing without a garden", () => {
    expect(fenceAround(empty, "fence")).toBeNull();
  });
});

test("there is a gate for every fence, and all of them open", () => {
  for (const { type } of FENCES) {
    for (const width of [1, 3]) {
      const gate = gateFor(type, width);
      expect(GATES.map((g) => g.type)).toContain(gate);
    }
  }
  for (const { type, w, d, h, parts } of GATES) {
    expect(
      parts(w, d, h).some((p) => p.door),
      type,
    ).toBe(true);
    expect(furnitureType(type)!.group).toBe("fences");
  }
});
