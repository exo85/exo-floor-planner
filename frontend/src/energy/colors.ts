/**
 * Colours of the sun, the battery and the grid. Chosen so that people who do not see all
 * colours can still tell them apart, on light and on dark ground. Home Assistant's own
 * colours for energy look the same to many of them.
 */
import { css } from "lit";
import type { FlowColors } from "./flow-painter.ts";

const LIGHT = { solar: "#c46a00", battery: "#00897b", grid: "#3a7bd5" };
const DARK = { solar: "#c98500", battery: "#12a07c", grid: "#4b8fe2" };

export const energyColors = css`
  :host {
    --energy-solar: #c46a00;
    --energy-battery: #00897b;
    --energy-grid: #3a7bd5;
  }
  :host([dark]) {
    --energy-solar: #c98500;
    --energy-battery: #12a07c;
    --energy-grid: #4b8fe2;
  }
`;

const light: FlowColors = { ...LIGHT, inside: "#ffffff", edge: "#59616d", plain: "#59616d" };
const dark: FlowColors = { ...DARK, inside: "#15181c", edge: "#aab2bd", plain: "#c9d0d8" };

export const energyPalette = (isDark: boolean): FlowColors => (isDark ? dark : light);
