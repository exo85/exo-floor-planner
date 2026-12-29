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
