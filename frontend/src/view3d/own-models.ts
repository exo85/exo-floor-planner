/** Own 3D models: gets their files, and puts them where they stand on the plan. */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  EdgesGeometry,
  Mesh,
  type Material,
  type Texture,
} from "three";
import { darken, lighten, luminance, parseHex } from "../core/colors.ts";
import { rotate } from "../core/geometry/vec.ts";
import type { Paint } from "../core/themes.ts";
import type { Furniture } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { modelMaterial, type FloorUniforms } from "./materials.ts";

/** Triangles that look alike. Places are parts of the size of the model, 0 to 1. */
export interface ModelGroup {
  /** To the right, up and to the front. */
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** Only with a picture. */
  readonly uvs: Float32Array | null;
  readonly index: Uint32Array;
  /** The number of the colour in `palette`, for every corner. */
  readonly inks: Uint16Array;
  readonly palette: readonly string[];
  readonly map: Texture | null;
  readonly opacity: number;
  readonly alphaTest: number;
  readonly double: boolean;
}

export interface LoadedModel {
  /** Width, depth and height, as in the file. */
  readonly size: readonly [number, number, number];
  readonly groups: readonly ModelGroup[];
  /** On average. */
  readonly color: string;
}

const FILES_PATH = "/api/exo_floor_planner/images";
/** More are only kept as long as the plan is open that has them. */
const MOST_KEPT = 40;
const kept = new Map<string, Promise<LoadedModel>>();

/** The same file is only loaded once. It can not change: a new file gets a new id. */
export function loadModel(hass: HomeAssistant, id: string): Promise<LoadedModel> {
  let model = kept.get(id);
  if (!model) {
    model = fetchModel(hass, id);
    if (kept.size >= MOST_KEPT) kept.delete(kept.keys().next().value!);
    kept.set(id, model);
    // After a break in the network, it is tried again.
    model.catch(() => kept.delete(id));
  }
  return model;
}

async function fetchModel(hass: HomeAssistant, id: string): Promise<LoadedModel> {
  const [file, { readModel }] = await Promise.all([loadOwnFile(hass, id), import("./gltf.ts")]);
  return readModel(await file.arrayBuffer());
}

/** A picture or a model that somebody has brought. */
export async function loadOwnFile(hass: HomeAssistant, id: string): Promise<Blob> {
  const response = await hass.fetchWithAuth(`${FILES_PATH}/${id}`);
  if (!response.ok) throw new Error(`${response.status}`);
  return response.blob();
}

/** The editor has just read it. It does not have to come back from the server. */
export function keepModel(id: string, model: LoadedModel): void {
  kept.set(id, Promise.resolve(model));
}

/**
 * The colours of a group on this piece. Its own ones, until somebody chooses another colour:
 * then everything gets that one, as light or dark as it was. Themes with own colours change both.
 */
export function colorsOf(
  { palette }: Pick<ModelGroup, "palette">,
  piece: Pick<Furniture, "color" | "model">,
  paint: Pick<Paint, "piece">,
): string[] {
  const { color, model } = piece;
  const isOwn = !color || !model;
  const middle = model ? luminance(parseHex(model.color)) : 0.5;
  return palette.map((own) => {
    let wanted = own;
    if (!isOwn) {
      const apart = luminance(parseHex(own)) - middle;
      const much = Math.min(0.45, Math.abs(apart) * 0.8);
      wanted = apart < 0 ? darken(color, much) : lighten(color, much);
    }
    return paint.piece("main", wanted, null);
  });
}

/** Its picture only fits to the real colours. */
export function showsPicture(
  piece: Pick<Furniture, "color" | "model">,
  paint: Pick<Paint, "piece">,
): boolean {
  const own = piece.model?.color ?? "#808080";
  return !piece.color && paint.piece("main", own, null) === own;
}

export interface PlacedModel {
  readonly meshes: Mesh[];
  readonly materials: Material[];
  /** Where to draw lines, for themes that have some. */
  readonly edges: Float32Array | null;
}

/** Lines around every little triangle would only be noise. */
const MOST_FOR_EDGES = 20_000;

export function placeModel(
  model: LoadedModel,
  piece: Furniture,
  paint: Paint,
  uniforms: FloorUniforms,
): PlacedModel {
  const { w, d, h, rotation, x, y } = piece;
  const [ux, uy] = rotate([1, 0], rotation);
  const [vx, vy] = rotate([0, 1], rotation);
  /** How much larger it is than in the file. Normals turn with that. */
  const [sx, sd, sh] = [w, d, h].map((want, k) => want / Math.max(1e-6, model.size[k]!)) as [
    number,
    number,
    number,
  ];
  const withPicture = showsPicture(piece, paint);
  const meshes: Mesh[] = [];
  const materials: Material[] = [];
  const edges: number[] = [];
  const count = model.groups.reduce((sum, g) => sum + g.index.length / 3, 0);
  for (const group of model.groups) {
    const corners = group.positions.length / 3;
    const positions = new Float32Array(corners * 3);
    const normals = new Float32Array(corners * 3);
    const colors = new Float32Array(corners * 3);
    const surfaces = new Float32Array(corners * 4);
    const map = withPicture ? group.map : null;
    // Without its picture, its parts have the colour of the whole model.
    const palette = group.map && !map ? group.palette.map(() => piece.model!.color) : group.palette;
    const inks = colorsOf({ palette }, piece, paint).map((hex) => new Color(hex));
    for (let i = 0; i < corners; i++) {
      const at = i * 3;
      const px = (group.positions[at]! - 0.5) * w;
      const py = (group.positions[at + 2]! - 0.5) * d;
      positions[at] = x + px * ux + py * vx;
      positions[at + 1] = piece.z + group.positions[at + 1]! * h;
      positions[at + 2] = y + px * uy + py * vy;
      const nx = group.normals[at]! / sx;
      const nz = group.normals[at + 1]! / sh;
      const ny = group.normals[at + 2]! / sd;
      const long = Math.hypot(nx, ny, nz) || 1;
      normals[at] = (nx * ux + ny * vx) / long;
      normals[at + 1] = nz / long;
      normals[at + 2] = (nx * uy + ny * vy) / long;
      const ink = inks[group.inks[i]!]!;
      colors[at] = ink.r;
      colors[at + 1] = ink.g;
      colors[at + 2] = ink.b;
      // No wall, its bottom, all light of the lamps, and none of its own.
      surfaces[i * 4] = -1;
      surfaces[i * 4 + 1] = piece.z;
      surfaces[i * 4 + 2] = 1;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new BufferAttribute(normals, 3));
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    geometry.setAttribute("surface", new BufferAttribute(surfaces, 4));
    if (map) geometry.setAttribute("uv", new BufferAttribute(group.uvs!, 2));
    geometry.setIndex(new BufferAttribute(group.index, 1));
    const material = modelMaterial(uniforms, paint, { ...group, map });
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = group.opacity > 0.7;
    mesh.receiveShadow = true;
    if (group.opacity < 1) mesh.renderOrder = 2;
    meshes.push(mesh);
    materials.push(material);
    if (paint.lines && count <= MOST_FOR_EDGES) {
      const lines = new EdgesGeometry(geometry, 35);
      for (const value of lines.getAttribute("position").array) edges.push(value);
      lines.dispose();
    }
  }
  return { meshes, materials, edges: edges.length > 0 ? new Float32Array(edges) : null };
}
