/** The search field on top of a list. It stays in sight while the list scrolls. */
import { css, html, nothing, type TemplateResult } from "lit";
import { t } from "../i18n/editor.ts";
import { icon } from "./icons.ts";

/**
 * The word can be there from before, so the cross that deletes it is always in sight. Browsers
 * only show their own one while the mouse is over the field, or not at all.
 */
export const searchField = (options: {
  label: string;
  value: string;
  change: (value: string) => void;
}): TemplateResult =>
  html`<div class="search">
    <div>
      <input
        type="search"
        placeholder=${options.label}
        aria-label=${options.label}
        .value=${options.value}
        @input=${(event: Event) => options.change((event.target as HTMLInputElement).value)}
      />
      ${
        options.value
          ? html`<button
              type="button"
              class="icon-button"
              aria-label=${t("search.clear")}
              title=${t("search.clear")}
              @click=${(event: Event) => {
                const button = event.currentTarget as HTMLElement;
                button.parentElement!.querySelector("input")!.focus();
                options.change("");
              }}
            >
              ${icon("clear")}
            </button>`
          : nothing
      }
    </div>
  </div>`;

/** Needs `iconButtons` as well. */
export const searchStyles = css`
  .search {
    position: sticky;
    top: 0;
    z-index: 1;
    margin-block: -8px -4px;
    padding-block: 8px 4px;
    background: var(--ph-surface);
  }
  /* A flex box makes room for the button that hides the panel on a phone. */
  .search > div {
    position: relative;
    display: flex;
  }
  .search input {
    flex: 1;
    box-sizing: border-box;
    min-width: 0;
    height: 44px;
    padding: 0;
    padding-inline: 12px 44px;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
    background: var(--ph-surface);
    color: inherit;
    font: inherit;
    font-size: 16px;
  }
  .search input:focus {
    outline: 2px solid var(--ph-accent);
    outline-offset: -1px;
  }
  .search input::-webkit-search-cancel-button {
    display: none;
  }
  .search .icon-button {
    position: absolute;
    top: 0;
    inset-inline-end: 0;
    background: none;
  }
  .search .icon-button svg {
    width: 20px;
    height: 20px;
  }
`;
