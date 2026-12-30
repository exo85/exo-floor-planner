/** Who is where, which rooms are in use, and what happened there before. */
import type { PastState } from "./alarm.ts";
import { problemOf, type Problem } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";

const NOTICES = new Set(["motion", "occupancy", "presence"]);

/** A sensor that notices people. */
export const isPresence = (state: EntityState | undefined): boolean =>
  state !== undefined &&
  state.entity_id.startsWith("binary_sensor.") &&
  NOTICES.has(String(state.attributes["device_class"]));

// ---------------------------------------------------------------------------------------
// Where somebody is

export interface NamedRoom {
  readonly key: string;
  readonly name: string;
  readonly areaId: string | null;
  readonly areaName: string | null;
}

/** "Living Room", "living_room" and "Living-room" are the same. */
const plain = (text: string): string =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

/** Finds the room that a sensor means. Null when there is none, or when it could be several. */
export function roomFinder(rooms: readonly NamedRoom[]): (text: string) => string | null {
  const byArea = new Map<string, string>();
  const byName = new Map<string, string | null>();
  for (const { key, name, areaId, areaName } of rooms) {
    for (const area of [areaId, areaName]) {
      const word = plain(area ?? "");
      // Several rooms in one area: the first one stands for all of them.
      if (word && !byArea.has(word)) byArea.set(word, key);
    }
    const word = plain(name);
    if (word) byName.set(word, byName.has(word) ? null : key);
  }
  return (text) => byArea.get(plain(text)) ?? byName.get(plain(text)) ?? null;
}

export interface Whereabouts {
  /** `home`: at home, but nobody knows in which room. */
  readonly status: "room" | "home" | "away" | "zone" | Problem;
  readonly room: string | null;
  /** Another place that Home Assistant knows, such as "Work". */
  readonly zone: string | null;
  /** Milliseconds. */
  readonly since: number | null;
}

const changed = (state: EntityState | undefined): number =>
  Date.parse(state?.last_changed ?? "") || 0;

export function whereIs(
  person: EntityState | undefined,
  sensor: EntityState | undefined,
  roomOf: (text: string) => string | null,
): Whereabouts {
  const problem = problemOf(person);
  const at = { room: null, zone: null, since: changed(person) || null };
  // An old sensor can still name a room when its person has left.
  if (!problem && person!.state === "not_home") return { ...at, status: "away" };
  if (!problem && person!.state !== "home") {
    return { ...at, status: "zone", zone: person!.state };
  }
  const room = sensor && !problemOf(sensor) ? roomOf(sensor.state) : null;
  if (room) {
    const since = Math.max(changed(sensor), problem ? 0 : changed(person));
    return { status: "room", room, zone: null, since: since || null };
  }
  return { ...at, status: problem ?? "home" };
}

/** The first letters of the first and the last name. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const ends = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words;
  return ends.map((w) => [...w][0]!.toUpperCase()).join("") || "?";
}

// ---------------------------------------------------------------------------------------
// History

/** A time in which somebody was there, or in which no sensor of the room gave an answer. */
export interface Span {
  readonly from: number;
  readonly to: number;
  readonly isOn: boolean;
}

/** What the sensors of a room noticed together, the oldest first. Quiet times are left out. */
export function spansOf(
  sensors: readonly (readonly PastState[])[],
  from: number,
  to: number,
): Span[] {
  const times = new Set([from]);
  for (const past of sensors) {
    for (const { at } of past) if (at > from && at < to) times.add(at);
  }
  const next = sensors.map(() => 0);
  const spans: Span[] = [];
  const sorted = [...times].sort((a, b) => a - b);
  sorted.forEach((start, i) => {
    const end = sorted[i + 1] ?? to;
    const now = sensors.map((past, k) => {
      while (next[k]! < past.length && past[next[k]!]!.at <= start) next[k]!++;
      return past[next[k]! - 1]?.state ?? "unknown";
    });
    const isOn = now.includes("on");
    if (!isOn && now.some((s) => s !== "unknown" && s !== "unavailable")) return;
    const last = spans[spans.length - 1];
    if (last && last.to === start && last.isOn === isOn) {
      spans[spans.length - 1] = { ...last, to: end };
    } else spans.push({ from: start, to: end, isOn });
  });
  return spans;
}

/** When somebody was noticed last. Null: not in this time. */
export const lastMovement = (spans: readonly Span[]): number | null =>
  spans.reduce<number | null>((last, s) => (s.isOn ? s.to : last), null);

/** Visits instead of single movements: breaks up to this long do not count. */
export function joinSpans(spans: readonly Span[], gap: number): Span[] {
  const joined: Span[] = [];
  for (const span of spans) {
    if (!span.isOn) continue;
    const last = joined[joined.length - 1];
    if (last && span.from - last.to <= gap) joined[joined.length - 1] = { ...last, to: span.to };
    else joined.push(span);
  }
  return joined;
}
