/** Finds out what a file really is. Names can lie, the first bytes do not. */

/** Only by its name: a backup is a zip file as well. */
export const isSweetHome = (file: File): boolean => /\.sh3[dx]$/i.test(file.name);

export type FileKind = "png" | "jpeg" | "webp" | "pdf" | "dxf" | "dwg" | "unknown";

/** The same limits as on the server and in the plan for DXF. */
export const MAX_FILE_MB = 50;

export async function fileKind(file: File): Promise<FileKind> {
  const bytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const text = String.fromCharCode(...bytes);
  if (text.startsWith("\x89PNG\r\n\x1a\n")) return "png";
  if (text.startsWith("\xff\xd8\xff")) return "jpeg";
  if (text.startsWith("RIFF") && text.slice(8, 12) === "WEBP") return "webp";
  // Some programs write a few bytes before the header.
  if (text.includes("%PDF-")) return "pdf";
  if (/^AC10\d\d/.test(text)) return "dwg";
  if (text.startsWith("AutoCAD Binary DXF") || /^\s*(999\s[^]*?)?0\s+SECTION/.test(text))
    return "dxf";
  const extension = file.name.split(".").pop()?.toLowerCase();
  return extension === "dwg" || extension === "dxf" ? extension : "unknown";
}

export type ImportErrorKey =
  | "error_type"
  | "error_dwg"
  | "error_large"
  | "error_damaged"
  | "error_binary_dxf"
  | "error_empty"
  | "error_too_many"
  | "error_timeout"
  | "error_cancelled";

/** A message for the user. `key` is a text of the editor. */
export class ImportError extends Error {
  readonly key: ImportErrorKey;

  constructor(key: ImportErrorKey) {
    super(key);
    this.key = key;
  }
}
