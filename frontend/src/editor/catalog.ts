/** The furniture to choose from. The pictures are drawn from the real models. */
import { currentUnit, sizeText } from "./lengths.ts";
import { LitElement, css, html, nothing, svg, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { guard } from "lit/directives/guard.js";
import { repeat } from "lit/directives/repeat.js";
import { darken, toneColor } from "../core/colors.ts";
import {
  FURNITURE,
  FURNITURE_GROUPS,
  type FurnitureGroup,
  type FurnitureType,
  furnitureParts,
} from "../core/furniture.ts";
import type { Furniture } from "../core/types.ts";
import { pictureOf, type Picture } from "../core/furniture/picture.ts";
import { t } from "../i18n/editor.ts";
import { readSettings, writeSettings } from "../data/device-settings.ts";
import { Menus, inheritMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { pieceName, pieceWords } from "./inspector.ts";
import { modernCatalog } from "./catalog-modern.ts";
import { icon } from "./icons.ts";
import { searchField, searchStyles } from "./search-field.ts";

const pictures = new Map<string, Picture>();
/** The list closes when a piece is placed, and opens again for the next one. */
let lastGroup: FurnitureGroup = "living";
/** The modern list can have several open at once. */
const openGroups = new Set<FurnitureGroup>([lastGroup]);

const FILTERS = ["all", "favourites", "lamps", "outside"] as const;
type Filter = (typeof FILTERS)[number];
let lastFilter: Filter = "all";
const LAMPS = new Set<FurnitureGroup>(["lamps", "outdoor_lamps"]);
const OUTSIDE = new Set<FurnitureGroup>([
  "outdoor",
  "outdoor_lamps",
  "roofs",
  "plants",
  "water",
  "fences",
  "vehicles",
]);

/** So many pictures are drawn at once. The others follow, so that typing never has to wait. */
const AT_ONCE = 30;

export function piecePicture(
  { type, w, d, h, parts }: FurnitureType,
  dark: boolean,
): TemplateResult {
  let picture = pictures.get(type);
  if (!picture) {
    picture = pictureOf(parts(w, d, h));
    pictures.set(type, picture);
  }
  return drawn(picture, dark);
}

const modelPictures = new Map<string, Picture>();

function modelPicture(piece: Furniture, dark: boolean): TemplateResult {
  const { id } = piece.model!;
  let picture = modelPictures.get(id);
  if (!picture) {
    picture = pictureOf(furnitureParts(piece));
    modelPictures.set(id, picture);
  }
  return drawn(picture, dark, piece.model!.color);
}

function drawn(picture: Picture, dark: boolean, main: string | null = null): TemplateResult {
  const [left, top, width, height] = picture.box;
  const edge = Math.max(width, height) * 0.03;
  const box = [left - edge, top - edge, width + 2 * edge, height + 2 * edge];
  return html`<svg viewBox=${box.join(" ")} aria-hidden="true">
    ${picture.faces.map(({ points, tone, light, opacity }) => {
      const color = darken(toneColor(tone, main, null), 1 - light * (dark ? 0.82 : 1));
      return svg`<path fill=${color} stroke=${darken(color, 0.18)}
        fill-opacity=${opacity}
        d=${`M${points.map((p) => `${p[0].toFixed(3)} ${p[1].toFixed(3)}`).join("L")}Z`} />`;
    })}
  </svg>`;
}

/**
 * All furniture, by group or by a search word.
 * @fires piece-picked with `{ type: string }`
 * @fires own-model-picked with `{ piece: Furniture }`
 * @fires own-model-wanted to choose a file
 * @fires query-changed with `{ query: string }`
 */
export class ExoCatalog extends LitElement {
  @property({ attribute: false }) chosen: string | null = null;
  @property({ type: Boolean, reflect: true }) dark = false;
  /** What is searched for. */
  @property({ attribute: false }) query = "";

  /** Pieces with own 3D models, each model once. Null where there is no place for new ones. */
  @property({ attribute: false }) own: readonly Furniture[] | null = null;

  @state() private group = lastGroup;
  @state() private filter = lastFilter;
  @state() private favourites: ReadonlySet<string> = new Set(readSettings().favourites ?? []);
  private readonly menus = new Menus(this);
  @state() private shown = AT_ONCE;
  private next = 0;

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearTimeout(this.next);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.requestUpdate();
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has("query") || changed.has("group") || changed.has("filter")) this.shown = AT_ONCE;
  }

  override updated(): void {
    window.clearTimeout(this.next);
    const all = this.menus.isModern ? this.unfolded : this.found.length;
    if (this.shown >= all) return;
    this.next = window.setTimeout(() => {
      this.shown += AT_ONCE;
    }, 30);
  }

  /** The cursor goes to the search field, ready for typing. */
  override focus(): void {
    this.renderRoot.querySelector("input")?.focus();
  }

  private get found(): readonly FurnitureType[] {
    const words = this.query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      return this.menus.isModern ? FURNITURE : FURNITURE.filter((f) => f.group === this.group);
    }
    return FURNITURE.filter((f) => {
      const text = `${pieceName(f.type)} ${pieceWords(f.type)} ${t(`group.${f.group}`)}`;
      return words.every((word) => text.toLowerCase().includes(word));
    });
  }

  private passes({ type, group }: FurnitureType): boolean {
    if (this.filter === "favourites") return this.favourites.has(type);
    if (this.filter === "lamps") return LAMPS.has(group);
    return this.filter === "all" || OUTSIDE.has(group);
  }

  /** With a word or a star, there is little left, and nothing has to be opened. */
  private isUnfolded(group: FurnitureGroup): boolean {
    return this.query.trim() !== "" || this.filter === "favourites" || openGroups.has(group);
  }

  /** How many pieces the open groups have. */
  private get unfolded(): number {
    return this.found.filter((f) => this.passes(f) && this.isUnfolded(f.group)).length;
  }

  private star(type: string): void {
    const now = new Set(this.favourites);
    if (!now.delete(type)) now.add(type);
    this.favourites = now;
    writeSettings({ favourites: [...now] });
  }

  private pick(type: string): void {
    this.dispatchEvent(new CustomEvent("piece-picked", { detail: { type } }));
  }

  private renderModern(): TemplateResult {
    const found = this.found.filter((f) => this.passes(f));
    let left = this.shown;
    return html`<div class="chips" role="group" aria-label=${t("furniture.filter")}>
        ${FILTERS.map(
          (filter) =>
            html`<button
              type="button"
              aria-pressed=${filter === this.filter}
              @click=${() => {
                this.filter = lastFilter = filter;
              }}
            >
              ${t(`furniture.filter_${filter}`)}
            </button>`,
        )}
      </div>
      ${FURNITURE_GROUPS.map((group) => {
        const pieces = found.filter((f) => f.group === group);
        if (pieces.length === 0) return nothing;
        const isOpen = this.isUnfolded(group);
        const now = isOpen ? pieces.slice(0, Math.max(0, left)) : [];
        left -= now.length;
        return html`<button
            type="button"
            class="fold"
            aria-expanded=${isOpen}
            @click=${() => {
              if (!openGroups.delete(group)) openGroups.add(group);
              this.requestUpdate();
            }}
          >
            <span>${t(`group.${group}`)}</span> <small>${pieces.length}</small>
          </button>
          ${
            isOpen
              ? html`<div class="tiles">
                  ${repeat(
                    now,
                    (f) => f.type,
                    (f) => this.renderTile(f),
                  )}
                </div>`
              : nothing
          }`;
      })}
      ${
        found.length > 0
          ? nothing
          : html`<p role="status">
              ${
                this.query.trim()
                  ? t("furniture.none_found", { query: this.query.trim() })
                  : t("furniture.no_favourites")
              }
            </p>`
      }`;
  }

  /** Models that somebody brought, and the button for the next one. */
  private renderOwn(): TemplateResult | typeof nothing {
    const words = this.query.toLowerCase().split(/\s+/).filter(Boolean);
    const about = `${t("model.title")} ${t("words.own_model")}`.toLowerCase();
    const found = (this.own ?? []).filter(({ model }) =>
      words.every((word) => `${model!.name.toLowerCase()} ${about}`.includes(word)),
    );
    const isWanted = words.every((word) => about.includes(word));
    if (!this.own || (!isWanted && found.length === 0)) return nothing;
    return html`<section class="own" aria-label=${t("model.title")}>
      <button
        type="button"
        class="add"
        title=${t("model.help")}
        @click=${() => this.dispatchEvent(new CustomEvent("own-model-wanted"))}
      >
        ${icon("plus")}<span>${t("model.add")}</span>
      </button>
      ${
        found.length === 0
          ? nothing
          : html`<div class="own-pieces">
              ${repeat(
                found,
                (f) => f.model!.id,
                (f) =>
                  html`<button
                    type="button"
                    aria-pressed=${f.model!.id === this.chosen}
                    @click=${() =>
                      this.dispatchEvent(
                        new CustomEvent("own-model-picked", { detail: { piece: f } }),
                      )}
                  >
                    ${modelPicture(f, this.dark)}
                    <span>${f.model!.name || pieceName(f.type)}</span>
                  </button>`,
              )}
            </div>`
      }
    </section>`;
  }

  private renderTile(piece: FurnitureType): TemplateResult {
    const { type, w, d } = piece;
    const name = pieceName(type);
    const isFavourite = this.favourites.has(type);
    const label = t("furniture.favourite", { name });
    return html`<div class="tile">
      <button
        type="button"
        class="pick"
        aria-pressed=${type === this.chosen}
        @click=${() => this.pick(type)}
      >
        ${guard([type, this.dark], () => piecePicture(piece, this.dark))}
        <span>${name}</span>
        <small
          >${currentUnit() === "ft" ? sizeText(w, d) : `${Math.round(w * 100)} × ${Math.round(d * 100)} cm`}</small
        >
      </button>
      <button
        type="button"
        class="star"
        title=${label}
        aria-label=${label}
        aria-pressed=${isFavourite}
        @click=${() => this.star(type)}
      >
        ${icon(isFavourite ? "star" : "starOutline")}
      </button>
    </div>`;
  }

  override render(): TemplateResult {
    const { found, query } = this;
    const { isModern } = this.menus;
    return html`
      ${searchField({
        label: t("furniture.search"),
        value: query,
        change: (value) => {
          this.query = value;
          this.dispatchEvent(new CustomEvent("query-changed", { detail: { query: value } }));
        },
      })}
      ${this.renderOwn()} ${isModern ? this.renderModern() : nothing}
      ${
        isModern || query.trim()
          ? nothing
          : html`<div class="groups" role="group" aria-label=${t("furniture.groups")}>
              ${FURNITURE_GROUPS.map(
                (group) =>
                  html`<button
                    type="button"
                    aria-pressed=${group === this.group}
                    @click=${() => {
                      this.group = lastGroup = group;
                    }}
                  >
                    ${t(`group.${group}`)}
                  </button>`,
              )}
            </div>`
      }
      <div class="pieces">
        ${repeat(
          isModern ? [] : found.slice(0, this.shown),
          (f) => f.type,
          (f) =>
            html`<button
              type="button"
              aria-pressed=${f.type === this.chosen}
              @click=${() => this.pick(f.type)}
            >
              ${guard([f.type, this.dark], () => piecePicture(f, this.dark))}
              <span>${pieceName(f.type)}</span>
            </button>`,
        )}
      </div>
      ${
        !isModern && found.length === 0
          ? html`<p role="status">${t("furniture.none_found", { query: query.trim() })}</p>`
          : nothing
      }
    `;
  }

  static override styles = [
    planColors,
    iconButtons,
    searchStyles,
    css`
      :host {
        display: block;
      }
      button {
        color: inherit;
        font: inherit;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      button:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: 1px;
      }
      .groups {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin: 12px 0;
      }
      .groups button {
        min-height: 36px;
        padding: 0 12px;
        border: 1px solid var(--ph-line);
        border-radius: 18px;
        background: none;
        font-size: 13px;
      }
      @media (pointer: coarse) {
        .groups button {
          min-height: 44px;
          border-radius: 22px;
        }
      }
      .groups button[aria-pressed="true"] {
        border-color: var(--ph-accent);
        color: var(--ph-accent);
        box-shadow: inset 0 0 0 1px var(--ph-accent);
      }
      .own {
        margin: 12px 0;
      }
      .own .add {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        width: 100%;
        min-height: 44px;
        border: 1px dashed var(--ph-line);
        border-radius: 12px;
        background: none;
        font-size: 14px;
      }
      .own .add svg {
        width: 22px;
        height: 22px;
        fill: currentColor;
      }
      .pieces,
      .own-pieces {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
        gap: 6px;
        margin-top: 12px;
      }
      .pieces button,
      .own-pieces button {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        min-width: 0;
        padding: 8px 4px;
        border: 1px solid var(--ph-line);
        border-radius: 12px;
        background: none;
        font-size: 12px;
        text-align: center;
        overflow-wrap: anywhere;
      }
      @media (hover: hover) {
        button:hover {
          background: var(--ph-line);
        }
      }
      .pieces button[aria-pressed="true"],
      .own-pieces button[aria-pressed="true"] {
        border-color: var(--ph-accent);
        box-shadow: inset 0 0 0 1px var(--ph-accent);
      }
      .pieces span,
      .own-pieces span {
        margin: auto 0;
      }
      .pieces svg,
      .own-pieces svg {
        width: 62px;
        height: 62px;
        stroke-width: 0.5;
        stroke-linejoin: round;
      }
      .pieces path,
      .own-pieces path {
        vector-effect: non-scaling-stroke;
      }
      p {
        color: var(--ph-text-2);
      }
    `,
    inheritMenus,
    modernCatalog,
  ];
}
