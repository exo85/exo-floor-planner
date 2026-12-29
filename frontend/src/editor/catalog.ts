/** The furniture to choose from. The pictures are the real symbols. */
import { css, html, svg, type TemplateResult } from "lit";
import { FURNITURE, FURNITURE_GROUPS, type FurnitureType } from "../core/furniture.ts";
import { t } from "../i18n/editor.ts";
import { renderPiece } from "../view2d/layers.ts";
import { pieceName } from "./inspector.ts";

function preview({ type, w, d, h }: FurnitureType, dark: boolean): TemplateResult {
  const size = Math.max(w, d) * 1.08;
  const piece = { id: type, type, x: 0, y: 0, w, d, h, rotation: 0, color: null, entity: null };
  return html`<svg viewBox=${`${-size / 2} ${-size / 2} ${size} ${size}`} aria-hidden="true">
    ${svg`${renderPiece(piece, dark)}`}
  </svg>`;
}

export function renderCatalog(options: {
  chosen: string | null;
  dark: boolean;
  choose: (type: string) => void;
}): TemplateResult {
  return html`${FURNITURE_GROUPS.map(
    (group) =>
      html`<h3>${t(`group.${group}`)}</h3>
        <div class="catalog">
          ${FURNITURE.filter((f) => f.group === group).map(
            (f) =>
              html`<button
                type="button"
                aria-pressed=${f.type === options.chosen}
                @click=${() => options.choose(f.type)}
              >
                ${preview(f, options.dark)}
                <span>${pieceName(f.type)}</span>
              </button>`,
          )}
        </div>`,
  )}`;
}

export const catalogStyles = css`
  .catalog {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
    gap: 6px;
  }
  .catalog button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 10px 4px 8px;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 12px;
    text-align: center;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  @media (hover: hover) {
    .catalog button:hover {
      background: var(--ph-line);
    }
  }
  .catalog button[aria-pressed="true"] {
    border-color: var(--ph-accent);
    box-shadow: inset 0 0 0 1px var(--ph-accent);
  }
  .catalog svg {
    width: 48px;
    height: 48px;
    stroke-width: 0.75;
  }
  .catalog svg * {
    vector-effect: non-scaling-stroke;
  }
`;
