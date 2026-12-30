import { describe, expect, test } from "vitest";
import { furnitureParts, FURNITURE } from "../../../src/core/furniture.ts";
import { pictureOf } from "../../../src/core/furniture/picture.ts";
import texts from "../../../src/i18n/editor.en.json" with { type: "json" };
import { isEmpty } from "../../../src/core/floor-geometry.ts";
import { area } from "../../../src/core/geometry/polygon.ts";
import { pointKey } from "../../../src/core/geometry/vec.ts";
import {
  addDevice,
  addFloor,
  addFurniture,
  addOpening,
  addRoom,
  addWall,
  copyItems,
  deleteItems,
  emptyPlan,
  moveCorners,
  moveItems,
  pasteItems,
  removeFloor,
  reorderFloor,
  setFloorHeight,
  splitWall,
} from "../../../src/core/ops.ts";
import { edgeKey, normalizeFloor } from "../../../src/core/topology.ts";
import type { Floor, Point } from "../../../src/core/types.ts";
import { floor, wall } from "./helpers.ts";

const rect = (x: number, y: number, w: number, h: number): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

/** Two rooms side by side with a door in the shared wall. */
function twoRooms(): { f: Floor; left: string; right: string; door: string } {
  const a = addRoom(floor(), rect(0, 0, 4, 3), { name: "Left" });
  const b = addRoom(a.floor, rect(4, 0, 4, 3), { name: "Right" });
  const shared = b.floor.walls.find((w) => edgeKey(w.a, w.b) === edgeKey([4, 0], [4, 3]))!;
  const c = addOpening(b.floor, shared.id, 1.5, "door")!;
  return { f: c.floor, left: a.id, right: b.id, door: c.id };
}

describe("rooms", () => {
  test("a room gets its walls", () => {
    const { floor: f } = addRoom(floor(), rect(0, 0, 4, 3));
    expect(f.walls).toHaveLength(4);
  });

  test("the second room shares the wall in between", () => {
    expect(twoRooms().f.walls).toHaveLength(7);
  });

  test("an existing thick wall wins over the new one", () => {
    const before = floor({ walls: [wall("outer", [4, 0], [4, 3], 0.3)] });
    const { floor: f } = addRoom(before, rect(4, 0, 4, 3));
    expect(f.walls.find((w) => w.id === "outer")?.thickness).toBe(0.3);
    expect(f.walls).toHaveLength(4);
  });

  test("moving a shared corner moves both rooms", () => {
    const { f } = twoRooms();
    const moved = moveCorners(f, new Map([[pointKey([4, 0]), [5, 0] as Point]]));
    expect(moved.rooms.map((r) => area(r.points))).toEqual([13.5, 10.5]);
  });

  test("moving the shared wall keeps the door where it is on the wall", () => {
    const { f, door } = twoRooms();
    const shared = f.openings[0]!.wall_id;
    const moved = normalizeFloor(moveItems(f, [{ kind: "wall", id: shared }], [1, 0]));
    expect(moved.rooms.map((r) => area(r.points))).toEqual([15, 9]);
    expect(moved.openings.find((o) => o.id === door)?.offset).toBe(1.5);
  });

  test("a wall that gets longer at its start keeps the door at the same distance to the end", () => {
    const f = addOpening(floor({ walls: [wall("w1", [0, 0], [4, 0])] }), "w1", 3, "door")!.floor;
    const moved = moveCorners(f, new Map([[pointKey([0, 0]), [-2, 0] as Point]]));
    expect(moved.openings[0]!.offset).toBe(5);
  });

  test("moving a room takes its furniture and devices along, and leaves the others", () => {
    const { f, left } = twoRooms();
    const a = addFurniture(f, "sofa", [1, 1]);
    const b = addDevice(a.floor, "light.a", [2, 2]);
    const c = addDevice(b.floor, "light.b", [6, 2]);
    const moved = moveItems(c.floor, [{ kind: "room", id: left }], [0, 0.5]);
    expect(moved.furniture[0]).toMatchObject({ x: 1, y: 1.5 });
    expect(moved.devices.map((d) => d.y)).toEqual([2.5, 2]);
  });

  test("deleting a room keeps the walls that the other room needs", () => {
    const { f, left } = twoRooms();
    const result = deleteItems(f, [{ kind: "room", id: left }]);
    expect(result.rooms.map((r) => r.name)).toEqual(["Right"]);
    expect(result.walls).toHaveLength(4);
    expect(result.openings).toHaveLength(1);
  });

  test("deleting a small neighbour makes the long wall one piece again", () => {
    const big = addRoom(floor(), rect(0, 0, 4, 6));
    const small = addRoom(big.floor, rect(4, 1, 2, 2));
    expect(small.floor.walls).toHaveLength(9);
    const result = deleteItems(small.floor, [{ kind: "room", id: small.id }]);
    expect(result.walls).toHaveLength(4);
    expect(result.rooms[0]!.points).toHaveLength(4);
  });

  test("deleting a wall opens the room on that side and removes its door", () => {
    const { f } = twoRooms();
    const result = deleteItems(f, [{ kind: "wall", id: f.openings[0]!.wall_id }]);
    expect(result.rooms).toHaveLength(2);
    expect(result.walls).toHaveLength(6);
    expect(result.openings).toEqual([]);
  });

  test("a wall across a room is connected on both sides", () => {
    const { floor: f } = addRoom(floor(), rect(0, 0, 4, 3));
    const result = addWall(f, [2, 0], [2, 3]);
    expect(result.walls).toHaveLength(7);
    expect(result.rooms[0]!.points).toHaveLength(6);
  });

  test("an extra corner in a wall keeps the doors in place", () => {
    const { f } = twoRooms();
    const result = splitWall(f, f.openings[0]!.wall_id, [4, 0.6]);
    expect(result.walls).toHaveLength(8);
    for (const r of result.rooms) expect(r.points).toHaveLength(5);
    const o = result.openings[0]!;
    const on = result.walls.find((w) => w.id === o.wall_id)!;
    const y = on.a[1] + Math.sign(on.b[1] - on.a[1]) * o.offset;
    expect(y).toBeCloseTo(1.5);
  });

  test("the old plan is never changed", () => {
    const { f, left } = twoRooms();
    const copy = structuredClone(f);
    moveItems(f, [{ kind: "room", id: left }], [1, 1]);
    deleteItems(f, [{ kind: "room", id: left }]);
    splitWall(f, f.walls[0]!.id, [1, 0]);
    expect(f).toEqual(copy);
  });
});

