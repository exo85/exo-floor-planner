/**
 * Reads a .glb file. The result is small and plain: a few groups of triangles in a room of
 * 1 by 1 by 1, which every piece on the plan stretches to its own size. This file is only
 * loaded when a plan has an own 3D model, or when somebody brings one.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  LoadingManager,
  Matrix3,
  Mesh,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { LoadedModel, ModelGroup } from "./own-models.ts";

/** Larger pictures only cost memory. A piece of furniture is small on the screen. */
const MOST_PIXELS = 1024;

interface Gathered {
  readonly map: Texture | null;
  readonly opacity: number;
  readonly alphaTest: number;
  readonly double: boolean;
  readonly positions: number[];
  readonly normals: number[];
  readonly uvs: number[];
  readonly inks: number[];
  readonly index: number[];
  readonly palette: Map<string, number>;
}

/** Throws when the file can not be read, or when nothing is in it. */
export async function readModel(file: ArrayBuffer): Promise<LoadedModel> {
  const manager = new LoadingManager();
  // Everything has to be in the file. Nothing is ever loaded from somewhere else.
  manager.setURLModifier((url) => (url.startsWith("blob:") ? url : "data:,"));
  const { scene } = await new GLTFLoader(manager).parseAsync(file, "");
  scene.updateMatrixWorld(true);

  const gathered = new Map<string, Gathered>();
  scene.traverse((child: Object3D) => {
    if (child instanceof Mesh && isShown(child)) gather(gathered, child);
  });
  const found = [...gathered.values()].filter((g) => g.index.length > 0);
  if (found.length === 0) throw new Error("The model has no triangles");

  const [from, to] = [
    [Infinity, Infinity, Infinity],
    [-Infinity, -Infinity, -Infinity],
  ] as [number[], number[]];
  for (const { positions } of found) {
    positions.forEach((value, i) => {
      from[i % 3] = Math.min(from[i % 3]!, value);
      to[i % 3] = Math.max(to[i % 3]!, value);
    });
  }
  const size = to.map((value, k) => value - from[k]!);
  if (!size.every(Number.isFinite)) throw new Error("The model is damaged");
  const groups = found.map((g): ModelGroup => ({
    // What is flat lies in the middle.
    positions: new Float32Array(g.positions).map((value, i) => {
      const k = i % 3;
      return size[k]! > 1e-9 ? (value - from[k]!) / size[k]! : 0;
    }),
    normals: new Float32Array(g.normals),
    uvs: g.map ? new Float32Array(g.uvs) : null,
    inks: new Uint16Array(g.inks),
    index: new Uint32Array(g.index),
    palette: [...g.palette.keys()],
    map: g.map && smaller(g.map),
    opacity: g.opacity,
    alphaTest: g.alphaTest,
    double: g.double,
  }));
  // Several parts can have the same picture. It is only given back when all have their copy.
  for (const { map } of gathered.values()) {
    const image = map?.image as { close?: () => void } | undefined;
    image?.close?.();
    map?.dispose();
  }
  return { size: [size[0]!, size[2]!, size[1]!], groups, color: averageColor(groups) };
}

function isShown(object: Object3D | null): boolean {
  for (let at = object; at; at = at.parent) if (!at.visible) return false;
  return true;
}

