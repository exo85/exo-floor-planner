import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { mdiFormatListBulleted } from "@mdi/js";
import { HEAT_KINDS, heatStops, isHeatKind, type HeatKind, type HeatMap } from "../core/heat.ts";
import { t } from "../i18n/heat.ts";
import { icon, iconPath } from "../ui/icons.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { scaleWords, type Words } from "./text.ts";

/** The colours of a heat map, with their words. */
export function renderScale(map: HeatMap, words: Words, dark: boolean): TemplateResult {
  const stops = heatStops(map.kind, dark);
  const names = scaleWords(map, words);
  const isSteps = map.scale.shape === "steps";
  return html`<div class="scale" role="img" aria-label=${names.join(" – ")}>
    <div
      class="colors"
      style=${isSteps ? "" : `background:linear-gradient(to right,${stops.join()})`}
    >
      ${isSteps ? stops.map((color) => html`<i style=${`background:${color}`}></i>`) : nothing}
    </div>
    <div class=${isSteps ? "words steps" : "words"}>
      ${names.map((name) => html`<span>${name}</span>`)}
    </div>
  </div>`;
}

export const scaleStyles = css`
  .colors {
    display: flex;
    gap: 2px;
    height: 10px;
    overflow: hidden;
    border-radius: 5px;
  }
  .colors i {
    flex: 1;
  }
  .words {
    display: flex;
    justify-content: space-between;
    margin-top: 3px;
    color: var(--ph-text-2);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    line-height: 16px;
    white-space: nowrap;
  }
  .words span {
    flex: 1;
    text-align: center;
  }
  .words:not(.steps) span:first-child {
    text-align: start;
  }
  .words:not(.steps) span:last-child {
    text-align: end;
  }
`;

/**
 * Below the plan: what the colours mean, and another map.
 *
 * @fires heat-kind with the chosen map
 * @fires heat-list to open or close the list of rooms
 * @fires heat-off
 */
export class ExoHeatLegend extends LitElement {
  @property({ attribute: false }) map?: HeatMap;
  @property({ attribute: false }) words: Words = {};
  @property({ type: Boolean, reflect: true }) dark = false;
  @property({ attribute: false }) isListOpen = false;
  /** The card always shows a map, so there is nothing to turn off. */
  @property({ attribute: false }) canClose = true;

  override render(): TemplateResult | typeof nothing {
    const { map } = this;
    if (!map) return nothing;
    return html`<div class="legend" role="group" aria-label=${t("title")}>
      <select aria-label=${t("kind")} @change=${this.onKind}>
        ${HEAT_KINDS.map(
          (kind) => html`<option value=${kind} ?selected=${kind === map.kind}>${t(kind)}</option>`,
        )}
      </select>
      ${renderScale(map, this.words, this.dark)}
      <span class="buttons">
        <button
          type="button"
          class="icon-button"
          title=${t("list")}
          aria-label=${t("list")}
          aria-expanded=${this.isListOpen}
          @click=${() => this.dispatchEvent(new CustomEvent("heat-list"))}
        >
          ${iconPath(mdiFormatListBulleted)}
        </button>
        ${
          this.canClose
            ? html`<button
                type="button"
                class="icon-button"
                title=${t("off")}
                aria-label=${t("off")}
                @click=${() => this.dispatchEvent(new CustomEvent("heat-off"))}
              >
                ${icon("close")}
              </button>`
            : nothing
        }
      </span>
    </div>`;
  }

  private onKind(event: Event): void {
    const { value } = event.target as HTMLSelectElement;
    if (isHeatKind(value)) {
      this.dispatchEvent(new CustomEvent<HeatKind>("heat-kind", { detail: value }));
    }
  }

  static override styles = [
    planColors,
    iconButtons,
    scaleStyles,
    css`
      :host {
        display: block;
        container-type: inline-size;
        color: var(--ph-text);
        background: var(--ph-surface);
        font-size: 14px;
      }
      .legend {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        gap: 2px 8px;
        padding: 4px 4px 8px 12px;
      }
      .scale {
        grid-column: 1 / -1;
        margin-inline-end: 8px;
      }
      .buttons {
        display: flex;
        grid-row: 1;
        grid-column: 2;
      }
      select {
        min-width: 0;
        max-width: 100%;
        height: 40px;
        margin-inline-start: -4px;
        padding: 0 12px 0 4px;
        border: none;
        border-radius: 8px;
        background: var(--ph-surface);
        color: var(--ph-text);
        font: inherit;
        font-size: 15px;
        font-weight: 500;
        cursor: pointer;
      }
      select:focus-visible {
        outline: 2px solid var(--ph-accent);
      }
      .icon-button[aria-expanded="true"] {
        color: var(--ph-accent);
      }
      @container (min-width: 560px) {
        .legend {
          grid-template-columns: auto minmax(0, 1fr) auto;
          gap: 16px;
          padding-block: 6px;
        }
        .scale {
          grid-row: 1;
          grid-column: 2;
        }
        .buttons {
          grid-column: 3;
        }
      }
    `,
  ];
}