describe("copy and paste", () => {
  test("a room comes with its walls, doors, furniture and devices, with new ids", () => {
    const { f, left } = twoRooms();
    const full = addDevice(addFurniture(f, "sofa", [1, 1]).floor, "light.a", [2, 2]).floor;
    const clip = copyItems(full, [{ kind: "room", id: left }])!;
    const { floor: result, refs } = pasteItems(full, clip, [20, 20]);
    expect(refs).toEqual([{ kind: "room", id: "r3" }]);
    expect(result.rooms).toHaveLength(3);
    expect(result.walls).toHaveLength(11);
    expect(result.openings).toHaveLength(2);
    expect(result.furniture).toHaveLength(2);
    expect(result.devices).toHaveLength(2);
    for (const list of [result.walls, result.openings, result.furniture, result.devices]) {
      expect(new Set(list.map((i) => i.id)).size).toBe(list.length);
    }
    const door = result.openings.find((o) => o.id === "o2");
    expect(result.walls.some((w) => w.id === door!.wall_id)).toBe(true);
  });

  test("nothing selected gives nothing to paste", () => {
    expect(copyItems(floor(), [])).toBeNull();
  });
});

describe("floors", () => {
  const three = (): ReturnType<typeof emptyPlan> => {
    let plan = emptyPlan("Home", "Ground");
    plan = addFloor(plan, "First", { above: "floor1" }).plan;
    return addFloor(plan, "Attic", { above: "floor2" }).plan;
  };

  test("new floors are stacked on top of each other", () => {
    expect(three().floors.map((f) => [f.name, f.elevation])).toEqual([
      ["Ground", 0],
      ["First", 2.8],
      ["Attic", 5.6],
    ]);
  });

  test("a higher ceiling lifts the floors above", () => {
    const plan = setFloorHeight(three(), "floor1", 3);
    expect(plan.floors.map((f) => f.elevation)).toEqual([0, 3.3, 6.1]);
  });

  test("floors change places", () => {
    const plan = reorderFloor(three(), "floor3", -1);
    expect(plan.floors.map((f) => f.name)).toEqual(["Ground", "Attic", "First"]);
    expect(plan.floors.map((f) => f.elevation)).toEqual([0, 2.8, 5.6]);
    expect(reorderFloor(plan, "floor1", -1)).toBe(plan);
  });

  test("a copy has the same shape, but no devices and no sensors", () => {
    const { f, left } = twoRooms();
    const drawn = addDevice(f, "light.a", [1, 1]).floor;
    const sensors = { temperature: ["sensor.left"] };
    const source = { ...drawn, rooms: drawn.rooms.map((r) => ({ ...r, sensors })) };
    const plan = { ...emptyPlan("Home", "Ground"), floors: [source] };
    const { plan: result, id } = addFloor(plan, "Copy", { copyFrom: "ground" });
    const copy = result.floors.find((x) => x.id === id)!;
    expect(copy.walls).toEqual(source.walls);
    expect(copy.rooms.find((r) => r.id === left)?.name).toBe("Left");
    expect(copy.devices).toEqual([]);
    expect(copy.rooms.map((r) => r.sensors)).toEqual(copy.rooms.map(() => ({})));
  });

  test("the last floor can not be removed", () => {
    const plan = emptyPlan("Home", "Ground");
    expect(removeFloor(plan, "floor1")).toBe(plan);
    expect(removeFloor(three(), "floor1").floors[0]!.elevation).toBe(2.8);
  });
});

