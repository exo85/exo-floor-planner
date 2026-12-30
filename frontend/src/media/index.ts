/** The window of a player, and the cards on the plan. Loaded when something plays. */
import { define } from "../ui/define.ts";
import { ExoMediaPanel } from "./media-panel.ts";
import { ExoPlayerCards } from "./player-cards.ts";

const PANEL = "exo-floor-planner-media";
const CARDS = "exo-floor-planner-players";
define(PANEL, ExoMediaPanel);
define(CARDS, ExoPlayerCards);

export type { ExoMediaPanel, ExoPlayerCards };

export const createPlayerCards = (): ExoPlayerCards =>
  document.createElement(CARDS) as ExoPlayerCards;

export function createMediaPanel(onClose: () => void): ExoMediaPanel {
  const panel = document.createElement(PANEL) as ExoMediaPanel;
  panel.addEventListener("media-closed", onClose);
  return panel;
}
