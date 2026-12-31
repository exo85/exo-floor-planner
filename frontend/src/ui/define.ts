import type { LitElement } from "lit";
import { onLanguage } from "../i18n/language.ts";

/** What is on the page now. */
const shown = new Set<LitElement>();
/** Draws everything again, for things that no element has as a property. */
export function refreshAll(): void {
  for (const element of shown) element.requestUpdate();
}
onLanguage(refreshAll);

/** Registers an element once. Two of our files can both need the same one. */
export function define(name: string, element: typeof LitElement): boolean {
  if (customElements.get(name)) return false;
  // All of them have texts, and get new ones when somebody chooses another language.
  element.addInitializer((host) => {
    host.addController({
      hostConnected: () => void shown.add(host as LitElement),
      hostDisconnected: () => void shown.delete(host as LitElement),
    });
  });
  customElements.define(name, element);
  return true;
}
