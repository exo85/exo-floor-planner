import { deflateRawSync } from "node:zlib";
import { expect, test } from "vitest";
import { readZip, writeZip } from "../../../preview/fake-ha/zip.ts";

const bytes = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text);

test("what goes into a zip file comes out again", async () => {
  const files = new Map([
    ["backup.json", bytes('{"a":1}')],
    ["plans/küche.json", bytes("ä".repeat(1000))],
    ["empty", new Uint8Array(0)],
  ]);
  const back = await readZip(writeZip(files));
  expect([...back.keys()]).toEqual([...files.keys()]);
  for (const [name, data] of files) expect([...back.get(name)!]).toEqual([...data]);
});

test("other files are refused", async () => {
  await expect(readZip(new Blob([bytes("{}")]))).rejects.toThrow("not a backup");
});

test("compressed files, as Home Assistant makes them, can be read", async () => {
  const text = "a plan ".repeat(200);
  const packed = deflateRawSync(bytes(text));
  const blob = writeZip(new Map([["plan", new Uint8Array(packed)]]));
  const data = new Uint8Array(await blob.arrayBuffer());
  // Say in the list at the end that it is compressed.
  const list = data.findIndex((_, i) => data[i] === 0x50 && data[i + 2] === 1 && data[i + 3] === 2);
  data[list + 10] = 8;
  const back = await readZip(new Blob([data]));
  expect(new TextDecoder().decode(back.get("plan"))).toBe(text);
});
