/** Asks Home Assistant about an alarm: its past, who it was, and what Alarmo knows. */
import { modeOf, type AlarmMode, type PastState } from "../core/alarm.ts";
import { domainOf } from "../core/device-state.ts";
import type { HomeAssistant } from "./hass.ts";
import { isHidden } from "./rights.ts";

/** The short form in which Home Assistant sends old states. Times are in seconds. */
interface ShortState {
  readonly s: string;
  readonly a?: Record<string, unknown>;
  /** Last updated, and last changed if that was at another time. */
  readonly lu: number;
  readonly lc?: number;
}

/** Old states of some entities, the oldest first. */
export async function loadPast(
  hass: HomeAssistant,
  ids: readonly string[],
  from: number,
  to: number | null,
  withAttributes: boolean,
): Promise<Record<string, PastState[]>> {
  if (ids.length === 0) return {};
  const answer = await hass.callWS<Record<string, ShortState[]>>({
    type: "history/history_during_period",
    start_time: new Date(from).toISOString(),
    ...(to === null ? {} : { end_time: new Date(to).toISOString() }),
    entity_ids: [...ids],
    include_start_time_state: true,
    significant_changes_only: false,
    minimal_response: false,
    no_attributes: !withAttributes,
  });
  return Object.fromEntries(
    Object.entries(answer).map(([id, states]) => [
      id,
      // With all digits: two sensors can notice something within the same millisecond.
      states.map(({ s, a, lu }): PastState => ({
        state: s,
        attributes: a ?? {},
        at: lu * 1000,
      })),
    ]),
  );
}

interface LogEntry {
  /** Seconds. */
  readonly when: number;
  readonly entity_id?: string;
  readonly context_user_id?: string;
}

/** Names of the people behind the users of Home Assistant. Only of those who are a person. */
function userNames(hass: HomeAssistant): Map<string, string> {
  const names = new Map<string, string>();
  for (const [id, state] of Object.entries(hass.states)) {
    const user = state?.attributes["user_id"];
    const name = state?.attributes["friendly_name"];
    if (domainOf(id) === "person" && typeof user === "string" && typeof name === "string") {
      names.set(user, name);
    }
  }
  if (hass.user?.id && hass.user.name && !names.has(hass.user.id)) {
    names.set(hass.user.id, hass.user.name);
  }
  return names;
}

/** Tells who changed the alarm at a time, for changes without a code. */
export async function loadWho(
  hass: HomeAssistant,
  entityId: string,
  from: number,
): Promise<(at: number) => string | null> {
  let entries: readonly LogEntry[];
  try {
    entries = await hass.callWS<LogEntry[]>({
      type: "logbook/get_events",
      start_time: new Date(from).toISOString(),
      entity_ids: [entityId],
    });
  } catch {
    // Somebody can have switched off the logbook. Then the names are missing, and nothing else.
    return () => null;
  }
  const names = userNames(hass);
  const known = entries.flatMap(({ when, context_user_id: user }) => {
    const name = user && names.get(user);
    return name ? [{ at: when * 1000, name }] : [];
  });
  return (at) => known.find((e) => Math.abs(e.at - at) < 1500)?.name ?? null;
}

/** What Alarmo knows more than other alarms. */
export interface Alarmo {
  /** All its panels: one for each area, and one for all of them together. */
  readonly zones: readonly { readonly entityId: string; readonly whole: boolean }[];
  readonly watched: Watched;
}

/** The sensors of an alarm. */
export interface Watched {
  readonly sensors: readonly string[];
  /** Only doors and windows. A motion sensor is on while somebody is at home. */
  readonly doors: readonly string[];
}

const DOORS = new Set(["door", "garage_door", "opening", "window"]);
const MOTION = new Set(["motion", "occupancy", "presence", "moving", "vibration"]);

/** Other alarms do not tell their sensors. Then these are the ones on the plan. */
export function sensorsAmong(hass: HomeAssistant, ids: readonly string[]): Watched {
  const kind = (id: string): string =>
    domainOf(id) === "binary_sensor" ? String(hass.states[id]?.attributes["device_class"]) : "";
  const doors = ids.filter((id) => DOORS.has(kind(id)));
  return { doors, sensors: [...doors, ...ids.filter((id) => MOTION.has(kind(id)))] };
}

export const isAlarmo = (hass: HomeAssistant, entityId: string): boolean =>
  hass.entities?.[entityId]?.platform === "alarmo" ||
  "bypassed_sensors" in (hass.states[entityId]?.attributes ?? {});

interface AlarmoSensor {
  readonly type?: string;
  readonly area?: string | null;
  readonly enabled?: boolean;
  /** "armed_away" */
  readonly modes?: readonly string[];
  readonly always_on?: boolean;
}

/** A sensor of an alarm, and when it sets it off. */
export interface Guard {
  readonly entityId: string;
  readonly modes: readonly AlarmMode[];
  /** Also while the alarm is off, for example smoke. */
  readonly always: boolean;
  /** The part of the home that has its own alarm. */
  readonly zone: string;
}

interface AlarmoAnswers {
  readonly panels: readonly { readonly entity_id: string; readonly area_id: string | number }[];
  /** The sensors of this alarm that are not switched off. */
  readonly used: readonly (readonly [entityId: string, sensor: AlarmoSensor])[];
}

async function askAlarmo(hass: HomeAssistant, entityId: string): Promise<AlarmoAnswers> {
  const [panels, sensors] = await Promise.all([
    hass.callWS<AlarmoAnswers["panels"]>({ type: "alarmo/entities" }),
    hass.callWS<Record<string, AlarmoSensor>>({ type: "alarmo/sensors" }),
  ]);
  // The one for all areas has the area 0.
  const own = panels.find((p) => p.entity_id === entityId)?.area_id;
  const used = Object.entries(sensors).filter(
    ([id, { area, enabled }]) => enabled !== false && (!own || area === own) && !isHidden(hass, id),
  );
  return { panels, used };
}

/** Which sensors set off the alarm in which mode. Null when the alarm does not tell. */
export async function loadGuards(hass: HomeAssistant, entityId: string): Promise<Guard[] | null> {
  if (!isAlarmo(hass, entityId)) return null;
  try {
    const [{ used }, areas] = await Promise.all([
      askAlarmo(hass, entityId),
      hass.callWS<Record<string, { name?: string } | undefined>>({ type: "alarmo/areas" }),
    ]);
    return used.map(([id, { modes, always_on, area }]) => ({
      entityId: id,
      modes: (modes ?? []).flatMap((mode) => modeOf(mode) ?? []),
      always: always_on === true,
      zone: (area && areas[area]?.name) || "",
    }));
  } catch {
    return null;
  }
}

export async function loadAlarmo(hass: HomeAssistant, entityId: string): Promise<Alarmo | null> {
  if (!isAlarmo(hass, entityId)) return null;
  try {
    const { panels, used } = await askAlarmo(hass, entityId);
    return {
      zones: panels
        .map((p) => ({ entityId: p.entity_id, whole: !p.area_id }))
        .sort((a, b) => Number(b.whole) - Number(a.whole)),
      watched: {
        sensors: used.map(([id]) => id),
        doors: used.flatMap(([id, { type }]) => (type === "door" || type === "window" ? [id] : [])),
      },
    };
  } catch {
    // An older or newer Alarmo that works differently. The rest works without it.
    return null;
  }
}
