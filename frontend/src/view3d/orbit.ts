/**
 * Fingers, mouse, wheel and keyboard for the 3D view.
 *
 * One finger or the left button turns, two fingers or the right button move, a pinch or the
 * wheel zooms. On a dashboard, moving one finger up and down still scrolls the page.
 */
import {
  limitCamera,
  panCamera,
  turnCamera,
  zoomCamera,
  type Camera,
  type CameraLimits,
} from "../core/camera.ts";
import type { Point } from "../core/types.ts";
import type { Size } from "../core/view.ts";
import { Swipe, Taps, isFar, swallowClick, type TapHost } from "../view/taps.ts";

/** Somebody walks through the house instead of looking at it from outside. */
export interface Stroll {
  /** Pixels that a finger moved. */
  look(dx: number, dy: number): void;
  /** Metres. */
  go(ahead: number): void;
}

export interface OrbitHost extends TapHost {
  /** Null when nobody walks. */
  readonly stroll: Stroll | null;
  readonly camera: Camera;
  readonly size: Size;
  readonly limits: CameraLimits | null;
  setCamera(camera: Camera): void;
}

/** Degrees for one pixel. */
const TURN = 0.35;
const TILT = 0.25;

export class Orbit {
  private readonly element: HTMLElement;
  private readonly host: OrbitHost;
  private readonly taps: Taps;
  private readonly swipe: Swipe;
  private readonly pointers = new Map<number, Point>();
  private start: Point = [0, 0];
  private moved = false;
  private pans = false;
  private lastWheelOutside = 0;

  constructor(element: HTMLElement, host: OrbitHost) {
    this.element = element;
    this.host = host;
    this.taps = new Taps(host);
    this.swipe = new Swipe(host);
  }

  connect(): void {
    const { element } = this;
    element.addEventListener("pointerdown", this.down);
    element.addEventListener("pointermove", this.move);
    element.addEventListener("pointerup", this.up);
    element.addEventListener("pointercancel", this.cancel);
    element.addEventListener("wheel", this.wheel, { passive: false });
    element.addEventListener("contextmenu", this.contextMenu);
    element.addEventListener("touchend", swallowClick, { passive: false });
    window.addEventListener("wheel", this.pageWheel, { passive: true, capture: true });
  }

  disconnect(): void {
    const { element } = this;
    this.taps.stop();
    this.swipe.end(false);
    this.pointers.clear();
    element.removeEventListener("pointerdown", this.down);
    element.removeEventListener("pointermove", this.move);
    element.removeEventListener("pointerup", this.up);
    element.removeEventListener("pointercancel", this.cancel);
    element.removeEventListener("wheel", this.wheel);
    element.removeEventListener("contextmenu", this.contextMenu);
    element.removeEventListener("touchend", swallowClick);
    window.removeEventListener("wheel", this.pageWheel, { capture: true });
  }

  private point(event: MouseEvent): Point {
    const box = this.element.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  }

  private set(camera: Camera): void {
    const { limits } = this.host;
    this.host.setCamera(limits ? limitCamera(camera, limits) : camera);
  }

  private readonly down = (event: PointerEvent): void => {
    // The menu on top of the plan works on its own.
    if ((event.target as HTMLElement).closest(".controls, .pad")) return;
    const point = this.point(event);
    if (this.pointers.size === 0) {
      this.start = point;
      this.moved = false;
      this.pans = event.button !== 0 || event.shiftKey;
      this.taps.press(point, event);
    } else {
      this.moved = true;
      this.taps.stop();
      this.swipe.end(false);
    }
    this.pointers.set(event.pointerId, point);
    try {
      this.element.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone. The next event cleans up.
    }
  };

