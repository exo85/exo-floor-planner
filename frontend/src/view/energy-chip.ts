import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { mdiLightningBolt } from "@mdi/js";
import { powerText, type EnergyNow } from "../core/energy.ts";
import { t } from "../i18n/index.ts";
import { iconPath } from "../ui/icons.ts";

/**
 * What the home uses right now. An element of its own, because this number changes every
 * second, and then nothing else has to be drawn again.
 *
 * @fires energy-toggled
 */
export class ExoEnergyChip extends LitElement {
  @property({ attribute: false }) now: EnergyNow | null = null;
  @property({ attribute: false }) language?: string;
  @property({ attribute: false }) isOpen = false;

  override render(): TemplateResult {
    const watts = this.now?.used ?? this.now?.known ?? null;
    const value = watts === null ? "" : powerText(watts, this.language);
    const label = value ? `${t("energy.open")}: ${value}` : t("energy.open");
    return html`<button
      type="button"
      title=${label}
      aria-label=${label}
      aria-expanded=${this.isOpen}
      @click=${() => this.dispatchEvent(new CustomEvent("energy-toggled"))}
    >
      ${iconPath(mdiLightningBolt)}${value ? html`<span>${value}</span>` : nothing}
    </button>`;
  }

  static override styles = css`
    button {
      display: flex;
      align-items: center;
      gap: 4px;
      min-width: 44px;
      min-height: 44px;
      padding: 0 11px;
      border: none;
      border-radius: 22px;
      background: var(--ph-surface);
      color: var(--ph-text-2);
      box-shadow:
        0 0 0 1px var(--ph-line),
        0 2px 8px rgba(0, 0, 0, 0.18);
      font: inherit;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }
    button[aria-expanded="true"] {
      color: var(--ph-accent);
      box-shadow:
        0 0 0 2px var(--ph-accent),
        0 2px 8px rgba(0, 0, 0, 0.18);
    }
    button:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: -4px;
    }
    svg {
      flex: none;
      width: 22px;
      height: 22px;
      fill: currentColor;
    }
    span {
      padding-inline-end: 3px;
      font-variant-numeric: tabular-nums;
    }
  `;
}
