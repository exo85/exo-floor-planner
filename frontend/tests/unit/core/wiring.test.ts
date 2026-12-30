import { lane } from "../../../src/wiring/wiring-layer.ts";
import { describe, expect, test } from "vitest";
import { hitTest, itemsInside, outlineOf } from "../../../src/core/hit-test.ts";
import {
  addFloor,
  copyItems,
  deleteItems,
  emptyPlan,
  moveItems,
  pasteItems,
  sendToFloor,
  updateFloor,
} from "../../../src/core/ops.ts";
import { onlyRooms } from "../../../src/core/part.ts";
import { parsePlan } from "../../../src/core/schema.ts";
import type { Device, Furniture, Plan, Point } from "../../../src/core/types.ts";
import {
  addCircuit,
  addWiring,
  circuitColor,
  circuitOf,
  dataHubOf,
  hasWiring,
  placeNameAt,
  placeWiring,
  removeCircuit,
  setCircuit,
  toggleControl,
  updateCircuit,
  wiringMap,
} from "../../../src/core/wiring.ts";
import { floor, room, wall } from "./helpers.ts";

const device = (id: string, entity_id: string, x: number, y: number): Device => ({
  id,
  entity_id,
  x,
  y,
  z: 2.4,
  display: "auto",
  label: null,
  tap_action: null,
  hold_action: null,
  thresholds: null,
  color_on: null,
  color_off: null,
  outline_on: null,
  outline_off: null,
  period: null,
  light: null,
  camera: null,
});

const piece = (id: string, type: string, x: number, y: number): Furniture => ({
  id,
  type,
  x,
  y,
  z: 0,
  rotation: 0,
  w: 0.4,
  d: 0.15,
  h: 0.7,
  color: null,
  wood_color: null,
  part_colors: {},
  doors: null,
  drawers: null,
  drawers_at: null,
  entity: null,
  door_entities: [],
  light: null,
});

/** One room of 6 × 4 m, with a fuse box in the corner. */
const house = (): Plan => {
  const corners: Point[] = [
    [0, 0],
    [6, 0],
    [6, 4],
    [0, 4],
  ];
  return {
    ...emptyPlan("Home", "Ground floor"),
    floors: [
      floor({
        rooms: [{ ...room("r1", corners), name: "Kitchen" }],
        walls: corners.map((a, i) => wall(`w${i}`, a, corners[(i + 1) % 4]!)),
        furniture: [
          { ...piece("f1", "fuse_box", 0.1, 0.1), z: 1.4, h: 0.6 },
          { ...piece("f2", "router", 5.8, 3.8), z: 1, h: 0.05 },
        ],
        devices: [device("d1", "light.kitchen", 3, 2)],
      }),
    ],
  };
};

/** Two breakers with a socket each, and a switch for the lamp. */
const wired = () => {
  const one = addCircuit(house());
  const two = addCircuit(one.plan);
  const a = addWiring(two.plan, "ground", "socket", [3, 0.05], one.id);
  const b = addWiring(a.plan, "ground", "socket", [5, 0.05], two.id);
  const s = addWiring(b.plan, "ground", "switch", [0.05, 2], one.id);
  const plan = toggleControl(s.plan, s.id, "light.kitchen");
  return { plan, one: one.id, two: two.id, a: a.id, b: b.id, s: s.id };
};

const valid = (plan: Plan): unknown => {
  const result = parsePlan(JSON.parse(JSON.stringify(plan)));
  return result.ok ? [] : result.problems;
};

describe("breakers", () => {
  test("numbers go on as somebody has begun", () => {
    const { plan } = addCircuit(emptyPlan("Home", "Ground floor"));
    expect(plan.circuits[0]!.number).toBe("F1");
    const renamed = updateCircuit(plan, plan.circuits[0]!.id, { number: "2.09" });
    expect(addCircuit(renamed).plan.circuits[1]!.number).toBe("2.10");
    const words = updateCircuit(plan, plan.circuits[0]!.id, { number: "main" });
    expect(addCircuit(words).plan.circuits[1]!.number).toBe("F2");
  });

  test("a device hangs on one breaker only", () => {
    const { plan, one, two } = wired();
    const first = setCircuit(plan, "light.kitchen", one);
    expect(circuitOf(first, "light.kitchen")).toBe(one);
    const second = setCircuit(first, "light.kitchen", two);
    expect(second.circuits.map((c) => c.entities)).toEqual([[], ["light.kitchen"]]);
    expect(valid(second)).toEqual([]);
    expect(circuitOf(setCircuit(second, "light.kitchen", null), "light.kitchen")).toBeNull();
  });

  test("without a breaker, its points stay, and the other breakers keep their colours", () => {
    const { plan, one, two, a, b } = wired();
    const color = circuitColor(plan, two);
    const less = removeCircuit(plan, one);
    expect(circuitOf(less, a)).toBeNull();
    expect(circuitOf(less, b)).toBe(two);
    expect(circuitColor(less, two)).toBe(color);
    expect(less.floors[0]!.wiring).toHaveLength(3);
    expect(valid(less)).toEqual([]);
  });
});