describe("furniture", () => {
  test("there are at least 200 pieces with unique names", () => {
    expect(FURNITURE.length).toBeGreaterThanOrEqual(200);
    expect(new Set(FURNITURE.map((f) => f.type)).size).toBe(FURNITURE.length);
  });

  test.each(FURNITURE.map((f) => [f.type, f] as const))("%s keeps to its size", (_name, f) => {
    for (const [w, d, h] of [
      [f.w, f.d, f.h],
      [f.w * 1.5, f.d * 1.3, f.h],
    ] as const) {
      const parts = furnitureParts({ type: f.type, w, d, h });
      expect(parts.length).toBeGreaterThan(0);
      for (const p of parts) {
        expect(Math.min(p.w, p.d, p.h)).toBeGreaterThan(0);
        expect(p.z).toBeGreaterThanOrEqual(0);
        const wide = Math.max(1, p.taper);
        const [c, s] = [p.turn, p.turn + 90].map((a) => Math.abs(Math.cos((a * Math.PI) / 180)));
        const isRound = p.shape !== "box" && Math.abs(p.w - p.d) < 0.01;
        const [pw, pd] = isRound ? [p.w, p.d] : [p.w * c! + p.d * s!, p.w * s! + p.d * c!];
        // Handles and hinges may stand out a little.
        expect(Math.abs(p.x) + (pw * wide) / 2).toBeLessThanOrEqual(w / 2 + 0.06);
        expect(Math.abs(p.y) + (pd * wide) / 2).toBeLessThanOrEqual(d / 2 + 0.06);
        expect(p.z + p.h + p.rise).toBeLessThanOrEqual(h + 0.5);
        expect(p.rise).toBeGreaterThanOrEqual(0);
      }
    }
  });

  test("one can look through every roof, to see what stands below it", () => {
    const roofs = FURNITURE.filter((f) => f.group === "roofs");
    expect(roofs.length).toBeGreaterThan(20);
    for (const f of roofs) {
      const covering = f
        .parts(f.w, f.d, f.h)
        .filter((p) => f.z + p.z + p.h > 1.6 && p.w > f.w * 0.3 && p.d > f.d * 0.3);
      expect(covering.filter((p) => !p.clear && p.tone !== "glass").map(() => f.type)).toEqual([]);
    }
  });

  test("a floor with only a garden bench is not empty", () => {
    const nothing = floor({});
    expect(isEmpty(nothing)).toBe(true);
    expect(isEmpty(addFurniture(nothing, "garden_bench", [0, 0]).floor)).toBe(false);
  });

  test("everything from the first version is still there", () => {
    const first =
      "sofa corner_sofa armchair coffee_table tv bookshelf sideboard rug dining_table round_table " +
      "chair desk office_chair double_bed single_bed wardrobe nightstand kitchen_counter " +
      "kitchen_sink stove fridge washing_machine toilet washbasin bathtub shower stairs plant car";
    const now = new Set(FURNITURE.map((f) => f.type));
    expect(first.split(" ").filter((type) => !now.has(type))).toEqual([]);
  });

  test("every piece has a name, and a picture for the list", () => {
    for (const f of FURNITURE) {
      expect(texts).toHaveProperty([`piece.${f.type}`]);
      const { faces, box } = pictureOf(f.parts(f.w, f.d, f.h));
      expect(faces.length).toBeGreaterThan(0);
      const numbers = [...box, ...faces.flatMap((s) => s.points.flat())];
      expect(
        numbers.filter((v) => !Number.isFinite(v)),
        f.type,
      ).toEqual([]);
    }
  });

  test("an unknown piece from a newer version is a box, not an error", () => {
    expect(furnitureParts({ type: "hologram", w: 1, d: 1, h: 1 })).toHaveLength(1);
  });
});
