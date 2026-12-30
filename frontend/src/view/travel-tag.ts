/** The tag next to a robot or a vehicle: "Cleaning: Kitchen", "72 %". */
import {
  mdiAlert,
  mdiBattery20,
  mdiBattery50,
  mdiBattery80,
  mdiBatteryCharging,
  mdiHomeExportOutline,
  mdiHomeImportOutline,
  mdiPause,
  mdiRobotMower,
  mdiRobotVacuum,
} from "@mdi/js";
import type { TravelNote, TravelWords } from "../core/travel.ts";
import type { Furniture } from "../core/types.ts";
import { t } from "../i18n/index.ts";
import { noteTag, type NoteTag, type TagLine } from "./note-tag.ts";

const SIGNS: Readonly<Record<TravelWords, string>> = {
  cleaning: mdiRobotVacuum,
  mowing: mdiRobotMower,
  returning: mdiHomeImportOutline,
  paused: mdiPause,
  stuck: mdiAlert,
  away: mdiHomeExportOutline,
};
const STUCK = "#d9480f";

export function travelLines({ say, room, battery, isCharging }: TravelNote): TagLine[] {
  const lines: TagLine[] = [];
  if (say) {
    const words = t(`travel.${say}`);
    lines.push({
      kind: say,
      sign: SIGNS[say],
      text: room ? `${words}: ${room}` : words,
      color: say === "stuck" ? STUCK : null,
    });
  }
  if (battery !== null || isCharging) {
    const level = battery ?? 50;
    const sign = level < 35 ? mdiBattery20 : level < 70 ? mdiBattery50 : mdiBattery80;
    lines.push({
      kind: isCharging ? "charging" : "battery",
      sign: isCharging ? mdiBatteryCharging : sign,
      text: battery === null ? t("travel.charging") : `${battery} %`,
      color: null,
    });
  }
  return lines;
}

export const travelTag = (piece: Furniture, note: TravelNote): NoteTag =>
  noteTag(piece, "travel", note.entity, travelLines(note));
