import { describe, expect, it } from "vitest";
import { buildDemoPlan } from "../../../../preview/demo/build-plan.ts";
import type { States } from "../../../src/core/device-state.ts";
import { pieceMarks, silhouette } from "../../../src/core/piece-marks.ts";
import type { Device, Floor, Furniture, LookRule, Plan } from "../../../src/core/types.ts";

const demo = buildDemoPlan();
const first = demo.floors[0]!;
const lamp = (id: string, more: Partial<Furniture> = {}): Furniture => ({
  ...first.furniture[0]!,
  id,
  type: "floor_lamp",
  entity: `light.${id}`,
  x: 2,
  y: 2,
  z: 0,
  w: 0.4,
  d: 0.4,
  h: 1.6,
  rotation: 0,
  tap_action: null,
  mark: null,
  mark_color: null,
  mark_size: null,
  looks: [],
  ...more,
});
const floorOf = (furniture: Furniture[], devices: Device[] = []): Floor => ({
  ...first,
  furniture,
  devices,
});
const house = (more: Partial<Plan> = {}): Plan => ({ ...demo, ...more });
const states = (all: Record<string, string>): States =>
  Object.fromEntries(
    Object.entries(all).map(([entity_id, state]) => [
      entity_id,
      { entity_id, state, attributes: {}, last_changed: "", last_updated: "" },
    ]),
  ) as unknown as States;
const outline = house({ piece_mark: "outline" });

describe("furniture that is a button stands out", () => {
  it("not at all, as long as nobody wants it", () => {
    expect(pieceMarks(house({ piece_mark: "none" }), floorOf([lamp("a")]), null)).toEqual([]);
  });

  it("all of it as the house says, and only what one can switch", () => {
    const floor = floorOf([
      lamp("a"),
      lamp("b", { type: "sofa", entity: null }),
      lamp("c", { type: "fridge", entity: "sensor.c" }),
    ]);
    expect(pieceMarks(outline, floor, null)).toMatchObject([
      { id: "button:a", look: "outline", color: null, isOn: false },
    ]);
  });

  it("a piece can have another look and another colour, or none", () => {
    const plan = house({ piece_mark: "glow", piece_mark_color: "#112233" });
    const floor = floorOf([
      lamp("a"),
      lamp("b", { mark: "dot" }),
      lamp("c", { mark_color: "#445566" }),
      lamp("d", { mark: "none" }),
    ]);
    expect(pieceMarks(plan, floor, null).map((m) => [m.look, m.color])).toEqual([
      ["glow", "#112233"],
      ["dot", "#112233"],
      ["glow", "#445566"],
    ]);
  });

  it("one piece can stand out alone", () => {
    const floor = floorOf([lamp("a"), lamp("b", { mark: "outline" })]);
    expect(pieceMarks(house({ piece_mark: "none" }), floor, null).map((m) => m.id)).toEqual([
      "button:b",
    ]);
  });

  it("the line is as wide as the house says, or as this piece says", () => {
    const plan = house({ piece_mark: "outline", piece_mark_size: 4 });
    const floor = floorOf([lamp("a"), lamp("b", { mark_size: 9 })]);
    expect(pieceMarks(plan, floor, null).map((m) => m.size)).toEqual([4, 9]);
  });

  it("a condition gives any piece a line, or takes it away", () => {
    const red: LookRule = {
      entity: null,
      test: "is",
      value: "off",
      color: null,
      outline: "on",
      outline_color: "#e53935",
    };
    const fridge = lamp("c", { type: "fridge", entity: "binary_sensor.fridge", looks: [red] });
    const plain = house({ piece_mark: "none" });
    const of = (state: string): unknown[] =>
      pieceMarks(plain, floorOf([fridge]), states({ "binary_sensor.fridge": state }));
    expect(of("on")).toEqual([]);
    expect(of("off")).toMatchObject([{ id: "look:c", look: "outline", color: "#e53935" }]);
    // While nobody knows the states, nothing is wrong.
    expect(pieceMarks(plain, floorOf([fridge]), null)).toEqual([]);

    const hides = lamp("a", { looks: [{ ...red, value: "on", outline: "off" }] });
    const floor = floorOf([hides, lamp("b", { looks: [{ ...red, entity: "light.a" }] })]);
    const now = states({ "light.a": "on", "light.b": "on" });
    expect(pieceMarks(outline, floor, now).map((m) => m.id)).toEqual(["button:b"]);
    const later = pieceMarks(outline, floor, states({ "light.a": "off", "light.b": "on" }));
    expect(later.map((m) => [m.id, m.color])).toEqual([
      ["button:a", null],
      ["button:b", "#e53935"],
    ]);
  });

  it("knows what is on", () => {
    const floor = floorOf([lamp("a"), lamp("b")]);
    const now = states({ "light.a": "on", "light.b": "off" });
    expect(pieceMarks(outline, floor, now).map((m) => m.isOn)).toEqual([true, false]);
  });

  it("what has an icon on it or does nothing needs no mark, unless somebody wants one", () => {
    const icon = { ...first.devices[0]!, entity_id: "light.a", display: "auto" } as Device;
    const none = { action: "none" } as const;
    expect(pieceMarks(outline, floorOf([lamp("a")], [icon]), null)).toEqual([]);
    expect(pieceMarks(outline, floorOf([lamp("a", { tap_action: none })]), null)).toEqual([]);
    const wanted = floorOf([lamp("a", { mark: "dot" })], [icon]);
    expect(pieceMarks(outline, wanted, null)).toHaveLength(1);
  });
});

describe("the outline of a piece", () => {
  const size = (f: Furniture, axis: 0 | 1 | 2): [number, number] => {
    const all = silhouette(f).map((p) => p[axis]);
    return [Math.min(...all), Math.max(...all)];
  };

  it("is where the piece is, and as high", () => {
    const f = lamp("a", { x: 5, y: 3, z: 0.5 });
    const [left, right] = size(f, 0);
    expect(left).toBeGreaterThanOrEqual(4.79);
    expect(right).toBeLessThanOrEqual(5.21);
    expect((left + right) / 2).toBeCloseTo(5, 1);
    expect(size(f, 2)[0]).toBeCloseTo(0.5, 1);
    expect(size(f, 2)[1]).toBeCloseTo(2.1, 1);
  });

  it("is round for round things, and turns with the piece", () => {
    // Nothing reaches the corners of its box.
    const far = silhouette(lamp("a")).map(([x, y]) => Math.hypot(x - 2, y - 2));
    expect(Math.max(...far)).toBeLessThan(0.22);
    const sofa = lamp("s", { type: "sofa", w: 2, d: 0.8, h: 0.8, rotation: 90 });
    const [left, right] = size(sofa, 0);
    const [top, bottom] = size(sofa, 1);
    expect(right - left).toBeCloseTo(0.8, 1);
    expect(bottom - top).toBeCloseTo(2, 1);
  });

  it("is made only once", () => {
    const f = lamp("a");
    expect(silhouette(f)).toBe(silhouette(f));
  });
});
