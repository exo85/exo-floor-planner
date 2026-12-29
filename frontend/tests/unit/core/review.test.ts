import { describe, expect, test } from "vitest";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import type { FloorNotes } from "../../../src/core/import/detect.ts";
import {
  isEmptyFloor,
  lineUp,
  moveFloor,
  placeFloors,
  snapToFloor,
} from "../../../src/core/import/place.ts";
import { closeGap, nameRooms, openChecks, renameParts } from "../../../src/core/import/review.ts";
import { addRoom, addWall, emptyFloor, emptyPlan } from "../../../src/core/ops.ts";
import { divideRoom } from "../../../src/core/divide.ts";
import type { Floor, Point } from "../../../src/core/types.ts";
import { sampleHome } from "../../../../scripts/samples/home.ts";

const NOTES: FloorNotes = {
  texts: [],
  gaps: [],
  unsure: [],
  guesses: [],
  skipped: { small: 0, pillars: 0 },
};
const label = (text: string, at: Point) => ({ text, at, height: 0.2 });

/** Two rooms, but the wall between them has a gap from y = 1 to y = 1.9. */
function withGap(): { floor: Floor; notes: FloorNotes } {
  let { floor } = addRoom(emptyFloor("floor1", "Test"), [
    [0, 0],
    [7, 0],
    [7, 3],
    [0, 3],
  ]);
  floor = addWall(floor, [4, 0], [4, 1], 0.1);
  floor = addWall(floor, [4, 3], [4, 1.9], 0.1);
  return {
    floor: { ...floor, rooms: [] },
    notes: {
      ...NOTES,
      texts: [label("Kitchen", [2, 1.5]), label("HALL", [5.5, 1.5])],
      gaps: [{ a: [4, 1], b: [4, 1.9], thickness: 0.1 }],
    },
  };
}

describe("checks", () => {
  test("a gap is open until something is in it, and then the rooms appear", () => {
    const { floor, notes } = withGap();
    expect(openChecks(floor, notes, new Set())).toMatchObject([
      { kind: "gap", at: [4, 1.45], key: "gap.0" },
    ]);
    const door = nameRooms(closeGap(floor, notes.gaps[0]!, "door"), notes, []);
    expect(openChecks(door, notes, new Set())).toEqual([]);
    expect(door.rooms.map((r) => r.name).sort()).toEqual(["Hall", "Kitchen"]);
    expect(door.openings).toMatchObject([{ type: "door", width: 0.9 }]);

    const wall = closeGap(floor, notes.gaps[0]!, "wall");
    expect(wall.openings).toEqual([]);
    expect(wall.rooms).toHaveLength(2);
  });

  test("a gap can be marked as fine", () => {
    const { floor, notes } = withGap();
    expect(openChecks(floor, notes, new Set(["gap.0"]))).toEqual([]);
  });

  test("a gap at a corner: the wall goes on to the middle of the next one", () => {
    let floor = emptyFloor("floor1", "Test");
    floor = addWall(floor, [0, 0], [0, 4], 0.3);
    floor = addWall(floor, [1.05, 2], [5, 2], 0.1);
    // Drawn from the face of the outer wall.
    const gap = { a: [0.15, 2], b: [1.05, 2], thickness: 0.1 } as const;
    const next = closeGap(floor, gap, "door");
    expect(next.walls.some((w) => [w.a, w.b].some((p) => p[0] === 0 && p[1] === 2))).toBe(true);
    const [door] = floorGeometry(next).openings;
    expect(door!.center[0]).toBeCloseTo(0.6);
    expect(door!.opening.width).toBe(0.9);
  });

  test("several names in one room, until it is divided", () => {
    const { floor } = addRoom(
      emptyFloor("floor1", "Test"),
      [
        [0, 0],
        [8, 0],
        [8, 4],
        [0, 4],
      ],
      { name: "Kitchen" },
    );
    const notes = { ...NOTES, texts: [label("Kitchen", [2, 2]), label("Living room", [6, 2])] };
    const id = floor.rooms[0]!.id;
    expect(openChecks(floor, notes, new Set())).toMatchObject([
      { kind: "names", names: ["Kitchen", "Living room"], ref: { kind: "room", id } },
    ]);
    const divided = divideRoom(floor, id, [4, 0], [4, 4])!;
    const named = renameParts(
      divided.floor,
      notes,
      [id, divided.id],
      [{ area_id: "living", name: "Living Room" }],
    );
    expect(openChecks(named, notes, new Set())).toEqual([]);
    expect(named.rooms.map((r) => [r.name, r.area_id]).sort()).toEqual([
      ["Kitchen", null],
      ["Living room", "living"],
    ]);
  });

  test("notes stay right when the floor is moved", () => {
    const { floor, notes } = withGap();
    const moved = moveFloor(floor, [10, -5]);
    expect(openChecks(moved, notes, new Set())).toMatchObject([{ at: [14, -3.55] }]);
  });
});

describe("putting floors into a plan", () => {
  const upper = moveFloor(sampleHome({ rooms: ["Living room", "Kitchen", "Hall"] }), [30, 12]);

  test("empty floors are filled, full ones are never touched", () => {
    let plan = emptyPlan("Home", "Ground floor");
    const first = placeFloors(plan, [
      { floor: sampleHome(), name: "From the file", target: "floor1" },
    ]);
    expect(first.ids).toEqual(["floor1"]);
    expect(first.plan.floors).toMatchObject([{ name: "Ground floor" }]);
    plan = first.plan;
    expect(isEmptyFloor(plan.floors[0]!)).toBe(false);

    // The same target again: it is full now, so there is a new floor.
    const second = placeFloors(plan, [{ floor: upper, name: "Upper floor", target: "floor1" }]);
    expect(second.plan.floors).toHaveLength(2);
    expect(second.plan.floors[0]).toBe(plan.floors[0]);
    expect(second.plan.floors[1]).toMatchObject({ name: "Upper floor", id: second.ids[0] });
    expect(second.plan.floors[1]!.elevation).toBeGreaterThan(2);
  });

  test("a new floor stands on the one below", () => {
    const below = sampleHome();
    const by = lineUp(upper, below)!;
    expect(by[0]).toBeCloseTo(-30, 2);
    expect(by[1]).toBeCloseTo(-12, 2);
    expect(lineUp(emptyFloor("x", ""), below)).toBeNull();
  });

  test("moving by hand snaps to the walls of the other floor", () => {
    const below = sampleHome();
    const aside = moveFloor(below, [1, 1]);
    expect(snapToFloor(aside, below, [-0.93, -1.04], 0.1)).toEqual([-1, -1]);
    expect(snapToFloor(aside, below, [20.03, 0.5], 0.02)).toEqual([20.03, 0.5]);
  });
});
