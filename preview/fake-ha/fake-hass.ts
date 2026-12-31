/** A `hass` object without Home Assistant. Services change the invented entities. */
import type { EntityState } from "../../frontend/src/core/entity-state.ts";
import type {
  AreaRegistryEntry,
  DeviceRegistryEntry,
  EntityRegistryEntry,
  HomeAssistant,
} from "../../frontend/src/data/hass.ts";
import { BACKUP_PATH } from "../../frontend/src/data/backup.ts";
import { IMAGE_PATH } from "../../frontend/src/editor/pictures.ts";
import { cameraPicture } from "./camera-pictures.ts";
import { AREAS, WEATHER, FLOORS } from "./entities.ts";
import { FakeAlarm, alarmEntities } from "./fake-alarm.ts";
import { FakeBackend } from "./fake-backend.ts";
import { installPeople } from "./fake-people.ts";
import { installNews } from "./fake-news.ts";
import { USERS } from "./fake-rights.ts";
import { FakeEnergy } from "./fake-energy.ts";

export interface ServiceCall {
  domain: string;
  service: string;
  data: Record<string, unknown>;
  entity_id: string[];
}

export class FakeHome {
  readonly backend = new FakeBackend();
  private readonly alarm = new FakeAlarm(this);
  readonly energy = new FakeEnergy(this);
  /** The version that Home Assistant has installed. */
  installed = EXO_VERSION;
  /** Every action that was called, for the tests. */
  readonly calls: ServiceCall[] = [];
  /** What Home Assistant keeps for the user. */
  userData: unknown = null;
  hass: HomeAssistant;
  onChange: (hass: HomeAssistant) => void = () => undefined;

  constructor(options: { dark: boolean; admin: boolean; energy?: boolean; language?: string }) {
    const states: Record<string, EntityState> = {};
    const entities: Record<string, EntityRegistryEntry> = {};
    const areas: Record<string, AreaRegistryEntry> = {};
    const devices: Record<string, DeviceRegistryEntry> = {};
    for (const [area_id, area] of Object.entries(AREAS)) {
      areas[area_id] = { area_id, name: area.name, floor_id: area.floor };
      for (const entity of area.entities) {
        const picture = /^(?:camera|cover):(\w+)$/.exec(
          String(entity.attributes["entity_picture"]),
        )?.[1];
        const state = picture
          ? {
              ...entity,
              attributes: {
                ...entity.attributes,
                entity_picture: cameraPicture(picture as Parameters<typeof cameraPicture>[0]),
              },
            }
          : entity;
        states[state.entity_id] = state;
        entities[state.entity_id] = { entity_id: state.entity_id, area_id, device_id: null };
      }
    }
    const now = new Date().toISOString();
    for (const alarm of alarmEntities) {
      states[alarm.entity_id] = { ...alarm, last_changed: now, last_updated: now };
      entities[alarm.entity_id] = { entity_id: alarm.entity_id, platform: "alarmo" };
    }
    states[WEATHER.entity_id] = WEATHER;
    FakeEnergy.install(states, entities, devices);
    installPeople(states, entities, devices);
    installNews(states, entities, devices);
    const user = USERS.find((u) => u.is_admin === options.admin)!;
    this.backend.user = user;
    this.backend.inArea = (areaId) =>
      Object.values(entities).flatMap((e) => (areaId && e.area_id === areaId ? e.entity_id : []));
    const { backend } = this;
    const ws = async <T>(message: { type: string }): Promise<T> => {
      if (message.type === "history/history_during_period") {
        return this.alarm.history(message) as T;
      }
      if (message.type.startsWith("alarmo/")) return this.alarm.answer(message.type) as T;
      if (message.type === "frontend/get_user_data") return { value: this.userData } as T;
      if (message.type === "frontend/set_user_data") {
        this.userData = (message as unknown as { value: unknown }).value;
        return null as T;
      }
      if (message.type === "logbook/get_events") return [] as T;
      if (message.type === "manifest/get") return { version: this.installed } as T;
      if (message.type === "energy/get_prefs" && options.energy === false) {
        throw new Error("No prefs");
      }
      const energy = this.energy.answer(message);
      if (energy !== null) return energy as T;
      return backend.handle(message) as Promise<T>;
    };

    this.hass = {
      states,
      entities,
      areas,
      devices,
      floors: Object.fromEntries(
        Object.entries(FLOORS).map(([floor_id, name], level) => [
          floor_id,
          { floor_id, name, level },
        ]),
      ),
      user,
      config: { version: "2026.12.4" },
      language: options.language ?? "en",
      themes: { darkMode: options.dark },
      connected: true,
      connection: {
        subscribeMessage: async (callback, message) => {
          if (message.type !== "exo_floor_planner/subscribe") throw new Error(message.type);
          return backend.subscribe(callback as (event: unknown) => void);
        },
        sendMessagePromise: ws,
      },
      callWS: ws,
      callService: (domain, service, data = {}, target = {}) =>
        this.service(domain, service, data, target.entity_id),
      fetchWithAuth: (path, init) => {
        if (path.startsWith(`${IMAGE_PATH}/`)) {
          const url = backend.images.get(path.slice(IMAGE_PATH.length + 1));
          return url ? fetch(url) : Promise.resolve(new Response(null, { status: 404 }));
        }
        if (!(init?.body instanceof FormData)) return fetch(path, init);
        return path === IMAGE_PATH
          ? backend.upload(init.body)
          : backend.backup(path.slice(BACKUP_PATH.length + 1), init.body);
      },
      formatEntityState: (state, value = state.state) => {
        const unit = state.attributes["unit_of_measurement"];
        if (typeof unit === "string") return `${value} ${unit}`;
        const words = value.replaceAll("_", " ");
        return words.charAt(0).toUpperCase() + words.slice(1);
      },
      formatEntityAttributeValue: (state, attribute, value = state.attributes[attribute]) =>
        attribute.includes("temperature") ? `${String(value)} °C` : String(value),
    };
  }