describe("points", () => {
  test("a plan without them has nothing to show", () => {
    expect(hasWiring(house())).toBe(false);
    expect(hasWiring(wired().plan)).toBe(true);
  });

  test("a socket goes to the wall, a lamp stays where it is", () => {
    const f = house().floors[0]!;
    const [x, y] = placeWiring(f, "socket", [3, 0.3], 0.5);
    expect(x).toBeCloseTo(3);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(0.15);
    expect(placeWiring(f, "light", [3, 0.3], 0.5)).toEqual([3, 0.3]);
    expect(placeWiring(f, "socket", [3, 2], 0.5)).toEqual([3, 2]);
  });

  test("a deleted id is not used again: a switch can still know it", () => {
    const { plan, a, s } = wired();
    const known = toggleControl(plan, s, a);
    const less = updateFloor(known, "ground", (f) => deleteItems(f, [{ kind: "wiring", id: a }]));
    expect(less.floors[0]!.wiring.map((w) => w.id)).not.toContain(a);
    expect(addWiring(less, "ground", "light", [1, 1]).id).not.toBe(a);
  });

  test("network sockets have no breaker", () => {
    const { plan, one } = wired();
    const next = addWiring(plan, "ground", "network", [1, 1], one);
    expect(circuitOf(next.plan, next.id)).toBeNull();
  });

  test("move, and come along with a room", () => {
    const { plan, a } = wired();
    const f = plan.floors[0]!;
    const x = (g: typeof f): number => g.wiring.find((w) => w.id === a)!.x;
    expect(x(moveItems(f, [{ kind: "wiring", id: a }], [1, 0]))).toBe(4);
    expect(x(moveItems(f, [{ kind: "room", id: "r1" }], [1, 0]))).toBe(4);
    expect(onlyRooms(f, ["r1"]).wiring).toHaveLength(3);
  });

  test("the copy of a switch controls the copy of its lamp", () => {
    const { plan, s } = wired();
    const lamp = addWiring(plan, "ground", "light", [2, 2]);
    const f = toggleControl(lamp.plan, s, lamp.id).floors[0]!;
    const refs = [s, lamp.id].map((id) => ({ kind: "wiring", id }) as const);
    const copy = pasteItems(f, copyItems(f, refs)!, [4, 2]);
    const [newSwitch, newLamp] = copy.refs.map((r) => r.id);
    expect(copy.floor.wiring.find((w) => w.id === newSwitch)!.controls).toEqual([
      "light.kitchen",
      newLamp,
    ]);
  });

  test("on another floor, what moves keeps its id, and a copy gets a new one", () => {
    const { plan, s, a } = wired();
    const linked = toggleControl(plan, s, a);
    const two = addFloor(linked, "Attic");
    const refs = [{ kind: "wiring", id: a }] as const;
    const moved = sendToFloor(two.plan, "ground", refs, two.id, false)!;
    expect(moved.plan.floors.map((f) => f.wiring.length)).toEqual([2, 1]);
    expect(moved.plan.floors[1]!.wiring[0]!.id).toBe(a);
    expect(valid(moved.plan)).toEqual([]);
    const copied = sendToFloor(two.plan, "ground", refs, two.id, true)!;
    expect(copied.plan.floors.map((f) => f.wiring.length)).toEqual([3, 1]);
    expect(copied.refs[0]!.id).not.toBe(a);
    expect(valid(copied.plan)).toEqual([]);
  });

  test("a copy of a floor has no points: they are not the same ones", () => {
    const { plan } = wired();
    const next = addFloor(plan, "Attic", { copyFrom: "ground" }).plan;
    expect(next.floors[1]!.wiring).toEqual([]);
    expect(valid(next)).toEqual([]);
  });

  test("are found only while somebody works on the installation", () => {
    const { plan, a } = wired();
    const f = plan.floors[0]!;
    expect(hitTest(f, [3, 0.05], 0.1)?.kind).not.toBe("wiring");
    expect(hitTest(f, [3, 0.05], 0.1, { wiring: true })).toEqual({ kind: "wiring", id: a });
    // The room below is not in the way of an empty place.
    expect(hitTest(f, [2, 2], 0.1, { wiring: true })).toBeNull();
    expect(hitTest(f, [3, 2], 0.1, { wiring: true })).toEqual({ kind: "device", id: "d1" });
    expect(itemsInside(f, [-1, -1], [7, 5], true)).toHaveLength(3);
    expect(itemsInside(f, [-1, -1], [7, 5]).some((r) => r.kind === "wiring")).toBe(false);
    expect(outlineOf(f, { kind: "wiring", id: a })).toEqual([[3, 0.05]]);
  });

  test("know their room, also on a wall", () => {
    const f = wired().plan.floors[0]!;
    expect(placeNameAt(f, [3, 0.05])).toBe("Kitchen");
    expect(placeNameAt(f, [30, 0])).toBe("");
  });
});

