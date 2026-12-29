import { LitElement, css, html, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import type { HomeAssistant } from "../data/hass.ts";
import { t } from "../i18n/index.ts";

export interface PlanhausCardConfig {
  type: string;
  plan?: string;
}

export class PlanhausCard extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;

  @state() private config?: PlanhausCardConfig;

  static getStubConfig(): Omit<PlanhausCardConfig, "type"> {
    return {};
  }

  setConfig(config: PlanhausCardConfig): void {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    this.config = config;
  }

  getCardSize(): number {
    return 8;
  }

  getGridOptions(): Record<string, number | string> {
    return { columns: 12, rows: 8, min_columns: 6, min_rows: 4 };
  }

  override render(): TemplateResult {
    return html`<ha-card>
      <p>${this.config ? t("card.loading") : ""}</p>
    </ha-card>`;
  }

  static override styles = css`
    ha-card {
      display: block;
      height: 100%;
      padding: 16px;
      box-sizing: border-box;
    }
  `;
}
