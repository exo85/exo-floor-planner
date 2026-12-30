/** Presets: a look of the plan with a name, that somebody chooses or that appears by itself. */
import { alarmOf } from "./alarm.ts";
import { domainOf, isRisky, problemOf, type States } from "./device-state.ts";
import { sunIsDown } from "./sun.ts";
import type { Plan, Preset, PresetIcon, PresetMoment } from "./types.ts";
import { everybodyIsAway } from "./warnings.ts";

/** What a card can do with them: a `button` (standard), `hidden`, or the id of the first one. */
export type PresetOption = "button" | "hidden" | (string & {});

export const newPreset = (id: string, name: string, icon: PresetIcon = "star"): Preset => ({
  id,
  name,
  icon,
  theme: null,
  daytime: null,
  view: null,
  layer: null,
  devices: true,
  names: true,
  run: null,
  when: null,
  when_entity: null,
  when_state: "on",
  from: "22:00",
  to: "06:00",
});

/** The most special moment first: a holiday is more than a night. */
const ORDER: readonly PresetMoment[] = ["armed", "entity", "away", "time", "night", "day"];

const minutesOf = (time: string): number => {
  const [hours, minutes] = time.split(":");
  return Number(hours) * 60 + Number(minutes);
};

function isTime({ from, to }: Preset, now: number): boolean {
  const [start, end] = [minutesOf(from), minutesOf(to)];
  return start <= end ? now >= start && now < end : now >= start || now < end;
}

function isNow(preset: Preset, plan: Plan, states: States, minutes: number): boolean {
  switch (preset.when) {
    case "day":
      return sunIsDown(states) === false;
    case "night":
      return sunIsDown(states) === true;
    case "time":
      return isTime(preset, minutes);
    case "away":
      return everybodyIsAway(states);
    case "armed": {
      const phase = plan.alarm_entity ? alarmOf(plan.alarm_entity, states).phase : null;
      return phase === "armed" || phase === "pending" || phase === "triggered";
    }
    case "entity": {
      const state = preset.when_entity ? states[preset.when_entity] : undefined;
      return !problemOf(state) && state!.state === preset.when_state;
    }
    case null:
      return false;
  }
}

/** @param minutes since midnight, at home */
export function presetNow(plan: Plan, states: States, minutes: number): Preset | null {
  for (const when of ORDER) {
    const found = plan.presets.find((p) => p.when === when && isNow(p, plan, states, minutes));
    if (found) return found;
  }
  return null;
}

/** @param choice the id of a preset, `none`, or `auto` for the one that appears by itself */
export function choosePreset(
  plan: Plan,
  choice: string | null,
  states: States,
  minutes: number,
): Preset | null {
  if (choice === "none") return null;
  return plan.presets.find((p) => p.id === choice) ?? presetNow(plan, states, minutes);
}

/** Minutes until a preset can begin or end because of the time. Null when none has a time. */
export function toNextTime(plan: Plan, minutes: number): number | null {
  const waits = plan.presets
    .flatMap((p) => (p.when === "time" ? [p.from, p.to] : []))
    .map((time) => (minutesOf(time) - minutes + 1440) % 1440 || 1440);
  return waits.length > 0 ? Math.min(...waits) : null;
}

/** What needs a question before a scene or script starts. Nobody can see what a script does. */
export function riskOfRun(entityId: string, states: States): string[] {
  if (domainOf(entityId) === "script") return [entityId];
  return membersOf(entityId, states).filter((id) => isRisky(id, states));
}

function membersOf(entityId: string, states: States): string[] {
  const ids = states[entityId]?.attributes["entity_id"];
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
}
