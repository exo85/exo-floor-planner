/** What somebody should know now, wherever they look at the plan: danger, and open windows. */
import { isRoofWindow, roofOpening } from "./leaning.ts";
import { alarmOf } from "./alarm.ts";
import { domainOf, isActive, openContact, problemOf, type States } from "./device-state.ts";
import { floorGeometry } from "./floor-geometry.ts";
import { DANGERS, detectorsOf, roomBehind, wayState, type Danger } from "./security.ts";
import type { Plan } from "./types.ts";

export interface DangerNow {
  readonly entityId: string;
  readonly kind: Danger;
}

/** Without water: a rain sensor and a flower pot are "wet" as well. */
const ANYWHERE: Readonly<Record<string, Danger>> = {
  smoke: "smoke",
  gas: "gas",
  carbon_monoxide: "gas",
};

/** Smoke and gas anywhere in Home Assistant, and water in a room of the plan. */
export function dangersOf(plan: Plan, states: States): DangerNow[] {
  const found = new Map<string, Danger>();
  for (const id in states) {
    if (!id.startsWith("binary_sensor.")) continue;
    const state = states[id];
    if (state?.state !== "on") continue;
    const kind = ANYWHERE[String(state.attributes["device_class"])];
    if (kind) found.set(id, kind);
  }
  for (const floor of plan.floors) {
    for (const { device, kind, alert, roomId } of detectorsOf(floor, states)) {
      if (alert && kind === "water" && roomId) found.set(device.entity_id, kind);
    }
  }
  return [...found]
    .map(([entityId, kind]) => ({ entityId, kind }))
    .sort(
      (a, b) =>
        DANGERS.indexOf(a.kind) - DANGERS.indexOf(b.kind) || (a.entityId < b.entityId ? -1 : 1),
    );
}

/** Why windows should be closed now. `always`: somebody wants to know it at any time. */
export type WhyClose = "armed" | "away" | "rain" | "always";

const WET = new Set(["rainy", "pouring", "lightning-rainy", "snowy-rainy", "hail"]);

/** Not while somebody is at home, or while nobody knows where one of them is. */
export function everybodyIsAway(states: States): boolean {
  let hasPeople = false;
  for (const id in states) {
    if (!id.startsWith("person.")) continue;
    const state = states[id];
    if (problemOf(state) || state!.state === "home") return false;
    hasPeople = true;
  }
  return hasPeople;
}

export function whyClose(states: States, alarmEntity: string | null): WhyClose | null {
  if (alarmEntity) {
    const { phase, mode } = alarmOf(alarmEntity, states);
    if (phase === "armed" && (mode === "away" || mode === "vacation")) return "armed";
  }
  if (everybodyIsAway(states)) return "away";
  for (const id in states) {
    if (domainOf(id) === "weather" && WET.has(states[id]!.state)) return "rain";
  }
  return null;
}

export interface OpenWay {
  readonly entityId: string;
  /** False: it is closed, but not locked. */
  readonly isOpen: boolean;
}

/** Windows and doors to the outside that are open or not locked. */
export function openWays(plan: Plan, states: States, why: WhyClose): OpenWay[] {
  const found = new Map<string, OpenWay>();
  const add = (entityId: string | null, isOpen: boolean): void => {
    if (entityId && !found.has(entityId)) found.set(entityId, { entityId, isOpen });
  };
  const onlyWindows = why === "rain" || why === "always";
  for (const floor of plan.floors) {
    const geometry = floorGeometry(floor);
    for (const g of geometry.openings) {
      const { opening } = g;
      if (onlyWindows && opening.type !== "window") continue;
      if (!roomBehind(geometry, g)) continue;
      const state = wayState(opening, states);
      if (state === "open") add(openContact(opening, states) ?? opening.cover_entity, true);
      else if (state === "unlocked") add(opening.lock_entity, false);
    }
    for (const f of floor.furniture) {
      const [sensor] = f.door_entities;
      if (sensor && isRoofWindow(f) && wayState(roofOpening(f), states) === "open") {
        add(sensor, true);
      }
    }
    for (const { entity_id: id } of floor.devices) {
      const state = states[id];
      if (state?.attributes["device_class"] !== "window" || !isActive(state)) continue;
      if (domainOf(id) === "binary_sensor") add(id, true);
    }
  }
  return [...found.values()];
}
