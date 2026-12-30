/** The people who can log in to this Home Assistant. Only administrators can ask for them. */
import type { HomeAssistant } from "./hass.ts";

export interface HomeUser {
  readonly id: string;
  readonly name: string;
  readonly isAdmin: boolean;
}

interface RawUser {
  readonly id: string;
  readonly name?: string | null;
  readonly is_owner?: boolean;
  readonly is_active?: boolean;
  readonly system_generated?: boolean;
  readonly group_ids?: readonly string[];
}

/** Null when somebody may not know them, or when Home Assistant does not answer. */
export async function loadUsers(hass: HomeAssistant): Promise<readonly HomeUser[] | null> {
  if (!hass.user?.is_admin) return null;
  try {
    const users = await hass.callWS<RawUser[]>({ type: "config/auth/list" });
    return users
      .filter((u) => !u.system_generated && u.is_active !== false)
      .map((u) => ({
        id: u.id,
        name: u.name || "–",
        isAdmin: u.is_owner === true || (u.group_ids ?? []).includes("system-admin"),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return null;
  }
}
