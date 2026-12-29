/**
 * Demo page. Options in the address:
 *   ?theme=dark   dark theme
 *   ?user=visitor not an admin
 *   ?plan=none    no plan yet
 *   ?page=panel   the sidebar page with the editor, instead of the card
 */
import "./fake-ha/ha-elements.ts";
import "../frontend/src/card/index.ts";
import "../frontend/src/panel/index.ts";
import type { PlanhausCard } from "../frontend/src/card/planhaus-card.ts";
import type { PlanhausPanel } from "../frontend/src/panel/planhaus-panel.ts";
import { buildDemoPlan } from "./demo/build-plan.ts";
import { FakeHome } from "./fake-ha/fake-hass.ts";
import { openMoreInfo } from "./fake-ha/more-info.ts";

const params = new URLSearchParams(location.search);
const dark = params.get("theme") === "dark";
if (dark) document.documentElement.dataset["theme"] = "dark";

const home = new FakeHome({ dark, admin: params.get("user") !== "visitor" });
if (params.get("plan") !== "none") home.backend.add(buildDemoPlan());

const stage = document.querySelector<HTMLElement>("#stage")!;

/** The dashboard card, or the page from the sidebar. Both get a new `hass` on every change. */
function show(page: "card" | "panel"): void {
  if (page === "panel") {
    const panel = document.createElement("planhaus-panel") as PlanhausPanel;
    panel.narrow = innerWidth < 870;
    panel.hass = home.hass;
    home.onChange = (hass) => {
      panel.hass = hass;
    };
    stage.className = "panel";
    stage.replaceChildren(panel);
    return;
  }
  const card = document.createElement("planhaus-card") as PlanhausCard;
  card.setConfig({ type: "custom:planhaus-card" });
  card.hass = home.hass;
  home.onChange = (hass) => {
    card.hass = hass;
  };
  stage.className = "";
  stage.replaceChildren(card);
}
show(params.get("page") === "panel" ? "panel" : "card");

document.addEventListener("hass-more-info", (event) => {
  openMoreInfo(home, (event as CustomEvent<{ entityId: string }>).detail.entityId);
});

// For the browser tests.
Object.assign(window, { demo: { home, show } });
