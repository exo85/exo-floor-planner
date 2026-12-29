/** Registers an element once. Two of our files can both need the same one. */
export function define(name: string, element: CustomElementConstructor): boolean {
  if (customElements.get(name)) return false;
  customElements.define(name, element);
  // Older versions of Home Assistant replace the browser's list of elements while they start, at
  // the same moment as this file loads. What was in the old list is unknown in the new one, and
  // dashboards then say "Configuration error" until the page is loaded again.
  void defineAgain(name, element);
  return true;
}

async function defineAgain(name: string, element: CustomElementConstructor): Promise<void> {
  await customElements.whenDefined("home-assistant");
  if (!customElements.get(name)) customElements.define(name, element);
}
