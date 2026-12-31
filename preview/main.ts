/**
 * Demo page. Options in the address, for tests and screenshots:
 *   ?nobar        without the bar on top, and nothing is remembered
 *   ?theme=dark   dark theme
 *   ?user=visitor not an admin
 *   ?plan=none    no plan yet
 *   ?page=panel   the sidebar page with the editor, instead of the card
 *   ?energy=none  a Home Assistant without energy settings
 *   ?language=pl  a Home Assistant in another language
 */
import "./fake-ha/ha-elements.ts";
import "../frontend/src/card/index.ts";
import "../frontend/src/panel/index.ts";
import type { ExoCard } from "../frontend/src/card/exo-floor-planner-card.ts";
import type { ExoPanel } from "../frontend/src/panel/exo-floor-planner-panel.ts";
import { buildDemoPlan } from "./demo/build-plan.ts";
import { renderBar, type DemoPage } from "./demo-bar.ts";
import { FakeHome } from "./fake-ha/fake-hass.ts";
import { openMoreInfo } from "./fake-ha/more-info.ts";

const params = new URLSearchParams(location.search);
const withBar = !params.has("nobar");
const stage = document.querySelector<HTMLElement>("#stage")!;
const root = document.documentElement;

let home: FakeHome;

/** The dashboard card, or the page from the sidebar. Both get a new `hass` on every change. */
function show(page: "card" | "panel"): void {
  if (page === "panel") {
    const panel = document.createElement("exo-floor-planner-panel") as ExoPanel;
    panel.narrow = innerWidth < 870;
    panel.hass = home.hass;
    home.onChange = (hass) => {
      panel.hass = hass;
    };
    stage.className = "panel";
    stage.replaceChildren(panel);
    return;
  }
  const card = document.createElement("exo-floor-planner-card") as ExoCard;
  card.setConfig({ type: "custom:exo-floor-planner-card" });
  card.hass = home.hass;
  home.onChange = (hass) => {
    card.hass = hass;
  };
  stage.className = "";
  stage.replaceChildren(card);
}

document.addEventListener("hass-more-info", (event) => {
  openMoreInfo(home, (event as CustomEvent<{ entityId: string }>).detail.entityId);
});

/** This project was called Planhaus before. Plans that were drawn here at that time stay. */
function keepOldPlans(): void {
  try {
    for (const old of Object.keys(localStorage).filter((key) => /^planhaus(-|$)/.test(key))) {
      const key = old.replace("planhaus", "exo-floor-planner");
      if (localStorage.getItem(key) === null) {
        localStorage.setItem(key, localStorage.getItem(old)!);
      }
      localStorage.removeItem(old);
    }
  } catch {
    // No storage in this browser, or it is full: then the old plans stay where they are.
  }
}

function startWithBar(): void {
  keepOldPlans();
  const isDark = (): boolean =>
    root.dataset["theme"]
      ? root.dataset["theme"] === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;
  let dark = isDark();
  let current: DemoPage = "editor";
  const go = (page: DemoPage): void => {
    current = page;
    root.dataset["theme"] = dark ? "dark" : "light";
    // Two separate homes: the demo house, and an empty one to draw in.
    const store = page === "empty" ? "exo-floor-planner-demo-own" : "exo-floor-planner-demo-house";
    if (home) home.energy.stop();
    home = new FakeHome({ dark, admin: true });
    home.energy.start();
    if (!home.backend.remember(store) && page !== "empty") home.backend.add(buildDemoPlan());
    show(page === "card" ? "card" : "panel");
    renderBar(document.querySelector("#bar")!, {
      page,
      dark,
      show: go,
      setDark: (value) => {
        dark = value;
        go(current);
      },
      reset: () => {
        home.backend.forget();
        go(current);
      },
    });
  };
  go("editor");
}

if (withBar) {
  startWithBar();
} else {
  const dark = params.get("theme") === "dark";
  root.dataset["theme"] = dark ? "dark" : "light";
  home = new FakeHome({
    dark,
    admin: params.get("user") !== "visitor",
    energy: params.get("energy") !== "none",
    language: params.get("language") ?? "en",
  });
  if (params.get("plan") !== "none") home.backend.add(buildDemoPlan());
  show(params.get("page") === "panel" ? "panel" : "card");
  // For the browser tests.
  Object.assign(window, { demo: { home } });
}
