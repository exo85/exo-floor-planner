/** The furniture to choose from. The pictures are drawn from the real models. */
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
} from "../core/furniture.ts";
import { pictureOf, type Picture } from "../core/furniture/picture.ts";
import { t } from "../i18n/editor.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { pieceName, pieceWords } from "./inspector.ts";
import { searchField, searchStyles } from "./search-field.ts";

const pictures = new Map<string, Picture>();
/** The list closes when a piece is placed, and opens again for the next one. */
let lastGroup: FurnitureGroup = "living";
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
  const [left, top, width, height] = picture.box;
  const edge = Math.max(width, height) * 0.03;
  const box = [left - edge, top - edge, width + 2 * edge, height + 2 * edge];
  return html`<svg viewBox=${box.join(" ")} aria-hidden="true">
    ${picture.faces.map(({ points, tone, light }) => {
      const color = darken(toneColor(tone, null, null), 1 - light * (dark ? 0.82 : 1));
      return svg`<path fill=${color} stroke=${darken(color, 0.18)}
        fill-opacity=${tone === "glass" ? 0.45 : 1}
        d=${`M${points.map((p) => `${p[0].toFixed(3)} ${p[1].toFixed(3)}`).join("L")}Z`} />`;
    })}
  </svg>`;
}

/**
 * All furniture, by group or by a search word.
 * @fires piece-picked with `{ type: string }`
 * @fires query-changed with `{ query: string }`
 */
export class ExoCatalog extends LitElement {
  @property({ attribute: false }) chosen: string | null = null;
  @property({ type: Boolean, reflect: true }) dark = false;
  /** What is searched for. */
  @property({ attribute: false }) query = "";

  @state() private group = lastGroup;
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
    if (changed.has("query") || changed.has("group")) this.shown = AT_ONCE;
  }

  override updated(): void {
    window.clearTimeout(this.next);
    if (this.shown >= this.found.length) return;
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
    if (words.length === 0) return FURNITURE.filter((f) => f.group === this.group);
    return FURNITURE.filter((f) => {
      const text = `${pieceName(f.type)} ${pieceWords(f.type)} ${t(`group.${f.group}`)}`;
      return words.every((word) => text.toLowerCase().includes(word));
    });
  }

  override render(): TemplateResult {
    const { found, query } = this;
    return html`
      ${searchField({
        label: t("furniture.search"),
        value: query,
        change: (value) => {
          this.query = value;
          this.dispatchEvent(new CustomEvent("query-changed", { detail: { query: value } }));
        },
      })}
      ${
        query.trim()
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
          found.slice(0, this.shown),
          (f) => f.type,
          (f) =>
            html`<button
              type="button"
              aria-pressed=${f.type === this.chosen}
              @click=${() =>
                this.dispatchEvent(new CustomEvent("piece-picked", { detail: { type: f.type } }))}
            >
              ${guard([f.type, this.dark], () => piecePicture(f, this.dark))}
              <span>${pieceName(f.type)}</span>
            </button>`,
        )}
      </div>
      ${
        found.length === 0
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
      .pieces {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
        gap: 6px;
        margin-top: 12px;
      }
      .pieces button {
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
      .pieces button[aria-pressed="true"] {
        border-color: var(--ph-accent);
        box-shadow: inset 0 0 0 1px var(--ph-accent);
      }
      .pieces span {
        margin: auto 0;
      }
      .pieces svg {
        width: 62px;
        height: 62px;
        stroke-width: 0.5;
        stroke-linejoin: round;
      }
      .pieces path {
        vector-effect: non-scaling-stroke;
      }
      p {
        color: var(--ph-text-2);
      }
    `,
  ];
}
