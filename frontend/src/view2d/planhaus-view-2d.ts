import {
  LitElement,
  html,
  nothing,
  type CSSResultGroup,
  type PropertyValues,
  type TemplateResult,
} from "lit";
import { property } from "lit/decorators.js";
import { guard } from "lit/directives/guard.js";
import { repeat } from "lit/directives/repeat.js";
import { openingState, type States } from "../core/device-state.ts";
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
import { markerStyles, planStyles, stageStyles } from "./styles.ts";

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

  protected geometry?: FloorGeometry;
  protected panZoom?: PanZoom;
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

  /** Free space around the plan when everything is shown, in pixels. */
  protected get fitMargin(): number {
    return 24;
  }

  private updateFit(): void {
    if (this.size.width > 0) {
      this.fitZoom = fitView(this.bounds, this.size, this.view.rotation, this.fitMargin).zoom;
    }
  }

  /** Shows the whole floor. */
  fit(animate = true): void {
    if (this.size.width === 0) return;
    this.touched = false;
    const target = fitView(this.bounds, this.size, this.view.rotation, this.fitMargin);
    if (animate) this.flyTo(target);
    else this.applyView(target);
  }

  zoomBy(factor: number): void {
    this.panZoom?.zoomBy(factor);
  }

  protected flyTo(target: View): void {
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
  protected applyView(view: View = this.view): void {
    const moved = view !== this.view;
    this.view = view;
    if (moved) this.viewChanged();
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

  /** After moving, zooming and turning. */
  protected viewChanged(): void {
    // For the editor.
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
  protected deviceAt(point: Point): Device | null {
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
    if (event.detail !== 0 || this.editing) return;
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
    if (this.editing || event.ctrlKey || event.metaKey || event.altKey) return;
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

  /** In the editor, taps change the plan and never switch a real lamp. */
  protected get editing(): boolean {
    return false;
  }

  /** More things in the plan, below the rooms. In metres. */
  protected renderBelow(): unknown {
    return nothing;
  }

  /** More things on top of everything. In screen pixels. */
  protected renderAbove(): unknown {
    return nothing;
  }

  /** States for lamps and doors. Null shows the plan as on paper, for the editor. */
  protected get planStates(): States | null {
    return this.hass?.states ?? {};
  }

  override render(): TemplateResult | typeof nothing {
    const { geometry, hass, dark, floor, planStates } = this;
    if (!geometry || !hass || !floor) return nothing;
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
          ${this.renderBelow()}
          ${guard([geometry, dark, this.selectedRoom], () =>
            renderRooms(geometry, dark, this.selectedRoom),
          )}
          ${guard([geometry, dark], () => renderFurniture(geometry, dark))}
          ${planStates ? renderGlows(lampsOf(geometry, planStates), dark) : nothing}
          ${guard([geometry], () => renderWalls(geometry))}
          ${renderOpenings(geometry, planStates, this.view.rotation)}
        </g>
      </svg>
      ${
        !this.editing && floor.rooms.length === 0 && floor.walls.length === 0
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
        this.editing ? [] : geometry.openings.filter((g) => mainEntity(g)),
        (g) => g.opening.id,
        (g) => this.renderOpeningButton(g),
      )}
      ${
        this.showDevices
          ? repeat(
              shown,
              (d) => d.id,
              (d) => renderDeviceMarker(hass, d, hass.states, this.isSelected(d)),
            )
          : nothing
      }
      ${this.renderAbove()}
    </div>`;
  }

  protected isSelected(_device: Device): boolean {
    return false;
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

  static override styles: CSSResultGroup = [planColors, stageStyles, planStyles, markerStyles];
}

/** Puts the middle of an element at a point on the screen. */
export function place(element: HTMLElement, [x, y]: Point): void {
  element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
}

/** The entity that opens when a door or window is tapped. */
function mainEntity({ opening }: OpeningGeometry): string | null {
  return opening.cover_entity ?? opening.lock_entity ?? opening.contact_entity;
}