  private readonly move = (event: PointerEvent): void => {
    const before = this.pointers.get(event.pointerId);
    if (!before) return;
    const point = this.point(event);
    if (!this.moved && !isFar(this.start, point, event)) return;
    this.taps.stop();
    if (!this.moved && !this.pans) this.swipe.begin(this.start, point, event);
    this.moved = true;
    const { host } = this;
    this.pointers.set(event.pointerId, point);
    if (this.swipe.move(point, event)) return;
    const { stroll } = host;
    if (this.pointers.size === 1) {
      if (stroll) stroll.look(point[0] - before[0], point[1] - before[1]);
      else if (this.pans) this.set(panCamera(host.camera, host.size, before, point));
      else {
        this.set(
          turnCamera(host.camera, -(point[0] - before[0]) * TURN, -(point[1] - before[1]) * TILT),
        );
      }
      return;
    }
    const other = [...this.pointers].find(([id]) => id !== event.pointerId)?.[1];
    if (!other || !host.limits) return;
    const spread = (p: Point): number => Math.max(20, Math.hypot(p[0] - other[0], p[1] - other[1]));
    const center = (p: Point): Point => [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2];
    if (stroll) {
      stroll.go((spread(point) - spread(before)) * 0.012);
      return;
    }
    const angle = (p: Point): number => Math.atan2(p[1] - other[1], p[0] - other[0]);
    const twist = ((((angle(point) - angle(before)) * 180) / Math.PI + 540) % 360) - 180;
    let camera = panCamera(host.camera, host.size, center(before), center(point));
    camera = zoomCamera(
      camera,
      host.size,
      center(point),
      spread(point) / spread(before),
      host.limits,
    );
    this.set(turnCamera(camera, twist, 0));
  };

  private readonly up = (event: PointerEvent): void => {
    if (!this.pointers.delete(event.pointerId)) return;
    this.swipe.end(true);
    if (this.pointers.size > 0 || this.moved || event.button > 0) this.taps.stop();
    else this.taps.release(this.point(event), event);
  };

  private readonly cancel = (event: PointerEvent): void => {
    this.pointers.delete(event.pointerId);
    this.taps.stop();
    this.swipe.end(false);
  };

  private readonly pageWheel = (event: WheelEvent): void => {
    if (!event.composedPath().includes(this.element)) this.lastWheelOutside = event.timeStamp;
  };

  /** A page that is being scrolled does not get stuck when the plan comes under the mouse. */
  private readonly wheel = (event: WheelEvent): void => {
    if (event.timeStamp - this.lastWheelOutside < 250) {
      this.lastWheelOutside = event.timeStamp;
      return;
    }
    const { host } = this;
    if (!host.limits) return;
    const pixels = event.deltaMode === 1 ? event.deltaY * 32 : event.deltaY;
    if (host.stroll) {
      event.preventDefault();
      host.stroll.go(Math.max(-0.6, Math.min(0.6, -pixels * 0.005)));
      return;
    }
    const factor = Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.0014));
    const next = zoomCamera(host.camera, host.size, this.point(event), factor, host.limits);
    if (next.distance === host.camera.distance) return; // Let the page scroll on.
    event.preventDefault();
    this.set(next);
  };

  /** The right button moves the plan, and a long press must not open a menu. */
  private readonly contextMenu = (event: Event): void => event.preventDefault();

  zoomBy(factor: number): void {
    const { camera, size, limits } = this.host;
    if (!limits) return;
    this.set(zoomCamera(camera, size, [size.width / 2, size.height / 2], factor, limits));
  }

  /** Returns true when the key did something. */
  key(event: KeyboardEvent): boolean {
    const { camera, size } = this.host;
    const arrows: Record<string, Point> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const arrow = arrows[event.key];
    if (arrow && event.shiftKey) {
      const middle: Point = [size.width / 2, size.height / 2];
      this.set(
        panCamera(camera, size, middle, [middle[0] - arrow[0] * 60, middle[1] - arrow[1] * 60]),
      );
    } else if (arrow) this.set(turnCamera(camera, arrow[0] * 10, arrow[1] * 7));
    else if (event.key === "+" || event.key === "=") this.zoomBy(1.3);
    else if (event.key === "-") this.zoomBy(1 / 1.3);
    else return false;
    return true;
  }
}
