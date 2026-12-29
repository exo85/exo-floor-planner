/** Tells a tap, a double tap and a long press apart. For both views. */
import type { Point } from "../core/types.ts";

export interface TapHost {
  onTap(point: Point, event: PointerEvent): void;
  onDoubleTap(point: Point, event: PointerEvent): void;
  /** Return true when something happened, so that no tap follows. */
  onHold(point: Point, event: PointerEvent): boolean;
}

const HOLD_MS = 500;
export const DOUBLE_TAP_MS = 320;

/** A finger is never completely still. */
export const isFar = (from: Point, to: Point, event: PointerEvent): boolean =>
  Math.hypot(to[0] - from[0], to[1] - from[1]) >= (event.pointerType === "mouse" ? 4 : 9);

/** Buttons on top of the plan that work with normal clicks. */
const OWN_CLICKS = ".controls, .delete";

/**
 * After a tap, browsers also send a click, to whatever is under the finger by then. The tap
 * may just have opened a question right there, and the click would answer it with "Yes".
 */
export function swallowClick(event: TouchEvent): void {
  if (!event.cancelable || (event.target as Element).closest(OWN_CLICKS)) return;
  event.preventDefault();
  // Without the click, a field that somebody was typing in would keep the keyboard.
  (event.currentTarget as HTMLElement).focus({ preventScroll: true });
}

export class Taps {
  private readonly host: TapHost;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private held = false;
  private last = { time: 0, at: [0, 0] as Point };

  constructor(host: TapHost) {
    this.host = host;
  }

  /** The first finger came down. */
  press(point: Point, event: PointerEvent): void {
    this.held = false;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.held = this.host.onHold(point, event);
    }, HOLD_MS);
  }

  /** It moves, or a second finger came: this is no long press. */
  stop(): void {
    clearTimeout(this.timer);
  }

  /** The finger went up at the same place. */
  release(at: Point, event: PointerEvent): void {
    clearTimeout(this.timer);
    if (this.held) {
      this.held = false;
      return;
    }
    const { last } = this;
    const again =
      event.timeStamp - last.time < DOUBLE_TAP_MS &&
      Math.hypot(at[0] - last.at[0], at[1] - last.at[1]) < 30;
    this.last = { time: again ? 0 : event.timeStamp, at };
    if (again) this.host.onDoubleTap(at, event);
    else this.host.onTap(at, event);
  }
}
