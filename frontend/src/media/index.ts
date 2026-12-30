/** The window of a player. Loaded when it is opened. */
import { define } from "../ui/define.ts";
import { ExoMediaPanel } from "./media-panel.ts";

const PANEL = "exo-floor-planner-media";
define(PANEL, ExoMediaPanel);

export type { ExoMediaPanel };

export function createMediaPanel(onClose: () => void): ExoMediaPanel {
  const panel = document.createElement(PANEL) as ExoMediaPanel;
  panel.addEventListener("media-closed", onClose);
  return panel;
}
