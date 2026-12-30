/** The tag next to bins, a letterbox, a plant or a machine: "Paper: tomorrow", "42 min". */
import {
  mdiCheckCircleOutline,
  mdiEmailOutline,
  mdiTimerOutline,
  mdiTrashCanOutline,
  mdiWateringCanOutline,
} from "@mdi/js";
import { html, type TemplateResult } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { ChoreKind, ChoreNote, PieceChores } from "../core/chores.ts";
import { luminance, parseHex } from "../core/colors.ts";
import { USUAL_BUTTON } from "../core/types.ts";
import type { ShownDevice } from "../core/plates.ts";
import { t } from "../i18n/index.ts";
import { iconPath } from "../ui/icons.ts";

/** Bins are yellow or white as well. */
const inkOn = (color: string): string =>
  luminance(parseHex(color)) > 0.55 ? "#1d1d1d" : "#ffffff";

/** A tag is a button like those of the devices, and finds its place like them. */
export interface ChoreTag extends ShownDevice {
  readonly notes: readonly ChoreNote[];
}

export const isChoreTag = (device: object): device is ChoreTag => "notes" in device;

export const choreTag = ({ piece, notes }: PieceChores): ChoreTag => ({
  ...USUAL_BUTTON,
  id: `chores:${piece.id}`,
  entity_id: notes[0]!.entity,
  x: piece.x,
  y: piece.y,
  z: piece.z + piece.h,
  tap_action: { action: "more-info" },
  plate: "values",
  notes,
});

const SIGNS: Readonly<Record<ChoreKind, string>> = {
  waste: mdiTrashCanOutline,
  mail: mdiEmailOutline,
  plant: mdiWateringCanOutline,
  machine: mdiTimerOutline,
};

export const choreSign = ({ kind, say }: ChoreNote): string =>
  say === "done" ? mdiCheckCircleOutline : SIGNS[kind];

export function choreText({ say, count, name }: ChoreNote): string {
  const hours = Math.floor(count / 60);
  const words =
    say === "left" && hours > 0
      ? t("chore.hours", { hours, minutes: String(count % 60).padStart(2, "0") })
      : say === "mail" && count > 1
        ? t("chore.mails", { count })
        : t(`chore.${say}`, { count });
  return name ? `${name}: ${words}` : words;
}

export const choreLetters = (notes: readonly ChoreNote[]): number =>
  Math.max(...notes.map((note) => choreText(note).length)) + 2.6;

export function renderChoreTag({ id, notes }: ChoreTag, name: string): TemplateResult {
  const words = notes.map(choreText).join(", ");
  return html`<button
    type="button"
    class="device rich bare plate chores"
    data-device=${id}
    aria-label=${`${name}, ${words}`}
    title=${`${name}: ${words}`}
  >
    <i class="extras rows"
      >${notes.map(
        (note) =>
          html`<u class="line" data-chore=${note.say}
            ><i
              class="sign"
              style=${styleMap(note.color ? { background: note.color, color: inkOn(note.color) } : {})}
              >${iconPath(choreSign(note))}</i
            ><b>${choreText(note)}</b></u
          >`,
      )}</i
    >
  </button>`;
}
