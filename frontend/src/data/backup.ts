/** Saves everything in one file, and brings it back. The server makes and checks the file. */
import type { HomeAssistant } from "./hass.ts";
import type { PlanSummary } from "./plan-client.ts";
import { sendForm } from "./send-form.ts";

export const BACKUP_PATH = "/api/exo_floor_planner/backup";

export interface PlanInBackup {
  readonly id: string;
  readonly name: string;
  readonly updated_at: string | null;
  readonly floors: number;
  readonly rooms: number;
  /** Background pictures that are neither in the file nor here. */
  readonly missing_pictures: number;
  /** Why it can not be used, or null. */
  readonly problem: string | null;
  /** The plan with the same id that is here now. */
  readonly existing: {
    readonly name: string;
    readonly updated_at: string;
    readonly same: boolean;
  } | null;
}

export interface FoundBackup {
  readonly created_at: string | null;
  readonly plans: readonly PlanInBackup[];
}

export interface RestoredBackup {
  readonly plans: readonly PlanSummary[];
  readonly missing_pictures: number;
}

/** The start of every zip file. Exported plans are text. */
export async function isBackup(file: Blob): Promise<boolean> {
  const [a, b] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  return a === 0x50 && b === 0x4b;
}

export async function downloadBackup(hass: HomeAssistant): Promise<void> {
  // The browser fetches the file itself, so it needs an address that works without a login.
  const { path } = await hass.callWS<{ path: string }>({
    type: "auth/sign_path",
    path: BACKUP_PATH,
  });
  const link = document.createElement("a");
  link.href = hass.hassUrl ? hass.hassUrl(path) : path;
  link.download = `exo-floor-planner-${new Date().toISOString().slice(0, 10)}.zip`;
  link.target = "_blank";
  document.body.append(link);
  link.click();
  link.remove();
}

export function checkBackup(hass: HomeAssistant, file: File): Promise<FoundBackup> {
  const form = new FormData();
  form.append("file", file, "backup.zip");
  return sendForm(hass, `${BACKUP_PATH}/check`, form);
}

export function restoreBackup(
  hass: HomeAssistant,
  file: File,
  ids: readonly string[],
): Promise<RestoredBackup> {
  const form = new FormData();
  form.append("plans", JSON.stringify(ids));
  form.append("file", file, "backup.zip");
  return sendForm(hass, `${BACKUP_PATH}/restore`, form);
}
