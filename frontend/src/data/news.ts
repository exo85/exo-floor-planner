/** Asks Home Assistant what happened, and which devices need somebody. */
import { domainOf, problemOf } from "../core/device-state.ts";
import { placesIn, type PlaceInHome } from "../core/find.ts";
import { isWatched, lastAway, lowBattery, newsOf, type Away, type News } from "../core/news.ts";
import type { Plan } from "../core/types.ts";
import { loadPast } from "./alarm.ts";
import type { HomeAssistant } from "./hass.ts";

export const DAY = 24 * 60 * 60_000;
/** Home Assistant usually remembers 10 days. */
const REMEMBERED = 14 * DAY;

/** The person that belongs to whoever looks at the plan. */
export const ownPerson = (hass: HomeAssistant): string | null =>
  Object.keys(hass.states).find(
    (id) =>
      domainOf(id) === "person" &&
      !!hass.user?.id &&
      hass.states[id]!.attributes["user_id"] === hass.user.id,
  ) ?? null;

export async function loadAway(hass: HomeAssistant, person: string): Promise<Away | null> {
  const now = Date.now();
  const past = await loadPast(hass, [person], now - REMEMBERED, null, false);
  return lastAway(past[person] ?? []);
}

/** What is on the plan, the people, and the alarm. */
export function watched(hass: HomeAssistant, plan: Plan, withPeople: boolean): string[] {
  const ids = new Set(placesIn(plan).flatMap((p) => p.entity ?? []));
  if (plan.alarm_entity) ids.add(plan.alarm_entity);
  if (withPeople) {
    for (const id in hass.states) if (domainOf(id) === "person") ids.add(id);
  }
  return [...ids].filter((id) => isWatched(hass.states[id]));
}

/** The newest first. */
export async function loadNews(
  hass: HomeAssistant,
  ids: readonly string[],
  from: number,
  to: number | null,
): Promise<News[]> {
  const past = await loadPast(hass, ids, from, to, false);
  return ids
    .flatMap((id) => {
      const state = hass.states[id];
      return state ? newsOf(state, past[id] ?? [], from, to ?? Date.now()) : [];
    })
    .sort((a, b) => b.at - a.at);
}

export interface Trouble {
  readonly place: PlaceInHome;
  readonly kind: "battery" | "offline" | "gone";
  readonly level: number | "low" | null;
  /** When it was heard of for the last time. */
  readonly since: string | null;
}

/** Low batteries, and what cannot be reached, for the devices on the plan. Each device once. */
export function troubles(hass: HomeAssistant, plan: Plan): Trouble[] {
  const places = placesIn(plan).filter((p) => p.entity);
  const found = new Map<string, Trouble>();
  const wanted = new Map<string, PlaceInHome>();
  for (const place of places) {
    const id = place.entity!;
    const state = hass.states[id];
    const device = hass.entities?.[id]?.device_id ?? id;
    const problem = problemOf(state);
    if ((problem === "missing" || problem === "unavailable") && !found.has(`off:${device}`)) {
      const kind = problem === "missing" ? "gone" : "offline";
      const since = state?.last_changed ?? null;
      found.set(`off:${device}`, { place, kind, level: null, since });
    }
    if (!wanted.has(device)) wanted.set(device, place);
  }
  const check = (id: string, device: string): void => {
    const place = wanted.get(device);
    const level = place ? lowBattery(hass.states[id]) : null;
    const known = found.get(`low:${device}`)?.level;
    if (!place || level === null) return;
    // A number says more than "low", and the lowest one counts.
    if (typeof known === "number" && (level === "low" || level >= known)) return;
    found.set(`low:${device}`, { place, kind: "battery", level, since: null });
  };
  for (const [id, entry] of Object.entries(hass.entities ?? {})) check(id, entry.device_id ?? id);
  const rank = ({ kind, level }: Trouble): number =>
    kind !== "battery" ? -1 : typeof level === "number" ? level : 0;
  return [...found.values()].sort((a, b) => rank(a) - rank(b));
}
