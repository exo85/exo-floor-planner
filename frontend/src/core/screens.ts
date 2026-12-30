/**
 * Screens that show pictures: a TV shows what its player plays, a camera, or a picture of your
 * own. Rules can put something else on it, such as the camera at the door when somebody rings.
 */
import { domainOf, type States } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";
import { furnitureParts } from "./furniture.ts";
import { isPlaying, mediaNow, type MediaNow } from "./media.ts";
import type { Floor, Furniture } from "./types.ts";

/** Displays with numbers are no screens for pictures. */
const NO_SCREENS = /^(inverter|grid_connection|heat_pump_indoor|pellet_boiler|cross_trainer)$/;
/** Pictures of these can be on a screen. */
export const SCREEN_SOURCES = ["media_player", "camera", "image"] as const;
const GONE = /^(unavailable|unknown)$/;
/** An event has no end. The picture for it stays so long. */
export const EVENT_MS = 60_000;

/** Where the picture is, inside of its piece: the middle, the front and the bottom. */
export interface ScreenFace {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
}

/** The largest one, when there are two. */
export function screenFace(f: Furniture): ScreenFace | null {
  if (NO_SCREENS.test(f.type)) return null;
  const tone = f.type === "projector_screen" ? "white" : "screen";
  let best: ScreenFace | null = null;
  for (const p of furnitureParts(f)) {
    if (p.tone !== tone || p.shape !== "box" || p.w < 0.2 || p.h < 0.12 || p.d > 0.35) continue;
    if (best && best.w * best.h >= p.w * p.h) continue;
    // A small edge stays around the picture.
    const edge = Math.min(0.015, p.w * 0.02);
    best = {
      x: p.x,
      y: p.y + p.d / 2 + 0.004,
      z: p.z + edge,
      w: p.w - 2 * edge,
      h: p.h - 2 * edge,
    };
  }
  return best;
}

export type OnScreen =
  | { readonly kind: "off" }
  | { readonly kind: "camera"; readonly entity: string }
  /** The id of a file on the server. */
  | { readonly kind: "own"; readonly id: string }
  | ({ readonly kind: "player"; readonly color: string | null } & MediaNow);

export interface ShownOnScreen {
  readonly what: OnScreen;
  /** When it has to look again, although no device has changed. */
  readonly until: number | null;
}

/** Whether a rule is true, and until when. */
function holds(
  state: EntityState | undefined,
  entity: string,
  wanted: string,
  now: number,
): number | null {
  if (!state || GONE.test(state.state)) return null;
  if (!/^(event|button|input_button)$/.test(domainOf(entity))) {
    return state.state === wanted ? Infinity : null;
  }
  const until = Date.parse(state.state) + EVENT_MS;
  return until > now ? until : null;
}

function sourceOn(source: string, states: States | null): OnScreen | null {
  if (!source.includes(".")) return { kind: "own", id: source };
  const state = states?.[source];
  if (domainOf(source) === "media_player") {
    if (!isPlaying(state) && state?.state !== "paused") return { kind: "off" };
    const now = mediaNow(state);
    return { kind: "player", color: appColor(now.app ?? now.title), ...now };
  }
  return state && state.state !== "unavailable" ? { kind: "camera", entity: source } : null;
}

const isSource = (entity: string | null): entity is string =>
  entity !== null && (SCREEN_SOURCES as readonly string[]).includes(domainOf(entity));

/** What is there without a rule. */
const usualSource = (f: Furniture): string | null =>
  f.screen?.shows ?? (isSource(f.entity) ? f.entity : null);

/** `null`: nobody has chosen anything, so it is a screen as every other one. */
export function shownOn(f: Furniture, states: States | null, now: number): ShownOnScreen | null {
  const usual = usualSource(f);
  const rules = f.screen?.rules ?? [];
  if (!usual && rules.length === 0) return null;
  for (const { entity, state, shows } of rules) {
    const until = holds(states?.[entity], entity, state, now);
    const what = until === null ? null : sourceOn(shows, states);
    if (what) return { what, until: until === Infinity ? null : until };
  }
  return { what: (usual && sourceOn(usual, states)) || { kind: "off" }, until: null };
}

export interface PlacedScreen {
  readonly piece: Furniture;
  readonly face: ScreenFace;
}

export const screensOf = (floor: Floor): PlacedScreen[] =>
  floor.furniture.flatMap((piece) => {
    if (!usualSource(piece) && !piece.screen?.rules.length) return [];
    const face = screenFace(piece);
    return face ? [{ piece, face }] : [];
  });

const APPS: readonly (readonly [RegExp, string])[] = [
  [/netflix/i, "#b1060f"],
  [/youtube/i, "#d9252a"],
  [/spotify/i, "#1a9c4b"],
  [/disney/i, "#14318a"],
  [/prime|amazon/i, "#1577b8"],
  [/plex/i, "#c98a12"],
  [/\b(hbo|max)\b/i, "#4a2fb0"],
  [/twitch/i, "#7a3fe0"],
  [/kodi/i, "#1b86b5"],
  [/jellyfin/i, "#7d57b8"],
  [/emby/i, "#3f9a41"],
  [/apple/i, "#5a5f68"],
  [/deezer/i, "#8a35d6"],
  [/tidal/i, "#26343f"],
  [/dazn/i, "#4d5a18"],
  [/skyshowtime|paramount/i, "#1450c8"],
];

/** The usual colour of an app, for a screen without a picture. */
export const appColor = (app: string | null): string | null =>
  app === null ? null : (APPS.find(([name]) => name.test(app))?.[1] ?? null);
