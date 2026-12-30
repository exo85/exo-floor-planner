/** People and rooms the way they are shown: on the plan and in the window. */
import { readableOn } from "../core/colors.ts";
import type { PastState } from "../core/alarm.ts";
import { problemOf } from "../core/device-state.ts";
import {
  initials,
  lastMovement,
  roomFinder,
  spansOf,
  whereIs,
  type Span,
  type Whereabouts,
} from "../core/people.ts";
import type { PersonIcon, Plan } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName } from "../data/names.ts";
import type { ShownPerson } from "../data/room-presence.ts";
import { planRooms, type PlanRoom } from "../heat/rooms.ts";
import { ownPicture } from "../view/camera-picture.ts";

export const DAY_MS = 24 * 3600 * 1000;

export interface PersonNow {
  readonly entity: string;
  readonly name: string;
  readonly color: string;
  /** On top of this colour. */
  readonly ink: string;
  readonly icon: PersonIcon | null;
  readonly picture: string | null;
  readonly initials: string;
  readonly where: Whereabouts;
}

export interface RoomNow extends PlanRoom {
  readonly people: readonly PersonNow[];
  readonly sensors: readonly string[];
  /** Somebody is there now: a person whose room is known, or a sensor notices somebody. */
  readonly inUse: boolean;
  /** Its sensors do not answer. */
  readonly silent: boolean;
}

export interface HomeNow {
  readonly people: readonly PersonNow[];
  readonly rooms: readonly RoomNow[];
}

export function readHome(
  hass: HomeAssistant,
  plan: Plan,
  presence: ReadonlyMap<string, readonly string[]>,
  shown: readonly ShownPerson[],
): HomeNow {
  const all = planRooms(plan);
  const areas = new Map(plan.floors.flatMap((f) => f.rooms.map((r) => [r, f] as const)));
  const named = [...areas].map(([room, floor]) => ({
    key: all.find((r) => r.roomId === room.id && r.floorId === floor.id)!.key,
    name: room.name,
    areaId: room.area_id,
    areaName: (room.area_id && hass.areas?.[room.area_id]?.name) || null,
  }));
  const roomOf = roomFinder(named);
  const people = shown.map((person): PersonNow => {
    const state = hass.states[person.entity];
    const name = entityName(hass, person.entity);
    return {
      entity: person.entity,
      name,
      color: person.color,
      ink: readableOn(person.color),
      icon: person.icon,
      picture: person.icon ? null : ownPicture(hass, state?.attributes["entity_picture"]),
      initials: initials(name),
      where: whereIs(
        state,
        person.room_entity ? hass.states[person.room_entity] : undefined,
        roomOf,
      ),
    };
  });
  const rooms = all.map((room): RoomNow => {
    const sensors = presence.get(room.key) ?? [];
    const here = people.filter((p) => p.where.room === room.key);
    return {
      ...room,
      people: here,
      sensors,
      inUse: here.length > 0 || sensors.some((id) => hass.states[id]?.state === "on"),
      silent: sensors.length > 0 && sensors.every((id) => problemOf(hass.states[id]) !== null),
    };
  });
  return { people, rooms };
}

export interface RoomPast {
  readonly spans: readonly Span[];
  readonly last: number | null;
}

/** The last 24 hours of a room. Null as long as nothing is known about them. */
export function pastOf(
  { sensors }: RoomNow,
  past: ReadonlyMap<string, readonly PastState[]> | null,
  now: number,
): RoomPast | null {
  if (!past || sensors.length === 0) return null;
  const spans = spansOf(
    sensors.map((id) => past.get(id) ?? []),
    now - DAY_MS,
    now,
  );
  return { spans, last: lastMovement(spans) };
}

/** Without a history: the last time that one of the sensors changed. */
export const lastChange = ({ sensors }: RoomNow, hass: HomeAssistant): number | null =>
  sensors.reduce<number | null>((last, id) => {
    const state = hass.states[id];
    const at = problemOf(state) ? 0 : Date.parse(state?.last_changed ?? "") || 0;
    return at > (last ?? 0) ? at : last;
  }, null);
