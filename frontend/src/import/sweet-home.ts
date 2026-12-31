/** Opens a file of Sweet Home 3D: a zip file with a `Home.xml` in it. */
import { FURNITURE } from "../core/furniture.ts";
import {
  readHome,
  readXml,
  type FoundHome,
  type HomeOptions,
} from "../core/import/sweet-home/index.ts";
import { parsePlan } from "../core/schema.ts";
import { t } from "../i18n/editor.ts";

export type HomeErrorKey = "sweet.damaged" | "sweet.empty" | "sweet.old_file" | "sweet.old_browser";

export class HomeError extends Error {
  readonly key: HomeErrorKey;

  constructor(key: HomeErrorKey) {
    super(key);
    this.key = key;
  }
}

/** A large house has about 5 MB. A small file can say that it is endless. */
const LARGEST = 60e6;
const STORED = 0;
const DEFLATED = 8;

async function viewOf(file: Blob, from: number, to: number): Promise<DataView> {
  return new DataView(await file.slice(from, to).arrayBuffer());
}

/** One file out of a zip file, without reading the pictures and 3D models in it. */
export async function fromZip(file: Blob, wanted: string): Promise<string | null> {
  const tailFrom = Math.max(0, file.size - 65_557);
  const tail = await viewOf(file, tailFrom, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new HomeError("sweet.damaged");
  const [size, start] = [tail.getUint32(end + 12, true), tail.getUint32(end + 16, true)];
  const list = await viewOf(file, start, start + size);
  if (list.byteLength < 46 || list.getUint32(0, true) !== 0x02014b50) {
    throw new HomeError("sweet.damaged");
  }
  const names = new TextDecoder();
  for (let at = 0; at + 46 <= list.byteLength && list.getUint32(at, true) === 0x02014b50;) {
    const [nameSize, extra, comment] = [28, 30, 32].map((o) => list.getUint16(at + o, true));
    const name = names.decode(new Uint8Array(list.buffer, at + 46, nameSize));
    if (name === wanted) {
      const method = list.getUint16(at + 10, true);
      const packed = list.getUint32(at + 20, true);
      const place = list.getUint32(at + 42, true);
      const head = await viewOf(file, place, place + 30);
      const from = place + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const data = file.slice(from, from + packed);
      if (method !== STORED && method !== DEFLATED) throw new HomeError("sweet.damaged");
      return readText(method === STORED ? data : null, data);
    }
    at += 46 + nameSize! + extra! + comment!;
  }
  return null;
}

async function readText(plain: Blob | null, packed: Blob): Promise<string> {
  if (!plain && !("DecompressionStream" in globalThis)) throw new HomeError("sweet.old_browser");
  const stream = plain
    ? plain.stream()
    : packed.stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let [text, size] = ["", 0];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > LARGEST) {
      await reader.cancel();
      throw new HomeError("sweet.damaged");
    }
    text += decoder.decode(value, { stream: true });
  }
}

export async function openHome(file: File, areas: HomeOptions["areas"]): Promise<FoundHome> {
  let found: FoundHome;
  try {
    const xml = await fromZip(file, "Home.xml");
    if (xml === null) throw new HomeError("sweet.old_file");
    found = readHome(readXml(xml), {
      name: file.name.replace(/\.[^.]*$/, "").slice(0, 100) || t("floor.default_name"),
      floor: t("floor.default_name"),
      areas,
      pieces: new Map(
        FURNITURE.map(({ type }) => [t(`piece.${type}` as "piece.sofa").toLowerCase(), type]),
      ),
    });
  } catch (error) {
    if (error instanceof HomeError) throw error;
    const isEmpty = error instanceof Error && error.message.startsWith("There is nothing");
    throw new HomeError(isEmpty ? "sweet.empty" : "sweet.damaged");
  }
  // Too many walls, for example.
  if (!parsePlan(found.plan).ok) throw new HomeError("sweet.damaged");
  return found;
}
