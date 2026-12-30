/** The buttons that the window of a player and its card on the plan have in common. */
import { mdiPause, mdiPlay, mdiPlayPause, mdiStop } from "@mdi/js";
import type { EntityState } from "../core/entity-state.ts";
import { canDo } from "../core/media.ts";
import { t } from "../i18n/media.ts";

export interface Control {
  readonly icon: string;
  readonly label: string;
  readonly service: string;
}

/** Play, pause or stop: what makes sense now, and what this player understands. */
export function mainControl(entity: EntityState): Control | null {
  const [canPlay, canPause] = [canDo(entity, "play"), canDo(entity, "pause")];
  // Some televisions are only "on". Nobody knows whether they play.
  if (entity.state === "on" && canPlay && canPause) {
    return { icon: mdiPlayPause, label: t("play_pause"), service: "media_play_pause" };
  }
  if (entity.state === "playing" || entity.state === "buffering") {
    if (canPause) return { icon: mdiPause, label: t("pause"), service: "media_pause" };
    return canDo(entity, "stop")
      ? { icon: mdiStop, label: t("stop"), service: "media_stop" }
      : null;
  }
  return canPlay ? { icon: mdiPlay, label: t("play"), service: "media_play" } : null;
}
