import { describe, expect, test } from "vitest";
import { hidesUnder, itemsAt, overlapping } from "../../../src/core/hit-test.ts";
import { addDevice, addFurniture, updateItem, type ItemRef } from "../../../src/core/ops.ts";
import type { Floor, Furniture } from "../../../src/core/types.ts";
import { floor } from "./helpers.ts";

const put = (on: Floor, type: string, more: Partial<Furniture>): { floor: Floor; ref: ItemRef } => {
  const added = addFurniture(on, type as Furniture["type"], [more.x ?? 2, more.y ?? 2]);
  const ref = { kind: "furniture", id: added.id } as const;
  return { floor: updateItem(added.floor, ref, { rotation: 0, ...more }), ref };
};
// A strip below a wall cabinet, and another cabinet right next to it.
const one = put({ ...floor(), furniture: [], devices: [] }, "wardrobe", {
  x: 2,
  y: 2,
  w: 0.6,
  d: 0.4,
  z: 1.4,
  h: 0.7,
});
const two = put(one.floor, "led_strip", { x: 2, y: 2, w: 0.5, d: 0.03, z: 1.37, h: 0.03 });
const three = put(two.floor, "wardrobe", { x: 2.6, y: 2, w: 0.6, d: 0.4, z: 1.4, h: 0.7 });
const plan = three.floor;
const [cabinet, strip, next] = [one.ref, two.ref, three.ref];

describe("things that lie under others", () => {
  test("a tap finds all of them, the highest one first", () => {
    expect(itemsAt(plan, [2, 2], 0.02)).toEqual([cabinet, strip]);
    expect(itemsAt(plan, [2, 2.15], 0.02)).toEqual([cabinet]);
    const lamp = addDevice(plan, "light.a", [2, 2]);
    expect(itemsAt(lamp.floor, [2, 2], 0.02)[0]).toEqual({ kind: "device", id: lamp.id });
  });

  test("one sees what overlaps, but not what only stands next to it", () => {
    expect(overlapping(plan, cabinet)).toEqual([strip]);
    expect(overlapping(plan, strip)).toEqual([cabinet]);
    expect(overlapping(plan, next)).toEqual([]);
    const lamp = addDevice(plan, "light.a", [2.1, 2.1]);
    const device = { kind: "device", id: lamp.id } as const;
    expect(overlapping(lamp.floor, device)).toEqual([cabinet]);
    expect(overlapping(lamp.floor, cabinet)).toEqual([device, strip]);
  });

  test("turned pieces only overlap where they really are", () => {
    const turned = updateItem(plan, next, { x: 2.5, y: 2.5, rotation: 45 });
    expect(overlapping(turned, next)).toEqual([]);
    expect(overlapping(updateItem(turned, next, { rotation: 0, x: 2.4, y: 2.3 }), next)).toEqual([
      cabinet,
    ]);
  });

  test("a small thing hides under a larger one, and never the other way round", () => {
    expect(hidesUnder(plan, strip, cabinet, 0.3)).toBe(true);
    expect(hidesUnder(plan, cabinet, strip, 0.3)).toBe(false);
    const lamp = addDevice(plan, "light.a", [2, 2]);
    const device = { kind: "device", id: lamp.id } as const;
    // The button covers the strip completely, or only its middle.
    expect(hidesUnder(lamp.floor, strip, device, 0.3)).toBe(true);
    expect(hidesUnder(lamp.floor, strip, device, 0.1)).toBe(false);
  });
});
