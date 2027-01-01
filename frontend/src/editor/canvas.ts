import { FOOT } from "../core/lengths.ts";
import { currentUnit } from "./lengths.ts";
import { css, html, nothing, svg, type PropertyValues, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { styleMap } from "lit/directives/style-map.js";
import type { States } from "../core/device-state.ts";
import { floorGeometry } from "../core/floor-geometry.ts";
import { boundsOf, type Bounds } from "../core/geometry/polygon.ts";
import { rotate } from "../core/geometry/vec.ts";
import { outlineOf } from "../core/hit-test.ts";
import { trialOf } from "../core/lamps.ts";
import { pieceOfLinked } from "../core/plates.ts";
import type { ItemRef } from "../core/ops.ts";
import type { Device, Point } from "../core/types.ts";
import { circuitColor, linksOf, wiringItems, type WiringItem } from "../core/wiring.ts";
import { svgTransform, toPlan, toScreen } from "../core/view.ts";
import { pathOf } from "../view2d/layers.ts";
import { markStyles, wiringMark } from "../wiring/marks.ts";
import { ExoView2d } from "../view2d/exo-floor-planner-view-2d.ts";
import { buttonPlaces } from "./button-place.ts";
import type { EditorState } from "./editor-state.ts";
import { icon } from "./icons.ts";
import type { LoadedPicture } from "./pictures.ts";
import type { Pointer, Tool } from "./tools/tool.ts";
import type { LinkTarget } from "./tools/wiring-tools.ts";

export interface Mark {
  readonly at: Point;
  /** Leaves space for the name of the room. */
  readonly below: boolean;
}

/** Large enough for a finger. */
const BUTTON_SIZE = 44;
const DEVICE_SIZE = 40;
/** The help above the plan, and the floors below it. */
const BARS = { top: 52, bottom: 64 } as const;

/** On the plan, next to what is selected. */
interface BesideButton {
  readonly look: "duplicate" | "locking" | "delete";
  readonly label: string;
  readonly picture: Parameters<typeof icon>[0];
  readonly disabled?: boolean;
}

/**
 * The 2D view with handles, a grid and the picture to trace.
 * @fires delete-selected when somebody uses the button next to what is selected
 * @fires duplicate-selected when somebody uses the one beside it
 */
export class ExoEditorCanvas extends ExoView2d {
  @property({ attribute: false }) editor!: EditorState;
  @property({ attribute: false }) tool!: Tool;
  @property({ attribute: false }) picture: LoadedPicture | null = null;
  /** The lines of an import lie on top of what was found, to compare both. */
  @property({ type: Boolean }) pictureOnTop = false;
  /** What has to fit on the screen, when that is not everything. */
  @property({ attribute: false }) focusOn: Bounds | null = null;
  /** Says what the delete button on the plan deletes. */
  @property({ attribute: false }) deleteLabel = "";
  /** Empty when nobody can duplicate what is selected. */
  @property({ attribute: false }) duplicateLabel = "";
  /** Empty for what cannot be locked. `locked`: all of it is, and the button unlocks it. */
  @property({ attribute: false }) lockLabel = "";
  @property({ attribute: false }) locked = false;
  /** Numbered places to look at, for the review of an import. */
  /** Shows sockets and switches, and marks what is on this breaker or switch. */
  @property({ attribute: false }) wiring: { readonly target: LinkTarget | null } | null = null;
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

  /** Only the light that is selected, to see how bright it is. */
  protected override get litStates(): States | null {
    const [ref, ...more] = this.editor.selection;
    return ref && more.length === 0
      ? trialOf(this.editor.floor, ref, this.hass?.states ?? null)
      : null;
  }

  protected override isSelected(device: Device): boolean {
    return this.editor.isSelected({ kind: "device", id: device.id });
  }

  protected override isNameMovable(id: string): boolean {
    return this.editor.isSelected(this.placeRef(id));
  }

  private placeRef(id: string): ItemRef {
    return { kind: this.editor.floor.rooms.some((r) => r.id === id) ? "room" : "ground", id };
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

  /** Names have a size in pixels, so only the canvas knows what they cover. */
  private pointerWithName(point: Point, event: PointerEvent): Pointer {
    const pointer = this.pointer(point, event);
    const name = this.nameAt(point, pointer.touch ? 12 : 3);
    return name ? { ...pointer, name: { ref: this.placeRef(name.id), at: name.at } } : pointer;
  }

  onDown(point: Point, event: PointerEvent): boolean {
    return this.tool.down?.(this.pointerWithName(point, event)) ?? false;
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
    if (!event) return;
    const piece = pieceOfLinked(this.deviceAt(point, 0)?.id ?? "");
    const pointer = this.pointerWithName(point, event);
    // The button of a television selects the television, because it has no place of its own.
    const name = piece ? { ref: { kind: "furniture", id: piece } as const, at: point } : null;
    this.tool.tap?.(name && !pointer.name ? { ...pointer, name } : pointer);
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

  /** For the keyboard, after a button on the plan is gone. */
  focusPlan(): void {
    this.stage?.focus({ preventScroll: true });
  }

  /** The plan point in the middle of the screen. */
  get middle(): Point {
    return this.view.center;
  }

  // -------------------------------------------------------------------------------------
  // Rendering

  protected override renderBelow(): unknown {
    const { editor, view } = this;
    // A line for each metre, or for each foot.
    const feet = currentUnit() === "ft";
    const cell = feet ? FOOT : 1;
    const fine = feet
      ? view.zoom > 180
        ? 1 / 12
        : view.zoom > 70
          ? 1 / 2
          : 0
      : view.zoom > 70
        ? 0.1
        : view.zoom > 28
          ? 0.5
          : 0;
    const width = 1 / view.zoom;
    const below = editor.showBelow ? editor.floorBelow : null;
    return svg`
      <defs>
        <pattern id="grid" patternUnits="userSpaceOnUse" width=${cell} height=${cell}>
          ${fine ? svg`<path class="fine" stroke-width=${width} d=${gridLines(fine * cell, cell)} />` : nothing}
          <path class="coarse" stroke-width=${width} d="M0 0H${cell}M0 0V${cell}" />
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
        ${this.renderWiring()}
        ${tool.draw?.({ zoom: view.zoom, to: (p) => toScreen(view, size, p) })}
        ${this.marks.map(({ at, below }, i) => {
          const [x, y] = toScreen(view, size, at);
          return svg`<g class="mark" transform="translate(${x} ${below ? y + 26 : y})">
          <circle r="13" /><text text-anchor="middle" dominant-baseline="central">${i + 1}</text>
        </g>`;
        })}</svg
      >${this.renderButtons()}`;
  }

  /** Breakers have a colour and a number. Devices keep their button and get a small sign. */
  private renderWiring(): unknown {
    if (!this.wiring) return nothing;
    const { view, size, editor } = this;
    const { plan, floor } = editor;
    const { target } = this.wiring;
    // While something is dragged, the plan does not know its new place yet.
    const items = wiringItems({
      ...plan,
      floors: plan.floors.map((f) => (f.id === floor.id ? floor : f)),
    }).filter((i) => i.floorId === floor.id);
    const at = (item: WiringItem): Point => toScreen(view, size, item.at);
    const from = target && "switch" in target ? items.find((i) => i.id === target.switch) : null;
    const belongs = (i: WiringItem): boolean =>
      !target ||
      ("circuit" in target
        ? i.circuitId === target.circuit
        : i.id === target.switch || Boolean(from?.controls.includes(i.ref)));
    return svg`${linksOf(items).map((link) => {
      const [a, b] = [at(link.from), at(link.to)];
      const isOther = target && link.from !== from;
      return svg`<path class=${isOther ? "wire-link dim" : "wire-link"} d=${`M${a.join(" ")}L${b.join(" ")}`} />`;
    })}
    ${items.map((item) => {
      const color = circuitColor(plan, item.circuitId);
      const number = plan.circuits.find((c) => c.id === item.circuitId)?.number ?? "";
      const look = belongs(item) ? "" : "dim";
      if (item.kind !== "device") {
        const isSelected = editor.isSelected({ kind: "wiring", id: item.id });
        return wiringMark(item, at(item), {
          color,
          number: view.zoom > 45 ? number : "",
          look: isSelected ? `${look} selected` : look,
        });
      }
      const [x, y] = at(item);
      return color
        ? svg`<g class=${`wire-mark ${look}`} data-wire=${item.id} transform="translate(${x} ${y})">
            <circle cx="-15" cy="-15" r="6" stroke=${color} style=${`fill:${color}`} />
            ${view.zoom > 45 ? svg`<text class="number" y="32">${number}</text>` : nothing}</g>`
        : nothing;
    })}`;
  }

  /** Buttons next to what is selected, so that nobody has to look for them at the side. */
  private renderButtons(): TemplateResult | typeof nothing {
    const { editor, view, size } = this;
    if (!this.tool.rests || editor.selection.length === 0) return nothing;
    const boxes = editor.selection.flatMap((ref) => {
      const points = outlineOf(editor.floor, ref).map((p) => toScreen(view, size, p));
      if (ref.kind !== "device") return points;
      // Values and pictures are wider than icons.
      const button = this.renderRoot.querySelector<HTMLElement>(`[data-device="${ref.id}"]`);
      const w = Math.max(DEVICE_SIZE, button?.offsetWidth ?? 0) / 2;
      const h = Math.max(DEVICE_SIZE, button?.offsetHeight ?? 0) / 2;
      return points.flatMap(([x, y]): Point[] => [
        [x - w, y - h],
        [x + w, y + h],
      ]);
    });
    const box = boundsOf(boxes);
    const area = {
      minX: 4,
      minY: BARS.top,
      maxX: size.width - 4,
      maxY: size.height - BARS.bottom,
    };
    if (!box) return nothing;
    // After a copy, both move to the right with it. So a second tap never deletes anything.
    const buttons: readonly BesideButton[] = [
      { look: "duplicate", label: this.duplicateLabel, picture: "copy" },
      // A closed lock: it is locked.
      { look: "locking", label: this.lockLabel, picture: this.locked ? "lock" : "unlock" },
      // It stays there when it only says why it does nothing, so that the others do not jump.
      { look: "delete", label: this.deleteLabel, picture: "delete", disabled: this.locked },
    ];
    const shown = buttons.filter((b) => b.label);
    const places = buttonPlaces(box, area, BUTTON_SIZE / 2, shown.length);
    const stop = (event: Event): void => event.stopPropagation();
    return html`${places.map(([x, y], i) => {
      const { look, label, picture, disabled } = shown[i]!;
      return html`<button
        type="button"
        class=${`beside ${look}`}
        title=${label}
        aria-label=${label}
        aria-disabled=${disabled ? "true" : nothing}
        style=${styleMap({ left: `${x}px`, top: `${y}px` })}
        @pointerdown=${stop}
        @click=${() => this.dispatchEvent(new CustomEvent(`${look}-selected`))}
      >
        ${icon(picture)}
      </button>`;
    })}`;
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
    ExoView2d.styles,
    markStyles,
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
      .room-name.movable {
        opacity: 1;
        outline: 1.5px dashed var(--ph-accent);
        outline-offset: 2px;
      }

      .beside {
        position: absolute;
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        margin: -22px 0 0 -22px;
        padding: 0;
        border: none;
        background: none;
        color: #fff;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .beside::before {
        content: "";
        position: absolute;
        inset: 4px;
        border-radius: 50%;
        background: var(--ph-accent);
        box-shadow:
          0 0 0 2px var(--ph-surface),
          0 2px 8px rgba(0, 0, 0, 0.4);
      }
      .beside[aria-disabled="true"] {
        cursor: default;
        opacity: 0.45;
      }
      .beside.duplicate,
      .beside.locking {
        color: var(--ph-own-on-accent, #fff);
      }
      .beside.delete::before {
        background: var(--ph-error);
      }
      .beside:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: 2px;
        border-radius: 50%;
      }
      .beside svg {
        position: relative;
        width: 20px;
        height: 20px;
        fill: currentColor;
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
      .overlay .opens {
        fill: none;
        stroke: var(--ph-accent);
        stroke-width: 3;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .overlay .opens .arc {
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

function gridLines(step: number, cell: number): string {
  let d = "";
  for (let v = step; v < cell * 0.999; v += step) {
    const at = v.toFixed(4);
    d += `M0 ${at}H${cell}M${at} 0V${cell}`;
  }
  return d;
}
