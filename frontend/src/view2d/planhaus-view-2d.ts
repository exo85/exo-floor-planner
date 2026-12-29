import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { guard } from "lit/directives/guard.js";
import { repeat } from "lit/directives/repeat.js";
import { openingState } from "../core/device-state.ts";
import {
  floorGeometry,
  roomAt,
  type FloorGeometry,
  type OpeningGeometry,
} from "../core/floor-geometry.ts";
import { distance } from "../core/geometry/vec.ts";
import type { Bounds } from "../core/geometry/polygon.ts";
import { placeLabels, type Box, type LabelRequest } from "../core/labels.ts";
import { lampsOf } from "../core/lamps.ts";
import type { Device, Floor, Point } from "../core/types.ts";
import {
  fitView,
  svgTransform,
  toPlan,
  toScreen,
  type QuarterTurn,
  type Size,
  type View,
} from "../core/view.ts";
import { fireEvent, runDeviceAction, showMoreInfo } from "../data/actions.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { problemName } from "../data/names.ts";
import { t } from "../i18n/index.ts";
import { planColors } from "../ui/theme.ts";
import { renderDeviceMarker } from "./device-marker.ts";
import {
  renderFurniture,
  renderGlows,
  renderOpenings,
  renderPatterns,
  renderRooms,
  renderWalls,
} from "./layers.ts";
import { PanZoom, type PanZoomHost } from "./pan-zoom.ts";

/** A tap this close to a device still counts, so small icons are easy to hit. */
const TAP_REACH = 14;
const LABEL_SIZE = 12;

/**
 * One floor as a live 2D plan.
 *
 * Moving and zooming never renders again: it only changes one transform and the places of
 * the markers.
 *
 * @fires room-selected with `{ roomId: string | null }`
 */
