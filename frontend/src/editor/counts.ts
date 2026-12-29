import { html, type TemplateResult } from "lit";
import type { Floor } from "../core/types.ts";
import { t, type EditorTextKey } from "../i18n/editor.ts";

/** How many of each there are. A doorway without a door is not a door. */
function countFound(floors: readonly Floor[]): [EditorTextKey, number][] {
  const openings = floors.flatMap((f) => f.openings);
  const windows = openings.filter((o) => o.type === "window").length;
  const passages = openings.filter((o) => o.type === "opening").length;
  const sum = (kind: "rooms" | "walls"): number =>
    floors.reduce((total, f) => total + f[kind].length, 0);
  return [
    ["count.rooms", sum("rooms")],
    ["count.walls", sum("walls")],
    ["count.doors", openings.length - windows - passages],
    ...(passages ? ([["count.passages", passages]] as [EditorTextKey, number][]) : []),
    ["count.windows", windows],
  ];
}

export const renderCounts = (floors: readonly Floor[], busy = false): TemplateResult =>
  html`<dl class="counts" aria-busy=${busy}>
    ${countFound(floors).map(
      ([label, value]) =>
        html`<div>
          <dd>${value}</dd>
          <dt>${t(label)}</dt>
        </div>`,
    )}
  </dl>`;
