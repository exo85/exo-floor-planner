/**
 * What an alarm panel says, in words that a plan can use. Works with every alarm of Home
 * Assistant. Alarmo tells more: which sensors are open, which one it was, and who it was.
 */
import { problemOf, type Problem, type States } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";

export const ALARM_MODES = ["away", "home", "night", "vacation", "custom"] as const;
export type AlarmMode = (typeof ALARM_MODES)[number];

/** Bits of `supported_features`. */
const FEATURES: Readonly<Record<AlarmMode, number>> = {
  home: 1,
  away: 2,
  night: 4,
  custom: 16,
  vacation: 32,
};

/** `armed_custom_bypass` is what Home Assistant calls "custom". */
export const modeOf = (state: string): AlarmMode | null => {
  const name = /^armed_(\w+)$/.exec(state)?.[1];
  const mode = name === "custom_bypass" ? "custom" : name;
  return ALARM_MODES.find((m) => m === mode) ?? null;
};
export const armService = (mode: AlarmMode): string =>
  `alarm_arm_${mode === "custom" ? "custom_bypass" : mode}`;

export type AlarmPhase = "disarmed" | "arming" | "armed" | "pending" | "triggered";

const phaseOf = (state: string): AlarmPhase | null => {
  if (modeOf(state)) return "armed";
  if (state === "disarming") return "disarmed";
  return state === "disarmed" || state === "arming" || state === "pending" || state === "triggered"
    ? state
    : null;
};

export interface Alarm {
  readonly entityId: string;
  /** Null when Home Assistant does not know: see `problem`. */
  readonly phase: AlarmPhase | null;
  readonly problem: Problem | null;
  /** The mode that it has, or gets when nobody stops it. */
  readonly mode: AlarmMode | null;
  /** What people can choose. */
  readonly modes: readonly AlarmMode[];
  /** How a code looks, or null when it needs none. */
  readonly code: "number" | "text" | null;
  /** Some alarms only want the code for disarming. */
  readonly codeToArm: boolean;
  /** Sensors that stopped the arming, or that set off the alarm. */
  readonly sensors: readonly string[];
  /** Sensors that are left out until it is disarmed. */
  readonly bypassed: readonly string[];
  readonly changedBy: string | null;
  /** Milliseconds, like `Date.now()`. */
  readonly since: number;
  /** When the time to leave or to disarm is over. */
  readonly until: number | null;
}

/** A dictionary, a list, or nothing: Alarmo uses all of them. */
function idsIn(value: unknown): string[] {
  const list = Array.isArray(value)
    ? value
    : typeof value === "object" && value !== null
      ? Object.keys(value)
      : [];
  return list.filter((id): id is string => typeof id === "string" && /^\w+\.\w+$/.test(id));
}

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

export function alarmOf(entityId: string, states: States): Alarm {
  const state = states[entityId];
  const attributes: EntityState["attributes"] = state?.attributes ?? {};
  const phase = state ? phaseOf(state.state) : null;
  const features = Number(attributes["supported_features"] ?? 0);
  const format = attributes["code_format"];
  const since = Date.parse(state?.last_changed ?? "") || 0;
  const delay = Number(attributes["delay"]);
  const waits = phase === "arming" || phase === "pending";
  const next = attributes["arm_mode"] ?? attributes["next_state"];
  return {
    entityId,
    phase,
    problem: phase ? null : (problemOf(state) ?? "unknown"),
    mode: (state && modeOf(state.state)) ?? (typeof next === "string" ? modeOf(next) : null),
    modes: ALARM_MODES.filter((mode) => (features & FEATURES[mode]) !== 0),
    code: format === "number" || format === "text" ? format : null,
    codeToArm: attributes["code_arm_required"] !== false,
    sensors: idsIn(attributes["open_sensors"]),
    bypassed: idsIn(attributes["bypassed_sensors"]),
    changedBy: text(attributes["changed_by"]),
    since,
    until: waits && since > 0 && delay > 0 ? since + delay * 1000 : null,
  };
}

/** It did not arm, because something is open. Alarmo keeps that until the next try. */
export const couldNotArm = (alarm: Alarm): boolean =>
  alarm.phase === "disarmed" && alarm.sensors.length > 0;

// ---------------------------------------------------------------------------------------
// What happened

/** One state of the past, from the history of Home Assistant. */
export interface PastState {
  readonly state: string;
  readonly attributes: Readonly<Record<string, unknown>>;
  /** Milliseconds. */
  readonly at: number;
}

/** Times come from another computer, some of them with more digits. */
const ROUNDED_MS = 2;

/** A live state and its record have the same time, but the live one ends at the millisecond. */
export const isSameTime = (a: number, b: number): boolean => Math.abs(a - b) <= ROUNDED_MS;

/**
 * Old states from the disk of Home Assistant, and what happened since they were written.
 * With `from`, the first one is the state at that time. The disk is some seconds late, so what
 * one saw oneself before that time is right.
 */
export function withLive(
  recorded: readonly PastState[],
  live: readonly PastState[] = [],
  from?: number,
): PastState[] {
  const last = recorded[recorded.length - 1]?.at ?? 0;
  const all = [...recorded, ...live.filter((p) => p.at > last + ROUNDED_MS)];
  const first = recorded[0];
  if (first && from !== undefined && isSameTime(first.at, from)) {
    for (const p of live) if (p.at <= from + ROUNDED_MS) all[0] = { ...p, at: first.at };
  }
  return all;
}

export type AlarmEventKind =
  /** Armed, with its mode. */
  | "armed"
  | "disarmed"
  /** Something was open. */
  | "failed"
  /** Disarmed while people still had time to leave. */
  | "stopped"
  /** Somebody came in, and disarmed it in time. */
  | "entered"
  | "alarm";

