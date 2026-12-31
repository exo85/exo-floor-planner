/** The boxes in the panel of the editor. Every browser remembers which ones are open. */
import { css, html, nothing, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import { readSettings, writeSettings, type SectionId } from "../data/device-settings.ts";
import { t } from "../i18n/editor.ts";
import { icon, type IconName } from "./icons.ts";

export interface SectionOptions {
  readonly icon: IconName;
  /** The most important values. They are only there while the box is closed. */
  readonly hint?: string | null | undefined;
  /** For somebody who never touched this box. */
  readonly open?: boolean;
}

/** Since the page was opened. A private window stores nothing, and still has to remember it. */
const touched = new Map<SectionId, boolean>();

const isOpen = (id: SectionId, usual: boolean): boolean =>
  touched.get(id) ?? readSettings().sections?.[id] ?? usual;

function remember(id: SectionId, open: boolean): void {
  touched.set(id, open);
  writeSettings({ sections: { ...readSettings().sections, [id]: open } });
}

export function section(
  id: SectionId,
  title: string,
  content: unknown,
  { icon: picture, hint, open = false }: SectionOptions,
): TemplateResult {
  const toggled = (event: Event): void => {
    const now = (event.target as HTMLDetailsElement).open;
    if (now !== isOpen(id, open)) remember(id, now);
  };
  // The event above comes a moment later. Until then, a new state would close the box again.
  const pressed = (event: Event): void => {
    event.preventDefault();
    const box = (event.currentTarget as HTMLElement).parentElement as HTMLDetailsElement;
    box.open = !box.open;
    remember(id, box.open);
  };
  return html`<details class="section" ?open=${live(isOpen(id, open))} @toggle=${toggled}>
    <summary @click=${pressed}>
      ${icon(picture)}
      <div>
        <h3>${title}</h3>
        ${hint ? html`<small>${hint}</small>` : nothing}
      </div>
    </summary>
    <div class="content">${content}</div>
  </details>`;
}

function toggleAll(event: Event): void {
  const panel = (event.currentTarget as HTMLElement).closest(".panel");
  const all = [...(panel?.querySelectorAll<HTMLDetailsElement>("details.section") ?? [])];
  const open = all.some((box) => !box.open);
  for (const box of all) box.open = open;
}

/** What is selected, and a button for all boxes below it. */
export const panelHead = (title: string): TemplateResult =>
  html`<div class="panel-head">
    <h2>${title}</h2>
    <button
      type="button"
      class="icon-button"
      aria-label=${t("section.all")}
      title=${t("section.all")}
      @click=${toggleAll}
    >
      ${icon("unfold")}
    </button>
  </div>`;

export const sectionStyles = css`
  .panel-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }
  .panel-head h2 {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
  }
  .section + h2 {
    margin-top: 24px;
  }
  .section {
    margin: 0 0 8px;
    border: 1px solid var(--ph-line);
    border-radius: 14px;
  }
  .section[open] {
    border-color: var(--ph-accent);
    box-shadow: inset 0 0 0 0.5px var(--ph-accent);
  }
  .section > summary {
    display: flex;
    align-items: center;
    gap: 12px;
    box-sizing: border-box;
    min-height: 52px;
    padding: 6px 14px 6px 12px;
    border-radius: 13px;
    list-style: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .section > summary::-webkit-details-marker {
    display: none;
  }
  @media (hover: hover) {
    .section > summary:hover {
      background: var(--ph-line);
    }
  }
  .section > summary:focus-visible {
    outline: 2px solid var(--ph-accent);
    outline-offset: 2px;
  }
  .section > summary > svg {
    flex: none;
    width: 24px;
    height: 24px;
    fill: var(--ph-text-2);
  }
  .section[open] > summary > svg {
    fill: var(--ph-accent);
  }
  .section > summary > div {
    flex: 1;
    min-width: 0;
  }
  .section > summary h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 500;
    line-height: 1.3;
  }
  .section > summary small {
    display: block;
    overflow: hidden;
    font-size: 13px;
    line-height: 1.35;
    color: var(--ph-text-2);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .section[open] > summary small {
    display: none;
  }
  .section > summary::after {
    flex: none;
    width: 8px;
    height: 8px;
    margin: -4px 4px 0 0;
    border: solid var(--ph-text-2);
    border-width: 0 2px 2px 0;
    transform: rotate(45deg);
    content: "";
  }
  .section[open] > summary::after {
    margin-top: 6px;
    border-color: var(--ph-accent);
    transform: rotate(225deg);
  }
  .section > .content {
    padding: 4px 12px 0;
  }
  .section > .content > .buttons:last-child {
    margin-bottom: 12px;
  }
`;
