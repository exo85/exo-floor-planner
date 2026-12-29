/** Entry for dashboards. Keep it small: Home Assistant loads it on every page. */
import { t } from "../i18n/index.ts";
import { define } from "../ui/define.ts";
import { PlanhausRoomPanel } from "../view/room-panel.ts";
import { PlanhausView2d } from "../view2d/planhaus-view-2d.ts";
import { PlanhausCard } from "./planhaus-card.ts";

define("planhaus-view-2d", PlanhausView2d);
define("planhaus-room-panel", PlanhausRoomPanel);
// The file can be loaded twice: as a dashboard resource and as an extra script.
if (define("planhaus-card", PlanhausCard)) {
  window.customCards = window.customCards ?? [];
  window.customCards.push({
    type: "planhaus-card",
    name: t("card.name"),
    description: t("card.description"),
    preview: true,
    documentationURL: "https://github.com/exo85/planhaus",
  });
}
