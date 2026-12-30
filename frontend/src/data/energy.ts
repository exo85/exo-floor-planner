/** The energy settings of Home Assistant, completed with sensors that it does not ask for. */
import { domainOf } from "../core/device-state.ts";
import { NO_ENERGY, readSetup, type EnergySetup } from "../core/energy.ts";
import type { HomeAssistant } from "./hass.ts";
import { isHidden } from "./rights.ts";

/** Statistics from outside have no entity. Their ids look like `opower:...`. */
export const isEntity = (id: string): boolean => /^\w+\.\w+$/.test(id);

/** All entities of the device that this entity belongs to. */
export function siblingsOf(hass: HomeAssistant, id: string): string[] {
  const device = hass.entities?.[id]?.device_id;
  if (!device) return [];
  return Object.keys(hass.entities ?? {}).filter(
    (other) => other !== id && hass.entities![other]!.device_id === device,
  );
}

const sensorsLike = (hass: HomeAssistant, id: string, deviceClass: string): string[] =>
  siblingsOf(hass, id).filter(
    (other) =>
      domainOf(other) === "sensor" &&
      hass.states[other]?.attributes["device_class"] === deviceClass,
  );

const sameStart = (a: string, b: string): number => {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return i;
};

/**
 * Most plugs and inverters have a sensor for the power next to their counter. With several
 * channels, it is the one with the most similar name. Null when that is not clear.
 */
export function powerSensorOf(hass: HomeAssistant, counter: string): string | null {
  const found = sensorsLike(hass, counter, "power")
    .map((id) => ({ id, same: sameStart(id, counter) }))
    .sort((a, b) => b.same - a.same);
  const [first, second] = found;
  return first && first.same !== second?.same ? first.id : null;
}

/** What is not clear stays open: whether a battery sensor above 0 means charging, for example. */
export function completeSetup(hass: HomeAssistant, setup: EnergySetup): EnergySetup {
  const guess = (id: string): string | null => (isEntity(id) ? powerSensorOf(hass, id) : null);
  return {
    ...setup,
    sources: setup.sources.map((s) => {
      const levels = s.kind === "battery" && !s.level ? sensorsLike(hass, s.id, "battery") : [];
      return {
        ...s,
        power: s.power ?? (s.kind === "solar" ? guess(s.id) : null),
        level: s.level ?? (levels.length === 1 ? levels[0]! : null),
      };
    }),
    devices: setup.devices.map((d) => ({ ...d, power: d.power ?? guess(d.id) })),
  };
}

/** A device that somebody may not see is not in their list. Its energy is part of "other". */
const withoutHidden = (hass: HomeAssistant, setup: EnergySetup): EnergySetup => ({
  ...setup,
  devices: setup.devices.filter((d) => !isHidden(hass, d.id) && !isHidden(hass, d.power)),
});

export async function loadSetup(hass: HomeAssistant): Promise<EnergySetup> {
  try {
    const setup = readSetup(await hass.callWS({ type: "energy/get_prefs" }));
    return completeSetup(hass, withoutHidden(hass, setup));
  } catch {
    // Nobody has set up energy in this Home Assistant.
    return NO_ENERGY;
  }
}
