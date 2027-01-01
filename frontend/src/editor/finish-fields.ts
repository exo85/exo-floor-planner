/** Choosing colours, textures and themes. */
import { LitElement, css, html, nothing, svg, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { fromHsl, toHsl, type Hsl } from "../core/colors.ts";
import { GROUND_KINDS, type GroundKind } from "../core/ops.ts";
import { floorFinish, wallFinish, type Finish } from "../core/surfaces.ts";
import { paintOf, themeSample } from "../core/themes.ts";
import {
  FLOOR_MATERIALS,
  THEMES,
  WALL_MATERIALS,
  type FloorMaterial,
  type Ground,
  type Plan,
  type ThemeId,
  type WallMaterial,
} from "../core/types.ts";
import { startTyping, stopTyping, typed } from "./typing.ts";
import { t } from "../i18n/editor.ts";
import { Menus, inheritMenus } from "../ui/menus.ts";
import { planColors } from "../ui/theme.ts";
import { renderPattern } from "../view2d/layers.ts";
import { normalizeDegrees } from "../core/geometry/vec.ts";
import { button, fieldStyles, numberField } from "./fields.ts";

const PALETTE = [
  "#ffffff",
  "#f3ead9",
  "#e3d6c1",
  "#c9b79c",
  "#9a7b5c",
  "#5e4636",
  "#f2c9b8",
  "#d98d6f",
  "#a8493c",
  "#f4d58a",
  "#d3a03a",
  "#dfe8cf",
  "#9db98a",
  "#55714f",
  "#cfe3e8",
  "#7fb0bf",
  "#35677a",
  "#c7d0ea",
  "#6f86bb",
  "#33456f",
  "#ddcfe9",
  "#8f78ab",
  "#c9ccd1",
  "#858c96",
  "#3a4048",
] as const;

/** Clear ones, for something that is on or off. */
export const SIGNALS = [
  "#e53935",
  "#fb8c00",
  "#fbc02d",
  "#7cb342",
  "#2e9e4f",
  "#00897b",
  "#00acc1",
  "#1e88e5",
  "#3949ab",
  "#8e24aa",
  "#d81b60",
  "#ffffff",
  "#90a4ae",
  "#546e7a",
  "#1f2328",
] as const;

/** For the outlines and buttons of the menus: colours that one can see on white and on black. */
export const ACCENTS = SIGNALS.filter((color) => color !== "#ffffff" && color !== "#1f2328");

/** Two halves, for things that have different colours. */
const MIXED = "linear-gradient(135deg, #f2f2f0 50%, #8b9098 50%)";

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;
const fullHex = (text: string): string | null => {
  const found = HEX.exec(text.trim())?.[1]?.toLowerCase();
  if (!found) return null;
  return `#${found.length === 3 ? [...found].map((c) => c + c).join("") : found}`;
};

/**
 * A colour: ready-made ones, those that the plan has already, or any other one with sliders
 * or as a number.
 * @fires color-picked with `{ color: string | null }`
 */
export class ExoColorPicker extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) label = "";
  @property({ attribute: false }) value: string | null = null;
  /** Shown while nothing was chosen. */
  @property({ attribute: false }) standard = "#ffffff";
  /** The same as CSS, when it depends on the theme of Home Assistant. */
  @property({ attribute: false }) standardPaint: string | null = null;
  @property({ attribute: false }) palette: readonly string[] = PALETTE;
  @property({ attribute: false }) standardLabel = "";
  /** For several things that do not have the same colour. */
  @property({ type: Boolean }) mixed = false;
  /** Colours of this plan. */
  @property({ attribute: false }) used: readonly string[] = [];

  @state() private open = false;
  /** While dragging. A grey colour would forget its hue otherwise. */
  @state() private hsl: Hsl | null = null;

  private pick(color: string | null): void {
    this.dispatchEvent(new CustomEvent("color-picked", { detail: { color } }));
  }

  private slide(patch: Partial<Record<"h" | "s" | "l", number>>): void {
    const next = { ...this.shownHsl, ...patch };
    this.hsl = next;
    this.pick(fromHsl(next));
  }

  private get shownHsl(): Hsl {
    const color = this.value ?? this.standard;
    if (this.hsl && fromHsl(this.hsl) === color) return this.hsl;
    return toHsl(color);
  }

  private readonly swatch = (color: string): TemplateResult =>
    html`<button
      type="button"
      class="swatch"
      aria-pressed=${this.value === color}
      aria-label=${color}
      title=${color}
      style=${`background:${color}`}
      @click=${() => this.pick(color)}
    ></button>`;

  override render(): TemplateResult {
    const { value, label, mixed, open, used } = this;
    const others = used.filter((c) => !this.palette.includes(c)).slice(0, 8);
    return html`<div class="field" role="group" aria-label=${label}>
      <span>${label}</span>
      <div class="line">
        <button
          type="button"
          class="now"
          aria-expanded=${open}
          @click=${() => {
            this.open = !open;
          }}
        >
          <i
            style=${`background:${mixed ? MIXED : (value ?? this.standardPaint ?? this.standard)}`}
          ></i>
          ${mixed ? t("rooms.different") : (value ?? this.standardLabel)}
        </button>
        ${
          value === null && !mixed
            ? nothing
            : html`<button type="button" class="plain" @click=${() => this.pick(null)}>
                ${t("color.reset")}
              </button>`
        }
      </div>
      ${open ? this.renderChoice(others) : nothing}
    </div>`;
  }

  private renderChoice(others: readonly string[]): TemplateResult {
    const { h, s, l } = this.shownHsl;
    const slider = (
      name: "h" | "s" | "l",
      now: number,
      max: number,
      track: string,
    ): TemplateResult =>
      html`<label class="slider">
        <span>${t(`color.${name}`)}</span>
        <input
          type="range"
          min="0"
          max=${max}
          .value=${String(Math.round(now))}
          style=${`--track:${track}`}
          @input=${(event: Event) =>
            this.slide({ [name]: Number((event.target as HTMLInputElement).value) })}
        />
      </label>`;
    const rainbow = [0, 60, 120, 180, 240, 300, 360].map((v) => fromHsl({ h: v, s: 75, l: 58 }));
    return html`<div class="choice">
      <div class="swatches">${this.palette.map(this.swatch)}</div>
      ${
        others.length > 0
          ? html`<small>${t("color.used")}</small>
              <div class="swatches">${others.map(this.swatch)}</div>`
          : nothing
      }
      ${slider("h", h, 360, `linear-gradient(to right, ${rainbow.join()})`)}
      ${slider(
        "s",
        s,
        100,
        `linear-gradient(to right, ${fromHsl({ h, s: 0, l })}, ${fromHsl({ h, s: 100, l })})`,
      )}
      ${slider("l", l, 100, `linear-gradient(to right, #000, ${fromHsl({ h, s, l: 50 })}, #fff)`)}
      <label class="slider">
        <span>${t("color.hex")}</span>
        <input
          type="text"
          spellcheck="false"
          autocomplete="off"
          maxlength="7"
          .value=${typed(this.value ?? this.standard)}
          @input=${startTyping}
          @blur=${stopTyping}
          @change=${(event: Event) => {
            stopTyping(event);
            const input = event.target as HTMLInputElement;
            const color = fullHex(input.value);
            if (color) this.pick(color);
            else input.value = this.value ?? this.standard;
          }}
        />
      </label>
    </div>`;
  }

  static override styles = [
    planColors,
    fieldStyles,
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
        outline-offset: 2px;
      }
      .line {
        display: flex;
        gap: 8px;
      }
      .now {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 10px;
        min-height: 44px;
        padding: 4px 12px 4px 6px;
        border: 1px solid var(--ph-line);
        border-radius: 12px;
        background: none;
        font-size: 14px;
        color: var(--ph-text);
      }
      .now i {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        box-shadow: inset 0 0 0 1px rgba(127, 127, 127, 0.4);
      }
      .now[aria-expanded="true"] {
        border-color: var(--ph-accent);
      }
      .plain {
        min-height: 44px;
        padding: 0 8px;
        border: none;
        background: none;
        font-size: 13px;
        color: var(--ph-accent);
      }
      .choice {
        display: grid;
        gap: 10px;
        margin-top: 10px;
      }
      .swatches {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(34px, 1fr));
        gap: 6px;
      }
      @media (pointer: coarse) {
        .swatches {
          grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
        }
      }
      .swatch {
        aspect-ratio: 1;
        padding: 0;
        border: none;
        border-radius: 8px;
        box-shadow: inset 0 0 0 1px rgba(127, 127, 127, 0.4);
      }
      .swatch[aria-pressed="true"] {
        box-shadow:
          inset 0 0 0 1px rgba(127, 127, 127, 0.4),
          0 0 0 2px var(--ph-surface),
          0 0 0 4px var(--ph-accent);
      }
      .slider {
        display: grid;
        grid-template-columns: 84px 1fr;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        color: var(--ph-text-2);
      }
      .slider input[type="range"] {
        appearance: none;
        -webkit-appearance: none;
        width: 100%;
        height: 44px;
        margin: 0;
        padding: 0;
        border: none;
        background: var(--track) center / 100% 16px no-repeat;
        border-radius: 8px;
        cursor: pointer;
      }
      input[type="range"]::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 24px;
        height: 24px;
        border: 3px solid #fff;
        border-radius: 50%;
        background: transparent;
        box-shadow:
          0 0 0 1px rgba(0, 0, 0, 0.45),
          0 1px 4px rgba(0, 0, 0, 0.4);
      }
      input[type="range"]::-moz-range-thumb {
        width: 18px;
        height: 18px;
        border: 3px solid #fff;
        border-radius: 50%;
        background: transparent;
        box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.45);
      }
      small {
        color: var(--ph-text-2);
      }
    `,
    inheritMenus,
  ];
}

