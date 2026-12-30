/** "What happened": turns old states of doors, locks, people and so on into what one wants to read. */
import type { PastState } from "./alarm.ts";
import { domainOf } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";

export type NewsKind =
  | "opened"
  | "unlocked"
  | "jammed"
  | "motion"
  | "danger"
  | "arrived"
  | "left"
  | "armed"
  | "disarmed"
  | "alarm";

export interface News {
  readonly kind: NewsKind;
  readonly entity: string;
  readonly at: number;
  /** Null while it goes on, and for what has no duration. */
  readonly end: number | null;
  /** How often: movements close together are one. */
  readonly count: number;
}

/** Something that lasts, and the states in which it does. */
interface Lasting {
  readonly kind: NewsKind;
  readonly states: readonly string[];
}

const ON = ["on"];
const BINARY: Readonly<Record<string, NewsKind>> = {
  door: "opened",
  window: "opened",
  opening: "opened",
  garage_door: "opened",
  motion: "motion",
  occupancy: "motion",
  presence: "motion",
  moving: "motion",
  smoke: "danger",
  heat: "danger",
  gas: "danger",
  carbon_monoxide: "danger",
  moisture: "danger",
};
const WAYS_IN = new Set(["garage", "gate", "door"]);
const OPEN = ["opening", "open", "closing"];

/** Movements with less time between them are one. */
const SAME_MOVEMENT = 10 * 60_000;

function lastingOf({ entity_id: id, attributes }: EntityState): readonly Lasting[] {
  const kind = String(attributes["device_class"]);
  switch (domainOf(id)) {
    case "binary_sensor":
      return BINARY[kind] ? [{ kind: BINARY[kind], states: ON }] : [];
    case "cover":
      return WAYS_IN.has(kind) ? [{ kind: "opened", states: OPEN }] : [];
    case "lock":
      return [
        { kind: "unlocked", states: ["unlocked", "open", "opening", "locking"] },
        { kind: "jammed", states: ["jammed"] },
      ];
    default:
      return [];
  }
}

/** Whether the past of an entity is worth asking for. */
export const isWatched = (state: EntityState | undefined): boolean =>
  !!state &&
  (/^(person|alarm_control_panel)\./.test(state.entity_id) || lastingOf(state).length > 0);

/** While the connection is lost, nobody knows anything new. */
const sure = (past: readonly PastState[]): PastState[] =>
  past.filter(({ state }) => state !== "unavailable" && state !== "unknown");

/** What an entity did between two times, the oldest first. */
export function newsOf(
  entity: EntityState,
  past: readonly PastState[],
  from: number,
  to: number,
): News[] {
  const id = entity.entity_id;
  const states = sure(past);
  const once = (kind: NewsKind, at: number): News => ({
    kind,
    entity: id,
    at,
    end: null,
    count: 1,
  });
  let news: News[];
  if (domainOf(id) === "person") {
    news = states.flatMap(({ state, at }, i) => {
      const before = states[i - 1]?.state;
      if (before === undefined || (before === "home") === (state === "home")) return [];
      return [once(state === "home" ? "arrived" : "left", at)];
    });
  } else if (domainOf(id) === "alarm_control_panel") {
    const kindOf = (state: string): NewsKind | null =>
      state === "triggered"
        ? "alarm"
        : state === "disarmed"
          ? "disarmed"
          : state.startsWith("armed_")
            ? "armed"
            : null;
    let last: NewsKind | null = null;
    news = states.flatMap(({ state, at }, i) => {
      const kind = kindOf(state);
      if (!kind || kind === last) return [];
      last = kind;
      return i === 0 ? [] : [once(kind, at)];
    });
  } else news = lastingOf(entity).flatMap((lasting) => spans(id, lasting, states));
  return news.filter((n) => n.at >= from && n.at <= to).sort((a, b) => a.at - b.at);
}

function spans(entity: string, { kind, states }: Lasting, past: readonly PastState[]): News[] {
  const found: News[] = [];
  let start: number | null = null;
  const add = (at: number, end: number | null): void => {
    const last = found[found.length - 1];
    if (kind === "motion" && last?.end && at - last.end < SAME_MOVEMENT) {
      found[found.length - 1] = { ...last, end, count: last.count + 1 };
    } else found.push({ kind, entity, at, end, count: 1 });
  };
  past.forEach(({ state, at }, i) => {
    const goesOn = states.includes(state);
    if (goesOn && start === null) start = i === 0 ? -Infinity : at;
    else if (!goesOn && start !== null) {
      add(start, at);
      start = null;
    }
  });
  if (start !== null) add(start, null);
  return found;
}

export interface Away {
  readonly from: number;
  /** Null: still away. */
  readonly to: number | null;
}

/** The last time that somebody was not at home. */
export function lastAway(past: readonly PastState[]): Away | null {
  const states = sure(past);
  let away: Away | null = null;
  let isAway = false;
  for (const { state, at } of states) {
    if (state !== "home" && !isAway) away = { from: at, to: null };
    else if (state === "home" && isAway) away = { from: away!.from, to: at };
    isAway = state !== "home";
  }
  return away;
}

const LOW = 20;

/** Percent, or "low" when it does not say how much. Null when it is fine or not known. */
export function lowBattery(state: EntityState | undefined): number | "low" | null {
  if (!state) return null;
  const { attributes, entity_id: id } = state;
  const isBattery = attributes["device_class"] === "battery";
  if (isBattery && domainOf(id) === "binary_sensor") return state.state === "on" ? "low" : null;
  const level = isBattery ? Number.parseFloat(state.state) : attributes["battery_level"];
  return typeof level === "number" && level <= LOW ? level : null;
}
