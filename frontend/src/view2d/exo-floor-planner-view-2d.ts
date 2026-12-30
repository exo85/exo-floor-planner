import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { guard } from "lit/directives/guard.js";
import { openingState, type States } from "../core/device-state.ts";
import { isEmpty, LOCK_SIZE, lockPlace } from "../core/floor-geometry.ts";
import type { Bounds } from "../core/geometry/polygon.ts";
import { distance } from "../core/geometry/vec.ts";
import { lampsOf } from "../core/lamps.ts";
import { glowsOf } from "../core/piece-buttons.ts";
import { sightsOf } from "../core/sights.ts";
import { shadows, sunPatches } from "../core/sunshine.ts";
import type { Daylight } from "../core/sun.ts";
import type { Pose } from "../core/travel.ts";
import type { Floor, Furniture, Point } from "../core/types.ts";
import {
  fitView,
  svgTransform,
  toPlan,
  toScreen,
  type QuarterTurn,
  type View,
} from "../core/view.ts";
import { fireEvent } from "../data/actions.ts";
import { t } from "../i18n/index.ts";
import { planColors } from "../ui/theme.ts";
import { ExoPlanView } from "../view/plan-view.ts";
import { markerStyles, stageStyles } from "../view/styles.ts";
import {
  renderFurniture,
  renderGlows,
  renderGrounds,
  renderHatch,
  renderHoles,
  renderOpenings,
  renderPatterns,
  renderPieceDoors,
  renderPieceGlows,
  renderRobots,
  renderRooms,
  renderTints,
  renderShadows,
  renderSights,
  renderSnow,
  renderSunshine,
  renderWalls,
} from "./layers.ts";
import { PanZoom, type PanZoomHost } from "./pan-zoom.ts";
import { planStyles } from "./styles.ts";

/**
 * One floor as a live 2D plan.
 *
 * Moving and zooming never renders again: it only changes one transform and the places of
 * the markers. On a dashboard, one finger scrolls the page until the plan is zoomed in.
 */
export class ExoView2d extends ExoPlanView implements PanZoomHost {
  @property({ attribute: false }) rotation: QuarterTurn = 0;

  view: View = { center: [0, 0], zoom: 40, rotation: 0 };
  fitZoom = 1;

  protected panZoom?: PanZoom;
  private resizeObserver?: ResizeObserver;
  private animation = 0;

  get bounds(): Bounds | null {
    return this.geometry?.bounds ?? null;
  }

  protected override screenOf(p: Point): Point {
    return toScreen(this.view, this.size, p);
  }

  protected override floorPoint(p: Point): Point {
    return toPlan(this.view, this.size, p);
  }

  protected override get pixelsPerMetre(): number {
    return this.view.zoom;
  }

  protected override lockAt(point: Point): string | null {
    const { openings } = this.geometry!;
    const reach = LOCK_SIZE * this.view.zoom + 4;
    const found = openings.find(
      (g) =>
        openingState(g.opening, this.planStates).locked !== null &&
        distance(this.screenOf(lockPlace(g, openings)), point) < reach,
    );
    return found?.opening.lock_entity ?? null;
  }

