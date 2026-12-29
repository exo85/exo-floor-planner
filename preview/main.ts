import "./fake-ha/ha-elements.ts";
import "../frontend/src/card/index.ts";
import type { PlanhausCard } from "../frontend/src/card/planhaus-card.ts";

const params = new URLSearchParams(location.search);
if (params.get("theme") === "dark") document.documentElement.dataset["theme"] = "dark";

const card = document.createElement("planhaus-card") as PlanhausCard;
card.setConfig({ type: "custom:planhaus-card" });
document.querySelector("#stage")!.append(card);