/** All colours that somebody chose in this plan, so that rooms can match. */
export function usedColors(plan: Plan): string[] {
  const found = new Set<string>();
  const add = (color: string | null): void => {
    if (color) found.add(color);
  };
  for (const floor of plan.floors) {
    add(floor.outside_color);
    for (const r of floor.rooms) [r.floor_color, r.wall_color].forEach(add);
    for (const w of floor.walls) add(w.color);
    for (const g of floor.grounds) add(g.color);
    for (const f of floor.furniture) {
      [f.color, f.wood_color, ...Object.values(f.part_colors)].forEach(add);
      Object.values(f.plate_colors).forEach(add);
      if (f.style) [f.style.fill_on, f.style.fill_off].forEach(add);
    }
    for (const d of floor.devices) {
      [d.color_on, d.color_off, d.outline_on, d.outline_off].forEach(add);
      if (d.style) [d.style.fill_on, d.style.fill_off].forEach(add);
    }
  }
  return [...found];
}

export const colorField = (options: {
  label: string;
  value: string | null;
  standard: string;
  standardPaint?: string;
  standardLabel?: string;
  palette?: readonly string[];
  used: readonly string[];
  mixed?: boolean;
  change: (color: string | null) => void;
}): TemplateResult =>
  html`<exo-floor-planner-color
    .label=${options.label}
    .value=${options.value}
    .standard=${options.standard}
    .standardPaint=${options.standardPaint ?? null}
    .palette=${options.palette ?? PALETTE}
    .standardLabel=${options.standardLabel ?? t("furniture.default_color")}
    .used=${options.used}
    .mixed=${options.mixed ?? false}
    @color-picked=${(event: CustomEvent<{ color: string | null }>) =>
      options.change(event.detail.color)}
  ></exo-floor-planner-color>`;