  protected override get look(): readonly number[] {
    return [Math.log(this.view.zoom) / 0.12];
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
    const stage = this.stage!;
    this.panZoom ??= new PanZoom(stage, this);
    this.panZoom.connect();
    this.resizeObserver = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      if (width === this.size.width && height === this.size.height) return;
      this.size = { width, height };
      this.updateFit();
      if (this.touched) this.applyView();
      else this.fit(false);
      // Handles are drawn in pixels, so they move as well when the plan does not.
      this.viewChanged();
    });
    this.resizeObserver.observe(stage);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    if (changed.has("rotation")) this.view = { ...this.view, rotation: this.rotation };
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has("floor")) {
      this.updateFit();
      const before = changed.get("floor") as Floor | undefined;
      if (before?.id !== this.floor?.id) this.fit(false);
    }
    if (changed.has("wholeGarden") && changed.get("wholeGarden") !== undefined) this.fit(false);
    if (changed.has("alsoShow") && !this.touched) this.fit();
    if (changed.has("rotation") && changed.get("rotation") !== undefined) {
      this.updateFit();
      this.fit(false);
    }
    this.applyView();
  }

  // -------------------------------------------------------------------------------------
  // Camera

  /** Free space around the plan when everything is shown, in pixels. */
  protected get fitMargin(): number {
    return 24;
  }

  private get fitted(): View {
    const box = this.fitsAll ? this.bounds : (this.geometry?.house ?? null);
    return fitView(box && this.withAlso(box), this.size, this.view.rotation, this.fitMargin);
  }

  private updateFit(): void {
    if (this.size.width > 0) {
      this.fitZoom = this.fitted.zoom;
    }
  }

  override fit(animate = true): void {
    if (this.size.width === 0) return;
    this.touched = false;
    const target = this.fitted;
    this.fitZoom = target.zoom;
    if (animate) this.flyTo(target);
    else {
      // It could still be on its way to a place that was right for the old size.
      cancelAnimationFrame(this.animation);
      this.applyView(target);
    }
  }

  protected override showArea(area: Bounds): void {
    this.touched = true;
    this.flyTo(fitView(area, this.size, this.view.rotation, this.fitMargin));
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
    const { size, geometry, stage } = this;
    if (size.width === 0 || !geometry || !stage) return;
    stage.querySelector("#world")?.setAttribute("transform", svgTransform(view, size));
    stage.classList.toggle("far", view.zoom < 46);
    stage.classList.toggle("scrolls", this.scrollPage && view.zoom <= this.fitZoom * 1.02);
    this.placeMarkers();
  }

  /** After moving, zooming and turning, and in another size. */
  protected viewChanged(): void {
    // For the editor.
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.editing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "0") this.fitNext();
    else if (event.key === "Escape" && this.selectedRoom) {
      fireEvent(this, "room-selected", { roomId: null });
    } else if (!this.panZoom?.key(event)) return;
    event.preventDefault();
    event.stopPropagation();
  }

  private onFocusIn(event: FocusEvent): void {
    const device = this.focusedDevice(event);
    if (device) this.setView({ ...this.view, center: [device.x, device.y] });
  }

  // -------------------------------------------------------------------------------------
  // Rendering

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

  /** Lamps shine as these say. */
  protected get litStates(): States | null {
    return this.planStates;
  }

  private get robots(): (readonly [key: string, piece: Furniture])[] {
    return [...this.absent].flatMap(([key, { piece, isAway }]) =>
      isAway ? [] : [[key, piece] as const],
    );
  }

  protected override placeTravellers(poses: ReadonlyMap<string, Pose | null>): void {
    for (const element of this.renderRoot.querySelectorAll<SVGElement>("[data-robot]")) {
      const pose = poses.get(element.dataset["robot"]!);
      if (!pose) continue;
      const [x, y, turn] = [...pose.at, pose.angle].map((v) => v.toFixed(3));
      element.setAttribute("transform", `translate(${x} ${y}) rotate(${turn})`);
    }
  }

  private daylight: { key: string; light: Daylight } | null = null;

  /** The same object as long as the sun stands still. Null: this plan shows no sunlight. */
  private get sunlight(): Daylight | null {
    if (!this.plan?.sunlight || this.editing || this.paint.light !== "real" || this.tints) {
      return null;
    }
    const { light } = this;
    const key = JSON.stringify(light);
    if (this.daylight?.key !== key) this.daylight = { key, light };
    return this.daylight.light;
  }

  override render(): TemplateResult | typeof nothing {
    const { geometry, hass, paint, floor, planStates, litStates, below } = this;
    if (!geometry || !hass || !floor) return nothing;
    const { sunlight } = this;
    const left = [...this.absent.values()].map((now) => now.piece.id);
    const snows = !this.editing && !paint.ink && this.sky.falls === "snow";
    return html`<div
        class=${this.stageClass}
        style=${this.stageStyle}
        tabindex="0"
        role="group"
        aria-label=${t("view.plan", { floor: floor.name })}
        @click=${this.onClick}
        @keydown=${this.onKeyDown}
        @focusin=${this.onFocusIn}
      >
        <svg class="plan" aria-hidden="true">
          <defs>
            ${guard([geometry, paint, below], () => renderPatterns(geometry, paint, below))}
            ${guard([paint, this.tints === null], () => (this.tints ? renderHatch(paint) : nothing))}
          </defs>
          <g id="world">
            ${this.renderBelow()}
            ${guard([geometry, paint, this.selectedRoom], () =>
              renderGrounds(geometry, paint, this.selectedRoom),
            )}
            ${snows ? guard([geometry], () => renderSnow(geometry)) : nothing}
            ${guard([geometry, sunlight], () =>
              sunlight ? renderShadows(geometry, shadows(geometry, sunlight), sunlight) : nothing,
            )}
            ${guard([geometry, paint, this.selectedRoom], () =>
              renderRooms(geometry, paint, this.selectedRoom),
            )}
            ${guard([geometry, this.tints, this.selectedRoom], () =>
              this.tints ? renderTints(geometry, this.tints, this.selectedRoom) : nothing,
            )}
            ${sunlight ? renderSunshine(sunPatches(geometry, planStates, sunlight), sunlight) : nothing}
            ${guard([geometry, paint, below], () => renderHoles(geometry, below, paint))}
            ${guard([geometry, paint, left.join()], () =>
              renderFurniture(geometry, paint, (f) => left.includes(f.id)),
            )}
            ${guard([geometry, paint, left.join()], () => renderRobots(this.robots, paint))}
            ${renderPieceDoors(geometry, planStates, paint)}
            ${litStates && !this.tints ? renderGlows(lampsOf(geometry, litStates), paint) : nothing}
            ${litStates && !this.tints ? renderPieceGlows(glowsOf(floor, litStates)) : nothing}
            ${this.showDevices ? renderSights(sightsOf(geometry, planStates, this.editing)) : nothing}
            ${guard([geometry, paint], () => renderWalls(geometry, paint))}
            ${renderOpenings(geometry, planStates, this.view.rotation)}
          </g>
        </svg>
        ${
          !this.editing && isEmpty(floor)
            ? html`<p class="empty">${t("view.empty_floor")}</p>`
            : nothing
        }
        ${this.renderMarkers()} ${this.renderAbove()}
      </div>
      ${this.renderPlayers()}`;
  }

  static override styles: CSSResultGroup = [planColors, stageStyles, planStyles, markerStyles];
}
