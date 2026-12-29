/**
 * Fingers, mouse, wheel and keyboard for the 2D plan.
 *
 * On a dashboard, one finger scrolls the page as long as the whole plan is visible, and
 * moves the plan after zooming in. The wheel zooms, but a page that is being scrolled does
 * not get stuck when the plan arrives under the mouse.
 */
import type { Point } from "../core/types.ts";
import { clampView, panBy, toPlan, zoomAt, type Size, type View } from "../core/view.ts";
import type { Bounds } from "../core/geometry/polygon.ts";

export interface PanZoomHost {
  readonly view: View;
  readonly size: Size;
  readonly bounds: Bounds | null;
  readonly fitZoom: number;
  setView(view: View): void;
  /**
   * Return true to handle the pointer yourself, for example to drag a sofa. Then `onDrag`
   * and `onDrop` follow, or `onDragCancel` when it was only a tap or a second finger came.
   */
  onDown?(point: Point, event: PointerEvent): boolean;
  onDrag?(point: Point, event: PointerEvent): void;
  onDrop?(point: Point, event: PointerEvent): void;
  onDragCancel?(): void;
  onTap(point: Point, event: PointerEvent): void;
  onDoubleTap(point: Point, event: PointerEvent): void;
  /** Return true when something happened, so that no tap follows. */
  onHold(point: Point, event: PointerEvent): boolean;
}

const HOLD_MS = 500;
const DOUBLE_TAP_MS = 320;
const MAX_ZOOM = 500;

export class PanZoom {
  private readonly pointers = new Map<number, Point>();
  /** The pointer that the host drags something with. */
  private drag: { id: number; point: Point } | null = null;
  private start: Point = [0, 0];
  private moved = false;
  private held = false;
  private holdTimer: ReturnType<typeof setTimeout> | undefined;
  private lastTap = { time: 0, at: [0, 0] as Point };
  private lastWheelOutside = 0;
  private readonly element: HTMLElement;
  private readonly host: PanZoomHost;

  constructor(element: HTMLElement, host: PanZoomHost) {
    this.element = element;
    this.host = host;
  }

  connect(): void {
    const { element } = this;
    element.addEventListener("pointerdown", this.down);
    element.addEventListener("pointermove", this.move);
    element.addEventListener("pointerup", this.up);
    element.addEventListener("pointercancel", this.cancel);
    element.addEventListener("wheel", this.wheel, { passive: false });
    element.addEventListener("contextmenu", this.contextMenu);
    window.addEventListener("wheel", this.pageWheel, { passive: true, capture: true });
  }

  disconnect(): void {
    const { element } = this;
    clearTimeout(this.holdTimer);
    this.pointers.clear();
    element.removeEventListener("pointerdown", this.down);
    element.removeEventListener("pointermove", this.move);
    element.removeEventListener("pointerup", this.up);
    element.removeEventListener("pointercancel", this.cancel);
    element.removeEventListener("wheel", this.wheel);
    element.removeEventListener("contextmenu", this.contextMenu);
    window.removeEventListener("wheel", this.pageWheel, { capture: true });
  }

  private point(event: MouseEvent): Point {
    const box = this.element.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  }

  private readonly down = (event: PointerEvent): void => {
    // Left button and fingers. The middle button moves the plan as well.
    if (event.pointerType === "mouse" && event.button !== 0 && event.button !== 1) return;
    const point = this.point(event);
    if (this.drag && this.drag.id !== event.pointerId) {
      // A second finger: this is a pinch after all.
      this.host.onDragCancel?.();
      this.pointers.set(this.drag.id, this.drag.point);
      this.drag = null;
    }
    if (this.pointers.size === 0) {
      if (event.button === 0 && this.host.onDown?.(point, event)) {
        this.drag = { id: event.pointerId, point };
        this.start = point;
        this.moved = false;
        this.capture(event);
        return;
      }
      this.start = point;
      this.moved = event.button === 1;
      this.held = false;
      clearTimeout(this.holdTimer);
      this.holdTimer = setTimeout(() => {
        if (!this.moved && this.pointers.size === 1) this.held = this.host.onHold(point, event);
      }, HOLD_MS);
    } else {
      this.moved = true;
    }
    this.pointers.set(event.pointerId, point);
    this.capture(event);
  };

  private capture(event: PointerEvent): void {
    try {
      this.element.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone. The next event cleans up.
    }
  }

  private isFar(point: Point, event: PointerEvent): boolean {
    const far = Math.hypot(point[0] - this.start[0], point[1] - this.start[1]);
    return far >= (event.pointerType === "mouse" ? 4 : 9);
  }

