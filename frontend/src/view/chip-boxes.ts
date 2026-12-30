import type { LitElement } from "lit";
import type { Box } from "../core/labels.ts";

/**
 * Where the buttons above the plan are, as seen from a layer on it. Each on its own: beside a
 * second row, there is a lot of space.
 */
export function chipBoxes(
  host: LitElement,
  layer: HTMLElement,
  more: Iterable<Element> = [],
): Box[] {
  const chips = host.renderRoot.querySelectorAll(".chips > :not(.warnings), .warning");
  const box = layer.getBoundingClientRect();
  return [...chips, ...more].map((chip) => {
    const { left, top, width, height } = chip.getBoundingClientRect();
    return { x: left - box.left, y: top - box.top, w: width, h: height };
  });
}
