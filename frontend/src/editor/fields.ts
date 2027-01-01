/** Form fields for the properties panel. */
import { css, html, nothing, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import { t } from "../i18n/editor.ts";
import { lengthText, parseLength } from "../core/lengths.ts";
import { icon } from "./icons.ts";
import { currentUnit } from "./lengths.ts";
import { startTyping, stopTyping, typed as typedValue } from "./typing.ts";

/** Reads "3,5" and "3.5". People type what their keyboard has. */
export function parseNumber(text: string): number | null {
  const clean = text
    .trim()
    .replace(",", ".")
    .replace(/\s*(m|cm|°)$/, "");
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) ? value : null;
}

const show = (value: number, digits: number): string => String(+value.toFixed(digits));

export function numberField(options: {
  label: string;
  /** `null`: several things with different values. */
  value: number | null;
  unit?: string;
  min?: number;
  max?: number;
  digits?: number;
  change: (value: number) => void;
}): TemplateResult {
  const { label, value, unit = "m", min = -Infinity, max = Infinity, digits = 2, change } = options;
  // Lengths are in metres or centimetres, and one reads and types them in feet and inches.
  const metre = unit === "m" ? 1 : unit === "cm" ? 0.01 : null;
  const feet = metre !== null && currentUnit() === "ft";
  const shown = value === null ? "" : feet ? lengthText(value * metre, "ft") : show(value, digits);
  const read = (text: string): number | null => {
    if (metre === null) return parseNumber(text);
    // Without a unit, a thin thing is so many inches, and a long one so many feet.
    const typed = parseLength(
      text,
      feet ? (unit === "cm" ? "in" : "ft") : unit === "cm" ? "cm" : "m",
    );
    return typed === null ? null : typed / metre;
  };
  const apply = (event: Event): void => {
    stopTyping(event);
    const input = event.target as HTMLInputElement;
    const typed = read(input.value);
    // What can not be read goes back to the old value.
    if (typed === null) input.value = shown;
    else if (input.value !== shown) change(Math.min(max, Math.max(min, typed)));
  };
  return html`<label class="field number">
    <span>${label}</span>
    <span class=${feet ? "with-unit feet" : "with-unit"}>
      <input
        type="text"
        inputmode=${feet ? "text" : "decimal"}
        autocomplete="off"
        placeholder=${value === null ? t("field.mixed") : ""}
        .value=${typedValue(shown)}
        @input=${startTyping}
        @change=${apply}
        @blur=${stopTyping}
        @focus=${(event: Event) => (event.target as HTMLInputElement).select()}
      />
      ${feet ? nothing : html`<span class="unit">${unit}</span>`}
    </span>
  </label>`;
}

/** A small number with buttons for one less and one more. */
export const countField = (options: {
  label: string;
  value: number;
  /** Several things with different numbers. The next one starts from `value`. */
  mixed?: boolean;
  min?: number;
  max: number;
  change: (value: number) => void;
}): TemplateResult => {
  const { label, value, mixed = false, min = 0, max, change } = options;
  const step = (by: number, text: string, disabled: boolean): TemplateResult =>
    html`<button
      type="button"
      class="icon-button"
      aria-label=${`${label}: ${text}`}
      title=${text}
      ?disabled=${disabled}
      @click=${() => change(value + by)}
    >
      ${icon(by > 0 ? "plus" : "minus")}
    </button>`;
  return html`<div class="field count" role="group" aria-label=${label}>
    <span>${label}</span>
    <div>
      ${step(-1, t("field.less"), value <= min)}
      <output>${mixed ? "…" : value}</output>
      ${step(1, t("field.more"), value >= max)}
    </div>
  </div>`;
};

export const textField = (options: {
  label: string;
  value: string;
  placeholder?: string;
  change: (value: string) => void;
}): TemplateResult =>
  html`<label class="field">
    <span>${options.label}</span>
    <input
      type="text"
      autocomplete="off"
      maxlength="200"
      placeholder=${options.placeholder ?? ""}
      .value=${live(options.value)}
      @input=${(event: Event) => options.change((event.target as HTMLInputElement).value)}
    />
  </label>`;

export const selectField = <T extends string>(options: {
  label: string;
  /** `null`: several things with different values. */
  value: T | null;
  options: readonly { readonly value: T; readonly label: string }[];
  change: (value: T) => void;
}): TemplateResult =>
  html`<label class="field">
    <span>${options.label}</span>
    <select
      @change=${(event: Event) => options.change((event.target as HTMLSelectElement).value as T)}
    >
      ${
        options.value === null
          ? html`<option value="" disabled .selected=${live(true)}>${t("rooms.different")}</option>`
          : nothing
      }
      ${options.options.map(({ value, label }) => {
        // Not the value of the list: other options may come only after it.
        const chosen = live(value === options.value);
        return html`<option value=${value} .selected=${chosen}>${label}</option>`;
      })}
    </select>
  </label>`;