/** Adds the triangles of a mesh to those that look like them. */
function gather(all: Map<string, Gathered>, mesh: Mesh): void {
  const source = mesh.geometry as BufferGeometry;
  const { position, color, normal } = source.attributes;
  if (!position) return;
  const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as Material &
    Partial<MeshStandardMaterial>;
  const map = material.map ?? null;
  const uv = map ? source.getAttribute(map.channel ? `uv${map.channel}` : "uv") : undefined;
  const opacity = material.transparent ? Math.max(0.08, material.opacity) : 1;
  const key = [uv && map!.uuid, opacity.toFixed(2), material.alphaTest, material.side].join();
  let group = all.get(key);
  if (!group) {
    group = {
      map: uv ? map : null,
      opacity,
      alphaTest: material.alphaTest,
      double: material.side !== 0,
      positions: [],
      normals: [],
      uvs: [],
      inks: [],
      index: [],
      palette: new Map(),
    };
    all.set(key, group);
  }

  const first = group.positions.length / 3;
  const point = new Vector3();
  const matrix = mesh.matrixWorld;
  const base = (material.color ?? new Color("#ffffff")).clone();
  if (material.emissive && !material.emissiveMap) {
    // What shines by itself is at least as bright as its light.
    const { r, g, b } = material.emissive;
    base.setRGB(...([Math.max(base.r, r), Math.max(base.g, g), Math.max(base.b, b)] as const));
  }
  const shade = new Color();
  const at = new Vector2();
  map?.updateMatrix();
  for (let i = 0; i < position.count; i++) {
    // Also bends what has bones.
    mesh.getVertexPosition(i, point).applyMatrix4(matrix);
    group.positions.push(point.x, point.y, point.z);
    shade.copy(base);
    if (color) {
      // In a few steps. Nobody sees more, and every colour goes through the theme.
      const step = (value: number): number => Math.round(Math.min(1, value) * 24) / 24;
      shade.r *= step(color.getX(i));
      shade.g *= step(color.getY(i));
      shade.b *= step(color.getZ(i));
    }
    const hex = `#${shade.getHexString()}`;
    let ink = group.palette.get(hex);
    if (ink === undefined) group.palette.set(hex, (ink = group.palette.size));
    group.inks.push(ink);
    if (uv) {
      // Its place on the picture, already moved and turned as the file says.
      at.set(uv.getX(i), uv.getY(i)).applyMatrix3(map!.matrix);
      group.uvs.push(at.x, at.y);
    }
  }

  const isMirrored = matrix.determinant() < 0;
  const corners = source.index;
  const count = corners ? corners.count : position.count;
  const own: number[] = [];
  for (let i = 0; i + 2 < count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => (corners ? corners.getX(i + k) : i + k)) as [
      number,
      number,
      number,
    ];
    own.push(...(isMirrored ? [a, c, b] : [a, b, c]));
  }
  for (const i of own) group.index.push(first + i);

  // Bones bend normals as well, so they are found again there.
  if (normal && !("isSkinnedMesh" in mesh)) {
    const turn = new Matrix3().getNormalMatrix(matrix);
    for (let i = 0; i < normal.count; i++) {
      point.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
      group.normals.push(point.x, point.y, point.z);
    }
    return;
  }
  const shape = new BufferGeometry();
  const points = group.positions.slice(first * 3);
  shape.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  shape.setIndex(own);
  shape.computeVertexNormals();
  for (const value of shape.getAttribute("normal").array) group.normals.push(value);
}

/** A copy without the wishes of the file about its place, which are in the triangles now. */
function smaller(map: Texture): Texture {
  const image = map.image as CanvasImageSource & { width: number; height: number };
  const scale = Math.min(1, MOST_PIXELS / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.wrapS = map.wrapS;
  texture.wrapT = map.wrapT;
  texture.magFilter = map.magFilter;
  texture.anisotropy = 4;
  return texture;
}

/** The colour that one would name first. Large triangles count more than small ones. */
function averageColor(groups: readonly ModelGroup[]): string {
  const sum = new Color(0, 0, 0);
  let all = 0;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (const { positions, index, inks, palette, uvs, map } of groups) {
    const colors = palette.map((hex) => new Color(hex));
    const canvas = map?.image as HTMLCanvasElement | undefined;
    const pixels = canvas?.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    const texel = new Color();
    const wrap = (value: number, size: number): number =>
      Math.min(size - 1, Math.floor((value - Math.floor(value)) * size));
    for (let i = 0; i < index.length; i += 3) {
      const [i0, i1, i2] = [index[i]!, index[i + 1]!, index[i + 2]!];
      a.fromArray(positions, i0 * 3);
      b.fromArray(positions, i1 * 3).sub(a);
      c.fromArray(positions, i2 * 3).sub(a);
      const size = b.cross(c).length();
      const color = texel.copy(colors[inks[i0]!]!);
      if (pixels && uvs) {
        const [u, v] = [0, 1].map(
          (k) => (uvs[i0 * 2 + k]! + uvs[i1 * 2 + k]! + uvs[i2 * 2 + k]!) / 3,
        );
        const at = (wrap(v!, pixels.height) * pixels.width + wrap(u!, pixels.width)) * 4;
        const [r, g, bl] = [0, 1, 2].map((k) => pixels.data[at + k]! / 255);
        color.multiply(new Color().setRGB(r!, g!, bl!, SRGBColorSpace));
      }
      sum.add(color.multiplyScalar(size));
      all += size;
    }
  }
  return `#${sum.multiplyScalar(1 / (all || 1)).getHexString()}`;
}

/** All triangles, from the left, the back and the bottom, as `layersOf` wants them. */
export function cornersOf({ groups }: LoadedModel): Float32Array {
  const corners = new Float32Array(groups.reduce((sum, g) => sum + g.index.length * 3, 0));
  let at = 0;
  for (const { positions, index } of groups) {
    for (const i of index) {
      corners[at++] = positions[i * 3]!;
      corners[at++] = positions[i * 3 + 2]!;
      corners[at++] = positions[i * 3 + 1]!;
    }
  }
  return corners;
}
