/** Entry for dashboards. Keep it small: Home Assistant loads it on every page. */
import { t } from "../i18n/index.ts";
import { PlanhausCard } from "./planhaus-card.ts";

const TYPE = "planhaus-card";

// The file can be loaded twice: as a dashboard resource and as an extra script.
if (!customElements.get(TYPE)) {
  customElements.define(TYPE, PlanhausCard);
  window.customCards = window.customCards ?? [];
  window.customCards.push({
    type: TYPE,
    name: t("card.name"),
    description: t("card.description"),
    preview: true,
    documentationURL: "https://github.com/exo85/planhaus",
  });
}
