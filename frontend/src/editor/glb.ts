/**
 * Looks into a .glb file before it is sent. The server checks the same (`glb.py`) and
 * decides, but a big file that can not be used does not have to be sent first.
 */

/** More is slow on a wall tablet, and more than any piece of furniture needs. */
export const MOST_TRIANGLES = 300_000;
export const MOST_BYTES = 15 * 1024 * 1024;

/** What the 3D view understands. Compressed models need a decoder that is not included. */
const EXTENSIONS = new Set([
  "KHR_lights_punctual",
  "KHR_materials_anisotropy",
  "KHR_materials_clearcoat",
  "KHR_materials_dispersion",
  "KHR_materials_emissive_strength",
  "KHR_materials_ior",
  "KHR_materials_iridescence",
  "KHR_materials_sheen",
  "KHR_materials_specular",
  "KHR_materials_transmission",
  "KHR_materials_unlit",
  "KHR_materials_volume",
  "KHR_mesh_quantization",
  "KHR_texture_transform",
  "EXT_texture_webp",
]);

export interface GlbProblem {
  readonly key: "damaged" | "other_files" | "extension" | "empty" | "too_many" | "too_large";
  /** The name of the extension, or how many triangles. */
  readonly detail?: string;
}

type Json = Readonly<Record<string, unknown>>;
class Damaged extends Error {}

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function all(model: Json, name: string): Json[] {
  const entries = model[name] ?? [];
  if (!Array.isArray(entries) || !entries.every(isObject)) throw new Damaged();
  return entries;
}

const entry = <T>(entries: readonly T[], index: unknown): T | undefined =>
  typeof index === "number" ? entries[index] : undefined;

function readJson(file: ArrayBuffer): Json {
  if (file.byteLength < 20) throw new Damaged();
  const view = new DataView(file);
  const word = (at: number): number => view.getUint32(at, true);
  const [size, length] = [word(12), word(8)];
  const isGlb = word(0) === 0x46546c67 && word(4) === 2 && word(16) === 0x4e4f534a;
  if (!isGlb || length > file.byteLength || size > length - 20) throw new Damaged();
  const model: unknown = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, size)));
  if (!isObject(model)) throw new Damaged();
  return model;
}

function countTriangles(model: Json): number {
  const accessors = all(model, "accessors");
  const corners = (primitive: unknown): number => {
    if (!isObject(primitive) || (primitive["mode"] ?? 4) !== 4) return 0;
    const attributes = primitive["attributes"];
    const position = isObject(attributes) ? attributes["POSITION"] : undefined;
    const count = entry(accessors, primitive["indices"] ?? position)?.["count"];
    return typeof count === "number" && count > 0 ? count : 0;
  };
  const sizes = all(model, "meshes").map(({ primitives = [] }) => {
    if (!Array.isArray(primitives)) throw new Damaged();
    return Math.floor((primitives as unknown[]).reduce((n: number, p) => n + corners(p), 0) / 3);
  });
  // The same mesh can be there many times.
  return all(model, "nodes").reduce((sum, { mesh }) => sum + (entry(sizes, mesh) ?? 0), 0);
}

/** Why a file can not be used, or null when it can. */
export function glbProblem(file: ArrayBuffer): GlbProblem | null {
  if (file.byteLength > MOST_BYTES) return { key: "too_large" };
  try {
    const model = readJson(file);
    if ([...all(model, "buffers"), ...all(model, "images")].some((e) => "uri" in e)) {
      return { key: "other_files" };
    }
    const required = model["extensionsRequired"] ?? [];
    if (!Array.isArray(required)) throw new Damaged();
    const unknown = required.map(String).find((name) => !EXTENSIONS.has(name));
    if (unknown !== undefined) return { key: "extension", detail: unknown };
    const count = countTriangles(model);
    if (count === 0) return { key: "empty" };
    return count > MOST_TRIANGLES ? { key: "too_many", detail: String(count) } : null;
  } catch {
    return { key: "damaged" };
  }
}
