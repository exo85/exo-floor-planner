import { describe, expect, test } from "vitest";
import { furnitureParts, furnitureType } from "../../../src/core/furniture.ts";
import { area, isSimplePolygon } from "../../../src/core/geometry/polygon.ts";
import { addFurniture, emptyFloor, swapPiece } from "../../../src/core/ops.ts";
import { OWN_MODEL, ownModels } from "../../../src/core/own-model.ts";
import { inProportion, layersOf, metresOf } from "../../../src/core/model-shape.ts";
import type { Furniture, OwnModel } from "../../../src/core/types.ts";
import { boxes } from "../../make-glb.ts";

/** Boxes in a room of 1 by 1 by 1: left, back, bottom, width, depth, height. */
const sofa = boxes([
  [0, 0, 0, 1, 1, 0.45],
  [0, 0, 0.45, 1, 0.25, 0.55],
]);
const corner = boxes([
  [0, 0, 0, 1, 0.4, 0.5],
  [0, 0.4, 0, 0.3, 0.6, 0.5],
]);

describe("the shape of an own model", () => {
  test("a sofa is a seat with a back", () => {
    const [seat, back, ...rest] = layersOf(sofa);
    expect(rest).toEqual([]);
    expect(seat).toMatchObject({ z0: 0, z1: 0.45 });
    expect(area(seat!.points)).toBeCloseTo(1, 1);
    expect(back).toMatchObject({ z0: 0.45, z1: 1 });
    expect(area(back!.points)).toBeCloseTo(0.25, 1);
    // The back of a piece is at the top of the plan.
    expect(Math.max(...back!.points.map(([, y]) => y))).toBeLessThan(0.3);
  });

  test("what goes around a corner stays like that", () => {
    const layers = layersOf(corner);
    expect(layers).toHaveLength(1);
    expect(layers[0]!.z1).toBe(1);
    expect(area(layers[0]!.points)).toBeCloseTo(0.4 + 0.18, 1);
    expect(layers[0]!.points.length).toBeLessThanOrEqual(8);
  });

  test("round things have few corners, and thin ones are not lost", () => {
    const round: number[] = [];
    for (let i = 0; i < 200; i++) {
      const at = (k: number): number[] => [
        0.5 + 0.5 * Math.cos((k * Math.PI) / 100),
        0.5 + 0.5 * Math.sin((k * Math.PI) / 100),
        1,
      ];
      round.push(0.5, 0.5, 1, ...at(i), ...at(i + 1));
    }
    const [disc] = layersOf(new Float32Array(round));
    expect(disc!.points.length).toBeLessThanOrEqual(40);
    expect(isSimplePolygon(disc!.points)).toBe(true);
    expect(area(disc!.points)).toBeCloseTo(Math.PI / 4, 1);
    const pole = layersOf(boxes([[0.4999, 0, 0, 0.0002, 1, 1]]));
    expect(pole).toHaveLength(1);
  });

  test("a model without anything is a plain box", () => {
    expect(layersOf(new Float32Array())).toEqual([
      {
        z0: 0,
        z1: 1,
        points: [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      },
    ]);
  });
});

describe("the size of an own model", () => {
  test("metres stay, and files in millimetres or centimetres are found", () => {
    expect(metresOf([2.1, 0.9, 0.8])).toEqual([2.1, 0.9, 0.8]);
    expect(metresOf([2100, 900, 800])).toEqual([2.1, 0.9, 0.8]);
    expect(metresOf([210, 90, 80])).toEqual([2.1, 0.9, 0.8]);
    expect(metresOf([0.0021, 0.0009, 0.0008])).toEqual([2.1, 0.9, 0.8]);
    // Some programs write a hundredth of the real size.
    expect(metresOf([0.021, 0.009, 0.008])).toEqual([2.1, 0.9, 0.8]);
    // A flat picture still has a thickness.
    expect(metresOf([1, 0, 1])).toEqual([1, 0.01, 1]);
  });

  test("with one new measure, the others follow", () => {
    expect(inProportion({ w: 2, d: 1, h: 0.8 }, { d: 0.5 })).toEqual({ w: 1, d: 0.5, h: 0.4 });
    expect(inProportion({ w: 2, d: 1, h: 0.8 }, { h: 1.6 })).toEqual({ w: 4, d: 2, h: 1.6 });
    // Not larger than a plan allows.
    expect(inProportion({ w: 1, d: 1, h: 1 }, { w: 50 })).toEqual({ w: 20, d: 20, h: 20 });
  });
});

const model: OwnModel = {
  id: "00112233445566778899aabbccddeeff",
  name: "Armchair",
  color: "#8a5a3c",
  layers: layersOf(sofa),
};

describe("an own model on the plan", () => {
  const placed = (): { floor: ReturnType<typeof emptyFloor>; piece: Furniture } => {
    const own = { model, color: model.color, w: 1.2, d: 0.8, h: 0.9 };
    const { floor } = addFurniture(emptyFloor("a", "A"), OWN_MODEL, [2, 3], 90, own);
    return { floor, piece: floor.furniture[0]! };
  };

  test("its parts have the size of the piece", () => {
    const { piece } = placed();
    expect(piece).toMatchObject({ type: "own_model", w: 1.2, d: 0.8, h: 0.9, rotation: 90, model });
    const [seat, back] = furnitureParts(piece);
    expect(seat).toMatchObject({ z: 0, tone: "main", door: null, role: null });
    expect(seat!.w).toBeCloseTo(1.2, 1);
    expect(seat!.d).toBeCloseTo(0.8, 1);
    expect(seat!.h).toBeCloseTo(0.405);
    expect(back!.y).toBeLessThan(-0.25);
    expect(back!.z + back!.h).toBeCloseTo(0.9);
    const xs = back!.outline!.map(([x]) => x + back!.x);
    expect(Math.min(...xs)).toBeCloseTo(-0.6);
    expect(Math.max(...xs)).toBeCloseTo(0.6);
  });

  test("swapping it for a piece from the list forgets the model", () => {
    const { floor, piece } = placed();
    const [now] = swapPiece(floor, piece.id, "armchair").furniture;
    expect(now).toMatchObject({ type: "armchair", model: null });
  });

  test("the models of a plan can be used again, each one once", () => {
    const { floor, piece } = placed();
    const twice = { ...floor, furniture: [piece, { ...piece, id: "x", w: 3 }] };
    expect(ownModels([twice, emptyFloor("b", "B")])).toEqual([piece]);
  });

  test("it is not one of the pieces of the list, but it is known", () => {
    expect(furnitureType(OWN_MODEL)).toBeDefined();
  });
});
