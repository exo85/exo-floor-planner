/**
 * The work at home that a piece of furniture tells about: when bins go out, post in the letterbox,
 * thirsty plants, and how long a machine still needs.
 */
import { domainOf, type States } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";
import { furnitureType } from "./furniture.ts";
import type { Chore, Floor, Furniture } from "./types.ts";

export type ChoreKind = "waste" | "mail" | "plant" | "machine";

const KINDS: Readonly<Record<string, ChoreKind>> = Object.fromEntries(
  Object.entries({
    waste: "waste_bins bin_shelter bin waste_sorter compost_bin",
    mail: "mailbox parcel_box",
    // Those in the garden have a group of their own.
    plant:
      "plant small_plant palm cactus monstera snake_plant bamboo_plant bonsai plant_stand " +
      "hanging_plant raised_bed vegetable_patch lit_planter planter flower_pot flower_bed",
    machine:
      "washing_machine tumble_dryer washer_dryer dishwasher stove oven_counter oven_tower " +
      "range_cooker cast_iron_cooker microwave air_fryer coffee_machine own_kitchen printer_3d",
  }).flatMap(([kind, types]) => types.split(" ").map((type) => [type, kind as ChoreKind])),
);

export const choreKind = (type: string): ChoreKind | null =>
  KINDS[type] ?? (furnitureType(type)?.group === "plants" ? "plant" : null);

/** Bins are announced one day before, and most plants want water below this. */
export const USUAL_LIMIT: Readonly<Record<ChoreKind, number>> = {
  waste: 1,
  plant: 20,
  mail: 0,
  machine: 0,
};

export type ChoreWords = "today" | "tomorrow" | "days" | "mail" | "dry" | "left" | "done";

export interface ChoreNote {
  readonly kind: ChoreKind;
  readonly entity: string;
  /** Which bin it is, if somebody said so, or the calendar does. */
  readonly name: string | null;
  readonly color: string | null;
  readonly say: ChoreWords;
  /** Days, letters, percent or minutes. */
  readonly count: number;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Nobody wants to read the next morning that the washing is ready. */
const DONE_FOR = 60 * MINUTE;
const DONE = /^(done|finished|complete|completed|ended|end)$/i;
const MINUTES: Readonly<Record<string, number>> = {
  s: 1 / 60,
  sec: 1 / 60,
  min: 1,
  m: 1,
  h: 60,
  hr: 60,
};

type Said = readonly [say: ChoreWords, count: number, name?: string | null];

const numberOf = (value: unknown): number | null => {
  const text = String(value ?? "").trim();
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
};

/** A day, or a moment, where the browser is. A day alone would otherwise be a moment in London. */
function timeOf(value: unknown): number | null {
  const [, day, rest] = /^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d.*))?$/.exec(String(value)) ?? [];
  if (!day) return null;
  const time = Date.parse(`${day}T${rest ?? "00:00"}`);
  return Number.isNaN(time) ? null : time;
}

function daysUntil(time: number, now: number): number {
  const midnight = (at: number): number => new Date(at).setHours(0, 0, 0, 0);
  // Two days of a year do not have 24 hours.
  return Math.round((midnight(time) - midnight(now)) / DAY);
}

function waste({ entity_id, state, attributes }: EntityState, now: number): Said | null {
  const isCalendar = domainOf(entity_id) === "calendar";
  const time = timeOf(isCalendar ? attributes["start_time"] : state);
  let days = time === null ? null : daysUntil(time, now);
  if (isCalendar && state === "on") days = 0;
  days ??= numberOf(attributes["daysTo"]) ?? numberOf(state);
  if (days === null || days < 0) return null;
  const { message } = attributes;
  const name = isCalendar && typeof message === "string" ? message : null;
  return [days === 0 ? "today" : days === 1 ? "tomorrow" : "days", days, name];
}

function mail({ state }: EntityState): Said | null {
  const count = state === "on" ? 1 : (numberOf(state) ?? 0);
  return count > 0 ? ["mail", count] : null;
}

function plant({ entity_id, state, attributes }: EntityState, limit: number): Said | null {
  const domain = domainOf(entity_id);
  if (domain === "plant") {
    const why = String(attributes["problem"] ?? "moisture low");
    return state === "problem" && why.includes("moisture low") ? ["dry", 0] : null;
  }
  if (domain === "binary_sensor") {
    const dry = attributes["device_class"] === "moisture" ? "off" : "on";
    return state === dry ? ["dry", 0] : null;
  }
  const moisture = numberOf(state);
  return moisture !== null && moisture < limit ? ["dry", Math.round(moisture)] : null;
}

/** "1:05" are hours and minutes, "0:41:30" also has seconds. */
function lengthOf(text: unknown): number | null {
  const [, h, m, s = 0] = /^(\d+):(\d\d)(?::(\d\d))?$/.exec(String(text)) ?? [];
  return h && m ? Number(h) * 60 + Number(m) + Number(s) / 60 : null;
}

function machine({ entity_id, state, attributes }: EntityState, now: number): Said | null {
  if (DONE.test(state)) return ["done", 0];
  const isTimer = domainOf(entity_id) === "timer";
  if (isTimer && state === "idle") return null;
  const end = timeOf(isTimer ? attributes["finishes_at"] : state);
  let minutes: number | null;
  if (end !== null && !(isTimer && state === "paused")) {
    if (end <= now) return now - end < DONE_FOR ? ["done", 0] : null;
    minutes = (end - now) / MINUTE;
  } else {
    const unit = MINUTES[String(attributes["unit_of_measurement"])];
    const count = numberOf(state);
    minutes = isTimer
      ? lengthOf(attributes["remaining"])
      : unit && count !== null
        ? count * unit
        : lengthOf(state);
  }
  return minutes !== null && minutes > 0 && minutes <= DAY / MINUTE
    ? ["left", Math.ceil(minutes)]
    : null;
}

/** What a piece says right now. What comes first is first. */
export function choreNotes(
  { type, chores }: Pick<Furniture, "type" | "chores">,
  states: States,
  now: number,
): ChoreNote[] {
  const kind = chores.length > 0 ? choreKind(type) : null;
  if (!kind) return [];
  const said = ({ entity, name, color, limit }: Chore): ChoreNote[] => {
    const state = states[entity];
    if (!state) return [];
    const most = limit ?? USUAL_LIMIT[kind];
    const found =
      kind === "waste"
        ? waste(state, now)
        : kind === "mail"
          ? mail(state)
          : kind === "plant"
            ? plant(state, most)
            : machine(state, now);
    if (!found || (kind === "waste" && found[1] > most)) return [];
    const [say, count, usual = null] = found;
    return [{ kind, entity, name: name || usual, color, say, count }];
  };
  const notes = chores.flatMap(said);
  return kind === "waste" ? notes.sort((a, b) => a.count - b.count) : notes;
}

/** Changes when somebody would read something else. */
export const sayAll = (notes: readonly ChoreNote[]): string => JSON.stringify(notes);

export interface PieceChores {
  readonly piece: Furniture;
  readonly notes: readonly ChoreNote[];
}

/** All furniture on a floor that has something to say. */
export const choresOn = (floor: Floor, states: States, now: number): PieceChores[] =>
  floor.furniture.flatMap((piece) => {
    const notes = choreNotes(piece, states, now);
    return notes.length > 0 ? [{ piece, notes }] : [];
  });
