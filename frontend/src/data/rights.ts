/**
 * What the person at this screen may see. The server decides it and leaves the rest out of the
 * plan. Home Assistant still sends every state to everybody, so what is hidden goes out here,
 * before the views, the lists and the search get it.
 */
import type { ShownPlan } from "../view/view-switch.ts";
import type { HomeAssistant } from "./hass.ts";
import type { Access } from "./plan-client.ts";

export const NO_LIMITS: Access = {
  can_edit: false,
  hidden_entities: [],
  hidden_places: [],
  hidden_buttons: [],
};

const sets = new WeakMap<readonly string[], ReadonlySet<string>>();
function setOf(ids: readonly string[]): ReadonlySet<string> {
  let set = sets.get(ids);
  if (!set) sets.set(ids, (set = new Set(ids)));
  return set;
}

/** The same source gives the same result, because the views compare by identity. */
const cache = new WeakMap<object, { hidden: ReadonlySet<string>; result: object }>();
function once<T extends object>(source: T, hidden: ReadonlySet<string>, make: () => T): T {
  const known = cache.get(source);
  if (known?.hidden === hidden) return known.result as T;
  const result = make();
  cache.set(source, { hidden, result });
  return result;
}

function without<T>(all: Record<string, T>, hidden: ReadonlySet<string>): Record<string, T> {
  return once(all, hidden, () => {
    const rest = { ...all };
    for (const id of hidden) delete rest[id];
    return rest;
  });
}

/** Home Assistant without the entities that somebody may not see on this plan. */
export function hassFor(
  hass: HomeAssistant | undefined,
  access: Access | undefined,
): HomeAssistant | undefined {
  if (!hass || !access?.hidden_entities.length) return hass;
  const hidden = setOf(access.hidden_entities);
  return once(hass, hidden, () => ({
    ...hass,
    states: without(hass.states, hidden),
    ...(hass.entities && { entities: without(hass.entities, hidden) }),
    hidden,
  }));
}

/** For lists that come from somewhere else, such as the energy settings. */
export const isHidden = (hass: HomeAssistant, entityId: string | null | undefined): boolean =>
  !!entityId && (hass.hidden?.has(entityId) ?? false);

/** Without the buttons that are not for this person, and without what they show. */
export function withRights(shown: ShownPlan, access: Access): ShownPlan {
  if (access.hidden_buttons.length === 0) return shown;
  const hides = (name: string): boolean => access.hidden_buttons.includes(name);
  return {
    ...shown,
    ...(hides("alarm") && { alarm: null }),
    ...(hides("energy") && { energy: "hidden" }),
    ...(hides("heat") && { heatmap: "hidden" }),
    ...(hides("people") && { people: "hidden" }),
    ...(hides("wiring") && { showWiring: false }),
    ...(hides("security") && { showSecurity: false }),
    ...(hides("presets") && { preset: "hidden" }),
    ...(hides("news") && { showNews: false }),
    ...(hides("weather") && { showWeather: false }),
    ...(hides("search") && { showSearch: false }),
    ...(shown.pinned && hides(shown.pinned) && { pinned: null }),
  };
}
