/** Finds devices by words, by area, by kind, and by whether they are on the plan already. */
import { DEVICE_KINDS, type DeviceKind } from "../core/device-kinds.ts";
import { areaName, type EntityOption } from "./entities.ts";
import type { HomeAssistant } from "./hass.ts";

export interface DeviceSearch {
  readonly words: string;
  /** `area:…` or `floor:…` with the id of Home Assistant, or `NO_AREA`. Empty for all. */
  readonly place: string;
  readonly kind: DeviceKind | "";
  /** Only what is not on the plan yet. */
  readonly missing: boolean;
}

export const SEARCH_ALL: DeviceSearch = { words: "", place: "", kind: "", missing: false };
export const NO_AREA = "none";

export const hasFilter = ({ place, kind, missing }: DeviceSearch): boolean =>
  place !== "" || kind !== "" || missing;

/** The number of devices is what one would find with this choice, and everything else as it is. */
export interface Choice<T extends string> {
  readonly value: T;
  readonly name: string;
  readonly count: number;
}

export interface FloorChoice extends Choice<string> {
  readonly areas: readonly Choice<string>[];
}

export interface FoundDevices {
  readonly options: readonly EntityOption[];
  /** Areas by floor, from the lowest one. Only when the home has several floors. */
  readonly floors: readonly FloorChoice[];
  /** Areas that belong to no floor, and all areas of a home with one floor. */
  readonly areas: readonly Choice<string>[];
  readonly withoutArea: Choice<string> | null;
  readonly kinds: readonly Omit<Choice<DeviceKind>, "name">[];
  readonly missing: number;
}

export function searchDevices(
  hass: HomeAssistant,
  all: readonly EntityOption[],
  search: DeviceSearch,
  placed: ReadonlySet<string>,
): FoundDevices {
  const words = search.words.toLowerCase().split(/\s+/).filter(Boolean);
  const options: EntityOption[] = [];
  const counts = new Map<string, number>();
  // Also what nothing is found for: a choice does not disappear while one looks at it.
  const add = (key: string, one: boolean): void => {
    counts.set(key, (counts.get(key) ?? 0) + (one ? 1 : 0));
  };
  let missing = 0;
  for (const o of all) {
    const area = o.areaId ? hass.areas?.[o.areaId] : undefined;
    const place = area ? `area:${area.area_id}` : NO_AREA;
    const floor = area?.floor_id ? `floor:${area.floor_id}` : "";
    const text = `${o.name} ${o.id} ${area?.name ?? ""}`.toLowerCase();
    const said = words.every((w) => text.includes(w));
    const here = !search.place || search.place === place || search.place === floor;
    const kind = !search.kind || search.kind === o.kind;
    const free = !placed.has(o.id);
    const open = !search.missing || free;
    if (said && here && kind && open) options.push(o);
    if (said && here && kind && free) missing++;
    add(place, said && kind && open);
    if (floor) add(floor, said && kind && open);
    add(o.kind, said && here && open);
  }

  const choice = <T extends string>(value: T, name: string): Choice<T> => ({
    value,
    name,
    count: counts.get(value)!,
  });
  const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);
  const areas = Object.values(hass.areas ?? {})
    .filter((a) => counts.has(`area:${a.area_id}`))
    .sort(byName);
  const floors = Object.values(hass.floors ?? {})
    .filter((f) => counts.has(`floor:${f.floor_id}`))
    .sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || byName(a, b));
  const several = floors.length > 1;
  const areaChoice = (a: { area_id: string }): Choice<string> =>
    choice(`area:${a.area_id}`, areaName(hass, a.area_id) ?? "");
  return {
    options,
    floors: several
      ? floors.map((f) => ({
          ...choice(`floor:${f.floor_id}`, f.name),
          areas: areas.filter((a) => a.floor_id === f.floor_id).map(areaChoice),
        }))
      : [],
    areas: areas
      .filter((a) => !several || !floors.some((f) => f.floor_id === a.floor_id))
      .map(areaChoice),
    withoutArea: counts.has(NO_AREA) ? choice(NO_AREA, "") : null,
    kinds: DEVICE_KINDS.filter((k) => counts.has(k)).map((value) => ({
      value,
      count: counts.get(value)!,
    })),
    missing,
  };
}
