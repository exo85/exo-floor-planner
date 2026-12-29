/**
 * Writes small PDF files with an invented flat, for the import tests.
 * Everything is made here by hand, so there is no licence and no real home in them.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const out = new URL("../tests/fixtures/import/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });

// ----------------------------------------------------------------------------------------
// The flat: 10 x 7 m outside, drawn 1:100. All walls are two parallel lines.

const MM = 72 / 25.4;
/** Metres in the flat to points on the paper: 1 m is 10 mm. `y` points up in a PDF. */
const X = (x) => (50 + x * 10) * MM;
const Y = (y) => (180 - y * 10) * MM;
const n = (v) => v.toFixed(2);
const line = (x1, y1, x2, y2) => `${n(X(x1))} ${n(Y(y1))} m ${n(X(x2))} ${n(Y(y2))} l S`;
const rect = (x1, y1, x2, y2) => [
  line(x1, y1, x2, y1),
  line(x2, y1, x2, y2),
  line(x2, y2, x1, y2),
  line(x1, y2, x1, y1),
];
const text = (x, y, size, words) =>
  `BT /F1 ${size} Tf ${n(X(x))} ${n(Y(y))} Td (${words.replace(/([()\\])/g, "\\$1")}) Tj ET`;

function flat(title) {
  return [
    "0.7 w",
    ...rect(0, 0, 10, 7),
    ...rect(0.3, 0.3, 5.9, 6.7),
    ...rect(6.02, 0.3, 9.7, 3.4),
    ...rect(6.02, 3.52, 9.7, 6.7),
    // Dimension line below the flat, exactly 10 m.
    "0.3 w",
    line(0, 8, 10, 8),
    line(0, 7.8, 0, 8.2),
    line(10, 7.8, 10, 8.2),
    text(4.5, 7.9, 9, "10.00 m"),
    text(2.3, 3.4, 11, "Living room"),
    text(7.2, 1.9, 11, "Kitchen"),
    text(7.1, 5.2, 11, "Bedroom"),
    text(0, -1, 14, title),
    text(8, 9.5, 9, "Scale 1:100"),
  ].join("\n");
}

// ----------------------------------------------------------------------------------------
// A very small PDF writer

/** RC4, for the old password protection. Only for making this test file. */
function rc4(key, data) {
  const s = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255;
    [s[i], s[j]] = [s[j], s[i]];
  }
  let i = 0;
  let j = 0;
  return Buffer.from(
    data.map((byte) => {
      i = (i + 1) & 255;
      j = (j + s[i]) & 255;
      [s[i], s[j]] = [s[j], s[i]];
      return byte ^ s[(s[i] + s[j]) & 255];
    }),
  );
}
const md5 = (...parts) => createHash("md5").update(Buffer.concat(parts)).digest();
const PAD = Buffer.from("28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A", "hex");

function pdf(pages, { password, rotate = 0, image } = {}) {
  const objects = [];
  const add = (body, stream) => objects.push({ body, stream });
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ");
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const imageId = 4 + pages.length * 2;
  pages.forEach((content, i) => {
    const pictures = image ? `/XObject << /Im1 ${imageId} 0 R >>` : "";
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Rotate ${rotate}` +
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

  const id = md5(Buffer.from("planhaus sample"));
  let key = null;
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
  const offsets = [];
  let length = chunks[0].length;
  const push = (data) => {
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

const one = pdf([flat("Ground floor")]);
writeFileSync(`${out}flat.pdf`, one);
writeFileSync(
  `${out}three-pages.pdf`,
  pdf([text(3, 3, 24, "Cover page"), flat("Ground floor"), flat("First floor")]),
);
writeFileSync(`${out}password.pdf`, pdf([flat("Secret flat")], { password: "open sesame" }));
writeFileSync(`${out}rotated.pdf`, pdf([flat("Turned page")], { rotate: 90 }));
writeFileSync(`${out}damaged.pdf`, one.subarray(0, 300));
