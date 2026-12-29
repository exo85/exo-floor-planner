/**
 * Reads drawings and finds walls away from the page, so that it never freezes. One worker
 * belongs to one file.
 */
import { analyseDxf, analysePdf, partsOf, type Analysis } from "../core/import/analyse.ts";
import { detectFloor, type DetectOptions, type Detected } from "../core/import/detect.ts";
import { turnDrawing, type Drawing, type RawDrawing, type Role } from "../core/import/drawing.ts";
import type { NamedPart } from "../core/import/analyse.ts";
import type { Bounds } from "../core/geometry/polygon.ts";
import { flattenDxf } from "./dxf/flatten.ts";
import { parseDxf } from "./dxf/parse.ts";
import { decodeDxf } from "./dxf/text.ts";
import { ImportError, type ImportErrorKey } from "./files.ts";

export interface DetectSettings extends Omit<DetectOptions, "crop"> {
  /** Quarter turns to the right. */
  readonly turn: number;
  readonly crops: readonly Bounds[];
}

export interface Requests {
  dxf: { in: Uint8Array; out: Analysis };
  pdf: { in: RawDrawing; out: Analysis };
  parts: { in: { turn: number; roles: readonly Role[]; metresPerUnit: number }; out: NamedPart[] };
  detect: { in: DetectSettings; out: Detected[] };
}
export type RequestKind = keyof Requests;

export type Answer =
  | { readonly id: number; readonly progress: number }
  | { readonly id: number; readonly result: unknown }
  | { readonly id: number; readonly error: ImportErrorKey };

let original: Drawing | null = null;
let turned: { turn: number; drawing: Drawing } | null = null;

function drawing(turn: number): Drawing {
  if (turned?.turn !== turn) turned = { turn, drawing: turnDrawing(original!, turn) };
  return turned.drawing;
}

const keep = (analysis: Analysis): Analysis => {
  original = analysis.drawing;
  return analysis;
};

const work: {
  [K in RequestKind]: (
    input: Requests[K]["in"],
    progress: (done: number) => void,
  ) => Requests[K]["out"];
} = {
  dxf(bytes, progress) {
    const file = parseDxf(decodeDxf(bytes), (done) => progress(done * 0.6));
    return keep(
      analyseDxf(
        flattenDxf(file, (done) => progress(0.6 + done * 0.2)),
        file.units,
      ),
    );
  },
  pdf: (raw) => keep(analysePdf(raw)),
  parts: ({ turn, roles, metresPerUnit }) => partsOf(drawing(turn), roles, metresPerUnit),
  detect: ({ turn, crops, ...options }) =>
    crops.map((crop) => detectFloor(drawing(turn), { ...options, crop, furniture: true })),
};

const answer = (message: Answer): void => self.postMessage(message);

self.addEventListener(
  "message",
  ({ data }: MessageEvent<{ id: number; kind: RequestKind; input: never }>) => {
    const { id, kind, input } = data;
    try {
      const result = work[kind](input, (progress) => answer({ id, progress }));
      answer({ id, result });
    } catch (error) {
      if (!(error instanceof ImportError))
        console.error("Exo Floor Planner: import failed.", error);
      answer({ id, error: error instanceof ImportError ? error.key : "error_damaged" });
    }
  },
);
