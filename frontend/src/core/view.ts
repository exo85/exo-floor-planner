/** The 2D camera: how plan metres become screen pixels. */
import type { Point } from "./types.ts";
import type { Bounds } from "./geometry/polygon.ts";

export type QuarterTurn = 0 | 90 | 180 | 270;

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface View {
  /** The plan point in the middle of the screen. */
  readonly center: Point;
  /** Pixels per metre. */
  readonly zoom: number;
  /** Clockwise. */
  readonly rotation: QuarterTurn;
}

const COS: Record<QuarterTurn, number> = { 0: 1, 90: 0, 180: -1, 270: 0 };
const SIN: Record<QuarterTurn, number> = { 0: 0, 90: 1, 180: 0, 270: -1 };

const turn = ([x, y]: Point, rotation: QuarterTurn): Point => [
  x * COS[rotation] - y * SIN[rotation],
  x * SIN[rotation] + y * COS[rotation],
];
const turnBack = ([x, y]: Point, rotation: QuarterTurn): Point => [
  x * COS[rotation] + y * SIN[rotation],
  -x * SIN[rotation] + y * COS[rotation],
];

export function toScreen(view: View, size: Size, p: Point): Point {
  const [x, y] = turn([p[0] - view.center[0], p[1] - view.center[1]], view.rotation);
  return [size.width / 2 + x * view.zoom, size.height / 2 + y * view.zoom];
}

export function toPlan(view: View, size: Size, p: Point): Point {
  const [x, y] = turnBack(
    [(p[0] - size.width / 2) / view.zoom, (p[1] - size.height / 2) / view.zoom],
    view.rotation,
  );
  return [view.center[0] + x, view.center[1] + y];
}

/** For `transform` on the SVG group that holds the plan. */
export function svgTransform(view: View, size: Size): string {
  const { zoom, rotation, center } = view;
  const a = COS[rotation] * zoom;
  const b = SIN[rotation] * zoom;
  const x = size.width / 2 - (center[0] * a - center[1] * b);
  const y = size.height / 2 - (center[0] * b + center[1] * a);
  return `matrix(${[a, b, -b, a, x, y].map((v) => +v.toFixed(4)).join(" ")})`;
}

/** Shows everything, with room around it. */
export function fitView(
  bounds: Bounds | null,
  size: Size,
  rotation: QuarterTurn = 0,
  padding = 24,
): View {
  const box = bounds ?? { minX: 0, minY: 0, maxX: 10, maxY: 8 };
  const wide = Math.max(1, box.maxX - box.minX);
  const high = Math.max(1, box.maxY - box.minY);
  const sideways = rotation === 90 || rotation === 270;
  // Small screens need the space for the plan, mostly from side to side.
  const besides = Math.min(padding, 24 + size.width / 40, size.width / 8);
  const above = Math.min(padding, size.height / 7);
  const zoom = Math.min(
    (size.width - 2 * besides) / (sideways ? high : wide),
    (size.height - 2 * above) / (sideways ? wide : high),
  );
  return {
    center: [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2],
    zoom: Math.max(1, zoom),
    rotation,
  };
}

/** Changes the zoom and keeps the plan point under `anchor` (a screen point) in place. */
export function zoomAt(view: View, size: Size, anchor: Point, zoom: number): View {
  const fixed = toPlan(view, size, anchor);
  const next = { ...view, zoom };
  const moved = toPlan(next, size, anchor);
  return {
    ...next,
    center: [view.center[0] + fixed[0] - moved[0], view.center[1] + fixed[1] - moved[1]],
  };
}

export function panBy(view: View, dx: number, dy: number): View {
  const [x, y] = turnBack([dx / view.zoom, dy / view.zoom], view.rotation);
  return { ...view, center: [view.center[0] - x, view.center[1] - y] };
}

/** Keeps the plan on the screen: its bounds always touch the middle of the view. */
export function clampView(view: View, bounds: Bounds | null): View {
  if (!bounds) return view;
  const x = Math.min(bounds.maxX, Math.max(bounds.minX, view.center[0]));
  const y = Math.min(bounds.maxY, Math.max(bounds.minY, view.center[1]));
  return x === view.center[0] && y === view.center[1] ? view : { ...view, center: [x, y] };
}
