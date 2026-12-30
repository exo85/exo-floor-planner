import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import {
  SEARCH_ALL,
  hasFilter,
  searchDevices,
  type Choice,
  type DeviceSearch,
  type FoundDevices,
} from "../data/device-search.ts";
import { areaName, placeableEntities, type EntityOption } from "../data/entities.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { stateText } from "../data/names.ts";
import { t } from "../i18n/editor.ts";
import { entityIconPath, iconPath } from "../ui/icons.ts";
import { Menus, inheritMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { icon } from "./icons.ts";
import { searchField, searchStyles } from "./search-field.ts";

const MAX_SHOWN = 120;

/**
 * Devices by area, with a search field.
 * @fires entity-picked with `{ entityId: string }`
 * @fires search-changed with `{ search: DeviceSearch }`
 */
export class ExoEntityList extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) hass!: HomeAssistant;
  /** Only show some of them. */
  /** Also entities that nobody can put on the plan. */
  @property({ attribute: false }) everything = false;
  @property({ attribute: false }) filter: ((entityId: string) => boolean) | null = null;
  /** This area comes first. */
  @property({ attribute: false }) firstArea: string | null = null;
  /** Already on the plan. */
  @property({ attribute: false }) placed: ReadonlySet<string> = new Set();
  /** What is searched for. */
  @property({ attribute: false }) search: DeviceSearch = SEARCH_ALL;
  /** Also lets people choose an area and a kind of device. */
  @property({ type: Boolean }) filters = false;
  /** On a phone, only the search field stays in sight. */
  @property({ type: Boolean, reflect: true }) compact = false;

  private options: EntityOption[] | null = null;

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    // States change all the time. The list of devices does not.
    const before = changed.get("hass") as HomeAssistant | undefined;
    if (!this.options || (before && before.entities !== this.hass.entities)) {
      this.options = placeableEntities(this.hass, this.everything);
    }
  }

  /** The cursor goes to the search field, ready for typing. */
  override focus(): void {
    this.renderRoot.querySelector("input")?.focus();
  }

  private change(change: Partial<DeviceSearch>): void {
    this.search = { ...this.search, ...change };
    this.dispatchEvent(new CustomEvent("search-changed", { detail: { search: this.search } }));
  }

  override render(): TemplateResult {
    const { filter, hass, placed, search } = this;
    const possible = filter ? this.options!.filter((o) => filter(o.id)) : this.options!;
    const found = searchDevices(hass, possible, search, placed);
    const groups = new Map<string | null, EntityOption[]>();
    for (const option of found.options) {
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
        value: search.words,
        change: (words) => this.change({ words }),
      })}
      ${this.filters ? this.renderFilters(found) : nothing}
      ${found.options.length === 0 ? html`<p role="status">${t("device.none_found")}</p>` : nothing}
      ${sorted.map(([areaId, options]) => {
        const shown = options.slice(0, Math.max(0, left));
        left -= shown.length;
        return shown.length === 0
          ? nothing
          : html`<h3>${name(areaId)}</h3>
              ${shown.map((o) => this.renderOption(o))}`;
      })}
      ${
        found.options.length > MAX_SHOWN
          ? html`<p>${t("device.more", { count: found.options.length - MAX_SHOWN })}</p>`
          : nothing
      }
    `;
  }

  private renderFilters(found: FoundDevices): TemplateResult {
    const { search } = this;
    const option = ({ value, count }: Omit<Choice<string>, "name">, name: string): TemplateResult =>
      html`<option value=${value} ?selected=${value === search.place || value === search.kind}>
        ${t("filter.choice", { name, count })}
      </option>`;
    const place = (c: Choice<string>): TemplateResult => option(c, c.name);
    const { floors, areas, withoutArea, kinds, missing } = found;
    return html`<div class="filters">
      <select
        class=${search.place ? "active" : ""}
        aria-label=${t("filter.area")}
        .value=${live(search.place)}
        @change=${(event: Event) => this.change({ place: (event.target as HTMLSelectElement).value })}
      >
        <option value="">${t("filter.all_areas")}</option>
        ${floors.map(
          (floor) =>
            html`<optgroup label=${floor.name}>
              ${option(floor, t("filter.floor", { name: floor.name }))} ${floor.areas.map(place)}
            </optgroup>`,
        )}
        ${areas.map(place)} ${withoutArea ? option(withoutArea, t("device.no_area")) : nothing}
      </select>
      <select
        class=${search.kind ? "active" : ""}
        aria-label=${t("filter.kind")}
        .value=${live(search.kind)}
        @change=${(event: Event) =>
          this.change({ kind: (event.target as HTMLSelectElement).value as DeviceSearch["kind"] })}
      >
        <option value="">${t("filter.all_kinds")}</option>
        ${kinds.map((kind) => option(kind, t(`kind.${kind.value}`)))}
      </select>
      <div class="more">
        <label>
          <input
            type="checkbox"
            .checked=${live(search.missing)}
            @change=${(event: Event) =>
              this.change({ missing: (event.target as HTMLInputElement).checked })}
          />
          <span>${t("filter.choice", { name: t("filter.missing"), count: missing })}</span>
        </label>
        ${
          hasFilter(search)
            ? html`<button type="button" class="reset" @click=${() => this.change(SEARCH_ALL)}>
                ${t("filter.reset")}
              </button>`
            : nothing
        }
      </div>
    </div>`;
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
      .filters {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 4px 8px;
        padding-top: 8px;
      }
      :host(:not([compact])) .filters {
        position: sticky;
        top: 56px;
        z-index: 1;
        background: var(--ph-surface);
      }
      select {
        box-sizing: border-box;
        min-width: 0;
        height: 40px;
        padding: 0 4px 0 10px;
        border: 1px solid var(--ph-line);
        border-radius: 12px;
        background: var(--ph-surface);
        color: inherit;
        font: inherit;
        font-size: 14px;
        text-overflow: ellipsis;
      }
      select:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: -1px;
      }
      select.active {
        border-color: var(--ph-accent);
        box-shadow: inset 0 0 0 1px var(--ph-accent);
      }
      .more {
        display: flex;
        grid-column: 1 / -1;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-height: 36px;
        font-size: 13px;
      }
      label {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 36px;
        cursor: pointer;
      }
      input[type="checkbox"] {
        flex: none;
        width: 18px;
        height: 18px;
        margin: 0;
        accent-color: var(--ph-accent);
      }
      .reset {
        flex: none;
        min-height: 36px;
        padding: 0 10px;
        border: none;
        border-radius: 18px;
        background: none;
        color: var(--ph-accent);
        font: inherit;
        font-weight: 500;
        cursor: pointer;
      }
      @media (hover: hover) {
        .reset:hover {
          background: var(--ph-line);
        }
      }
      @media (pointer: coarse) {
        select {
          height: 44px;
          /* Some phones zoom in on smaller text. */
          font-size: 16px;
        }
        .more,
        label,
        .reset {
          min-height: 44px;
        }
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
    inheritMenus,
  ];
}
