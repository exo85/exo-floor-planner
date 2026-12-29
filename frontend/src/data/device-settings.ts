/** Small choices that belong to this phone or tablet, not to the plan. */
const KEY = "planhaus";

export interface DeviceSettings {
  /** Quarter turns of the 2D view, by plan. */
  readonly rotation?: Readonly<Record<string, number>>;
}

export function readSettings(): DeviceSettings {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return typeof value === "object" && value !== null ? value : {};
  } catch {
    return {};
  }
}

export function writeSettings(change: DeviceSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readSettings(), ...change }));
  } catch {
    // Private windows can refuse. The choice then only lasts until the page is closed.
  }
}