export interface AlarmEvent {
  readonly kind: AlarmEventKind;
  readonly at: number;
  /** For an alarm, and for somebody who came in: when it was over. Null if it still goes on. */
  readonly end: number | null;
  readonly mode: AlarmMode | null;
  /** What was open, or what set it off. */
  readonly sensors: readonly string[];
  readonly by: string | null;
}

/**
 * Turns the states of an alarm into what a person wants to read, the newest first. `who`
 * finds out who pressed the button when nobody typed a code.
 */
export function alarmEvents(
  past: readonly PastState[],
  who: (at: number) => string | null = () => null,
): AlarmEvent[] {
  const events: AlarmEvent[] = [];
  /** Somebody came in or the alarm goes off, and it is not over yet. */
  let open: { at: number; sensors: string[]; alarm: boolean; mode: AlarmMode | null } | null = null;
  let before: PastState | null = null;

  const byOf = (p: PastState): string | null => text(p.attributes["changed_by"]) ?? who(p.at);
  const close = (end: number | null, by: string | null): void => {
    if (!open) return;
    const { at, sensors, alarm, mode } = open;
    events.push({ kind: alarm ? "alarm" : "entered", at, end, mode, sensors, by });
    open = null;
  };

  for (const p of past) {
    const phase = phaseOf(p.state);
    // Home Assistant was starting. What comes next is no new event.
    if (!phase) continue;
    const was = before ? phaseOf(before.state) : null;
    const sensors = idsIn(p.attributes["open_sensors"]);
    const mode = modeOf(p.state);

    if (phase === "pending" || phase === "triggered") {
      open ??= { at: p.at, sensors: [], alarm: false, mode: before ? modeOf(before.state) : null };
      open.alarm ||= phase === "triggered";
      for (const id of sensors) if (!open.sensors.includes(id)) open.sensors.push(id);
    } else if (phase === "disarmed") {
      if (open) close(p.at, byOf(p));
      else if (was === "disarmed" || was === "arming") {
        const known = before ? idsIn(before.attributes["open_sensors"]) : [];
        if (sensors.length > 0 && (was === "arming" || sensors.join() !== known.join())) {
          const wanted = before?.attributes["arm_mode"];
          events.push({
            kind: "failed",
            at: p.at,
            end: null,
            mode: typeof wanted === "string" ? modeOf(wanted) : null,
            sensors,
            by: byOf(p),
          });
        } else if (was === "arming") {
          events.push({
            kind: "stopped",
            at: p.at,
            end: null,
            mode: null,
            sensors: [],
            by: byOf(p),
          });
        }
      } else if (was === "armed") {
        events.push({
          kind: "disarmed",
          at: p.at,
          end: null,
          mode: null,
          sensors: [],
          by: byOf(p),
        });
      }
    } else if (phase === "armed") {
      if (open) close(p.at, null);
      else if (was && (was !== "armed" || (before && modeOf(before.state) !== mode))) {
        // The one who armed it did so before the time to leave.
        const by = was === "arming" && before ? (byOf(before) ?? byOf(p)) : byOf(p);
        const bypassed = idsIn(p.attributes["bypassed_sensors"]);
        events.push({ kind: "armed", at: p.at, end: null, mode, sensors: bypassed, by });
      }
    }
    before = p;
  }
  close(null, null);
  // What happened later comes first, also within the same millisecond.
  return events.reverse().sort((a, b) => b.at - a.at);
}

/** One thing that a sensor noticed. */
export interface Step {
  readonly entityId: string;
  readonly at: number;
  /** The same sensor keeps its number. */
  readonly number: number;
}

const NOTICES = new Set(["on", "open", "opening", "unlocked"]);
/** The same sensor again within this time is still the same. */
const SAME_MS = 20_000;

/** What sensors noticed a little before the alarm also belongs to it. */
const BEFORE_MS = 60_000;
/** An alarm that nobody ended: what came later is another story. */
const LONGEST_MS = 60 * 60 * 1000;

/** When to look at the sensors for an alarm. `events` are all events, the newest first. */
export function timeOfWay(
  event: AlarmEvent,
  events: readonly AlarmEvent[],
  now: number,
): { from: number; to: number } {
  // Whoever opened a window before it was armed lives there. The same goes for whoever walks
  // around after it was disarmed.
  const before = events.find((e) => e.at < event.at);
  return {
    from: Math.max(event.at - BEFORE_MS, before ? (before.end ?? before.at) : 0),
    to: Math.min(event.at + LONGEST_MS, event.end ?? now),
  };
}

/** The way through the home: what the sensors noticed, in this order. */
export function stepsOf(
  histories: Readonly<Record<string, readonly PastState[]>>,
  from: number,
  to: number,
): Step[] {
  const all = Object.entries(histories).flatMap(([entityId, past]) =>
    past.flatMap((p, i) => {
      const was = past[i - 1];
      const starts = NOTICES.has(p.state) && (!was || !NOTICES.has(was.state));
      // Home Assistant also tells the state at `from`. What was open then did not start then.
      const inTime = p.at > from + ROUNDED_MS && p.at <= to + ROUNDED_MS;
      return starts && inTime ? [{ entityId, at: p.at }] : [];
    }),
  );
  all.sort((a, b) => a.at - b.at);
  const numbers = new Map<string, number>();
  const last = new Map<string, number>();
  return all.flatMap(({ entityId, at }): Step[] => {
    const before = last.get(entityId);
    last.set(entityId, at);
    if (before !== undefined && at - before < SAME_MS) return [];
    const number = numbers.get(entityId) ?? numbers.size + 1;
    numbers.set(entityId, number);
    return [{ entityId, at, number }];
  });
}
