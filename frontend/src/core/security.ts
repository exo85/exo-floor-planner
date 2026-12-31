/** What every plan needs for its warnings: ways into the home, and detectors. See coverage.ts. */
import {
  coverIsDoor,
  domainOf,
  isActive,
  openingState,
  problemOf,
  type Problem,
  type States,
} from "./device-state.ts";
import {
  roomAt,
  type FloorGeometry,
  type OpeningGeometry,
  type RoomGeometry,
} from "./floor-geometry.ts";
import { pointInPolygon } from "./geometry/polygon.ts";
import { along } from "./geometry/vec.ts";
import { plannedKind } from "./planned.ts";
import { type Seer } from "./sights.ts";
import type { Device, Floor, Opening, Plan, Point } from "./types.ts";
import { contactsOf } from "./wings.ts";

const classOf = (entityId: string, states: States): string =>
  domainOf(entityId) === "binary_sensor"
    ? String(states[entityId]?.attributes["device_class"] ?? "")
    : "";

// ---------------------------------------------------------------------------------------
// Who sees what

const MOVEMENT = new Set(["motion", "occupancy", "presence"]);

/** Null for everything that sees nothing. */
export function seerOf(entityId: string, states: States): Seer | null {
  const planned = plannedKind(entityId);
  if (planned) return planned === "camera" || planned === "motion" ? planned : null;
  if (domainOf(entityId) === "camera") return "camera";
  return MOVEMENT.has(classOf(entityId, states)) ? "motion" : null;
}

// ---------------------------------------------------------------------------------------
// Ways into the home

export type WayState = "open" | "unlocked" | "problem" | "no_sensor" | "closed" | "locked";

/** Has a room on exactly one side. */
export function roomBehind(geometry: FloorGeometry, g: OpeningGeometry): RoomGeometry | null {
  if (g.inside) return null;
  const [a, b] = sidesOf(g).map((p) => roomAt(geometry, p));
  return a ?? b ?? null;
}

/** One point on each side of its wall. */
export const sidesOf = ({ center, wall }: OpeningGeometry): readonly [Point, Point] => {
  const beside = wall.wall.thickness / 2 + 0.25;
  return [along(center, wall.normal, beside), along(center, wall.normal, -beside)];
};

export function wayState(opening: Opening, states: States): WayState {
  if (opening.type === "opening") return "open";
  // A blind in front of a window does not tell whether the window is open.
  const { open, locked } = openingState(opening, states);
  const tells = [
    ...contactsOf(opening),
    coverIsDoor(opening) ? opening.cover_entity : null,
    opening.lock_entity,
  ].filter((id) => id !== null);
  if ((open ?? 0) > 0.02) return "open";
  if (tells.some((id) => problemOf(states[id]) !== null)) return "problem";
  if (locked === false) return "unlocked";
  if (locked) return "locked";
  return open === null ? "no_sensor" : "closed";
}

// ---------------------------------------------------------------------------------------
// Smoke and water

export const DANGERS = ["smoke", "gas", "water"] as const;
export type Danger = (typeof DANGERS)[number];

const DANGER_OF: Readonly<Record<string, Danger>> = {
  smoke: "smoke",
  heat: "smoke",
  gas: "gas",
  carbon_monoxide: "gas",
  moisture: "water",
};

export interface Detector {
  readonly device: Device;
  readonly kind: Danger;
  readonly planned: boolean;
  /** It notices something right now. */
  readonly alert: boolean;
  readonly problem: Problem | null;
  readonly roomId: string | null;
}

export function detectorsOf(floor: Floor, states: States): Detector[] {
  return floor.devices.flatMap((device): Detector[] => {
    const { entity_id: id } = device;
    const planned = plannedKind(id);
    const kind =
      planned === "smoke" || planned === "water" ? planned : DANGER_OF[classOf(id, states)];
    if (!kind) return [];
    const at: Point = [device.x, device.y];
    return [
      {
        device,
        kind,
        planned: planned !== null,
        alert: isActive(states[id]),
        problem: planned ? null : problemOf(states[id]),
        roomId: floor.rooms.find((r) => pointInPolygon(at, r.points))?.id ?? null,
      },
    ];
  });
}

// ---------------------------------------------------------------------------------------

/** Whether there is anything about security on a plan. */
export const hasSecurity = (plan: Plan, states: States): boolean =>
  plan.alarm_entity !== null ||
  plan.floors.some(
    (floor) =>
      floor.openings.some((o) => contactsOf(o).length > 0 || o.lock_entity !== null) ||
      floor.devices.some((d) => seerOf(d.entity_id, states) !== null) ||
      detectorsOf(floor, states).length > 0,
  );