describe("what the installation looks like", () => {
  test("breakers in the same wall lie side by side", () => {
    const { plan, one, two } = wired();
    const map = wiringMap(plan, plan.floors[0]!);
    const shared = map.power.filter((c) => c.lanes === 2);
    expect(new Set(shared.map((c) => c.circuitId))).toEqual(new Set([one, two]));
    // From three metres on, only the second one goes further.
    const far = map.power.filter((c) => c.a[2] === c.b[2] && Math.max(c.a[0], c.b[0]) > 3.01);
    expect(new Set(far.map((c) => c.circuitId))).toEqual(new Set([two]));
    expect(map.box).toEqual({ at: [0.1, 0.1], z: 2, here: true });
  });

  test("devices have a place in it when a breaker or a switch knows them", () => {
    const { plan, one, s } = wired();
    const map = wiringMap(plan, plan.floors[0]!);
    expect(map.links.map(({ from, to }) => [from.id, to.ref])).toEqual([[s, "light.kitchen"]]);
    expect(map.items.find((i) => i.kind === "device")!.circuitId).toBeNull();
    const fed = setCircuit(plan, "light.kitchen", one);
    const next = wiringMap(fed, fed.floors[0]!);
    // To a lamp in the middle of the room, the cable goes along the ceiling.
    expect(next.power.some((c) => c.b[0] === 3 && c.b[1] === 2 && c.a[2] === 2.4)).toBe(true);
  });

  test("network sockets hang on the router, or better on a network cabinet", () => {
    const { plan } = wired();
    const next = addWiring(plan, "ground", "network", [1, 0.05]).plan;
    const map = wiringMap(next, next.floors[0]!);
    expect(map.data.length).toBeGreaterThan(0);
    expect(map.dataBox!.at).toEqual([5.8, 3.8]);
    const rack = updateFloor(next, "ground", (f) => ({
      ...f,
      furniture: [...f.furniture, piece("f3", "network_rack", 1, 3)],
    }));
    expect(dataHubOf(rack)!.at).toEqual([1, 3]);
    const none = updateFloor(next, "ground", (f) => ({ ...f, furniture: [] }));
    expect(wiringMap(none, none.floors[0]!).data).toEqual([]);
    expect(wiringMap(none, none.floors[0]!).dataBox).toBeNull();
  });

  test("on another floor, the cables come from below", () => {
    const { plan, one } = wired();
    const two = addFloor(plan, "Attic", { copyFrom: "ground" });
    const next = addWiring(two.plan, two.id, "socket", [3, 0.05], one).plan;
    const map = wiringMap(next, next.floors[1]!);
    expect(map.box).toMatchObject({ at: [0.1, 0.1], here: false });
    expect(map.items).toHaveLength(1);
    expect(map.power.length).toBeGreaterThan(0);
  });

  test("a card with only some rooms shows only what is in them", () => {
    const { plan } = wired();
    const none = { ...plan.floors[0]!, wiring: [], devices: [] };
    const map = wiringMap(plan, none);
    expect([map.items, map.power, map.links, map.box]).toEqual([[], [], [], null]);
  });
});

describe("lane", () => {
  test("keeps a single cable where it is", () => {
    expect(lane([0, 0], [10, 0], 0, 1)).toEqual([
      [0, 0],
      [10, 0],
    ]);
  });

  test("puts cables on the same side, whichever way they run", () => {
    const [a, b] = lane([0, 0], [10, 0], 0, 2);
    const [c, d] = lane([10, 0], [0, 0], 0, 2);
    expect(a[1]).toBeCloseTo(d[1]);
    expect(b[1]).toBeCloseTo(c[1]);
    expect(lane([0, 0], [10, 0], 1, 2)[0][1]).toBeCloseTo(-a[1]);
    expect(a[1]).not.toBe(0);
  });
});
