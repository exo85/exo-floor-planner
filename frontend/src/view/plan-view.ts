import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import type { DirectiveResult } from "lit/directive.js";
import { repeat } from "lit/directives/repeat.js";
import { styleMap } from "lit/directives/style-map.js";
import { openingState } from "../core/device-state.ts";
import {
  floorGeometry,
  placeAt,
  type FloorGeometry,
  type OpeningGeometry,
} from "../core/floor-geometry.ts";
import { distance } from "../core/geometry/vec.ts";
import { placeLabels, type Box, type LabelRequest } from "../core/labels.ts";
import { paintOf, type Paint } from "../core/themes.ts";
import type { Device, Floor, Point, ThemeId } from "../core/types.ts";
import type { Size } from "../core/view.ts";
import { fireEvent, runDeviceAction, showMoreInfo } from "../data/actions.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { problemName } from "../data/names.ts";
import { t } from "../i18n/index.ts";
import { renderDeviceMarker } from "./device-marker.ts";
import { DOUBLE_TAP_MS } from "./taps.ts";

/** A tap this close to a device still counts, so small icons are easy to hit. */
const TAP_REACH = 14;
const LABEL_SIZE = 12;

/** The colours of a theme for things around the plan. Nothing for the standard theme. */
export const stageVars = ({ stage, top, parts }: Paint): Record<string, string> =>
  stage
    ? {
        "--ph-surface": stage.surface,
        "--ph-text": stage.text,
        "--ph-text-2": stage.quiet,
        "--ph-line": stage.border,
        "--ph-wall": top,
        "--ph-frame": parts.frame,
        "--ph-glass": parts.glass,
      }
    : {};

/**
 * What the 2D and the 3D view have in common: the buttons of devices, doors and rooms on
 * top of the picture, and what happens when they are tapped. The views only say where a
 * point of the plan is on the screen.
 *
 * @fires room-selected with `{ roomId: string | null }`
 */