  /** Changes a state the way Home Assistant does: a new `hass`, new objects only where needed. */
  set(entityId: string, state: string, attributes: Record<string, unknown> = {}): void {
    const old = this.hass.states[entityId];
    const time = new Date().toISOString();
    const changed = old?.state === state ? (old.last_changed ?? time) : time;
    const next: EntityState = {
      entity_id: entityId,
      state,
      attributes: { ...old?.attributes, ...attributes },
      last_changed: changed,
      last_updated: time,
    };
    this.update({ states: { ...this.hass.states, [entityId]: next } });
    this.alarm.record(entityId, state, next.attributes);
    this.energy.switched(entityId, state === "on");
  }

  remove(entityId: string): void {
    const { [entityId]: _gone, ...states } = this.hass.states;
    this.update({ states });
  }

  update(change: Partial<HomeAssistant>): void {
    this.hass = { ...this.hass, ...change };
    this.onChange(this.hass);
  }

  private async service(
    domain: string,
    service: string,
    data: Record<string, unknown>,
    target: string | string[] = [],
  ): Promise<void> {
    const ids = [target, (data["entity_id"] as string | string[] | undefined) ?? []].flat();
    this.calls.push({ domain, service, data, entity_id: ids });
    for (const id of ids) this.apply(id, service, data);
  }

  private play(
    id: string,
    { state, attributes }: EntityState,
    service: string,
    data: Record<string, unknown>,
  ): boolean {
    const { entity_id: _id, ...rest } = data;
    const at = (media_position: number): Record<string, unknown> => ({
      media_position,
      media_position_updated_at: new Date().toISOString(),
    });
    const since = Date.parse(String(attributes["media_position_updated_at"]));
    const now =
      Number(attributes["media_position"] ?? 0) +
      (state === "playing" ? (Date.now() - since) / 1000 : 0);
    if (/^media_(play|pause|play_pause)$/.test(service)) {
      const plays = service === "media_play_pause" ? state !== "playing" : service === "media_play";
      this.set(id, plays ? "playing" : "paused", at(now));
    } else if (service === "media_seek") this.set(id, state, at(Number(data["seek_position"])));
    else if (service.endsWith("_track")) this.set(id, state, at(0));
    else if (service === "turn_off") this.set(id, "off");
    else if (service === "turn_on") this.set(id, "playing", at(0));
    else if (/^(volume_(set|mute)|select_source|shuffle_set|repeat_set)$/.test(service)) {
      this.set(id, state, rest);
    } else return /^volume_(up|down)$/.test(service);
    return true;
  }

  private apply(id: string, service: string, data: Record<string, unknown>): void {
    const state = this.hass.states[id];
    if (!state || state.state === "unavailable") return;
    if (this.alarm.service(id, service, data)) return;
    const domain = id.split(".")[0];
    if (domain === "cover" && service !== "stop_cover") {
      const now = Number(state.attributes["current_position"] ?? 0);
      const to =
        service === "set_cover_position"
          ? Number(data["position"])
          : service === "close_cover" || (service === "toggle" && now > 0)
            ? 0
            : 100;
      this.set(id, to > 0 ? "open" : "closed", { current_position: to });
      return;
    }
    if (domain === "lock") {
      this.set(id, service === "unlock" ? "unlocked" : "locked");
      return;
    }
    if (domain === "media_player" && this.play(id, state, service, data)) return;
    const states: Record<string, string | undefined> = {
      media_play_pause: state.state === "playing" ? "paused" : "playing",
      start: "cleaning",
      return_to_base: "docked",
      stop_cover: state.state,
    };
    const next = states[service];
    if (next) {
      this.set(id, next);
      return;
    }
    if (service === "set_hvac_mode") {
      this.set(id, String(data["hvac_mode"]));
      return;
    }
    if (service === "set_temperature" || service === "set_percentage") {
      const { entity_id: _id, ...attributes } = data;
      this.set(id, state.state, attributes);
      return;
    }
    if (domain === "scene" || domain === "script") {
      this.set(id, new Date().toISOString());
      return;
    }
    const on = service === "turn_on" || (service === "toggle" && state.state !== "on");
    const { brightness_pct, entity_id: _entity, ...rest } = data;
    // A lamp shows a colour or a white, and never both.
    if (rest["rgb_color"]) Object.assign(rest, { color_mode: "hs", color_temp_kelvin: null });
    else if (rest["color_temp_kelvin"]) rest["color_mode"] = "color_temp";
    this.set(
      id,
      on ? "on" : "off",
      domain === "light" && on
        ? {
            brightness: state.attributes["brightness"] ?? 220,
            ...(typeof brightness_pct === "number" ? { brightness: brightness_pct * 2.55 } : {}),
            ...(state.attributes["color_mode"]
              ? {}
              : { color_mode: "color_temp", color_temp_kelvin: 2700 }),
            ...rest,
          }
        : {},
    );
  }
}
