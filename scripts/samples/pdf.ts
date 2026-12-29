/** Writes very small PDF files, for the tests only. */
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";

/** RC4, for the old password protection. */
function rc4(key: Uint8Array, data: Uint8Array): Buffer {
  const s = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + s[i]! + key[i % key.length]!) & 255;
    [s[i], s[j]] = [s[j]!, s[i]!];
  }
  let i = 0;
  let j = 0;
  return Buffer.from(
    data.map((byte) => {
      i = (i + 1) & 255;
      j = (j + s[i]!) & 255;
      [s[i], s[j]] = [s[j]!, s[i]!];
      return byte ^ s[(s[i]! + s[j]!) & 255]!;
    }),
  );
}
const md5 = (...parts: Uint8Array[]): Buffer =>
  createHash("md5").update(Buffer.concat(parts)).digest();
const PAD = Buffer.from("28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A", "hex");

export interface PdfOptions {
  readonly password?: string;
  readonly rotate?: number;
  readonly image?: { width: number; height: number; data: Uint8Array };
  /** Page size in points. A4 across by default. */
  readonly size?: readonly [number, number];
}

export function writePdf(pages: readonly string[], options: PdfOptions = {}): Buffer {
  const { password, rotate = 0, image, size = [841.89, 595.28] } = options;
  const objects: { body: string; stream?: Buffer }[] = [];
  const add = (body: string, stream?: Buffer): void => {
    objects.push(stream ? { body, stream } : { body });
  };
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ");
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const imageId = 4 + pages.length * 2;
  pages.forEach((content, i) => {
    const pictures = image ? `/XObject << /Im1 ${imageId} 0 R >>` : "";
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${size.join(" ")}] /Rotate ${rotate}` +
        ` /Resources << /Font << /F1 3 0 R >> ${pictures} >> /Contents ${5 + i * 2} 0 R >>`,
    );
    add("/Filter /FlateDecode", deflateSync(Buffer.from(content, "latin1"), { level: 9 }));
  });
  if (image) {
    add(
      `/Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height}` +
        " /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode",
      deflateSync(image.data, { level: 9 }),
    );
  }

  const id = md5(Buffer.from("exo floor planner sample"));
  let key: Buffer | null = null;
  let encryptId = 0;
  if (password) {
    const padded = Buffer.concat([Buffer.from(password, "latin1"), PAD]).subarray(0, 32);
    const owner = rc4(md5(padded).subarray(0, 5), PAD);
    const permissions = Buffer.alloc(4);
    permissions.writeInt32LE(-4);
    key = md5(padded, owner, permissions, id).subarray(0, 5);
    add(
      `<< /Filter /Standard /V 1 /R 2 /P -4 /O <${owner.toString("hex")}>` +
        ` /U <${rc4(key, PAD).toString("hex")}> >>`,
    );
    encryptId = objects.length;
  }

  const chunks = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  const offsets: number[] = [];
  let length = chunks[0]!.length;
  const push = (data: Buffer | string): void => {
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data, "latin1");
    chunks.push(buffer);
    length += buffer.length;
  };
  objects.forEach(({ body, stream }, i) => {
    offsets.push(length);
    push(`${i + 1} 0 obj\n`);
    if (stream) {
      let data = stream;
      if (key) {
        const number = Buffer.from([(i + 1) & 255, ((i + 1) >> 8) & 255, 0, 0, 0]);
        data = rc4(md5(key, number).subarray(0, 10), stream);
      }
      push(`<< ${body} /Length ${data.length} >>\nstream\n`);
      push(data);
      push("\nendstream");
    } else push(body);
    push("\nendobj\n");
  });
  const start = length;
  push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) push(`${String(offset).padStart(10, "0")} 00000 n \n`);
  push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /ID [<${id.toString("hex")}>` +
      `<${id.toString("hex")}>]${encryptId ? ` /Encrypt ${encryptId} 0 R` : ""} >>\n` +
      `startxref\n${start}\n%%EOF\n`,
  );
  return Buffer.concat(chunks);
}
