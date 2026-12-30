/** Invented 3D models for the tests. */

/** Left, back, bottom, width, depth and height. */
export type Block = readonly [number, number, number, number, number, number];

/** The triangles of some boxes in plan coordinates, `z` up. */
export function boxes(blocks: readonly Block[]): Float32Array {
  const all: number[] = [];
  for (const [x, y, z, w, d, h] of blocks) {
    const corner = (i: number): number[] => [
      x + (i & 1 ? w : 0),
      y + (i & 2 ? d : 0),
      z + (i & 4 ? h : 0),
    ];
    // Every side as two triangles, seen from outside.
    const sides = [
      [0, 1, 3, 2],
      [4, 6, 7, 5],
      [0, 4, 5, 1],
      [2, 3, 7, 6],
      [0, 2, 6, 4],
      [1, 5, 7, 3],
    ] as const;
    for (const [a, b, c, e] of sides) {
      for (const i of [a, b, c, a, c, e]) all.push(...corner(i));
    }
  }
  return new Float32Array(all);
}

export interface GlbPart {
  readonly blocks: readonly Block[];
  /** Red, green and blue in linear light, 0 to 1. */
  readonly color: readonly [number, number, number];
}

/** Writes boxes in metres as a .glb file. `change` can break it. */
export function makeGlb(
  parts: readonly GlbPart[],
  change: (model: Record<string, unknown>) => void = () => undefined,
): Uint8Array<ArrayBuffer> {
  // glTF has `y` up, and the front looks to `z`.
  const data = parts.map(({ blocks }) => {
    const from = boxes(blocks);
    return from.map((_, i) => from[i - (i % 3) + [0, 2, 1][i % 3]!]!);
  });
  let offset = 0;
  const views = data.map(({ byteLength }) => {
    const view = { buffer: 0, byteOffset: offset, byteLength };
    offset += byteLength;
    return view;
  });
  const range = (points: Float32Array, pick: (...values: number[]) => number): number[] =>
    [0, 1, 2].map((k) => pick(...[...points].filter((_, i) => i % 3 === k)));
  const model = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: parts.map((_, i) => i) }],
    nodes: parts.map((_, i) => ({ mesh: i })),
    meshes: parts.map((_, i) => ({
      primitives: [{ attributes: { POSITION: i }, material: i }],
    })),
    materials: parts.map(({ color }) => ({
      pbrMetallicRoughness: { baseColorFactor: [...color, 1] },
    })),
    accessors: data.map((points, i) => ({
      bufferView: i,
      componentType: 5126,
      count: points.length / 3,
      type: "VEC3",
      min: range(points, Math.min),
      max: range(points, Math.max),
    })),
    bufferViews: views,
    buffers: [{ byteLength: offset }],
  };
  change(model);
  let text = JSON.stringify(model);
  while (text.length % 4) text += " ";
  const json = new TextEncoder().encode(text);
  const all = new Uint8Array(12 + 8 + json.length + 8 + offset);
  const view = new DataView(all.buffer);
  const word = (at: number, value: number): void => view.setUint32(at, value, true);
  word(0, 0x46546c67);
  word(4, 2);
  word(8, all.length);
  word(12, json.length);
  word(16, 0x4e4f534a);
  all.set(json, 20);
  word(20 + json.length, offset);
  word(24 + json.length, 0x004e4942);
  let at = 28 + json.length;
  for (const points of data) {
    all.set(new Uint8Array(points.buffer), at);
    at += points.byteLength;
  }
  return all;
}

/** A small armchair: a red seat with a dark back. */
export const armchair = (): Uint8Array<ArrayBuffer> =>
  makeGlb([
    { blocks: [[0, 0, 0, 0.9, 0.8, 0.4]], color: [0.6, 0.05, 0.05] },
    { blocks: [[0, 0, 0.4, 0.9, 0.2, 0.5]], color: [0.05, 0.05, 0.1] },
  ]);
