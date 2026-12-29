import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { areaName, placeableEntities, type EntityOption } from "../data/entities.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { stateText } from "../data/names.ts";
import { t } from "../i18n/editor.ts";
import { entityIconPath, iconPath } from "../ui/icons.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { icon } from "./icons.ts";
import { searchField, searchStyles } from "./search-field.ts";

const MAX_SHOWN = 120;

/**
 * Devices by area, with a search field.
 * @fires entity-picked with `{ entityId: string }`
 * @fires query-changed with `{ query: string }`
 */
export class ExoEntityList extends LitElement {
  @property({ attribute: false }) hass!: HomeAssistant;
  /** Only show some of them. */
  @property({ attribute: false }) filter: ((entityId: string) => boolean) | null = null;
  /** This area comes first. */
  @property({ attribute: false }) firstArea: string | null = null;
  /** Already on the plan. */
  @property({ attribute: false }) placed: ReadonlySet<string> = new Set();
  /** What is searched for. */
  @property({ attribute: false }) query = "";

  private options: EntityOption[] | null = null;

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    // States change all the time. The list of devices does not.
    const before = changed.get("hass") as HomeAssistant | undefined;
    if (!this.options || (before && before.entities !== this.hass.entities)) {
      this.options = placeableEntities(this.hass);
    }
  }

  /** The cursor goes to the search field, ready for typing. */
  override focus(): void {
    this.renderRoot.querySelector("input")?.focus();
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
      ${searchField({
        label: t("device.search"),
        value: this.query,
        change: (query) => {
          this.query = query;
          this.dispatchEvent(new CustomEvent("query-changed", { detail: { query } }));
        },
      })}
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
      class="option"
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
    iconButtons,
    searchStyles,
    css`
      :host {
        display: block;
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
      .option {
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
      .option:hover {
        background: var(--ph-line);
      }
      .option svg {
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
      .option .placed svg {
        fill: #43a047;
      }
    `,
  ];
}
