/** Entry for dashboards. Keep it small: Home Assistant loads it on every page. */
import { t } from "../i18n/index.ts";
import { PlanhausView2d } from "../view2d/planhaus-view-2d.ts";
import { PlanhausCard } from "./planhaus-card.ts";

// The file can be loaded twice: as a dashboard resource and as an extra script.
function define(name: string, element: CustomElementConstructor): boolean {
  if (customElements.get(name)) return false;
  customElements.define(name, element);
  return true;
}

define("planhaus-view-2d", PlanhausView2d);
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