  private readonly move = (event: PointerEvent): void => {
    if (this.drag?.id === event.pointerId) {
      const point = this.point(event);
      this.drag.point = point;
      this.moved ||= this.isFar(point, event);
      if (this.moved) this.host.onDrag?.(point, event);
      return;
    }
    const before = this.pointers.get(event.pointerId);
    if (!before) return;
    const point = this.point(event);
    if (!this.moved && !this.isFar(point, event)) return;
    this.moved = true;
    clearTimeout(this.holdTimer);
    const { host } = this;

    if (this.pointers.size === 1) {
      this.pointers.set(event.pointerId, point);
      this.set(panBy(host.view, point[0] - before[0], point[1] - before[1]));
      return;
    }
    const other = [...this.pointers].find(([id]) => id !== event.pointerId)?.[1];
    if (!other) return;
    this.pointers.set(event.pointerId, point);
    const spread = (p: Point): number => Math.max(20, Math.hypot(p[0] - other[0], p[1] - other[1]));
    const center = (p: Point): Point => [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2];
    const from = center(before);
    const to = center(point);
    const moved = panBy(host.view, to[0] - from[0], to[1] - from[1]);
    this.set(
      zoomAt(moved, host.size, to, this.limit((moved.zoom * spread(point)) / spread(before))),
    );
  };

  private readonly up = (event: PointerEvent): void => {
    const at = this.point(event);
    if (this.drag?.id === event.pointerId) {
      this.drag = null;
      if (this.moved) {
        this.host.onDrop?.(at, event);
        return;
      }
      this.host.onDragCancel?.();
    } else {
      if (!this.pointers.delete(event.pointerId)) return;
      clearTimeout(this.holdTimer);
      if (this.pointers.size > 0 || this.moved || this.held) return;
    }
    const now = event.timeStamp;
    const again =
      now - this.lastTap.time < DOUBLE_TAP_MS &&
      Math.hypot(at[0] - this.lastTap.at[0], at[1] - this.lastTap.at[1]) < 30;
    if (again) {
      this.lastTap = { time: 0, at };
      this.host.onDoubleTap(at, event);
    } else {
      this.lastTap = { time: now, at };
      this.host.onTap(at, event);
    }
  };

  private readonly cancel = (event: PointerEvent): void => {
    if (this.drag?.id === event.pointerId) {
      this.drag = null;
      this.host.onDragCancel?.();
    }
    this.pointers.delete(event.pointerId);
    clearTimeout(this.holdTimer);
  };

  private readonly pageWheel = (event: WheelEvent): void => {
    if (!event.composedPath().includes(this.element)) this.lastWheelOutside = event.timeStamp;
  };

  private readonly wheel = (event: WheelEvent): void => {
    if (event.timeStamp - this.lastWheelOutside < 250) {
      this.lastWheelOutside = event.timeStamp;
      return;
    }
    const { host } = this;
    const pixels = event.deltaMode === 1 ? event.deltaY * 32 : event.deltaY;
    // A pinch on a touchpad arrives as a wheel with the control key.
    const zoom = this.limit(host.view.zoom * Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.0016)));
    if (zoom === host.view.zoom) return; // Let the page scroll on.
    event.preventDefault();
    this.set(zoomAt(host.view, host.size, this.point(event), zoom));
  };

  /** A long press must not open the menu of the browser. */
  private readonly contextMenu = (event: Event): void => {
    if ((event as PointerEvent).pointerType !== "mouse") event.preventDefault();
  };

  private limit(zoom: number): number {
    return Math.min(MAX_ZOOM, Math.max(this.host.fitZoom * 0.7, zoom));
  }

  private set(view: View): void {
    this.host.setView(clampView(view, this.host.bounds));
  }

  zoomBy(factor: number): void {
    const { view, size } = this.host;
    this.set(zoomAt(view, size, [size.width / 2, size.height / 2], this.limit(view.zoom * factor)));
  }

  /** Returns true when the key did something. */
  key(event: KeyboardEvent): boolean {
    const step = 60;
    const pan: Record<string, Point> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const by = pan[event.key];
    if (by) this.set(panBy(this.host.view, ...by));
    else if (event.key === "+" || event.key === "=") this.zoomBy(1.3);
    else if (event.key === "-") this.zoomBy(1 / 1.3);
    else return false;
    return true;
  }

  toPlan(point: Point): Point {
    return toPlan(this.host.view, this.host.size, point);
  }
}
