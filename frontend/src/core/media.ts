/** What a media player plays, and which of its buttons work. */
import { domainOf } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";
import { plannedKind } from "./planned.ts";
import type { Device, Floor } from "./types.ts";

/** Bits of `supported_features`, from the entity model of Home Assistant. */
export const MEDIA = {
  pause: 1,
  seek: 2,
  volumeSet: 4,
  volumeMute: 8,
  previous: 16,
  next: 32,
  turnOn: 128,
  turnOff: 256,
  volumeStep: 1024,
  selectSource: 2048,
  stop: 4096,
  play: 16384,
  shuffle: 32768,
  selectSoundMode: 65536,
  repeat: 262144,
} as const;

export const canDo = (state: EntityState, what: keyof typeof MEDIA): boolean =>
  (Number(state.attributes["supported_features"] ?? 0) & MEDIA[what]) !== 0;

export interface MediaNow {
  readonly title: string | null;
  /** Who sings it, or which episode. */
  readonly detail: string | null;
  readonly app: string | null;
  /** An address as Home Assistant gives it. It still has to be checked. */
  readonly picture: unknown;
}

/** Old titles often stay in the attributes when nothing plays any more. */
const SILENT = new Set(["off", "standby", "idle", "unavailable", "unknown"]);

/** It plays, or is at least on. Not when it only waits. */
export const isPlaying = (state: EntityState | undefined): boolean =>
  state !== undefined && !SILENT.has(state.state) && state.state !== "paused";

const NOTHING: MediaNow = { title: null, detail: null, app: null, picture: null };

export function mediaNow(state: EntityState | undefined): MediaNow {
  if (!state || SILENT.has(state.state)) return NOTHING;
  const { attributes } = state;
  const text = (name: string): string | null => {
    const value = attributes[name];
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
    return typeof value === "string" && value.trim() ? value.trim() : null;
  };
  const app = text("app_name") ?? text("source");
  const picture = attributes["entity_picture_local"] ?? attributes["entity_picture"] ?? null;
  const series = text("media_series_title");
  const title = text("media_title");
  if (series) {
    const [season, episode] = [text("media_season"), text("media_episode")];
    const number = [season && `S${season}`, episode && `E${episode}`].filter(Boolean).join(" ");
    const detail = [number, title === series ? null : title].filter(Boolean).join(" · ");
    return { title: series, detail: detail || null, app, picture };
  }
  const by = text("media_artist") ?? text("media_album_artist") ?? text("media_channel");
  const main = title ?? by ?? app;
  return { title: main, detail: by === main ? null : by, app: app === main ? null : app, picture };
}

const numberOf = (state: EntityState, name: string): number | null => {
  const value = state.attributes[name];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

export const mediaDuration = (state: EntityState): number | null => {
  const seconds = numberOf(state, "media_duration");
  return seconds && seconds > 0 ? seconds : null;
};

/** In seconds. Home Assistant only tells where it was the last time that something changed. */
export function mediaPosition(state: EntityState, now: number): number | null {
  const [duration, position] = [mediaDuration(state), numberOf(state, "media_position")];
  if (duration === null || position === null) return null;
  const since = Date.parse(String(state.attributes["media_position_updated_at"]));
  const gone = state.state === "playing" && since < now ? (now - since) / 1000 : 0;
  return Math.min(duration, Math.max(0, position + gone));
}

/** From 0 to 100. */
export function mediaVolume(state: EntityState): number | null {
  const level = numberOf(state, "volume_level");
  return level === null ? null : Math.round(Math.min(1, Math.max(0, level)) * 100);
}

export function timeText(seconds: number): string {
  const all = Math.floor(seconds);
  const [h, m, s] = [Math.floor(all / 3600), Math.floor(all / 60) % 60, all % 60];
  const two = (value: number): string => String(value).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

const PIECE = "piece:";

/** The piece of furniture that a button of `linkedPlayers` belongs to. */
export const pieceOfPlayer = (deviceId: string): string | null =>
  deviceId.startsWith(PIECE) ? deviceId.slice(PIECE.length) : null;

const shown = new WeakMap<Floor, { linked: readonly Device[]; all: readonly Device[] }>();

function find(floor: Floor): { linked: readonly Device[]; all: readonly Device[] } {
  let found = shown.get(floor);
  if (!found) {
    const real = floor.devices.filter((d) => !plannedKind(d.entity_id));
    const placed = new Set(real.map((d) => d.entity_id));
    const linked = floor.furniture.flatMap((f): Device[] => {
      const { entity } = f;
      if (!entity || domainOf(entity) !== "media_player" || placed.has(entity)) return [];
      placed.add(entity);
      return [
        {
          id: `${PIECE}${f.id}`,
          entity_id: entity,
          x: f.x,
          y: f.y,
          z: f.z + f.h,
          display: "auto",
          label: null,
          tap_action: null,
          hold_action: null,
          thresholds: null,
          color_on: null,
          color_off: null,
          outline_on: null,
          outline_off: null,
          period: null,
          light: null,
          camera: null,
        },
      ];
    });
    found = {
      linked,
      all:
        linked.length || real.length < floor.devices.length ? [...real, ...linked] : floor.devices,
    };
    shown.set(floor, found);
  }
  return found;
}

/** The player of a television or a speaker. The furniture is its place on the plan. */
export const linkedPlayers = (floor: Floor): readonly Device[] => find(floor).linked;

/** All devices with a button on the plan, without the planned ones. */
export const shownDevices = (floor: Floor): readonly Device[] => find(floor).all;
