import { describe, expect, test } from "vitest";
import { cornersOf, readModel } from "../../../src/view3d/gltf.ts";
import { layersOf } from "../../../src/core/model-shape.ts";
import { makeGlb } from "../../make-glb.ts";

const read = (file: Uint8Array<ArrayBuffer>) => readModel(file.buffer);
const at = (from: ArrayLike<number>, i: number) => [0, 1, 2].map((k) => from[i * 3 + k]!);

describe("reading a .glb file", () => {
  // A low red box and a high blue one behind it: 2 m wide, 1.5 m high and 1 m deep.
  const file = () =>
    makeGlb([
      { blocks: [[3, 0.4, 0, 2, 0.6, 0.5]], color: [1, 0, 0] },
      { blocks: [[3, 0, 0, 2, 0.4, 1.5]], color: [0, 0, 1] },
    ]);

  test("knows its width, depth and height, and puts it into a room of 1 by 1 by 1", async () => {
    const model = await read(file());
    expect(model.size.map((v) => Math.round(v * 1000) / 1000)).toEqual([2, 1, 1.5]);
    const all = model.groups.flatMap((g) => [...g.positions]);
    expect(Math.min(...all)).toBeCloseTo(0);
    expect(Math.max(...all)).toBeCloseTo(1);
  });

  test("parts with a plain colour become one", async () => {
    const { groups } = await read(file());
    expect(groups).toHaveLength(1);
    const { palette, index, positions, inks } = groups[0]!;
    expect(palette).toEqual(["#ff0000", "#0000ff"]);
    expect(index).toHaveLength(2 * 12 * 3);
    // What is blue is behind, and high.
    const blue = [...inks].flatMap((ink, i) => (ink === 1 ? [at(positions, i)] : []));
    expect(Math.max(...blue.map((p) => p[1]!))).toBeCloseTo(1);
    expect(Math.max(...blue.map((p) => p[2]!))).toBeCloseTo(0.4);
  });

  test("its colour is somewhere between those of its parts", async () => {
    const { color } = await read(file());
    expect(color).toMatch(/^#[0-9a-f]{6}$/);
    expect(parseInt(color.slice(1, 3), 16)).toBeGreaterThan(40);
    expect(parseInt(color.slice(5, 7), 16)).toBeGreaterThan(40);
  });

  test("a shape for the plan comes from it", async () => {
    const layers = layersOf(cornersOf(await read(file())));
    expect(layers).toHaveLength(2);
    expect(layers[0]!.z1).toBeCloseTo(1 / 3, 1);
    // The high part is at the back.
    expect(Math.max(...layers[1]!.points.map(([, y]) => y))).toBeCloseTo(0.4, 1);
  });

  test("gets normals when the file has none, and a mirrored part still looks outside", async () => {
    const mirrored = makeGlb([{ blocks: [[0, 0, 0, 1, 1, 1]], color: [1, 1, 1] }], (model) => {
      (model["nodes"] as Record<string, unknown>[])[0]!["scale"] = [-1, 1, 1];
    });
    for (const model of [await read(file()), await read(mirrored)]) {
      const { positions, normals, index } = model.groups[0]!;
      const middle = [0.5, 0.5, 0.5];
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => at(positions, index[i + k]!));
        const [u, v] = [b!, c!].map((p) => p.map((value, k) => value - a![k]!));
        const facing = [
          u![1]! * v![2]! - u![2]! * v![1]!,
          u![2]! * v![0]! - u![0]! * v![2]!,
          u![0]! * v![1]! - u![1]! * v![0]!,
        ];
        const normal = at(normals, index[i]!);
        const along = (other: number[]): number =>
          other.reduce((sum, value, k) => sum + value * normal[k]!, 0);
        expect(Math.hypot(...normal)).toBeCloseTo(1);
        expect(along(facing)).toBeGreaterThan(0);
        if (model.groups[0]!.palette.length === 1) {
          expect(along(a!.map((value, k) => value - middle[k]!))).toBeGreaterThan(0);
        }
      }
    }
  });

  test("a file without triangles is refused", async () => {
    const empty = makeGlb([{ blocks: [[0, 0, 0, 1, 1, 1]], color: [1, 1, 1] }], (model) => {
      model["scenes"] = [{ nodes: [] }];
    });
    await expect(read(empty)).rejects.toThrow("no triangles");
  });
});
