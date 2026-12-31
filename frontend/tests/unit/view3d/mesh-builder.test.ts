import type { BufferGeometry } from "three";
import { describe, expect, test } from "vitest";
import { ball, box, peak, round, slope } from "../../../src/core/furniture/parts.ts";
import { MeshBuilder } from "../../../src/view3d/mesh-builder.ts";
import type { Point } from "../../../src/core/types.ts";

const SQUARE: Point[] = [
  [0, 0],
  [2, 0],
  [2, 1],
  [0, 1],
];
const GREY = { top: "#808080", side: () => "#808080" };

interface Triangle {
  readonly points: readonly number[][];
  readonly normal: readonly number[];
}

function triangles(geometry: BufferGeometry): Triangle[] {
  const read = (name: string, i: number): number[] =>
    Array.from(geometry.getAttribute(name).array.slice(i * 3, i * 3 + 3));
  return Array.from({ length: geometry.getAttribute("position").count / 3 }, (_, i) => ({
    points: [0, 1, 2].map((k) => read("position", i * 3 + k)),
    normal: read("normal", i * 3),
  }));
}

/** The direction in which the front of a triangle looks, by the order of its corners. */
function front({ points: [a, b, c] }: Triangle): number[] {
  const u = b!.map((v, i) => v - a![i]!);
  const v = c!.map((w, i) => w - a![i]!);
  const n = [
    u[1]! * v[2]! - u[2]! * v[1]!,
    u[2]! * v[0]! - u[0]! * v[2]!,
    u[0]! * v[1]! - u[1]! * v[0]!,
  ];
  const length = Math.hypot(...n);
  return n.map((w) => w / length);
}

const sameDirection = (a: readonly number[], b: readonly number[]): boolean =>
  a.reduce((sum, v, i) => sum + v * b[i]!, 0) > 0.99;

