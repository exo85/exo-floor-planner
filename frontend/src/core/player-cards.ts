/** Which players have a card on the plan, and where it goes. Both views use it. */
import type { EntityState } from "./entity-state.ts";
import type { Box } from "./labels.ts";
import { isPlaying } from "./media.ts";
import type { DeviceDisplay, Point } from "./types.ts";
import type { Size } from "./view.ts";

/** After a pause, one can go on for this long. Many players stay paused for days. */
const PAUSE_MS = 15 * 60_000;

export function wantsCard(
  state: EntityState | undefined,
  display: DeviceDisplay,
  now: number,
): boolean {
  if (!state || display !== "auto") return false;
  if (state.state !== "paused") return isPlaying(state);
  return now - Date.parse(state.last_changed ?? "") < PAUSE_MS;
}

/** So narrow that cards on the plan have to be small. */
export const isPhone = ({ width }: Size): boolean => width < 480;

/** One still has to see the plan. The other players show their title next to their button. */
export function cardCount({ width, height }: Size): number {
  if (width < 300 || height < 260) return 0;
  // On a phone, one card is enough.
  if (isPhone({ width, height })) return 1;
  return Math.min(4, Math.max(1, Math.round((width * height) / 150_000)));
}

export interface PlacedCard {
  /** Its number among the places that were tried. */
  readonly place: number;
  readonly box: Box;
}

const EDGE = 6;
const DIRECTIONS = 16;
/** Between the player and the edge of its card. */
const GAPS = [26, 56, 100, 150];

const shared = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** How much of the smaller one is hidden, from 0 to 1. */
const hidden = (a: Box, b: Box): number => shared(a, b) / Math.min(a.w * a.h, b.w * b.h);

/**
 * Tries places all around the player, and takes one close to it that hides the fewest devices.
 * `taken` is what it must not cover: other cards, buttons above the plan, and the players. `last` is where it was: it only
 * moves when another place is clearly better, so that it stays calm while the plan turns.
 */
export function placeCard(
  at: Point,
  card: { readonly w: number; readonly h: number },
  devices: readonly Box[],
  taken: readonly Box[],
  screen: Size,
  last: number | null = null,
): PlacedCard {
  const { w, h } = card;
  const reach = GAPS[GAPS.length - 1]!;
  const area = {
    x: at[0] - w - reach,
    y: at[1] - h - reach,
    w: 2 * (w + reach),
    h: 2 * (h + reach),
  };
  const near = devices.filter((d) => shared(area, d) > 0);

  const boxAt = (place: number): Box => {
    const gap = GAPS[Math.floor(place / DIRECTIONS)]!;
    // It starts above on the right.
    const angle = ((place % DIRECTIONS) / DIRECTIONS) * 2 * Math.PI - Math.PI / 4;
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
    const away = Math.min(
      (w / 2 + gap) / Math.max(1e-6, Math.abs(dx)),
      (h / 2 + gap) / Math.max(1e-6, Math.abs(dy)),
    );
    const inside = (v: number, size: number, all: number): number =>
      Math.min(all - size - EDGE, Math.max(EDGE, v));
    return {
      x: inside(at[0] + dx * away - w / 2, w, screen.width),
      y: inside(at[1] + dy * away - h / 2, h, screen.height),
      w,
      h,
    };
  };
  const costOf = (place: number, box: Box): number =>
    near.reduce((sum, d) => sum + hidden(box, d), 0) +
    // Also a corner is too much.
    taken.reduce((sum, t) => sum + (shared(box, t) > 0 ? 1 + 8 * hidden(box, t) : 0), 0) +
    0.35 * Math.floor(place / DIRECTIONS) +
    (place % DIRECTIONS) * 0.004;

  let best: PlacedCard = { place: 0, box: boxAt(0) };
  let least = Infinity;
  if (last !== null) {
    best = { place: last, box: boxAt(last) };
    least = costOf(last, best.box) - 0.8;
  }
  for (let place = 0; place < DIRECTIONS * GAPS.length; place++) {
    const box = boxAt(place);
    const cost = costOf(place, box);
    if (cost < least) [best, least] = [{ place, box }, cost];
  }
  return best;
}
