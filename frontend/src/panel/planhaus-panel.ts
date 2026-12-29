import { LitElement, css, html, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import type { HomeAssistant } from "../data/hass.ts";
import { t } from "../i18n/index.ts";

export class PlanhausPanel extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ type: Boolean, reflect: true }) narrow = false;

  override render(): TemplateResult {
    return html`<h1>${t("card.name")}</h1>`;
  }

  static override styles = css`
    :host {
      display: block;
      padding: 16px;
    }
  `;
}