// ---------------------------------------------------------------------------------------
// Textures

const LIGHT = paintOf("home", null, false);

/** A piece of a floor, or of a wall with its foot at the bottom. */
function sample(finish: Finish, kind: "floor" | "wall"): TemplateResult {
  const { pattern, base, key } = finish;
  const size = kind === "wall" ? 1.5 : Math.min(1.5, Math.max(0.7, (pattern?.w ?? 1) * 0.7));
  return html`<svg
    viewBox=${`0 0 ${size} ${size}`}
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
  >
    ${pattern ? svg`<defs>${renderPattern(finish, LIGHT)}</defs>` : nothing}
    ${svg`<rect width=${size} height=${size} fill=${pattern ? `url(#floor-${key})` : base}
      transform=${kind === "wall" ? `translate(0 ${size}) scale(1 -1)` : nothing} />`}
  </svg>`;
}

function materialField<T extends string>(options: {
  label: string;
  /** Null for several things that are different. */
  value: T | null;
  kind: "floor" | "wall";
  choices: readonly { value: T; label: string; finish: Finish | null }[];
  change: (value: T) => void;
}): TemplateResult {
  const { label, value, kind, choices, change } = options;
  const now = choices.find((c) => c.value === value);
  const text = value === null ? t("rooms.different") : (now?.label ?? "");
  return html`<details class="materials">
    <summary aria-label=${`${label}: ${text}`}>
      <i style=${value === null ? `background:${MIXED}` : nothing}
        >${now?.finish ? sample(now.finish, kind) : nothing}</i
      >
      <span><small>${label}</small>${text}</span>
    </summary>
    <div role="radiogroup" aria-label=${label}>
      ${choices.map(
        (c) =>
          html`<button
            type="button"
            role="radio"
            aria-checked=${c.value === value}
            @click=${() => change(c.value)}
          >
            <i>${c.finish ? sample(c.finish, kind) : nothing}</i>${c.label}
          </button>`,
      )}
    </div>
  </details>`;
}

