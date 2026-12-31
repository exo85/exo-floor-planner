/** Small pieces that several tools draw on top of the plan. */
import { wingShapes } from "../../core/wings.ts";
import { nothing, svg, type SVGTemplateResult } from "lit";
import type { OpeningGeometry } from "../../core/floor-geometry.ts";
import { along, cross, distance, middle, sub, unit } from "../../core/geometry/vec.ts";
import type { SnapGuide } from "../../core/snap.ts";
import type { Point } from "../../core/types.ts";
import { measure as measured } from "../lengths.ts";
import { type Screen } from "./tool.ts";

export const line = (screen: Screen, a: Point, b: Point, kind: string): SVGTemplateResult => {
  const [x1, y1] = screen.to(a);
  const [x2, y2] = screen.to(b);
  return svg`<line class=${kind} x1=${x1} y1=${y1} x2=${x2} y2=${y2} />`;
};

export const outline = (
  screen: Screen,
  points: readonly Point[],
  kind: string,
): SVGTemplateResult =>
  svg`<polygon class=${kind} points=${points.map((p) => screen.to(p).join(",")).join(" ")} />`;

export const guides = (screen: Screen, list: readonly SnapGuide[]): SVGTemplateResult =>
  svg`${list.map((g) => line(screen, g.from, g.to, "guide"))}`;

export const handle = (screen: Screen, p: Point, kind = "", size = 7): SVGTemplateResult => {
  const [x, y] = screen.to(p);
  return svg`<circle class=${`handle ${kind}`} cx=${x} cy=${y} r=${size} />`;
};

/** The length of a line, next to its middle. */
export function measure(screen: Screen, a: Point, b: Point, side = 16): SVGTemplateResult {
  const length = distance(a, b);
  const p = screen.to(a);
  const q = screen.to(b);
  if (length < 0.05 || distance(p, q) < 34) return svg``;
  const [dx, dy] = unit(sub(q, p));
  const [x, y] = middle(p, q);
  // Text never stands on its head.
  let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle > 90 || angle <= -90) angle += 180;
  return svg`<text class="measure" text-anchor="middle" dominant-baseline="central"
    transform="translate(${x - dy * side} ${y + dx * side}) rotate(${angle})">${measured(length)}</text>`;
}

/** A wide window has several sashes. One that is 3 metres wide would fill the whole room. */
const WIDEST_SASH = 1.5;

/**
 * Where the hinges are and where it opens to, like doors on a paper plan. The plan itself only
 * shows it for doors. A sliding door gets an arrow.
 */
export function opensTo(screen: Screen, g: OpeningGeometry): SVGTemplateResult {
  const wings = wingShapes(g);
  if (wings.length > 1) {
    return svg`${wings.map((w) => {
      if (w.kind === "fixed") return nothing;
      if (w.kind !== "tilt")
        return opensTo(screen, { ...g, ...w, opening: { ...g.opening, wings: [] } });
      // It leans into the room: two lines that meet there.
      const center = middle(w.hinge, w.latch);
      const reach = Math.min((w.to - w.from) * 0.4, 0.35);
      const [a, tip, b] = [w.hinge, along(center, w.swing, reach), w.latch].map((p) =>
        screen.to(p).join(" "),
      );
      return svg`<g class="opens tilt"><path d="M${a}L${tip}L${b}" /></g>`;
    })}`;
  }
  const { hinge, latch, swing, opening } = g;
  const closed = unit(sub(latch, hinge));
  const width = g.to - g.from;
  switch (opening.type) {
    case "door":
    case "window": {
      const radius = Math.min(width, WIDEST_SASH);
      const [h, from, to] = [hinge, along(hinge, closed, radius), along(hinge, swing, radius)].map(
        (p) => screen.to(p),
      ) as [Point, Point, Point];
      const turn = cross(sub(from, h), sub(to, h)) > 0 ? 1 : 0;
      const r = radius * screen.zoom;
      return svg`<g class="opens">
        <path class="arc" d="M${from.join(" ")}A${r} ${r} 0 0 ${turn} ${to.join(" ")}" />
        <path d="M${h.join(" ")}L${to.join(" ")}" />
      </g>`;
    }
    case "sliding_door": {
      // The part that moves goes to the side of the hinges. The arrow is next to the wall.
      const beside = g.wall.wall.thickness / 2 + 14 / screen.zoom;
      const at = (share: number): Point =>
        screen.to(along(along(hinge, closed, width * share), g.wall.normal, beside));
      const [from, to] = [at(0.8), at(0.2)];
      const back = unit(sub(from, to));
      const side: Point = [-back[1], back[0]];
      const tip = (k: number): Point => along(along(to, back, 9), side, k);
      return svg`<g class="opens">
        <path d="M${from.join(" ")}L${to.join(" ")}M${tip(6).join(" ")}L${to.join(" ")}L${tip(-6).join(" ")}" />
      </g>`;
    }
    case "garage_door":
    case "opening":
      return svg``;
  }
}
