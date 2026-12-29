/** Turns the bytes of a DXF file into text, also for files from old programs. */
import { ImportError } from "../files.ts";

/** Names in `$DWGCODEPAGE` that differ from the names that browsers know. */
const CODEPAGES: Readonly<Record<string, string>> = {
  ansi_874: "windows-874",
  ansi_932: "shift_jis",
  ansi_936: "gbk",
  ansi_949: "euc-kr",
  ansi_950: "big5",
  ansi_1361: "euc-kr",
  dos866: "ibm866",
  dos932: "shift_jis",
};

function codepageLabel(name: string): string {
  const clean = name.trim().toLowerCase();
  const known = CODEPAGES[clean];
  if (known) return known;
  const ansi = /^ansi_(125\d)$/.exec(clean);
  return ansi ? `windows-${ansi[1]}` : "windows-1252";
}

const isUtf8 = (bytes: Uint8Array): boolean => {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
};

export function decodeDxf(bytes: Uint8Array): string {
  const start = String.fromCharCode(...bytes.subarray(0, 4096));
  if (start.startsWith("AutoCAD Binary DXF")) throw new ImportError("error_binary_dxf");

  // The header is always plain ASCII, so it can be read before the encoding is known.
  const head = new TextDecoder("windows-1252").decode(bytes.subarray(0, 200_000));
  const variable = (name: string): string | undefined =>
    new RegExp(`\\$${name}\\s*\\r?\\n\\s*\\d+\\s*\\r?\\n([^\\r\\n]*)`).exec(head)?.[1];
  // Since AutoCAD 2007 every file is UTF-8, whatever the code page says. Some programs get
  // this wrong in both directions, so the text itself has the last word.
  const version = Number(/AC(\d+)/.exec(variable("ACADVER") ?? "")?.[1] ?? 0);
  const label = codepageLabel(variable("DWGCODEPAGE") ?? "");
  const encoding = version >= 1021 || !version ? (isUtf8(bytes) ? "utf-8" : label) : label;
  try {
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Special characters that DXF writes as codes, in TEXT and MTEXT. */
export function decodeCodes(text: string): string {
  return text
    .replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replace(/%%[cC]/g, "Ø")
    .replace(/%%[dD]/g, "°")
    .replace(/%%[pP]/g, "±")
    .replace(/%%[uUoOkK]/g, "")
    .replace(/%%%/g, "%");
}

/** The words of an MTEXT without its formatting, one line per paragraph. */
export function plainMtext(text: string): string {
  return decodeCodes(text)
    .replace(/\\\\/g, "\u0000")
    .replace(/\\P/g, "\n")
    .replace(/\\~/g, " ")
    .replace(/\\S([^;]*?)[#^/]([^;]*?);/g, "$1/$2")
    .replace(/\\[ACcFfHhQTWp][^;\\{}]*;/g, "")
    .replace(/\\[LlOoKkNX]/g, "")
    .replace(/[{}]/g, "")
    .replaceAll("\u0000", "\\")
    .trim();
}