export const floorField = (
  value: FloorMaterial | null,
  color: string | null,
  change: (value: FloorMaterial) => void,
  label = t("room.floor"),
): TemplateResult =>
  materialField({
    label,
    value,
    kind: "floor",
    choices: FLOOR_MATERIALS.map((m) => ({
      value: m,
      label: t(`material.${m}`),
      finish: floorFinish(m, color),
    })),
    change,
  });

/** Which way the boards or tiles go. */
export const turnField = (
  label: string,
  value: number,
  change: (turn: number) => void,
): TemplateResult =>
  html`<div class="turn-texture">
    ${numberField({
      label,
      value,
      unit: "°",
      digits: 1,
      min: -360,
      max: 360,
      change: (turn) => change(normalizeDegrees(turn)),
    })}
    ${button(t("texture.turn_45"), () => change(normalizeDegrees(value + 45)), { icon: "turn" })}
  </div>`;

/** On an upper floor, the balcony comes first. */
const kindsFor = (isUpper: boolean): GroundKind[] => {
  const kinds = Object.keys(GROUND_KINDS) as GroundKind[];
  return isUpper ? ["balcony", ...kinds.filter((k) => k !== "balcony")] : kinds;
};

/** What to draw around the house. */
export const groundKinds = (
  value: GroundKind | null,
  change: (kind: GroundKind) => void,
  isUpper = false,
): TemplateResult =>
  html`<div class="materials">
    <div role="radiogroup" aria-label=${t("ground.kind")}>
      ${kindsFor(isUpper).map((kind) => {
        const { material, color }: Partial<Ground> = GROUND_KINDS[kind];
        return html`<button
          type="button"
          role="radio"
          aria-checked=${kind === value}
          @click=${() => change(kind)}
        >
          <i>${sample(floorFinish(material ?? "grass", color ?? null), "floor")}</i>
          ${t(`ground.${kind}`)}
        </button>`;
      })}
    </div>
  </div>`;

export const wallField = (
  label: string,
  value: WallMaterial | null,
  color: string | null,
  change: (value: WallMaterial) => void,
): TemplateResult =>
  materialField({
    label,
    value,
    kind: "wall",
    choices: WALL_MATERIALS.map((m) => ({
      value: m,
      label: t(`wall_material.${m}`),
      finish: wallFinish(m, color),
    })),
    change,
  });

