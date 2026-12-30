/** The tag next to bins, a letterbox, a plant or a machine: "Paper: tomorrow", "42 min". */
import {
  mdiCheckCircleOutline,
  mdiEmailOutline,
  mdiTimerOutline,
  mdiTrashCanOutline,
  mdiWateringCanOutline,
} from "@mdi/js";
import type { ChoreKind, ChoreNote, PieceChores } from "../core/chores.ts";
import { t } from "../i18n/index.ts";
import { noteTag, type NoteTag } from "./note-tag.ts";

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

export const choreTag = ({ piece, notes }: PieceChores): NoteTag =>
  noteTag(
    piece,
    "chores",
    notes[0]!.entity,
    notes.map((note) => ({
      kind: note.say,
      sign: choreSign(note),
      text: choreText(note),
      color: note.color,
    })),
  );
