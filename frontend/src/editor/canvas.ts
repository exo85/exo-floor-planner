import { css, html, nothing, svg, type PropertyValues, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import type { States } from "../core/device-state.ts";
import { floorGeometry } from "../core/floor-geometry.ts";
import { boundsOf, type Bounds } from "../core/geometry/polygon.ts";
import { rotate } from "../core/geometry/vec.ts";
import type { Device, Point } from "../core/types.ts";
import { svgTransform, toPlan, toScreen } from "../core/view.ts";
import { pathOf } from "../view2d/layers.ts";
import { PlanhausView2d } from "../view2d/planhaus-view-2d.ts";
import type { EditorState } from "./editor-state.ts";
import type { LoadedPicture } from "./pictures.ts";
import type { Pointer, Tool } from "./tools/tool.ts";

export interface Mark {
  readonly at: Point;
  /** Leaves space for the name of the room. */
  readonly below: boolean;
}

/** The 2D view with handles, a grid and the picture to trace. */
export class PlanhausEditorCanvas extends PlanhausView2d {
  @property({ attribute: false }) editor!: EditorState;
  @property({ attribute: false }) tool!: Tool;
  @property({ attribute: false }) picture: LoadedPicture | null = null;
  /** The lines of an import lie on top of what was found, to compare both. */
  @property({ type: Boolean }) pictureOnTop = false;
  /** What has to fit on the screen, when that is not everything. */
  @property({ attribute: false }) focusOn: Bounds | null = null;
  /** Numbered places to look at, for the review of an import. */
  @property({ attribute: false }) marks: readonly Mark[] = [];

  protected override get editing(): boolean {
    return true;
  }

  /** Room for the help on top and the floors below. */
  protected override get fitMargin(): number {
    return 64;
  }

  /** Doors are drawn open and lamps off, like on a paper plan. */
  protected override get planStates(): States | null {
    return null;
  }

  protected override isSelected(device: Device): boolean {
    return this.editor.isSelected({ kind: "device", id: device.id });
  }

  protected override firstUpdated(): void {
    super.firstUpdated();
    const stage = this.renderRoot.querySelector<HTMLElement>(".stage")!;
    stage.addEventListener("pointermove", (event) => {
      if (event.pointerType === "mouse" && event.buttons === 0) {
        this.tool.hover?.(this.pointer(this.local(event), event));
      }
    });
    stage.addEventListener("pointerleave", () => this.tool.hover?.(null));
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const stage = this.renderRoot.querySelector<HTMLElement>(".stage");
    if (stage) stage.style.cursor = this.tool.cursor ?? "default";
  }

  /** Handles have a size in pixels, so they are drawn again when the plan moves. */
  protected override viewChanged(): void {
    if (this.hasUpdated) this.requestUpdate();
  }

  /** The picture belongs to what has to fit on the screen. */
  override get bounds(): Bounds | null {
    if (this.focusOn) return this.focusOn;
    const plan = super.bounds;
    const { picture } = this;
    if (!picture || !this.editor.showPicture) return plan;
    const { x, y, scale, rotation } = this.editor.floor.background;
    const w = picture.width * scale;
    const h = picture.height * scale;
    const corners = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ].map((p) => rotate(p as unknown as Point, rotation));
    return boundsOf([
      ...corners.map((p): Point => [p[0] + x, p[1] + y]),
      ...(plan
        ? ([
            [plan.minX, plan.minY],
            [plan.maxX, plan.maxY],
          ] as Point[])
        : []),
    ]);
  }

  // -------------------------------------------------------------------------------------
  // Pointer

  private local(event: MouseEvent): Point {
    const box = this.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  }

  private pointer(point: Point, event: PointerEvent): Pointer {
    const touch = event.pointerType === "touch";
    return {
      at: toPlan(this.view, this.size, point),
      tolerance: (touch ? 20 : 10) / this.view.zoom,
      alt: event.altKey,
      more: event.shiftKey || event.ctrlKey || event.metaKey,
      touch,
    };
  }

  onDown(point: Point, event: PointerEvent): boolean {
    return this.tool.down?.(this.pointer(point, event)) ?? false;
  }

  onDrag(point: Point, event: PointerEvent): void {
    this.tool.drag?.(this.pointer(point, event));
  }

  onDrop(point: Point, event: PointerEvent): void {
    this.tool.drop?.(this.pointer(point, event));
  }

  onDragCancel(): void {
    this.tool.cancelDrag?.();
  }

  override onTap(point: Point, event?: PointerEvent): void {
    if (event) this.tool.tap?.(this.pointer(point, event));
  }

  override onDoubleTap(point: Point, event?: PointerEvent): void {
    if (event && this.tool.doubleTap?.(this.pointer(point, event))) return;
    this.fit();
  }

  override onHold(): boolean {
    return false;
  }

  /** The plan point under the mouse. */
  planPoint(event: MouseEvent): Point {
    return toPlan(this.view, this.size, this.local(event));
  }

  /** Brings a place to the middle, close enough to see it well. */
  show(at: Point): void {
    this.flyTo({ ...this.view, center: at, zoom: Math.max(this.view.zoom, 80) });
  }

  /** The plan point in the middle of the screen. */
  get middle(): Point {
    return this.view.center;
  }

  // -------------------------------------------------------------------------------------
  // Rendering

  protected override renderBelow(): unknown {
    const { editor, view } = this;
    const fine = view.zoom > 70 ? 0.1 : view.zoom > 28 ? 0.5 : 0;
    const width = 1 / view.zoom;
    const below = editor.showBelow ? editor.floorBelow : null;
    return svg`
      <defs>
        <pattern id="grid" patternUnits="userSpaceOnUse" width="1" height="1">
          ${fine ? svg`<path class="fine" stroke-width=${width} d=${gridLines(fine)} />` : nothing}
          <path class="coarse" stroke-width=${width} d="M0 0H1M0 0V1" />
        </pattern>
      </defs>
      <rect class="grid" x="-1000" y="-1000" width="2000" height="2000" fill="url(#grid)" />
      ${this.pictureOnTop ? nothing : this.renderPicture()}
      ${
        below
          ? svg`<path class="below" d=${floorGeometry(below)
              .walls.map((w) => pathOf(w.outline))
              .join("")} />`
          : nothing
      }`;
  }

  private renderPicture(): unknown {
    const { editor, picture } = this;
    if (!picture || !editor.showPicture) return nothing;
    const { x, y, rotation, scale, opacity } = editor.floor.background;
    return svg`<image class="picture" href=${picture.url} width=${picture.width}
      height=${picture.height} preserveAspectRatio="none" opacity=${opacity}
      transform="translate(${x} ${y}) rotate(${rotation}) scale(${scale})" />`;
  }

  protected override renderAbove(): unknown {
    const { view, size, tool } = this;
    return html`<svg class="overlay" aria-hidden="true">
      <g transform=${svgTransform(view, size)}>
        ${this.pictureOnTop ? this.renderPicture() : nothing} ${tool.drawInPlan?.(this.dark)}
      </g>
      ${tool.draw?.({ zoom: view.zoom, to: (p) => toScreen(view, size, p) })}
      ${this.marks.map(({ at, below }, i) => {
        const [x, y] = toScreen(view, size, at);
        return svg`<g class="mark" transform="translate(${x} ${below ? y + 26 : y})">
          <circle r="13" /><text text-anchor="middle" dominant-baseline="central">${i + 1}</text>
        </g>`;
      })}
    </svg>`;
  }

  override render(): TemplateResult | typeof nothing {
    this.classList.toggle(
      "tracing",
      Boolean(
        this.picture &&
        !this.pictureOnTop &&
        this.editor.showPicture &&
        this.editor.floor.background.opacity > 0,
      ),
    );
    return super.render();
  }

  static override styles = [
    PlanhausView2d.styles,
    css`
      .grid {
        pointer-events: none;
      }
      .fine,
      .coarse {
        vector-effect: none;
        fill: none;
        stroke: var(--ph-text);
        stroke-opacity: 0.06;
      }
      .coarse {
        stroke-opacity: 0.13;
      }
      .below {
        fill: var(--ph-accent);
        fill-opacity: 0.1;
        stroke: var(--ph-accent);
        stroke-opacity: 0.5;
        stroke-width: 1;
        stroke-dasharray: 4 3;
      }
      :host(.tracing) .rooms,
      :host(.tracing) .furniture {
        opacity: 0.5;
      }
      :host(.tracing) .walls {
        opacity: 0.75;
      }
      .device {
        pointer-events: none;
      }
      .device.selected {
        outline: 3px solid var(--ph-accent);
        outline-offset: 2px;
      }
      .room-name {
        pointer-events: none;
      }

      .overlay {
        position: absolute;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }
      .overlay .selected {
        fill: var(--ph-accent);
        fill-opacity: 0.12;
        stroke: var(--ph-accent);
        stroke-width: 2;
      }
      .overlay .draft {
        fill: var(--ph-accent);
        fill-opacity: 0.18;
        stroke: var(--ph-accent);
        stroke-width: 2;
      }
      .overlay line {
        stroke: var(--ph-accent);
        stroke-width: 2;
      }
      .overlay .draft-wall {
        stroke-width: 6;
        stroke-opacity: 0.6;
        stroke-linecap: round;
      }
      .overlay .draft-line,
      .overlay .stem {
        stroke-width: 1.5;
      }
      .overlay .guide {
        stroke: #e91e63;
        stroke-width: 1;
        stroke-dasharray: 5 4;
      }
      .overlay .scale-line {
        stroke: #e91e63;
        stroke-width: 2.5;
      }
      .overlay .box {
        fill: var(--ph-accent);
        fill-opacity: 0.08;
        stroke: var(--ph-accent);
        stroke-dasharray: 5 4;
      }
      .overlay .handle {
        fill: #fff;
        stroke: var(--ph-accent);
        stroke-width: 2.5;
      }
      .overlay .handle.side,
      .overlay .handle.size,
      .overlay .handle.opening-end,
      .overlay .handle.close {
        fill: var(--ph-accent);
        stroke: #fff;
      }
      .overlay .handle.aim {
        fill: none;
        stroke-width: 1.5;
      }
      .overlay .handle.aim.corner,
      .overlay .handle.aim.wall {
        stroke: #e91e63;
        stroke-width: 3;
      }
      .overlay .handle.device-ghost {
        fill-opacity: 0.6;
      }
      .overlay .ghost {
        opacity: 0.75;
      }
      .overlay .part {
        fill: none;
        stroke: var(--ph-text-2);
        stroke-width: 1.5;
        stroke-dasharray: 5 4;
      }
      .overlay .part.chosen {
        fill: var(--ph-accent);
        fill-opacity: 0.05;
        stroke: var(--ph-accent);
        stroke-width: 2.5;
        stroke-dasharray: none;
      }
      .overlay .mark circle {
        fill: #c2185b;
        stroke: #fff;
        stroke-width: 2;
      }
      .overlay .mark text {
        fill: #fff;
        font-size: 13px;
        font-weight: 600;
      }
      .overlay .measure {
        font-size: 12px;
        font-weight: 500;
        fill: var(--ph-text);
        stroke: var(--ph-surface);
        stroke-width: 4px;
        paint-order: stroke;
      }
    `,
  ];
}

function gridLines(step: number): string {
  let d = "";
  for (let v = step; v < 0.999; v += step) {
    const at = v.toFixed(2);
    d += `M0 ${at}H1M${at} 0V1`;
  }
  return d;
}