export class PlanhausView2d extends LitElement implements PanZoomHost {
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) floor?: Floor;
  @property({ attribute: false }) selectedRoom: string | null = null;
  @property({ type: Boolean, reflect: true }) dark = false;
  /** On a dashboard: one finger scrolls the page until the plan is zoomed in. */
  @property({ type: Boolean }) scrollPage = false;
  @property({ type: Boolean }) showRoomNames = true;
  @property({ type: Boolean }) showDevices = true;
  @property({ attribute: false }) rotation: QuarterTurn = 0;

  view: View = { center: [0, 0], zoom: 40, rotation: 0 };
  size: Size = { width: 0, height: 0 };
  fitZoom = 1;

  private geometry?: FloorGeometry;
  private panZoom?: PanZoom;
  private resizeObserver?: ResizeObserver;
  private animation = 0;
  /** The user moved the plan, so a new size must not fit it again. */
  private touched = false;
  private labelsFor: { zoom: number; places: Map<string, Point | null> } | null = null;

  get bounds(): Bounds | null {
    return this.geometry?.bounds ?? null;
  }

  // -------------------------------------------------------------------------------------
  // Life cycle

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.attach();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    cancelAnimationFrame(this.animation);
    this.panZoom?.disconnect();
    this.resizeObserver?.disconnect();
  }

  protected override firstUpdated(): void {
    this.attach();
  }

  private attach(): void {
    const stage = this.renderRoot.querySelector<HTMLElement>(".stage")!;
    this.panZoom ??= new PanZoom(stage, this);
    this.panZoom.connect();
    this.resizeObserver = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      if (width === this.size.width && height === this.size.height) return;
      this.size = { width, height };
      this.updateFit();
      if (this.touched) this.applyView();
      else this.fit(false);
    });
    this.resizeObserver.observe(stage);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (this.floor) this.geometry = floorGeometry(this.floor);
    if (changed.has("rotation")) this.view = { ...this.view, rotation: this.rotation };
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("floor")) {
      this.updateFit();
      const before = changed.get("floor") as Floor | undefined;
      if (before?.id !== this.floor?.id) this.fit(false);
    }
    if (changed.has("rotation") && changed.get("rotation") !== undefined) {
      this.updateFit();
      this.fit(false);
    }
    this.labelsFor = null;
    this.applyView();
  }

  // -------------------------------------------------------------------------------------
  // Camera

  private updateFit(): void {
    if (this.size.width > 0) {
      this.fitZoom = fitView(this.bounds, this.size, this.view.rotation).zoom;
    }
  }

  /** Shows the whole floor. */
  fit(animate = true): void {
    if (this.size.width === 0) return;
    this.touched = false;
    const target = fitView(this.bounds, this.size, this.view.rotation);
    if (animate) this.flyTo(target);
    else this.applyView(target);
  }

  zoomBy(factor: number): void {
    this.panZoom?.zoomBy(factor);
  }

  private flyTo(target: View): void {
    cancelAnimationFrame(this.animation);
    const from = this.view;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      this.applyView(target);
      return;
    }
    const start = performance.now();
    const step = (now: number): void => {
      const x = Math.min(1, Math.max(0, (now - start) / 260));
      const k = 1 - (1 - x) ** 3;
      this.applyView({
        rotation: target.rotation,
        zoom: from.zoom * (target.zoom / from.zoom) ** k,
        center: [
          from.center[0] + (target.center[0] - from.center[0]) * k,
          from.center[1] + (target.center[1] - from.center[1]) * k,
        ],
      });
      if (x < 1) this.animation = requestAnimationFrame(step);
    };
    this.animation = requestAnimationFrame(step);
  }

  /** From the gestures. */
  setView(view: View): void {
    cancelAnimationFrame(this.animation);
    this.touched = true;
    this.applyView(view);
  }

  /** Puts the plan and all markers in place. Cheap: no rendering. */
  private applyView(view: View = this.view): void {
    this.view = view;
    const { size, geometry } = this;
    if (size.width === 0 || !geometry) return;
    const root = this.renderRoot;
    root.querySelector("#world")?.setAttribute("transform", svgTransform(view, size));

    const stage = root.querySelector<HTMLElement>(".stage")!;
    stage.classList.toggle("far", view.zoom < 46);
    stage.classList.toggle("scrolls", this.scrollPage && view.zoom <= this.fitZoom * 1.02);
    const marker = this.markerSize;
    stage.style.setProperty("--marker", `${marker}px`);

    for (const element of root.querySelectorAll<HTMLElement>("[data-device]")) {
      const device = geometry.floor.devices.find((d) => d.id === element.dataset["device"]);
      if (device) place(element, toScreen(view, size, [device.x, device.y]));
    }
    for (const element of root.querySelectorAll<HTMLElement>("[data-opening]")) {
      const g = geometry.openings.find((o) => o.opening.id === element.dataset["opening"]);
      if (!g) continue;
      place(element, toScreen(view, size, g.center));
      const reach = Math.max(24, (g.to - g.from) * view.zoom);
      element.style.width = `${reach}px`;
      element.style.height = `${reach}px`;
    }
    this.applyLabels();
  }

  private get markerSize(): number {
    return Math.round(Math.min(40, Math.max(20, this.view.zoom * 0.5)));
  }

  private applyLabels(): void {
    const { view, size, geometry } = this;
    if (!geometry) return;
    // Names are placed for a zoom level. While zooming they keep their place in the plan.
    const known = this.labelsFor;
    if (!known || Math.abs(Math.log(known.zoom / view.zoom)) > 0.12) {
      this.labelsFor = { zoom: view.zoom, places: this.findLabelPlaces(geometry) };
    }
    const { places } = this.labelsFor!;
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>("[data-room]")) {
      const at = places.get(element.dataset["room"]!) ?? null;
      element.hidden = at === null;
      if (at) {
        place(element, toScreen(view, size, at));
      }
    }
  }

  /** Returns plan points. */
  private findLabelPlaces(geometry: FloorGeometry): Map<string, Point | null> {
    const { view, size } = this;
    const marker = this.markerSize;
    const devices: Box[] = this.showDevices
      ? geometry.floor.devices.map((device) => {
          const [x, y] = toScreen(view, size, [device.x, device.y]);
          const isValue = /^(sensor|climate)\./.test(device.entity_id);
          const w = isValue ? marker * 1.9 : marker;
          return { x: x - w / 2 - 2, y: y - marker / 2 - 2, w: w + 4, h: marker + 4 };
        })
      : [];
    const labels = geometry.rooms.map((g): LabelRequest => {
      const corners = g.inner.map((p) => toScreen(view, size, p));
      const xs = corners.map((p) => p[0]);
      const ys = corners.map((p) => p[1]);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return {
        id: g.room.id,
        at: toScreen(view, size, g.label),
        w: g.room.name.length * LABEL_SIZE * 0.56 + 8,
        h: LABEL_SIZE + 6,
        room: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y },
      };
    });
    const places = placeLabels(labels, devices);
    return new Map([...places].map(([id, p]) => [id, p ? toPlan(view, size, p) : null] as const));
  }

  // -------------------------------------------------------------------------------------
  // Taps

  /** The device at a screen point. Of two that are close, the nearer one wins. */
  private deviceAt(point: Point): Device | null {
    const { geometry } = this;
    if (!geometry || !this.showDevices) return null;
    const box = this.getBoundingClientRect();
    let best: Device | null = null;
    let bestDistance = TAP_REACH;
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>("[data-device]")) {
      const r = element.getBoundingClientRect();
      const dx = Math.max(r.left - box.left - point[0], 0, point[0] - (r.right - box.left));
      const dy = Math.max(r.top - box.top - point[1], 0, point[1] - (r.bottom - box.top));
      const d = Math.hypot(dx, dy);
      if (d <= bestDistance) {
        const device = geometry.floor.devices.find((i) => i.id === element.dataset["device"]);
        if (device) {
          best = device;
          bestDistance = d - 0.01;
        }
      }
    }
    return best;
  }

  private openingAt(point: Point): OpeningGeometry | null {
    const at = toPlan(this.view, this.size, point);
    const reach = 20 / this.view.zoom;
    const near = (this.geometry?.openings ?? [])
      .filter((g) => mainEntity(g) !== null)
      .map((g) => ({ g, d: distance(g.center, at) }))
      .filter(({ g, d }) => d < Math.max(reach, (g.to - g.from) / 2))
      .sort((a, b) => a.d - b.d);
    return near[0]?.g ?? null;
  }

  onTap(point: Point): void {
    const device = this.deviceAt(point);
    if (device) {
      this.act(device, "tap");
      return;
    }
    const opening = this.openingAt(point);
    if (opening) {
      this.showOpening(opening);
      return;
    }
    const room = this.geometry ? roomAt(this.geometry, toPlan(this.view, this.size, point)) : null;
    fireEvent(this, "room-selected", { roomId: room?.room.id ?? null });
  }

  onDoubleTap(point: Point): void {
    const device = this.deviceAt(point);
    if (device) this.act(device, "tap");
    else this.fit();
  }

  onHold(point: Point): boolean {
    const device = this.deviceAt(point);
    if (!device) return false;
    this.act(device, "hold");
    return true;
  }

  private act(device: Device, gesture: "tap" | "hold"): void {
    if (!this.hass) return;
    runDeviceAction(this, this.hass, device, gesture).catch(() => {
      // Home Assistant already shows a message when an action fails.
    });
  }

  private showOpening(g: OpeningGeometry): void {
    const entity = mainEntity(g);
    if (entity && this.hass?.states[entity]) showMoreInfo(this, entity);
  }

  /** Clicks without a pointer: from the keyboard or a screen reader. */
  private onClick(event: MouseEvent): void {
    if (event.detail !== 0) return;
    const target = event.target as HTMLElement;
    const button = target.closest<HTMLElement>("[data-device],[data-opening],[data-room]");
    const { device, opening, room } = button?.dataset ?? {};
    if (device) {
      const found = this.geometry?.floor.devices.find((d) => d.id === device);
      if (found) this.act(found, "tap");
    } else if (opening) {
      const found = this.geometry?.openings.find((o) => o.opening.id === opening);
      if (found) this.showOpening(found);
    } else if (room) {
      fireEvent(this, "room-selected", { roomId: room });
    }
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "0") this.fit();
    else if (event.key === "Escape" && this.selectedRoom) {
      fireEvent(this, "room-selected", { roomId: null });
    } else if (!this.panZoom?.key(event)) return;
    event.preventDefault();
    event.stopPropagation();
  }

  /** A button that gets the focus with the keyboard must be visible. */
  private onFocusIn(event: FocusEvent): void {
    const { device } = (event.target as HTMLElement).dataset;
    const found = this.geometry?.floor.devices.find((d) => d.id === device);
    if (!found) return;
    const [x, y] = toScreen(this.view, this.size, [found.x, found.y]);
    if (x < 0 || y < 0 || x > this.size.width || y > this.size.height) {
      this.setView({ ...this.view, center: [found.x, found.y] });
    }
  }

  // -------------------------------------------------------------------------------------
  // Rendering

  override render(): TemplateResult | typeof nothing {
    const { geometry, hass, dark, floor } = this;
    if (!geometry || !hass || !floor) return nothing;
    const { states } = hass;
    const shown = floor.devices.filter((d) => d.display !== "hidden");
    return html`<div
      class="stage"
      tabindex="0"
      role="group"
      aria-label=${t("view.plan", { floor: floor.name })}
      @click=${this.onClick}
      @keydown=${this.onKeyDown}
      @focusin=${this.onFocusIn}
    >
      <svg class="plan" aria-hidden="true">
        <defs>${guard([dark], () => renderPatterns(dark))}</defs>
        <g id="world">
          ${guard([geometry, dark, this.selectedRoom], () =>
            renderRooms(geometry, dark, this.selectedRoom),
          )}
          ${guard([geometry, dark], () => renderFurniture(geometry, dark))}
          ${renderGlows(lampsOf(geometry, states), dark)}
          ${guard([geometry], () => renderWalls(geometry))}
          ${renderOpenings(geometry, states, this.view.rotation)}
        </g>
      </svg>
      ${
        floor.rooms.length === 0 && floor.walls.length === 0
          ? html`<p class="empty">${t("view.empty_floor")}</p>`
          : nothing
      }
      ${
        this.showRoomNames
          ? repeat(
              floor.rooms.filter((r) => r.name),
              (r) => r.id,
              (r) =>
                html`<button
                  type="button"
                  class="room-name ${r.id === this.selectedRoom ? "selected" : ""}"
                  data-room=${r.id}
                  aria-pressed=${r.id === this.selectedRoom}
                >
                  ${r.name}
                </button>`,
            )
          : nothing
      }
      ${repeat(
        geometry.openings.filter((g) => mainEntity(g)),
        (g) => g.opening.id,
        (g) => this.renderOpeningButton(g),
      )}
      ${
        this.showDevices
          ? repeat(
              shown,
              (d) => d.id,
              (d) => renderDeviceMarker(hass, d, states),
            )
          : nothing
      }
    </div>`;
  }

  /** Invisible, but lets the keyboard and screen readers reach doors and windows. */
  private renderOpeningButton(g: OpeningGeometry): TemplateResult {
    const state = openingState(g.opening, this.hass!.states);
    const words = [
      t(`opening.${g.opening.type}`),
      state.problem ? problemName(state.problem) : null,
      state.open === null ? null : t(state.open > 0.02 ? "state.open" : "state.closed"),
      state.locked === null ? null : t(state.locked ? "state.locked" : "state.unlocked"),
    ];
    return html`<button
      type="button"
      class="opening-button"
      data-opening=${g.opening.id}
      aria-label=${words.filter(Boolean).join(", ")}
    ></button>`;
  }

  static override styles = [
    planColors,
    css`
      :host {
        display: block;
        position: relative;
        overflow: hidden;
        contain: strict;
      }
      .stage {
        position: absolute;
        inset: 0;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
        cursor: grab;
        outline: none;
      }
      .stage:active {
        cursor: grabbing;
      }
      .stage.scrolls {
        touch-action: pan-x pan-y;
      }
      .stage:focus-visible {
        box-shadow: inset 0 0 0 2px var(--ph-accent);
      }
      .plan {
        position: absolute;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }
      .empty {
        position: absolute;
        inset: 0;
        margin: auto;
        height: 1.5em;
        text-align: center;
        color: var(--ph-text-2);
      }

      /* Lines keep their width on the screen, whatever the zoom is. */
      path,
      rect,
      ellipse {
        vector-effect: non-scaling-stroke;
      }
      /* Inside a pattern, the browser would use this width in metres. */
      .joint {
        vector-effect: none;
        fill: none;
        stroke-width: 0.012;
      }
      .far .joint {
        stroke-opacity: 0.4;
      }
      .furniture {
        stroke-width: 0.75;
      }
      .stair-arrow {
        fill: none;
        stroke: rgba(0, 0, 0, 0.45);
        stroke-width: 1.5;
      }
      .walls {
        fill: var(--ph-wall);
        stroke: var(--ph-wall);
        stroke-width: 0.5;
        stroke-linejoin: round;
      }
      .glows {
        mix-blend-mode: normal;
      }
      .glows.dark {
        mix-blend-mode: screen;
      }
      .selected-room {
        fill: var(--ph-accent);
        fill-opacity: 0.1;
        stroke: var(--ph-accent);
        stroke-width: 2;
      }

      .threshold {
        fill: var(--ph-frame);
        fill-opacity: 0.55;
      }
      .swing {
        fill: none;
        stroke: var(--ph-wall);
        stroke-width: 1;
        stroke-opacity: 0.45;
      }
      .leaf {
        fill: none;
        stroke: var(--ph-wall);
        stroke-width: 3;
        stroke-linecap: round;
      }
      .open .leaf,
      .open .swing {
        stroke: var(--ph-open);
        stroke-opacity: 1;
      }
      .frame {
        fill: var(--ph-frame);
        stroke: var(--ph-wall);
        stroke-width: 1;
      }
      .pane {
        fill: var(--ph-glass);
        stroke: var(--ph-wall);
        stroke-width: 0.5;
      }
      .open .pane.moving,
      .open.window .pane {
        fill: var(--ph-open);
      }
      .panel {
        fill: var(--ph-frame);
        stroke: var(--ph-wall);
        stroke-width: 1;
      }
      .open .panel {
        fill: var(--ph-open);
      }
      .track {
        fill: none;
        stroke: var(--ph-wall);
        stroke-width: 1;
        stroke-dasharray: 3 3;
      }
      .blind-case {
        fill: none;
        stroke: var(--ph-wall);
        stroke-width: 1;
      }
      .blind {
        fill: #7d6ea8;
      }
      .problem-outline {
        fill: var(--ph-error);
        fill-opacity: 0.25;
        stroke: var(--ph-error);
        stroke-width: 2;
        stroke-dasharray: 4 3;
      }
      .lock circle {
        fill: var(--ph-surface);
        stroke: var(--ph-line);
      }
      .lock path {
        fill: #43a047;
      }
      .lock.unlocked path {
        fill: var(--ph-open);
      }

      button {
        position: absolute;
        top: 0;
        left: 0;
        margin: 0;
        padding: 0;
        border: none;
        background: none;
        font: inherit;
        color: inherit;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      button:focus {
        outline: none;
      }
      button:focus-visible {
        outline: 3px solid var(--ph-accent);
        outline-offset: 2px;
      }
      .room-name {
        width: max-content;
        height: 18px;
        padding: 0 4px;
        border-radius: 6px;
        font-size: 12px;
        line-height: 18px;
        font-weight: 500;
        color: var(--ph-text);
        opacity: 0.72;
        text-shadow:
          0 0 3px var(--ph-surface),
          0 0 3px var(--ph-surface);
      }
      .room-name.selected {
        opacity: 1;
        color: var(--ph-accent);
      }
      .room-name[hidden] {
        display: none;
      }
      .opening-button {
        border-radius: 8px;
        pointer-events: none;
      }

      .device {
        display: flex;
        align-items: center;
        justify-content: center;
        width: var(--marker);
        height: var(--marker);
        border-radius: calc(var(--marker) / 2);
        background: var(--ph-surface);
        color: var(--ph-text-2);
        box-shadow:
          0 1px 3px rgba(0, 0, 0, 0.28),
          0 0 0 0.5px rgba(0, 0, 0, 0.12);
        --mdc-icon-size: calc(var(--marker) * 0.58);
      }
      .device svg {
        width: calc(var(--marker) * 0.58);
        height: calc(var(--marker) * 0.58);
        fill: currentColor;
      }
      .device ha-state-icon {
        display: flex;
        color: inherit;
      }
      .device.on {
        background: var(--on);
        color: var(--on-text, #fff);
      }
      .device.value {
        width: max-content;
        min-width: var(--marker);
        padding: 0 calc(var(--marker) * 0.28);
        box-sizing: border-box;
        font-size: calc(var(--marker) * 0.2 + 6px);
        font-weight: 500;
        white-space: nowrap;
        color: var(--ph-text);
      }
      .device.value.on {
        background: var(--ph-surface);
        color: var(--ph-text);
        box-shadow:
          0 1px 3px rgba(0, 0, 0, 0.28),
          0 0 0 1.5px var(--on);
      }
      .device.problem {
        background: var(--ph-surface);
        color: var(--ph-text-2);
        box-shadow: 0 0 0 1.5px var(--ph-error);
      }
      .device.missing {
        color: var(--ph-error);
      }
      .device .badge {
        position: absolute;
        top: -5px;
        right: -5px;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: var(--ph-surface);
        color: var(--ph-error);
      }
      .device .badge svg {
        display: block;
        width: 14px;
        height: 14px;
      }
      .device.alert {
        background: var(--ph-error);
        color: #fff;
        animation: alert 1.2s ease-in-out infinite alternate;
      }
      @keyframes alert {
        to {
          box-shadow: 0 0 0 8px rgba(219, 68, 55, 0.35);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .device.alert {
          animation: none;
          box-shadow: 0 0 0 4px var(--ph-error);
        }
      }
    `,
  ];
}

/** Puts the middle of an element at a point on the screen. */
function place(element: HTMLElement, [x, y]: Point): void {
  element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
}

/** The entity that opens when a door or window is tapped. */
function mainEntity({ opening }: OpeningGeometry): string | null {
  return opening.cover_entity ?? opening.lock_entity ?? opening.contact_entity;
}
