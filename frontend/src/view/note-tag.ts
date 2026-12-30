/** A small tag next to a piece of furniture, with one line for each thing that it tells. */
import { html, type TemplateResult } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { luminance, parseHex } from "../core/colors.ts";
import type { ShownDevice } from "../core/plates.ts";
import { USUAL_BUTTON, type Furniture } from "../core/types.ts";
import { iconPath } from "../ui/icons.ts";

export interface TagLine {
  /** What it is about, for tests and styles. */
  readonly kind: string;
  /** The path of an icon. */
  readonly sign: string;
  readonly text: string;
  /** Behind the icon. */
  readonly color: string | null;
}

/** A tag is a button like those of the devices, and finds its place like them. */
export interface NoteTag extends ShownDevice {
  readonly lines: readonly TagLine[];
}

export const isNoteTag = (device: object): device is NoteTag => "lines" in device;

export const noteTag = (
  piece: Furniture,
  id: string,
  entity: string,
  lines: readonly TagLine[],
): NoteTag => ({
  ...USUAL_BUTTON,
  id: `${id}:${piece.id}`,
  entity_id: entity,
  x: piece.x,
  y: piece.y,
  z: piece.z + piece.h,
  tap_action: { action: "more-info" },
  plate: "values",
  lines,
});

export const tagLetters = (lines: readonly TagLine[]): number =>
  Math.max(...lines.map(({ text }) => text.length)) + 2.6;

/** Bins are yellow or white as well. */
const inkOn = (color: string): string =>
  luminance(parseHex(color)) > 0.55 ? "#1d1d1d" : "#ffffff";

export function renderNoteTag({ id, lines }: NoteTag, name: string): TemplateResult {
  const words = lines.map(({ text }) => text).join(", ");
  return html`<button
    type="button"
    class="device rich bare plate notes"
    data-device=${id}
    aria-label=${`${name}, ${words}`}
    title=${`${name}: ${words}`}
  >
    <i class="extras rows"
      >${lines.map(
        ({ kind, sign, text, color }) =>
          html`<u class="line" data-note=${kind}
            ><i
              class="sign"
              style=${styleMap(color ? { background: color, color: inkOn(color) } : {})}
              >${iconPath(sign)}</i
            ><b>${text}</b></u
          >`,
      )}</i
    >
  </button>`;
}
