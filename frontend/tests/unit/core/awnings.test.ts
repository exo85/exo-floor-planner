import { describe, expect, test } from "vitest";
import { furnitureParts } from "../../../src/core/furniture.ts";
import { addFurniture, emptyFloor } from "../../../src/core/ops.ts";
import { glowsOf, pieceButtons } from "../../../src/core/piece-buttons.ts";
import { doorsOf, sensorDoors, stillParts } from "../../../src/core/piece-doors.ts";
import type { Floor, Furniture } from "../../../src/core/types.ts";
import type { States } from "../../../src/core/device-state.ts";

const AWNINGS = [
  "awning",
  "cassette_awning",
  "free_awning",
  "window_awning",
  "dutch_awning",
  "side_awning",
  "cloth_pergola",
];

const placed = (type: string, patch: Partial<Furniture> = {}): Floor =>
  addFurniture(emptyFloor("a", "A"), type, [3, 2], 0, patch).floor;
const piece = (type: string, patch: Partial<Furniture> = {}): Furniture =>
  placed(type, patch).furniture[0]!;
/** How much of the plan the cloth covers. */
const covered = (f: Furniture): number =>
  furnitureParts(f)
    .filter((p) => p.door !== null)
    .reduce((sum, p) => sum + p.w * p.d, 0);

describe.each(AWNINGS)("%s", (type) => {
  test("is out at first, and gets smaller until it is rolled up", () => {
    expect(piece(type).out).toBe(100);
    const [out, half, up] = [100, 50, 0].map((at) => covered(piece(type, { out: at })));
    expect(half! / out!).toBeGreaterThan(0.4);
    expect(half! / out!).toBeLessThan(0.75);
    expect(up! / out!).toBeLessThan(0.3);
  });

  test("never sticks out of its place", () => {
    for (const out of [0, 30, 100]) {
      const f = piece(type, { out });
      for (const p of furnitureParts(f)) {
        const [w, d] = Math.abs(p.turn) === 90 ? [p.d, p.w] : [p.w, p.d];
        expect(Math.abs(p.x) + w / 2).toBeLessThan(f.w / 2 + 0.08);
        expect(Math.abs(p.y) + d / 2).toBeLessThan(f.d / 2 + 0.08);
        expect(p.z).toBeGreaterThanOrEqual(-0.001);
        expect(p.z + p.h + p.rise).toBeLessThan(f.h + 0.12);
      }
    }
  });
});

describe("an awning", () => {
  test("its arms come in with the cloth", () => {
    const longest = (out: number): number =>
      Math.max(
        ...furnitureParts(piece("awning", { out }))
          .filter((p) => p.tone === "metal")
          .map((p) => p.d),
      );
    expect(longest(100)).toBeGreaterThan(1.3);
    expect(longest(0)).toBeLessThan(0.1);
  });

  test("a motor knows better than what was drawn", () => {
    const f = piece("awning", { out: 0, door_entities: ["cover.terrace"] });
    expect(covered(f)).toBeCloseTo(covered(piece("awning")));
    expect(stillParts(f).some((p) => p.door)).toBe(false);
  });

  test("with cloth on both sides has one motor for both", () => {
    const f = placed("free_awning", { door_entities: ["cover.terrace"] });
    expect(doorsOf(furnitureParts(f.furniture[0]!))).toHaveLength(2);
    expect(sensorDoors(f).map((d) => d.sensor)).toEqual(["cover.terrace", "cover.terrace"]);
    expect(stillParts(f.furniture[0]!).some((p) => p.door)).toBe(false);
  });

  test("a tap moves it, and it does not shine like a lamp", () => {
    const f = placed("awning", { door_entities: ["input_boolean.awning"] });
    const [button, ...rest] = pieceButtons(f);
    expect(rest).toEqual([]);
    expect(button!.device).toMatchObject({
      entity_id: "input_boolean.awning",
      tap_action: { action: "toggle" },
      hold_action: { action: "more-info" },
    });
    const states = {
      "input_boolean.awning": { entity_id: "input_boolean.awning", state: "on", attributes: {} },
    } as unknown as States;
    expect(glowsOf(f, states)).toEqual([]);
    // One only looks at a sensor.
    const seen = placed("awning", { door_entities: ["binary_sensor.awning"] });
    expect(pieceButtons(seen)[0]!.device.tap_action).toEqual({ action: "more-info" });
    expect(pieceButtons(placed("fridge", { door_entities: ["cover.a"] }))).toEqual([]);
  });
});
