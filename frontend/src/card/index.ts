/** Entry for dashboards. Keep it small: Home Assistant loads it on every page. */
import { t } from "../i18n/index.ts";
import { define } from "../ui/define.ts";
import { ExoCameraPicture } from "../view/camera-picture.ts";
import { ExoCountdown } from "../view/countdown.ts";
import { ExoEnergyChip } from "../view/energy-chip.ts";
import { ExoRoomPanel } from "../view/room-panel.ts";
import { ExoView2d } from "../view2d/exo-floor-planner-view-2d.ts";
import { ExoCard } from "./exo-floor-planner-card.ts";

define("exo-floor-planner-view-2d", ExoView2d);
define("exo-floor-planner-room-panel", ExoRoomPanel);
define("exo-floor-planner-camera", ExoCameraPicture);
define("exo-floor-planner-countdown", ExoCountdown);
define("exo-floor-planner-energy-chip", ExoEnergyChip);
// The file can be loaded twice: as a dashboard resource and as an extra script.
if (define("exo-floor-planner-card", ExoCard)) {
  window.customCards = window.customCards ?? [];
  window.customCards.push({
    type: "exo-floor-planner-card",
    name: t("card.name"),
    get description() {
      return t("card.description");
    },
    preview: true,
    documentationURL: "https://github.com/exo85/exo-floor-planner",
  });
}
