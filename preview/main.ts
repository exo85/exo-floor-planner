/**
 * Demo page. Options in the address:
 *   ?theme=dark   dark theme
 *   ?user=visitor not an admin
 *   ?plan=none    no plan yet
 */
import "./fake-ha/ha-elements.ts";
import "../frontend/src/card/index.ts";
import type { PlanhausCard } from "../frontend/src/card/planhaus-card.ts";
import { buildDemoPlan } from "./demo/build-plan.ts";
import { FakeHome } from "./fake-ha/fake-hass.ts";
import { openMoreInfo } from "./fake-ha/more-info.ts";

const params = new URLSearchParams(location.search);
const dark = params.get("theme") === "dark";
if (dark) document.documentElement.dataset["theme"] = "dark";

const home = new FakeHome({ dark, admin: params.get("user") !== "visitor" });
if (params.get("plan") !== "none") home.backend.add(buildDemoPlan());

const stage = document.querySelector<HTMLElement>("#stage")!;
const card = document.createElement("planhaus-card") as PlanhausCard;
card.setConfig({ type: "custom:planhaus-card" });
card.hass = home.hass;
home.onChange = (hass) => {
  card.hass = hass;
};
stage.append(card);

document.addEventListener("hass-more-info", (event) => {
  openMoreInfo(home, (event as CustomEvent<{ entityId: string }>).detail.entityId);
});

// For the browser tests.
Object.assign(window, { demo: { home, card } });
