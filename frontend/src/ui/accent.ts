/**
 * The colour of outlines, chosen buttons and links. Usually it is the main colour of Home Assistant.
 * Every device can have its own one, for both looks of the menus.
 */
import { readableOn, standOut } from "../core/colors.ts";
import { readSettings, writeSettings } from "../data/device-settings.ts";

const HEX = /^#[0-9a-f]{6}$/;

/** `own` is for the plan and the classic menus, where a theme of the plan can replace it. */
const NAMES = {
  accent: ["--ph-own-accent", "--ph-menu-accent"],
  text: ["--ph-own-on-accent", "--ph-on-menu-accent"],
} as const;

let chosen: string | null | undefined;
let isDark = false;
/** What the page has now. Writing it again would cost time with every new state. */
let shown: string | null = null;

export function chosenAccent(): string | null {
  if (chosen === undefined) {
    const saved: unknown = readSettings().accent;
    chosen = typeof saved === "string" && HEX.test(saved) ? saved : null;
  }
  return chosen;
}

export function chooseAccent(color: string | null): void {
  chosen = color;
  writeSettings({ accent: color });
  showAccent(isDark);
}

/** Everything below the page inherits it. A yellow gets darker on white, until one can see it. */
export function showAccent(dark: boolean): void {
  isDark = dark;
  const accent = chosenAccent();
  const seen = accent && standOut(accent, dark ? "#1c1c1c" : "#ffffff");
  if (seen === shown) return;
  shown = seen;
  const { style } = document.documentElement;
  const set = (names: readonly string[], value: string | null): void => {
    for (const name of names) {
      if (value) style.setProperty(name, value);
      else style.removeProperty(name);
    }
  };
  set(NAMES.accent, seen);
  set(NAMES.text, seen && readableOn(seen));
}
