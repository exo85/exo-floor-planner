import { describe, expect, test } from "vitest";
import { openingState, type States } from "../../../src/core/device-state.ts";
import { doorLeafEnd, floorGeometry } from "../../../src/core/floor-geometry.ts";
import { locate } from "../../../src/core/locate.ts";
import { emptyPlan } from "../../../src/core/ops.ts";
import { parsePlan } from "../../../src/core/schema.ts";
import { turnOpening } from "../../../src/core/topology.ts";
import { SCHEMA_VERSION, type Floor, type Opening, type Wing } from "../../../src/core/types.ts";
import {
  asSeen,
  contactPlaces,
  contactsOf,
  mirrored,
  resizeWing,
  setWings,
  wingShapes,
} from "../../../src/core/wings.ts";
import { door, floor, room, wall } from "./helpers.ts";

const wing = (kind: Wing["kind"], contact_entity: string | null = null, share = 1): Wing => ({
  kind,
  share,
  contact_entity,
});
const window = (wings: readonly Wing[], more: Partial<Opening> = {}): Opening => ({
  ...door("o", "w", 2, 2),
  type: "window",
  sill: 0.9,
  height: 1.2,
  wings,
  ...more,
});
const home = (o: Opening) =>
  floor({
    rooms: [
      room("r", [
        [0, 0],
        [4, 0],
        [4, 3],
        [0, 3],
      ]),
    ],
    walls: [wall("w", [0, 0], [4, 0])],
    openings: [o],
  });
const shapeOf = (o: Opening) => floorGeometry(home(o)).openings[0]!;
const plan = (floors: Floor[]) => ({ ...emptyPlan("Home", "Ground floor"), floors });
const states = (all: Record<string, string>): States =>
  Object.fromEntries(
    Object.entries(all).map(([entity_id, state]) => [
      entity_id,
      { entity_id, state, attributes: {} },
    ]),
  );

describe("the wings of a window", () => {
  test("without wings there is one, as wide as the window", () => {
    const g = shapeOf(window([], { hinge: "right" }));
    const [only, ...others] = wingShapes(g);
    expect(others).toEqual([]);
    expect(only).toMatchObject({ kind: "right", from: 1, to: 3 });
    expect(only!.hinge).toEqual(g.hinge);
    expect(only!.latch).toEqual(g.latch);
  });

  test("they stand side by side, as wide as their share", () => {
    const shapes = wingShapes(
      shapeOf(window([wing("left"), wing("fixed", null, 2), wing("right")])),
    );
    expect(shapes.map((s) => [s.kind, s.from, s.to])).toEqual([
      ["left", 1, 1.5],
      ["fixed", 1.5, 2.5],
      ["right", 2.5, 3],
    ]);
    expect(shapes[0]!.hinge[0]).toBeCloseTo(1);
    expect(shapes[2]!.hinge[0]).toBeCloseTo(3);
  });

  test("each one turns around its own hinge", () => {
    const [left, right] = wingShapes(shapeOf(window([wing("left"), wing("right")])));
    expect(doorLeafEnd(left!, 0)[0]).toBeCloseTo(2);
    expect(doorLeafEnd(right!, 0)[0]).toBeCloseTo(2);
    const [a, b] = [doorLeafEnd(left!, 1), doorLeafEnd(right!, 1)];
    expect(a[0]).toBeCloseTo(1);
    expect(b[0]).toBeCloseTo(3);
    // Both open into the same room.
    expect(a[1]).toBeCloseTo(b[1]);
    expect(Math.abs(a[1])).toBeCloseTo(1);
  });

  test("a sliding door does not have wings", () => {
    const o = window([wing("left"), wing("right", "binary_sensor.b")], { type: "sliding_door" });
    expect(wingShapes(shapeOf(o))).toHaveLength(1);
    expect(contactsOf(o)).toEqual([]);
  });
});

