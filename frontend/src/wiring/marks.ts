/** The signs for sockets, switches and lamps, on the plan of the editor and of the view. */
import { css, nothing, svg, type SVGTemplateResult } from "lit";
import {
  mdiAntenna,
  mdiDevices,
  mdiEthernet,
  mdiLightSwitch,
  mdiLightbulbOutline,
  mdiPowerPlug,
  mdiPowerSocketEu,
  mdiSourceBranch,
} from "@mdi/js";
import type { WiringItem } from "../core/wiring.ts";
import type { Point } from "../core/types.ts";

export const WIRING_ICON: Readonly<Record<WiringItem["kind"], string>> = {
  socket: mdiPowerSocketEu,
  switch: mdiLightSwitch,
  light: mdiLightbulbOutline,
  appliance: mdiPowerPlug,
  junction: mdiSourceBranch,
  network: mdiEthernet,
  antenna: mdiAntenna,
  device: mdiDevices,
};

/** Lamps of Home Assistant look like the other lamps. */
export const iconOf = ({ kind, ref }: Pick<WiringItem, "kind" | "ref">): string =>
  WIRING_ICON[kind === "device" && ref.startsWith("light.") ? "light" : kind];

export const MARK = 11;

/** `color` is the breaker. Its number stands below, because eight colours are not enough. */
export function wiringMark(
  item: Pick<WiringItem, "id" | "ref" | "kind" | "count">,
  [x, y]: Point,
  options: { color: string | null; number?: string; look?: string },
): SVGTemplateResult {
  const { color, number, look = "" } = options;
  return svg`<g class=${`wire-mark ${color ? "" : "free"} ${look}`} data-wire=${item.id}
    transform="translate(${x} ${y})">
    <circle r=${MARK} stroke=${color ?? nothing} />
    <path transform="translate(-7 -7) scale(0.5833)" d=${iconOf(item)} />
    ${item.count > 1 ? svg`<text class="count" x="10" y="-8">${item.count}</text>` : nothing}
    ${number ? svg`<text class="number" y="22">${number}</text>` : nothing}
  </g>`;
}

export const markStyles = css`
  .wire-mark circle {
    fill: var(--ph-surface);
    stroke-width: 2.5;
  }
  .wire-mark.free circle {
    stroke: var(--ph-text-2);
    stroke-width: 1.5;
    stroke-dasharray: 3 2.5;
  }
  .wire-mark path {
    fill: var(--ph-text);
  }
  .wire-mark text {
    fill: var(--ph-text);
    stroke: var(--ph-surface);
    stroke-width: 3;
    stroke-linejoin: round;
    paint-order: stroke;
    font-size: 11px;
    font-weight: 600;
    text-anchor: middle;
  }
  .wire-mark.selected circle {
    stroke-width: 5;
  }
  .wire-mark.dim {
    opacity: 0.25;
  }
  .wire-link {
    fill: none;
    stroke: var(--ph-text);
    stroke-width: 1.8;
    stroke-dasharray: 2 4;
    stroke-linecap: round;
  }
  .wire-link.dim {
    opacity: 0.15;
  }
`;
