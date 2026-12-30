import { describe, expect, test } from "vitest";
import { FURNITURE, furnitureParts } from "../../../src/core/furniture.ts";
import { FRONTS } from "../../../src/core/furniture/fronts.ts";
import { addFurniture, swapPiece } from "../../../src/core/ops.ts";
import { changeFront, doorsOf, frontOf, type PieceDoor } from "../../../src/core/piece-doors.ts";
import type { Furniture } from "../../../src/core/types.ts";
import { floor } from "./helpers.ts";

const piece = (type: string, more: Partial<Furniture> = {}): Furniture => ({
  ...addFurniture(floor(), type, [0, 0]).floor.furniture[0]!,
  ...more,
});
const doors = (f: Furniture): PieceDoor[] => doorsOf(furnitureParts(f));
const count = (f: Furniture, drawers: boolean): number =>
  doors(f).filter((d) => (d.kind === "drawer") === drawers).length;

describe("number of doors and drawers", () => {
  test("without a choice, a piece is as it always was", () => {
    for (const type of FURNITURE) {
      const plain = furnitureParts(type);
      expect(furnitureParts({ ...type, doors: null, drawers: null, drawers_at: null })).toEqual(
        plain,
      );
    }
  });

  test("cabinets, kitchens and dressers have it, a fridge does not", () => {
    for (const type of ["wardrobe", "dresser", "kitchen_counter", "kitchen_l", "vanity_unit"]) {
      expect(frontOf(piece(type))).not.toBeNull();
    }
    for (const type of ["fridge", "sofa", "shower", "garden_gate", "unknown_thing"]) {
      expect(frontOf(piece(type))).toBeNull();
    }
    expect(frontOf(piece("kitchen_counter"))).toMatchObject({ doors: 3, drawers: 0 });
    expect(frontOf(piece("dresser"))).toMatchObject({ doors: 0, drawers: 6 });
  });

  const types = Object.keys(FRONTS);
  test.each(types)("%s: any number, inside of its front and without overlaps", (type) => {
    const usual = piece(type);
    const front = frontOf(usual)!;
    expect(front).not.toBeNull();
    const others = doors(usual).length - front.doors - front.drawers;
    for (const scale of [0.7, 1, 1.6]) {
      for (const [d, r] of [
        [1, 0],
        [5, 0],
        [0, 1],
        [0, 7],
        [2, 3],
        [3, 2],
      ] as const) {
        const wanted = front.canHaveDoors ? { doors: d, drawers: r } : { doors: null, drawers: r };
        const size = { w: usual.w * scale };
        for (const drawers_at of [null, "above", "below", "left", "right"] as const) {
          const f = { ...usual, ...size, ...wanted, drawers_at };
          const shown = frontOf(f)!;
          expect(shown.drawers).toBe(r);
          if (front.canHaveDoors) expect(shown.doors).toBe(d);
          // What else opens is still there, such as the cabinets on the wall.
          const plain = { ...usual, ...size };
          const rest = doors(plain).length - frontOf(plain)!.doors - frontOf(plain)!.drawers;
          expect(doors(f)).toHaveLength(rest + shown.doors + shown.drawers);
          const boxes = shown.at.map(({ parts: [p] }) => p!);
          for (const [i, a] of boxes.entries()) {
            expect(a.w).toBeGreaterThan(0.02);
            expect(a.h).toBeGreaterThan(0.005);
            for (const b of boxes.slice(i + 1)) {
              const apart =
                Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - 1e-6 ||
                a.z >= b.z + b.h - 1e-6 ||
                b.z >= a.z + a.h - 1e-6;
              expect(apart).toBe(true);
            }
          }
        }
      }
    }
    expect(others).toBeGreaterThanOrEqual(0);
  });

  test("drawers are above the doors of a counter, and below those of a wardrobe", () => {
    const heights = (f: Furniture, drawer: boolean): number[] =>
      doors(f)
        .filter((d) => (d.kind === "drawer") === drawer)
        .map((d) => d.parts[0]!.z);
    const counter = piece("kitchen_counter", { doors: 3, drawers: 3 });
    expect(Math.min(...heights(counter, true))).toBeGreaterThan(
      Math.max(...heights(counter, false)),
    );
    const wardrobe = piece("wardrobe", { doors: 2, drawers: 2 });
    expect(Math.max(...heights(wardrobe, true))).toBeLessThan(
      Math.min(...heights(wardrobe, false)),
    );
  });

  test("drawers can stand next to the doors", () => {
    const f = piece("kitchen_counter", { doors: 2, drawers: 3, drawers_at: "left" });
    const xs = (drawer: boolean): number[] =>
      doors(f)
        .filter((d) => (d.kind === "drawer") === drawer)
        .map((d) => d.parts[0]!.x);
    expect(new Set(xs(true)).size).toBe(1);
    expect(Math.max(...xs(true))).toBeLessThan(Math.min(...xs(false)));
  });

  test("sliding doors stay sliding doors", () => {
    const kinds = doors(piece("sliding_wardrobe", { doors: 4 })).map((d) => d.kind);
    expect(kinds).toHaveLength(4);
    expect(kinds.every((k) => k.startsWith("slide"))).toBe(true);
  });

  test("none at all is an open front", () => {
    expect(count(piece("wardrobe", { doors: 0, drawers: 0 }), false)).toBe(0);
  });

  test("a number from a newer or broken plan does no harm", () => {
    expect(doors(piece("sofa", { doors: 4, drawers: 3 }))).toHaveLength(0);
  });
});

describe("changing the number", () => {
  test("sensors stay at their doors", () => {
    const f = piece("kitchen_counter", {
      door_entities: ["binary_sensor.first", null, "binary_sensor.third"],
    });
    const next = { ...f, ...changeFront(f, { drawers: 2 }) };
    const all = doors(next);
    const at = (sensor: string): PieceDoor => all[next.door_entities.indexOf(sensor)]!;
    expect(at("binary_sensor.first").kind).toBe("left");
    expect(at("binary_sensor.first").parts[0]!.x).toBeLessThan(0);
    expect(at("binary_sensor.third").parts[0]!.x).toBeGreaterThan(0);
  });

  test("the usual number again is no choice any more", () => {
    const f = piece("kitchen_counter", { doors: 5 });
    expect(changeFront(f, { doors: 3 })).toMatchObject({ doors: null, drawers: null });
    expect(changeFront(f, { doors: 4 })).toMatchObject({ doors: 4 });
  });

  test("another piece begins with its own number", () => {
    const { floor: one, id } = addFurniture(floor(), "kitchen_counter", [0, 0]);
    const chosen = { ...one, furniture: one.furniture.map((f) => ({ ...f, doors: 5 })) };
    expect(swapPiece(chosen, id, "wardrobe").furniture[0]).toMatchObject({ doors: null });
  });
});