/** For one wall: it can also look as its rooms do. */
export const oneWallField = (
  value: WallMaterial | null,
  color: string | null,
  change: (value: WallMaterial | null) => void,
): TemplateResult =>
  materialField<WallMaterial | "">({
    label: t("wall.material"),
    value: value ?? "",
    kind: "wall",
    choices: [
      { value: "", label: t("wall.as_room"), finish: null },
      ...WALL_MATERIALS.map((m) => ({
        value: m,
        label: t(`wall_material.${m}`),
        finish: wallFinish(m, color),
      })),
    ],
    change: (m) => change(m || null),
  });

// ---------------------------------------------------------------------------------------
// Themes

function themePicture(theme: ThemeId): TemplateResult {
  const { back, floor, wall, piece } = themeSample(theme);
  return html`<i style=${`background:${back}`}
    ><svg viewBox="0 0 64 44" aria-hidden="true">
      <path fill=${floor} d="M9 8H55V36H9Z" />
      <path
        fill="none"
        stroke=${wall}
        stroke-width="3.2"
        d="M9 8H55V36H38M28 36H9V8M33 8V20M33 28V36"
      />
      <rect x="14" y="13" width="13" height="7" rx="2" fill=${piece} />
      <circle cx="44" cy="22" r="5" fill=${piece} />
    </svg>
  </i>`;
}

export const themeField = (value: ThemeId, change: (theme: ThemeId) => void): TemplateResult =>
  html`<div class="field">
    <span>${t("plan.theme")}</span>
    <div class="themes" role="radiogroup" aria-label=${t("plan.theme")}>
      ${THEMES.map(
        (theme) =>
          html`<button
            type="button"
            role="radio"
            aria-checked=${theme === value}
            @click=${() => change(theme)}
          >
            ${themePicture(theme)}${t(`theme.${theme}`)}
          </button>`,
      )}
    </div>
  </div>`;

export const finishStyles = css`
  .turn-texture {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: end;
    gap: 8px;
  }
  .turn-texture .button {
    margin-bottom: 12px;
    white-space: nowrap;
  }
  .materials {
    margin: 12px 0;
  }
  .materials summary {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    padding: 4px 12px 4px 6px;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
    list-style: none;
    cursor: pointer;
  }
  .materials summary::-webkit-details-marker {
    display: none;
  }
  .materials[open] summary {
    border-color: var(--ph-accent);
  }
  .materials summary i {
    width: 44px;
    height: 36px;
  }
  .materials summary small {
    display: block;
    font-size: 12px;
    color: var(--ph-text-2);
  }
  .materials i {
    display: block;
    flex: none;
    overflow: hidden;
    border-radius: 8px;
    box-shadow: 0 0 0 1px rgba(127, 127, 127, 0.35);
  }
  .materials i svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .materials [role="radiogroup"],
  .themes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
    gap: 6px;
    margin-top: 8px;
  }
  .materials [role="radio"],
  .themes button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 6px 4px 8px;
    border: 1px solid transparent;
    border-radius: 12px;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 12px;
    line-height: 1.2;
    text-align: center;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .materials [role="radio"] i {
    width: 100%;
    height: 48px;
  }
  .themes i {
    display: block;
    width: 100%;
    overflow: hidden;
    border-radius: 8px;
    box-shadow: 0 0 0 1px rgba(127, 127, 127, 0.35);
  }
  .themes svg {
    display: block;
    width: 100%;
  }
  .materials [aria-checked="true"],
  .themes [aria-checked="true"] {
    border-color: var(--ph-accent);
    box-shadow: inset 0 0 0 1px var(--ph-accent);
  }
  .materials summary:focus-visible,
  .materials button:focus-visible,
  .themes button:focus-visible {
    outline: 2px solid var(--ph-accent);
    outline-offset: 2px;
  }
  .cell {
    vector-effect: none;
  }
`;
