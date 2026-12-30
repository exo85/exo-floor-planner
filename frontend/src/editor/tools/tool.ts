import type { SVGTemplateResult, nothing } from "lit";
import type { ItemRef } from "../../core/ops.ts";
import type { SnapOptions } from "../../core/snap.ts";
import type { Point } from "../../core/types.ts";
import type { EditorState } from "../editor-state.ts";

export const TOOLS = [
  "select",
  "room",
  "wall",
  "opening",
  "ground",
  "furniture",
  "device",
  "wiring",
  "picture",
] as const;
export type ToolId = (typeof TOOLS)[number];

/** A finger or the mouse, in plan metres. */
export interface Pointer {
  readonly at: Point;
  /** How far away something may be to count as hit, in metres. */
  readonly tolerance: number;
  readonly alt: boolean;
  /** Shift, Ctrl or Command: add to the selection, place several. */
  readonly more: boolean;
  readonly touch: boolean;
  /** The name of a room that is there, and its middle on the plan. For `down` and `tap`. */
  readonly name?: { readonly ref: ItemRef; readonly at: Point };
}

/** For drawing handles and lines on the screen, in pixels. */
export interface Screen {
  to(p: Point): Point;
  /** Pixels per metre. */
  readonly zoom: number;
}

export type Drawing = SVGTemplateResult | typeof nothing;

/** What the editor does with fingers, the mouse and keys. Only one is active. */
export interface Tool {
  readonly cursor?: string;
  /** What is selected can be deleted on the plan now. Not while something is dragged. */
  readonly rests?: boolean;
  /** One line of help. */
  readonly hint: string;
  /** Something that one can do instead, as a button next to the help. */
  readonly offer?: { readonly label: string; run(): void } | null;
  /** Return true to drag something. Otherwise the plan moves. */
  down?(p: Pointer): boolean;
  drag?(p: Pointer): void;
  drop?(p: Pointer): void;
  cancelDrag?(): void;
  tap?(p: Pointer): void;
  /** Return true when it was used, otherwise the view fits the plan. */
  doubleTap?(p: Pointer): boolean;
  /** The mouse without a button. Null when it left. */
  hover?(p: Pointer | null): void;
  key?(event: KeyboardEvent): boolean;
  /** Escape. Return true when there was something to stop. */
  cancel?(): boolean;
  /** Handles and helper lines, in pixels. */
  draw?(screen: Screen): Drawing;
  /** Things that are about to be placed, in metres. */
  drawInPlan?(dark: boolean): Drawing;
}

export interface ToolHost {
  readonly state: EditorState;
  /** Draw the tool again. */
  redraw(): void;
  /** Go back to the normal tool, for example after placing something. */
  done(): void;
}

/** Snapping for a pointer: off with Alt or when it is switched off. */
export function snapOptions(
  state: EditorState,
  p: Pointer,
  more: Partial<SnapOptions> = {},
): SnapOptions {
  const on = state.snapping !== p.alt;
  return { tolerance: on ? p.tolerance : 0, grid: on ? state.grid : 0, ...more };
}

/** "3.42 m" */
export const metres = (v: number): string => `${v.toFixed(2)} m`;

/** Keys do not help on a phone. */
export const touchOnly = (): boolean => matchMedia("(hover: none)").matches;
