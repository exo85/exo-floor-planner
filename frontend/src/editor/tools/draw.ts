/** Small pieces that several tools draw on top of the plan. */
import { svg, type SVGTemplateResult } from "lit";
import { distance, middle, sub, unit } from "../../core/geometry/vec.ts";
import type { SnapGuide } from "../../core/snap.ts";
import type { Point } from "../../core/types.ts";
import { metres, type Screen } from "./tool.ts";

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
    transform="translate(${x - dy * side} ${y + dx * side}) rotate(${angle})">${metres(length)}</text>`;
}
