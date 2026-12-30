/**
 * The parts of Home Assistant's `hass` object that Exo Floor Planner uses.
 * See https://contributors.home-assistant.io/frontend/reference/hass-object/
 */
import type { EntityState } from "../core/entity-state.ts";

export interface EntityRegistryEntry {
  entity_id: string;
  name?: string | null;
  icon?: string | null;
  device_id?: string | null;
  area_id?: string | null;
  hidden?: boolean;
  /** The integration that made it. */
  platform?: string;
  entity_category?: "config" | "diagnostic" | null;
}

export interface DeviceRegistryEntry {
  id: string;
  name?: string | null;
  name_by_user?: string | null;
  area_id?: string | null;
}

export interface AreaRegistryEntry {
  area_id: string;
  name: string;
  icon?: string | null;
  floor_id?: string | null;
  /** Somebody chose them in the settings of the area. */
  temperature_entity_id?: string | null;
  humidity_entity_id?: string | null;
}

export interface FloorRegistryEntry {
  floor_id: string;
  name: string;
  level?: number | null;
}

export interface HassUser {
  id?: string;
  name?: string;
  is_admin: boolean;
}

export type UnsubscribeFunc = () => void | Promise<void>;

export interface HassConnection {
  subscribeMessage<T>(
    callback: (message: T) => void,
    message: { type: string; [key: string]: unknown },
  ): Promise<UnsubscribeFunc>;
  sendMessagePromise<T>(message: { type: string; [key: string]: unknown }): Promise<T>;
}

export interface HomeAssistant {
  states: Record<string, EntityState>;
  config?: {
    readonly version?: string;
    readonly time_zone?: string;
    readonly unit_system?: { readonly temperature?: string; readonly length?: string };
  };
  entities?: Record<string, EntityRegistryEntry>;
  devices?: Record<string, DeviceRegistryEntry>;
  areas?: Record<string, AreaRegistryEntry>;
  floors?: Record<string, FloorRegistryEntry>;
  user?: HassUser;
  language?: string;
  locale?: { readonly language?: string; readonly first_weekday?: string };
  themes?: { darkMode?: boolean };
  connection: HassConnection;
  connected?: boolean;
  /** Not from Home Assistant: what is left out for this person. See `rights.ts`. */
  hidden?: ReadonlySet<string>;
  callService(
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: { entity_id?: string | string[]; area_id?: string | string[] },
  ): Promise<unknown>;
  callWS<T>(message: { type: string; [key: string]: unknown }): Promise<T>;
  fetchWithAuth(path: string, init?: RequestInit): Promise<Response>;
  hassUrl?(path: string): string;
  formatEntityState?(state: EntityState, value?: string): string;
  formatEntityAttributeValue?(state: EntityState, attribute: string, value?: unknown): string;
  formatEntityName?(state: EntityState, name?: unknown): string;
}