/** For values where one looks at the plan, not at the number. */
export const rangeField = (options: {
  label: string;
  /** On the slider */
  value: number;
  min: number;
  max: number;
  step: number;
  /** What the value means, for example "50 %" */
  shown: string;
  change: (value: number) => void;
}): TemplateResult =>
  html`<label class="field range">
    <span>${options.label}</span>
    <span class="shown" aria-hidden="true">${options.shown}</span>
    <input
      type="range"
      min=${options.min}
      max=${options.max}
      step=${options.step}
      aria-valuetext=${options.shown}
      .value=${live(String(options.value))}
      @input=${(event: Event) => options.change(Number((event.target as HTMLInputElement).value))}
    />
  </label>`;

export const checkField = (options: {
  label: string;
  value: boolean;
  change: (value: boolean) => void;
}): TemplateResult =>
  html`<label class="check">
    <input
      type="checkbox"
      .checked=${live(options.value)}
      @change=${(event: Event) => options.change((event.target as HTMLInputElement).checked)}
    />
    <span>${options.label}</span>
  </label>`;

/** Opens a list. The cross removes the choice. */
export const linkField = (options: {
  label: string;
  value: string | null;
  placeholder: string;
  clearLabel: string;
  choose: () => void;
  clear: () => void;
}): TemplateResult =>
  html`<div class="field">
    <span>${options.label}</span>
    <div class="link">
      <button type="button" class="chooser" @click=${options.choose}>
        ${options.value ?? html`<em>${options.placeholder}</em>`}
      </button>
      ${
        options.value
          ? html`<button
              type="button"
              class="icon-button"
              aria-label=${options.clearLabel}
              title=${options.clearLabel}
              @click=${options.clear}
            >
              ${icon("close")}
            </button>`
          : nothing
      }
    </div>
  </div>`;

export const button = (
  label: string,
  click: () => void,
  options: { icon?: Parameters<typeof icon>[0]; look?: string; disabled?: boolean } = {},
): TemplateResult =>
  html`<button
    type="button"
    class=${`button ${options.look ?? ""}`}
    ?disabled=${options.disabled ?? false}
    @click=${click}
  >
    ${options.icon ? icon(options.icon) : nothing}<span>${label}</span>
  </button>`;

/** Place and size of something locked can be read, but not changed. */
export const unlessLocked = (locked: boolean, content: TemplateResult): TemplateResult =>
  html`<fieldset class="lockable" ?disabled=${locked}>${content}</fieldset>`;

export const fieldStyles = css`
  .lockable {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: none;
  }
  .lockable:disabled {
    opacity: 0.55;
  }
  .field {
    display: block;
    margin: 0 0 12px;
  }
  .field > span:first-child {
    display: block;
    margin-bottom: 4px;
    font-size: 13px;
    color: var(--ph-text);
  }
  .field input,
  .field select,
  .chooser {
    box-sizing: border-box;
    width: 100%;
    height: 44px;
    padding: 0 12px;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
    background: var(--ph-surface);
    color: var(--ph-text);
    font: inherit;
    font-size: 16px;
    text-align: start;
  }
  .field input:focus,
  .field select:focus {
    outline: 2px solid var(--ph-accent);
    outline-offset: -1px;
  }
  .range {
    display: grid;
    grid-template-columns: 1fr auto;
  }
  .range .shown {
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    color: var(--ph-text-2);
  }
  .field.range input {
    grid-column: 1 / -1;
    height: 32px;
    padding: 0;
    border: none;
    background: none;
    accent-color: var(--ph-accent);
  }
  .count > div {
    display: grid;
    grid-template-columns: 44px 1fr 44px;
    align-items: center;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
  }
  .count output {
    font-size: 16px;
    font-variant-numeric: tabular-nums;
    text-align: center;
  }
  .with-unit {
    position: relative;
    display: block;
  }
  .with-unit input {
    padding-inline-end: 44px;
  }
  .unit {
    position: absolute;
    inset-inline-end: 12px;
    top: 0;
    line-height: 44px;
    color: var(--ph-text-2);
    pointer-events: none;
  }
  .row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 8px;
    align-items: end;
  }
  .row.three {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .row.three .with-unit input {
    padding-inline: 8px 24px;
  }
  .row.three .with-unit.feet input {
    padding-inline: 8px;
  }
  .row.three .unit {
    inset-inline-end: 8px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    cursor: pointer;
  }
  .check input {
    width: 20px;
    height: 20px;
    margin: 0;
    accent-color: var(--ph-accent);
  }
  .link {
    display: flex;
    gap: 4px;
  }
  .chooser {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }
  .chooser em {
    font-style: normal;
    color: var(--ph-text-2);
  }
  .button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 16px;
    border: 1px solid var(--ph-line);
    border-radius: 22px;
    background: none;
    color: var(--ph-text);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .button svg {
    flex: none;
    width: 20px;
    height: 20px;
    fill: currentColor;
  }
  @media (hover: hover) {
    .button:hover:not([disabled]) {
      background: var(--ph-line);
    }
  }
  .button.main {
    border-color: transparent;
    background: var(--ph-accent);
    color: var(--ph-own-on-accent, var(--text-primary-color, #fff));
  }
  @media (hover: hover) {
    .button.main:hover:not([disabled]) {
      background: var(--ph-accent);
      filter: brightness(1.1);
    }
  }
  .button.danger {
    color: var(--ph-error);
  }
  .button[disabled] {
    opacity: 0.45;
    cursor: default;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 4px 0 16px;
  }
`;