describe("sensors of wings", () => {
  const o = window([
    wing("left", "binary_sensor.a"),
    wing("fixed"),
    wing("tilt", "binary_sensor.b"),
  ]);

  test("only the wing that is open is drawn open", () => {
    const s = openingState(o, states({ "binary_sensor.a": "off", "binary_sensor.b": "on" }));
    expect(s).toMatchObject({ open: 1, wings: [0, null, 1], problem: null });
  });

  test("closed is only what every sensor calls closed", () => {
    const shut = states({ "binary_sensor.a": "off", "binary_sensor.b": "off" });
    expect(openingState(o, shut)).toMatchObject({ open: 0, problem: null });
    const broken = states({ "binary_sensor.a": "off", "binary_sensor.b": "unavailable" });
    expect(openingState(o, broken).problem).toBe("unavailable");
  });

  test("a sensor for the whole window is for all wings that open and have none", () => {
    const whole = window([wing("left"), wing("fixed"), wing("right", "binary_sensor.b")], {
      contact_entity: "binary_sensor.all",
    });
    const s = openingState(whole, states({ "binary_sensor.all": "on", "binary_sensor.b": "off" }));
    expect(s).toMatchObject({ open: 1, wings: [1, null, 0] });
  });

  test("they are found at their own wing", () => {
    const g = shapeOf(o);
    expect(contactsOf(o)).toEqual(["binary_sensor.a", "binary_sensor.b"]);
    const places = contactPlaces(g);
    expect(places.map((p) => p.entity)).toEqual(["binary_sensor.a", "binary_sensor.b"]);
    expect(places[0]!.at[0]).toBeCloseTo(4 / 3);
    expect(places[1]!.at[0]).toBeCloseTo(8 / 3);
    const spot = locate(plan([home(o)]), "binary_sensor.b");
    expect(spot!.at[0]).toBeCloseTo(8 / 3);
  });
});

describe("changing wings", () => {
  test("a wall that is drawn the other way round changes nothing that one sees", () => {
    const o = window([wing("left", "binary_sensor.a", 2), wing("tilt")]);
    expect(turnOpening(o)).toMatchObject({
      swing: "out",
      wings: [wing("tilt"), wing("right", "binary_sensor.a", 2)],
    });
  });

  test("two wings open from the middle, like most windows", () => {
    const o = window([], { hinge: "left" });
    expect(setWings(o, 2).map((w) => w.kind)).toEqual(["left", "right"]);
    expect(setWings(o, 3).map((w) => w.kind)).toEqual(["left", "fixed", "right"]);
  });

  test("the only wing keeps its sensor on the window, and more wings keep theirs", () => {
    const o = window([wing("left", "binary_sensor.a"), wing("right", "binary_sensor.b")]);
    expect(setWings(o, 3).slice(0, 2)).toEqual(o.wings);
    expect(setWings(o, 1)).toEqual([]);
  });
});

test("a wing gets a width in metres, and the others share the rest as before", () => {
  const o = window([wing("left"), wing("fixed", null, 2), wing("right")]);
  const wider = { ...o, wings: resizeWing(o, 0, 0.8) };
  const widths = wingShapes(shapeOf(wider)).map((s) => s.to - s.from);
  [0.8, 0.8, 0.4].forEach((w, i) => expect(widths[i]).toBeCloseTo(w, 2));
  // Every other wing keeps at least a little.
  const all = { ...o, wings: resizeWing(o, 1, 9) };
  expect(Math.min(...wingShapes(shapeOf(all)).map((s) => s.to - s.from))).toBeGreaterThan(0.05);
  expect(parsePlan(plan([home(all)])).ok).toBe(true);
});

test.each([
  [[0, 0], [4, 0], "left", "right", [0, 1]],
  [[4, 0], [0, 0], "right", "left", [1, 0]],
  [[0, 0], [0, 4], "top", "bottom", [0, 1]],
  [[0, 4], [0, 0], "bottom", "top", [1, 0]],
] as const)("from %j to %j, sides are called as one sees them", (a, b, left, right, order) => {
  const seen = asSeen({ ...wall("w", [...a], [...b]) }, 2);
  expect(seen).toEqual({ sides: { left, right }, order });
});

test("the other hinge side turns the whole window over", () => {
  const o = window([wing("left", "binary_sensor.a", 2), wing("tilt")]);
  expect(mirrored(o)).toEqual({
    hinge: "right",
    wings: [wing("tilt"), wing("right", "binary_sensor.a", 2)],
  });
});

test("plans keep wings, and older ones get none", () => {
  const o = window([wing("left", "binary_sensor.a"), wing("tilt", null, 2.5)]);
  const good = parsePlan(plan([home(o)]));
  expect(good.ok && good.plan.floors[0]!.openings[0]!.wings).toEqual(o.wings);
  const { wings: _, ...old } = o;
  const before = parsePlan({
    ...plan([home(o)]),
    schema: 29,
    floors: [{ ...home(o), openings: [old] }],
  });
  expect(before.ok && before.plan.schema).toBe(SCHEMA_VERSION);
  expect(before.ok && before.plan.floors[0]!.openings[0]!.wings).toEqual([]);
  const many = window(Array.from({ length: 7 }, () => wing("left")));
  expect(parsePlan(plan([home(many)])).ok).toBe(false);
});
