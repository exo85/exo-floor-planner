import { afterEach, describe, expect, test, vi } from "vitest";
import { hitTest, itemsInside } from "../../../src/core/hit-test.ts";
import { addFurniture, addRoom, emptyPlan, updateItem } from "../../../src/core/ops.ts";
import type { Floor, Point } from "../../../src/core/types.ts";
import { EditorState } from "../../../src/editor/editor-state.ts";
import { buildDemoPlan } from "../../../../preview/demo/build-plan.ts";

const square: Point[] = [
  [0, 0],
  [4, 0],
  [4, 3],
  [0, 3],
];
const draw = (state: EditorState): void => {
  const { floor, id } = addRoom(state.committedFloor, square);
  state.commitFloor(floor, { select: [{ kind: "room", id }] });
};

afterEach(() => {
  vi.useRealTimers();
});

describe("undo", () => {
  test("goes back and forward, with the selection", () => {
    const state = new EditorState(emptyPlan("Home", "Ground"));
    expect(state.canUndo).toBe(false);
    draw(state);
    expect(state.dirty).toBe(true);
    state.undo();
    expect(state.floor.rooms).toHaveLength(0);
    expect(state.selection).toEqual([]);
    expect(state.dirty).toBe(false);
    state.redo();
    expect(state.floor.rooms).toHaveLength(1);
    expect(state.selection).toEqual([{ kind: "room", id: "r1" }]);
  });

  test("a new change after an undo forgets the old future", () => {
    const state = new EditorState(emptyPlan("Home", "Ground"));
    draw(state);
    state.undo();
    state.commit({ ...state.plan, name: "Other" });
    expect(state.canRedo).toBe(false);
  });

  test("typing in one field is one step, a pause starts a new one", () => {
    vi.useFakeTimers();
    const state = new EditorState(emptyPlan("Home", "Ground"));
    for (const name of ["H", "Ho", "Hou"]) {
      state.commit({ ...state.plan, name }, { merge: "name" });
      vi.advanceTimersByTime(200);
    }
    vi.advanceTimersByTime(5000);
    state.commit({ ...state.plan, name: "House" }, { merge: "name" });
    state.undo();
    expect(state.plan.name).toBe("Hou");
    state.undo();
    expect(state.plan.name).toBe("Home");
  });

  test("dragging shows a draft, but only the drop is a step", () => {
    const state = new EditorState(emptyPlan("Home", "Ground"));
    draw(state);
    const { committedFloor } = state;
    state.preview({ ...committedFloor, name: "Draft" });
    expect(state.floor.name).toBe("Draft");
    expect(state.committedFloor).toBe(committedFloor);
    state.preview(null);
    expect(state.floor).toBe(committedFloor);
  });

  test("going back to the saved plan is not a change any more", () => {
    const state = new EditorState(emptyPlan("Home", "Ground"));
    draw(state);
    state.markSaved(state.plan);
    expect(state.dirty).toBe(false);
    state.undo();
    expect(state.dirty).toBe(true);
    state.redo();
    expect(state.dirty).toBe(false);
  });
});

test("deleted things are not selected any more", () => {
  const state = new EditorState(emptyPlan("Home", "Ground"));
  draw(state);
  state.commitFloor({ ...state.committedFloor, rooms: [], walls: [] });
  expect(state.selection).toEqual([]);
});

test("another floor clears the selection", () => {
  const state = new EditorState(buildDemoPlan());
  state.select([{ kind: "room", id: "r1" }]);
  state.showFloor("floor2");
  expect(state.selection).toEqual([]);
  expect(state.floorBelow?.id).toBe("floor1");
});

describe("hitTest", () => {
  const { floor } = addFurniture(
    addRoom(emptyPlan("", "").floors[0]!, square).floor,
    "sofa",
    [2, 1],
  );

  test.each([
    ["furniture", [2.2, 1.1]],
    ["wall", [2, 0.03]],
    ["room", [0.6, 2.4]],
  ] as [string, Point][])("finds a %s", (kind, at) => {
    expect(hitTest(floor, at, 0.1)?.kind).toBe(kind);
  });

  test("outside there is nothing", () => {
    expect(hitTest(floor, [9, 9], 0.1)).toBeNull();
  });

  test("a turned piece is hit where it is drawn", () => {
    const turned: Floor = updateItem(floor, { kind: "furniture", id: "f1" }, { rotation: 90 });
    expect(hitTest(turned, [2, 1.9], 0.02)?.kind).toBe("furniture");
    expect(hitTest(turned, [2.9, 1], 0.02)?.kind).toBe("room");
  });

  test("a rectangle selects what is completely inside", () => {
    expect(itemsInside(floor, [1, 0.5], [3, 2]).map((r) => r.kind)).toEqual(["furniture"]);
    expect(itemsInside(floor, [5, 5], [-1, -1])).toHaveLength(6);
  });
});