describe("mesh builder", () => {
  test.each([
    ["one way round", SQUARE],
    ["the other way round", [...SQUARE].reverse()],
  ])("an outline that is drawn %s looks outwards on all sides", (_, outline) => {
    const mesh = new MeshBuilder();
    mesh.prism(outline, 0, 3, GREY);
    const all = triangles(mesh.build());
    // Four sides and the top. Nobody ever sees the bottom.
    expect(all).toHaveLength(10);
    for (const t of all) {
      expect(sameDirection(front(t), t.normal)).toBe(true);
      const middle = [0, 1, 2].map((i) => t.points.reduce((sum, p) => sum + p[i]!, 0) / 3);
      const outwards = [middle[0]! - 1, t.normal[1]! > 0.5 ? 1 : 0, middle[2]! - 0.5];
      expect(outwards.reduce((sum, v, i) => sum + v * t.normal[i]!, 0)).toBeGreaterThan(0);
    }
  });

  test("height becomes `y`, and down the plan becomes `z`", () => {
    const mesh = new MeshBuilder();
    mesh.part([10, 20], 90, box(0, -1, 1, 0.4, 0.2, 0.495, "main", 0), "#ffffff");
    const geometry = mesh.build();
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    // Turned to the right by a quarter: the back side (-y) now looks to +x.
    expect([min.x, max.x].map((v) => +v.toFixed(2))).toEqual([10.9, 11.1]);
    expect([min.z, max.z].map((v) => +v.toFixed(2))).toEqual([19.8, 20.2]);
    expect([min.y, max.y]).toEqual([1, 1.5]);
  });

  test("every corner knows its wall and the bottom of its piece", () => {
    const mesh = new MeshBuilder();
    // The piece of wall above a door.
    mesh.prism(SQUARE, 2.05, 2.5, GREY, { wall: 7, lit: 0.5 }, { wall: 7, lit: 0.1 });
    const surface = mesh.build().getAttribute("surface");
    for (let i = 0; i < surface.count; i++) {
      expect(surface.getX(i)).toBe(7);
      expect(surface.getY(i)).toBeCloseTo(2.05);
    }
    expect(surface.getZ(0)).toBe(0.5);
    expect(surface.getZ(surface.count - 1)).toBeCloseTo(0.1);
  });

  test("round things look outwards as well, and nothing is built from nothing", () => {
    const mesh = new MeshBuilder();
    expect(mesh.isEmpty).toBe(true);
    mesh.strip([1, 1], [1, 1], 0.1, 0, 2, "#ffffff");
    expect(mesh.isEmpty).toBe(true);
    mesh.part([0, 0], 30, round(0, 0, 0, 1, 0.6, 1, "main", 0.5), "#ffffff");
    mesh.part([3, 0], 30, ball(0, 0, 0, 1, 0.6, 0.8), "#ffffff");
    mesh.part([6, 0], 10, { ...box(0, 0, 0, 1, 0.6, 1, "main", 0.2), turn: 25 }, "#ffffff");
    // The normals are those of a smooth surface, so they are only about the same.
    for (const t of triangles(mesh.build())) {
      expect(front(t).reduce((sum, v, i) => sum + v * t.normal[i]!, 0)).toBeGreaterThan(0.75);
    }
  });

  test("a sloped roof is higher at its back, and looks up and to the front", () => {
    const mesh = new MeshBuilder();
    mesh.part([0, 0], 0, slope(0, 0, 2, 3, 2, 0.095, 1), "#ffffff");
    const all = triangles(mesh.build());
    const points = all.flatMap((t) => t.points);
    const heights = (y: number): number[] =>
      [
        ...new Set(points.filter((p) => Math.abs(p[2]! - y) < 1e-6).map((p) => +p[1]!.toFixed(3))),
      ].sort();
    expect(heights(1)).toEqual([2, 2.1]);
    expect(heights(-1)).toEqual([3, 3.1]);
    for (const t of all) expect(sameDirection(front(t), t.normal)).toBe(true);
    const top = all.filter((t) => t.normal[1]! > 0.1);
    expect(top).toHaveLength(2);
    // Its underside looks the other way.
    expect(all.filter((t) => t.normal[1]! < -0.1)).toHaveLength(2);
    expect(top[0]!.normal[2]).toBeCloseTo(1 / Math.hypot(1, 2), 5);
  });

  test("the roof of a tent ends in one point", () => {
    const mesh = new MeshBuilder();
    mesh.part([5, 5], 20, peak(0, 0, 2, 4, 2, 0.995), "#ffffff");
    const all = triangles(mesh.build()).filter((t) => front(t).every(Number.isFinite));
    const high = all.flatMap((t) => t.points).filter((p) => p[1]! > 2.5);
    expect(high.length).toBeGreaterThan(0);
    for (const p of high) {
      expect(p.map((v) => +v.toFixed(3))).toEqual([5, 3, 5]);
    }
    for (const t of all) {
      expect(sameDirection(front(t), t.normal)).toBe(true);
      expect(t.normal[1]).toBeGreaterThan(0.1);
    }
  });
});

test("what hangs high has an underside, and what stands on the floor needs none", () => {
  const below = (part: ReturnType<typeof box>): Triangle[] => {
    const builder = new MeshBuilder();
    builder.part([1, 1], 30, part, "#ffffff");
    return triangles(builder.build()).filter(({ normal }) => normal[1]! < -0.5);
  };
  for (const part of [
    box(0, 0, 1.4, 1, 0.4, 0.3),
    round(0, 0, 2, 0.4, 0.4, 0.2),
    slope(0, 0, 1, 1, 1, 0.04, 1),
  ]) {
    const seen = below(part);
    expect(seen.length).toBeGreaterThan(1);
    for (const triangle of seen) expect(sameDirection(front(triangle), triangle.normal)).toBe(true);
  }
  expect(below(box(0, 0, 0.4, 1, 1, 0.3))).toEqual([]);
});