export abstract class ExoPlanView extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) floor?: Floor;
  @property({ attribute: false }) selectedRoom: string | null = null;
  /** Home Assistant is dark. A theme can be dark or light anyway: see `paint`. */
  @property({ type: Boolean, reflect: true }) dark = false;
  @property({ attribute: false }) theme: ThemeId = "home";
  /** Another colour for the glowing lines of some themes. */
  @property({ attribute: false }) accent: string | null = null;
  /** On a dashboard, one finger can also scroll the page. */
  @property({ type: Boolean }) scrollPage = false;
  @property({ type: Boolean }) showRoomNames = true;
  @property({ type: Boolean }) showDevices = true;
  /** Start with the whole garden, not only with the house. */
  @property({ type: Boolean }) wholeGarden = false;

  private roomTimer: ReturnType<typeof setTimeout> | undefined;
  size: Size = { width: 0, height: 0 };
  protected geometry?: FloorGeometry;
  private labels: { look: readonly number[]; places: Map<string, Point | null> } | null = null;

  /** Where a point of the plan is on the screen, `z` metres above the floor. */
  protected abstract screenOf(p: Point, z: number): Point | null;
  /** The point on the floor under a point of the screen. */
  protected abstract floorPoint(p: Point): Point | null;
  protected abstract get pixelsPerMetre(): number;
  /**
   * Describes from where one looks. Names of rooms get new places when one of the numbers
   * changed by more than 1. Until then they keep their place in the plan.
   */
  protected abstract get look(): readonly number[];
  /** Shows the whole floor: the house, or with `wholeGarden` everything around it as well. */
  abstract fit(animate?: boolean): void;

  /** Somebody moved the plan, so a new size must not fit it again. */
  protected touched = false;
  /** Everything was asked for, not only the house. */
  private withGarden = false;

  /** What `fit` shows. */
  protected get fitsAll(): boolean {
    return this.wholeGarden || this.withGarden || this.editing;
  }

  /**
   * For the button and a double tap: the house first, then everything around it, and back.
   * After somebody moved the plan, it first goes back to where it was.
   */
  fitNext(): void {
    const { geometry } = this;
    const hasGarden = geometry !== undefined && geometry.house !== geometry.bounds;
    if (hasGarden && !this.touched && !this.selectedRoom) this.withGarden = !this.withGarden;
    this.fit();
  }

  /** Back to the first look, for example when nobody uses a wall tablet. */
  home(): void {
    this.withGarden = false;
    this.fit();
  }

  /** In the editor, taps change the plan and never switch a real lamp. */
  protected get editing(): boolean {
    return false;
  }

  protected isSelected(_device: Device): boolean {
    return false;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.roomTimer);
  }

  /** All colours of the plan. The same object as long as nothing changes. */
  protected get paint(): Paint {
    return paintOf(this.theme, this.accent, this.dark);
  }

  /** A theme brings its own colours for everything on top of the plan. */
  protected get stageStyle(): DirectiveResult | typeof nothing {
    const { stage } = this.paint;
    return stage ? styleMap({ background: stage.back, ...stageVars(this.paint) }) : nothing;
  }

  protected override willUpdate(_changed: PropertyValues<this>): void {
    if (this.floor) this.geometry = floorGeometry(this.floor);
  }

  protected override updated(_changed: PropertyValues<this>): void {
    this.labels = null;
  }

  protected get stage(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(".stage");
  }

  // -------------------------------------------------------------------------------------
  // Places on the screen

  /** Puts all buttons in place. Cheap, because it runs on every frame while moving. */
  protected placeMarkers(): void {
    const { geometry, renderRoot: root, stage } = this;
    if (!geometry || !stage || this.size.width === 0) return;
    stage.style.setProperty("--marker", `${this.markerSize}px`);
    for (const element of root.querySelectorAll<HTMLElement>("[data-device]")) {
      const device = geometry.floor.devices.find((d) => d.id === element.dataset["device"]);
      if (device) put(element, this.screenOf([device.x, device.y], device.z));
    }
    for (const element of root.querySelectorAll<HTMLElement>("[data-opening]")) {
      const g = geometry.openings.find((o) => o.opening.id === element.dataset["opening"]);
      if (!g) continue;
      put(element, this.screenOf(g.center, g.opening.sill + g.opening.height / 2));
      const reach = Math.max(24, (g.to - g.from) * this.pixelsPerMetre);
      element.style.width = `${reach}px`;
      element.style.height = `${reach}px`;
    }
    this.placeNames(geometry);
  }

  private get markerSize(): number {
    return Math.round(Math.min(40, Math.max(20, this.pixelsPerMetre * 0.5)));
  }

  private placeNames(geometry: FloorGeometry): void {
    const { look } = this;
    if (!this.labels || look.some((v, i) => Math.abs(v - this.labels!.look[i]!) > 1)) {
      this.labels = { look, places: this.findNamePlaces(geometry) };
    }
    const { places } = this.labels;
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>("[data-room]")) {
      const at = places.get(element.dataset["room"]!) ?? null;
      put(element, at && this.screenOf(at, 0));
    }
  }

  /** Returns plan points. */
  private findNamePlaces(geometry: FloorGeometry): Map<string, Point | null> {
    const marker = this.markerSize;
    const devices: Box[] = this.showDevices
      ? geometry.floor.devices.flatMap((device) => {
          const at = this.screenOf([device.x, device.y], device.z);
          if (!at) return [];
          const isValue = /^(sensor|climate)\./.test(device.entity_id);
          const w = isValue ? marker * 1.9 : marker;
          return [{ x: at[0] - w / 2 - 2, y: at[1] - marker / 2 - 2, w: w + 4, h: marker + 4 }];
        })
      : [];
    const spaces = [
      ...geometry.rooms.map(({ room, inner, label }) => ({ room, inner, label })),
      ...geometry.grounds.map(({ ground, label }) => ({
        room: ground,
        inner: ground.points,
        label,
      })),
    ].filter((g) => g.room.name);
    const labels = spaces.flatMap((g): LabelRequest[] => {
      const corners = g.inner.map((p) => this.screenOf(p, 0));
      const at = this.screenOf(g.label, 0);
      if (!at || corners.includes(null)) return [];
      const xs = corners.map((p) => p![0]);
      const ys = corners.map((p) => p![1]);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return [
        {
          id: g.room.id,
          at,
          w: g.room.name.length * LABEL_SIZE * 0.56 + 8,
          h: LABEL_SIZE + 6,
          room: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y },
        },
      ];
    });
    const places = placeLabels(labels, devices);
    return new Map([...places].map(([id, p]) => [id, p && this.floorPoint(p)] as const));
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
      if (element.hidden) continue;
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

  protected openingAt(point: Point): OpeningGeometry | null {
    const near = (this.geometry?.openings ?? [])
      .filter((g) => mainEntity(g) !== null)
      .flatMap((g) => {
        const at = this.screenOf(g.center, g.opening.sill + g.opening.height / 2);
        const reach = Math.max(20, ((g.to - g.from) / 2) * this.pixelsPerMetre);
        const d = at ? distance(at, point) : Infinity;
        return d < reach ? [{ g, d }] : [];
      })
      .sort((a, b) => a.d - b.d);
    return near[0]?.g ?? null;
  }

  onTap(point: Point, _event?: PointerEvent): void {
    clearTimeout(this.roomTimer);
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
    const at = this.floorPoint(point);
    const place = at && this.geometry ? placeAt(this.geometry, at) : null;
    // Lamps react at once. A room waits, because two taps mean "show everything".
    this.roomTimer = setTimeout(() => {
      fireEvent(this, "room-selected", { roomId: place?.id ?? null });
    }, DOUBLE_TAP_MS);
  }

  onDoubleTap(point: Point, _event?: PointerEvent): void {
    clearTimeout(this.roomTimer);
    const device = this.deviceAt(point);
    if (device) this.act(device, "tap");
    else this.fitNext();
  }

  onHold(point: Point, _event?: PointerEvent): boolean {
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
  protected onClick(event: MouseEvent): void {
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

  /** A button that gets the focus with the keyboard must be visible. */
  protected focusedDevice(event: FocusEvent): Device | null {
    const { device } = (event.target as HTMLElement).dataset;
    const found = this.geometry?.floor.devices.find((d) => d.id === device);
    if (!found) return null;
    const at = this.screenOf([found.x, found.y], found.z);
    const { width, height } = this.size;
    const visible = at && at[0] >= 0 && at[1] >= 0 && at[0] <= width && at[1] <= height;
    return visible ? null : found;
  }

  // -------------------------------------------------------------------------------------
  // Rendering

  /** All buttons on top of the plan. `placeMarkers` puts them in place. */
  protected renderMarkers(): TemplateResult | typeof nothing {
    const { geometry, hass, floor } = this;
    if (!geometry || !hass || !floor) return nothing;
    return html`${
      this.showRoomNames
        ? repeat(
            [...floor.rooms, ...floor.grounds].filter((r) => r.name),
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
            floor.devices.filter((d) => d.display !== "hidden"),
            (d) => d.id,
            (d) => renderDeviceMarker(hass, d, hass.states, this.isSelected(d)),
          )
        : nothing
    }`;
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
}

/** Puts the middle of an element at a point on the screen, or hides it. */
function put(element: HTMLElement, at: Point | null): void {
  element.hidden = at === null;
  if (!at) return;
  element.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px) translate(-50%, -50%)`;
}

/** The entity that opens when a door or window is tapped. */
function mainEntity({ opening }: OpeningGeometry): string | null {
  return opening.cover_entity ?? opening.lock_entity ?? opening.contact_entity;
}
