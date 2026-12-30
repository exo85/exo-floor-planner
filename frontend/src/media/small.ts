/** Players that only show their title on the plan. Each browser remembers its own. */
import { readSettings, writeSettings } from "../data/device-settings.ts";

let small: Set<string> | null = null;

function all(): Set<string> {
  if (!small) {
    const { smallPlayers } = readSettings();
    small = new Set(Array.isArray(smallPlayers) ? smallPlayers : []);
  }
  return small;
}

export const isSmall = (entityId: string): boolean => all().has(entityId);

export function setSmall(entityId: string, value: boolean): void {
  if (value) all().add(entityId);
  else all().delete(entityId);
  writeSettings({ smallPlayers: [...all()] });
}
