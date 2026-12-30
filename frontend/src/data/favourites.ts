/**
 * What somebody likes to find quickly. Home Assistant keeps it for the user, so it is the same on
 * the phone and on the tablet.
 */
import { readSettings, writeSettings } from "./device-settings.ts";
import type { HassConnection, HomeAssistant } from "./hass.ts";

const KEY = "exo_floor_planner";

interface UserData {
  readonly favourites?: unknown;
}

const isList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((v) => typeof v === "string");

const loaded = new WeakMap<HassConnection, Promise<Favourites>>();

export class Favourites {
  keys: readonly string[];
  private readonly data: UserData;
  /** Without an answer of Home Assistant, this device remembers them. */
  private readonly isShared: boolean;

  constructor(data: UserData, isShared: boolean) {
    this.data = data;
    this.isShared = isShared;
    this.keys = isList(data.favourites) ? data.favourites : [];
  }

  async toggle(hass: HomeAssistant, key: string): Promise<void> {
    this.keys = this.keys.includes(key) ? this.keys.filter((k) => k !== key) : [...this.keys, key];
    if (!this.isShared) {
      writeSettings({ places: this.keys });
      return;
    }
    const value = { ...this.data, favourites: this.keys };
    await hass.callWS({ type: "frontend/set_user_data", key: KEY, value });
  }
}

export function loadFavourites(hass: HomeAssistant): Promise<Favourites> {
  const { connection } = hass;
  let found = loaded.get(connection);
  if (!found) {
    found = hass
      .callWS<{ value: UserData | null }>({ type: "frontend/get_user_data", key: KEY })
      .then(({ value }) => new Favourites(value ?? {}, true))
      .catch(() => new Favourites({ favourites: readSettings().places }, false));
    loaded.set(connection, found);
  }
  return found;
}
