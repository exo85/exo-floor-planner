/** Just enough of the zip format for the demo: files without compression, and reading both. */

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of data) c = TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

type Part = Uint8Array<ArrayBuffer>;

/** Numbers of 2 or 4 bytes after each other. */
function record(...fields: readonly (readonly [size: 2 | 4, value: number])[]): Part {
  const view = new DataView(new ArrayBuffer(fields.reduce((sum, [size]) => sum + size, 0)));
  let at = 0;
  for (const [size, value] of fields) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return new Uint8Array(view.buffer);
}

export function writeZip(files: ReadonlyMap<string, Uint8Array<ArrayBuffer>>): Blob {
  const parts: Part[] = [];
  const list: Part[] = [];
  let at = 0;
  for (const [name, data] of files) {
    const text = new TextEncoder().encode(name);
    // Version, names in UTF-8, no compression, time and day, checksum, both sizes, name.
    const about = [
      [2, 20],
      [2, 0x800],
      [2, 0],
      [2, 0],
      [2, 0x21],
      [4, crc32(data)],
      [4, data.length],
      [4, data.length],
      [2, text.length],
      [2, 0],
    ] as const;
    parts.push(record([4, 0x04034b50], ...about), text, data);
    list.push(
      record([4, 0x02014b50], [2, 20], ...about, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]),
      text,
    );
    at += 30 + text.length + data.length;
  }
  const size = list.reduce((sum, part) => sum + part.length, 0);
  const count = files.size;
  const end = record([4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, size], [4, at]);
  return new Blob([...parts, ...list, end, record([2, 0])], { type: "application/zip" });
}

export async function readZip(file: Blob): Promise<Map<string, Uint8Array<ArrayBuffer>>> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  let end = view.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("This is not a backup, or it is damaged");
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const [length, extra, comment] = [28, 30, 32].map((o) => view.getUint16(at + o, true));
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, length));
    const start = view.getUint32(at + 42, true);
    const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
    const data = new Uint8Array(buffer, from, view.getUint32(at + 20, true));
    const packed = view.getUint16(at + 10, true) !== 0;
    files.set(name, packed ? await inflate(data) : data);
    at += 46 + length! + extra! + comment!;
  }
  return files;
}

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
