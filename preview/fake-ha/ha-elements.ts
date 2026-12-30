import { mdiBed, mdiCoffee, mdiFlash, mdiStar, mdiWashingMachine, mdiWaterBoiler } from "@mdi/js";

/** Stand-ins for the Home Assistant elements that the card uses. */
class HaCard extends HTMLElement {
  connectedCallback(): void {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `:host {
      display: block;
      background: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: 12px;
      box-sizing: border-box;
    }`;
    root.append(style, document.createElement("slot"));
  }
}

if (!customElements.get("ha-card")) customElements.define("ha-card", HaCard);

const PATHS: Readonly<Record<string, string>> = {
  "mdi:bed": mdiBed,
  "mdi:coffee": mdiCoffee,
  "mdi:flash": mdiFlash,
  "mdi:star": mdiStar,
  "mdi:washing-machine": mdiWashingMachine,
  "mdi:water-boiler": mdiWaterBoiler,
};

/** The real one knows thousands. */
class HaIcon extends HTMLElement {
  set icon(name: string) {
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.style.cssText =
      "display:block;width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px);fill:currentColor";
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", PATHS[name] ?? "");
    svg.append(path);
    root.replaceChildren(svg);
    this.dataset["icon"] = name;
  }
}

if (!customElements.get("ha-icon")) customElements.define("ha-icon", HaIcon);
