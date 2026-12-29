import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { areaName, placeableEntities, type EntityOption } from "../data/entities.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { stateText } from "../data/names.ts";
import { t } from "../i18n/editor.ts";
import { entityIconPath, iconPath } from "../ui/icons.ts";
import { planColors } from "../ui/theme.ts";
import { icon } from "./icons.ts";

const MAX_SHOWN = 120;

/**
 * Devices by area, with a search field.
 * @fires entity-picked with `{ entityId: string }`
 */
export class PlanhausEntityList extends LitElement {
  @property({ attribute: false }) hass!: HomeAssistant;
  /** Only show some of them. */
  @property({ attribute: false }) filter: ((entityId: string) => boolean) | null = null;
  /** This area comes first. */
  @property({ attribute: false }) firstArea: string | null = null;
  /** Already on the plan. */
  @property({ attribute: false }) placed: ReadonlySet<string> = new Set();

  @state() private query = "";
  private options: EntityOption[] | null = null;

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    // States change all the time. The list of devices does not.
    const before = changed.get("hass") as HomeAssistant | undefined;
    if (!this.options || (before && before.entities !== this.hass.entities)) {
      this.options = placeableEntities(this.hass);
    }
  }

  private get found(): EntityOption[] {
    const words = this.query.toLowerCase().split(/\s+/).filter(Boolean);
    return this.options!.filter((o) => {
      if (this.filter && !this.filter(o.id)) return false;
      if (words.length === 0) return true;
      const text = `${o.name} ${o.id} ${areaName(this.hass, o.areaId) ?? ""}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }

  override render(): TemplateResult {
    const { found } = this;
    const groups = new Map<string | null, EntityOption[]>();
    for (const option of found) {
      const list = groups.get(option.areaId);
      if (list) list.push(option);
      else groups.set(option.areaId, [option]);
    }
    const rank = (id: string | null): number =>
      id === this.firstArea && id !== null ? 0 : id === null ? 2 : 1;
    const name = (id: string | null): string => areaName(this.hass, id) ?? t("device.no_area");
    const sorted = [...groups].sort(
      ([a], [b]) => rank(a) - rank(b) || name(a).localeCompare(name(b)),
    );
    let left = MAX_SHOWN;
    return html`
      <input
        type="search"
        placeholder=${t("device.search")}
        aria-label=${t("device.search")}
        .value=${this.query}
        @input=${(event: Event) => {
          this.query = (event.target as HTMLInputElement).value;
        }}
      />
      ${found.length === 0 ? html`<p>${t("device.none_found")}</p>` : nothing}
      ${sorted.map(([areaId, options]) => {
        const shown = options.slice(0, Math.max(0, left));
        left -= shown.length;
        return shown.length === 0
          ? nothing
          : html`<h3>${name(areaId)}</h3>
              ${shown.map((o) => this.renderOption(o))}`;
      })}
      ${
        found.length > MAX_SHOWN
          ? html`<p>${t("device.more", { count: found.length - MAX_SHOWN })}</p>`
          : nothing
      }
    `;
  }

  private renderOption(option: EntityOption): TemplateResult {
    const entity = this.hass.states[option.id];
    const placed = this.placed.has(option.id);
    return html`<button
      type="button"
      @click=${() =>
        this.dispatchEvent(new CustomEvent("entity-picked", { detail: { entityId: option.id } }))}
    >
      ${iconPath(entityIconPath(option.id, entity))}
      <span class="name">${option.name}<small>${option.id}</small></span>
      ${
        placed
          ? html`<span class="placed" title=${t("device.on_plan")}>${icon("check")}</span>`
          : html`<span class="state">${entity ? stateText(this.hass, entity) : ""}</span>`
      }
    </button>`;
  }

  static override styles = [
    planColors,
    css`
      :host {
        display: block;
      }
      input {
        position: sticky;
        top: 0;
        z-index: 1;
        box-sizing: border-box;
        width: 100%;
        height: 44px;
        padding: 0 12px;
        border: 1px solid var(--ph-line);
        border-radius: 12px;
        background: var(--ph-surface);
        color: inherit;
        font: inherit;
        font-size: 16px;
      }
      input:focus {
        outline: 2px solid var(--ph-accent);
        outline-offset: -1px;
      }
      h3 {
        margin: 16px 0 4px;
        font-size: 13px;
        font-weight: 500;
        color: var(--ph-text-2);
      }
      p {
        color: var(--ph-text-2);
      }
      button {
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        min-height: 48px;
        padding: 4px 8px;
        border: none;
        border-radius: 12px;
        background: none;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;
      }
      button:hover {
        background: var(--ph-line);
      }
      button:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: -2px;
      }
      svg {
        flex: none;
        width: 22px;
        height: 22px;
        fill: var(--ph-text-2);
      }
      .name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      small {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        font-size: 11px;
        color: var(--ph-text-2);
      }
      .state {
        flex: none;
        max-width: 90px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 12px;
        color: var(--ph-text-2);
      }
      .placed svg {
        fill: #43a047;
      }
    `,
  ];
}
