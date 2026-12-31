/** The form for the settings of the card, in the dashboard of Home Assistant. */
import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import type { CameraAngles } from "../core/camera.ts";
import { clockOf, MOST_DIMMING } from "../core/night.ts";
import { ENERGY_OPTIONS } from "../core/energy.ts";
import { HEAT_OPTIONS } from "../core/heat.ts";
import { PEOPLE_OPTIONS } from "../core/people-option.ts";
import { DAYTIMES, THEMES, type Daytime, type Plan } from "../core/types.ts";
import { VIEW_OPTIONS } from "../core/view-choice.ts";
import { fireEvent } from "../data/actions.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { PlanController } from "../data/plan-controller.ts";
import { checkField, fieldStyles, selectField } from "../editor/fields.ts";
import { t } from "../i18n/editor.ts";
export { editorTexts } from "../i18n/editor.ts";
import { define } from "../ui/define.ts";
import { MENU_LOOKS, type MenuLook } from "../ui/menus.ts";
import { planColors } from "../ui/theme.ts";
import { SURROUNDINGS, type ExoCardConfig, type SWITCHES } from "./config.ts";

type SwitchName = (typeof SWITCHES)[number];

/** What a setting is when it is left out. Then it is not written to the dashboard. */
const STANDARD: Readonly<Record<SwitchName, boolean>> = {
  show_view_toggle: true,
  show_room_names: true,
  show_devices: true,
  show_wiring: true,
  show_security: true,
  show_search: true,
  show_news: true,
  show_weather: true,
  show_player_cards: true,
  show_room_panel: true,
  show_alarm: true,
  kiosk: false,
  full_screen: false,
};
const FIRST_CAMERA: CameraAngles = { azimuth: 25, polar: 48 };

/** @fires config-changed with `{ config }` */
export class ExoCardEditor extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @state() private config?: ExoCardConfig;
  private readonly planner = new PlanController(this);

  setConfig(config: ExoCardConfig): void {
    this.config = config;
  }

  protected override willUpdate(_changed: PropertyValues): void {
    this.planner.configure(this.hass?.connection, this.config?.plan);
  }

  /** `undefined` removes a setting. */
  private change(patch: {
    [K in keyof ExoCardConfig]?: ExoCardConfig[K] | undefined;
  }): void {
    const config = Object.fromEntries(
      Object.entries({ ...this.config, ...patch }).filter(([, value]) => value !== undefined),
    ) as unknown as ExoCardConfig;
    this.config = config;
    fireEvent(this, "config-changed", { config });
  }

  override render(): TemplateResult | typeof nothing {
    const { config, planner } = this;
    if (!config || !this.hass) return nothing;
    const { status, plans } = planner;
    if (status.kind !== "ready") {
      return html`<p class="help">
        ${status.kind === "message" ? status.text : t("card_editor.no_plan")}
      </p>`;
    }
    const { plan } = status.loaded;
    return html`
      ${
        plans.length > 1
          ? selectField({
              label: t("card_editor.plan"),
              value: config.plan ?? "",
              options: [
                { value: "", label: t("card_editor.first_plan") },
                ...plans.map((p) => ({ value: p.id, label: p.name })),
              ],
              change: (id) =>
                this.change({ plan: id || undefined, floor: undefined, rooms: undefined }),
            })
          : nothing
      }
      ${this.renderFloor(plan)}
      ${selectField({
        label: t("card_editor.view"),
        value: config.view ?? "2d",
        options: VIEW_OPTIONS.map((value) => ({ value, label: t(`card_editor.view_${value}`) })),
        change: (view) => this.change({ view: view === "2d" ? undefined : view }),
      })}
      ${this.renderCamera()} ${this.renderTheme()}
      ${
        plan.floors.some((f) => f.grounds.length > 0)
          ? selectField({
              label: t("card_editor.surroundings"),
              value: config.surroundings ?? "house",
              options: SURROUNDINGS.map((value) => ({
                value,
                label: t(`card_editor.surroundings_${value}`),
              })),
              change: (value) =>
                this.change({ surroundings: value === "house" ? undefined : value }),
            })
          : nothing
      }
      ${selectField({
        label: t("card_editor.energy"),
        value: config.energy ?? "button",
        options: ENERGY_OPTIONS.map((value) => ({
          value,
          label: t(`card_editor.energy_${value}`),
        })),
        change: (value) => this.change({ energy: value === "button" ? undefined : value }),
      })}
      <p class="help">${t("card_editor.energy_help")}</p>
      ${selectField({
        label: t("card_editor.heatmap"),
        value: config.heatmap ?? "button",
        options: HEAT_OPTIONS.map((value) => ({
          value,
          label: t(`card_editor.heatmap_${value}`),
        })),
        change: (value) => this.change({ heatmap: value === "button" ? undefined : value }),
      })}
      <p class="help">${t("card_editor.heatmap_help")}</p>
      ${selectField({
        label: t("card_editor.people"),
        value: config.people ?? "button",
        options: PEOPLE_OPTIONS.map((value) => ({
          value,
          label: t(`card_editor.people_${value}`),
        })),
        change: (value) => this.change({ people: value === "button" ? undefined : value }),
      })}
      <p class="help">${t("card_editor.people_help")}</p>
      ${
        plan.presets.length > 0
          ? html`${selectField({
                label: t("card_editor.preset"),
                value: config.preset ?? "button",
                options: [
                  { value: "button", label: t("card_editor.preset_button") },
                  { value: "hidden", label: t("card_editor.preset_hidden") },
                  ...plan.presets.map((p) => ({
                    value: p.id,
                    label: t("card_editor.preset_first", { name: p.name || t("preset.unnamed") }),
                  })),
                ],
                change: (value) => this.change({ preset: value === "button" ? undefined : value }),
              })}
              <p class="help">${t("card_editor.preset_help")}</p>`
          : nothing
      }
      <h3>${t("card_editor.shown")}</h3>
      ${(
        [
          "show_room_names",
          "show_devices",
          "show_wiring",
          "show_security",
          "show_search",
          "show_news",
          "show_weather",
          "show_player_cards",
          "show_room_panel",
          ...(plan.alarm_entity ? (["show_alarm"] as const) : []),
          "show_view_toggle",
        ] as const
      ).map((name) => this.renderSwitch(name))}
      ${this.renderSwitch("kiosk")}
      <p class="help">${t("card_editor.kiosk_help")}</p>
      ${config.kiosk ? this.renderKiosk() : nothing}
    `;
  }

  private renderKiosk(): TemplateResult {
    const { night_dimming = 0, night_from, night_to } = this.config!;
    const text = (time: string | number | undefined): string => {
      const minutes = clockOf(time) ?? 0;
      const two = (n: number): string => String(n).padStart(2, "0");
      return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
    };
    const timeField = (name: "night_from" | "night_to", value: string | number): TemplateResult =>
      html`<label class="field">
        <span>${t(`card_editor.${name}`)}</span>
        <input
          type="time"
          required
          .value=${text(value)}
          @change=${(event: Event) => {
            const { value: chosen } = event.target as HTMLInputElement;
            if (clockOf(chosen) !== null) this.change({ [name]: chosen });
          }}
        />
      </label>`;
    return html`${this.renderSwitch("full_screen")}
      <p class="help">${t("card_editor.full_screen_help")}</p>
      <label class="field">
        <span
          >${t("card_editor.night_dimming")}:
          ${night_dimming ? `${night_dimming} %` : t("card_editor.night_off")}</span
        >
        <input
          type="range"
          min="0"
          max=${MOST_DIMMING}
          step="5"
          .value=${String(night_dimming)}
          @input=${(event: Event) => {
            const value = Number((event.target as HTMLInputElement).value);
            this.change(
              value
                ? { night_dimming: value }
                : { night_dimming: undefined, night_from: undefined, night_to: undefined },
            );
          }}
        />
      </label>
      <p class="help">${t("card_editor.night_help")}</p>
      ${
        night_dimming
          ? html`${selectField({
              label: t("card_editor.night_when"),
              value: night_from === undefined ? "sun" : "times",
              options: [
                { value: "sun", label: t("card_editor.night_sun") },
                { value: "times", label: t("card_editor.night_times") },
              ],
              change: (value) =>
                this.change(
                  value === "times"
                    ? { night_from: "22:00", night_to: "06:30" }
                    : { night_from: undefined, night_to: undefined },
                ),
            })}
            ${
              night_from !== undefined && night_to !== undefined
                ? html`${timeField("night_from", night_from)} ${timeField("night_to", night_to)}`
                : nothing
            }`
          : nothing
      }`;
  }

  private renderTheme(): TemplateResult {
    const { theme, theme_night } = this.config!;
    const themes = THEMES.map((value) => ({ value, label: t(`theme.${value}`) }));
    return html`${selectField({
      label: t("plan.theme"),
      value: theme ?? "",
      options: [{ value: "", label: t("card_editor.theme_plan") }, ...themes],
      change: (value) =>
        this.change(value ? { theme: value } : { theme: undefined, theme_night: undefined }),
    })}
    ${
      theme
        ? selectField({
            label: t("plan.theme_night"),
            value: theme_night ?? "",
            options: [{ value: "", label: t("plan.theme_same") }, ...themes],
            change: (value) => this.change({ theme_night: value || undefined }),
          })
        : nothing
    }
    ${selectField<Daytime | "">({
      label: t("plan.daytime"),
      value: this.config!.daytime ?? "",
      options: [
        { value: "", label: t("card_editor.daytime_plan") },
        ...DAYTIMES.map((value) => ({ value, label: t(`plan.daytime_${value}`) })),
      ],
      change: (value) => this.change({ daytime: value || undefined }),
    })}
    ${selectField<MenuLook | "">({
      label: t("card_editor.menus"),
      value: this.config!.menus ?? "",
      options: [
        { value: "", label: t("card_editor.menus_free") },
        ...MENU_LOOKS.map((value) => ({ value, label: t(`menus.${value}`) })),
      ],
      change: (value) => this.change({ menus: value || undefined }),
    })}`;
  }

  private renderSwitch(name: SwitchName): TemplateResult {
    return checkField({
      label: t(`card_editor.${name}`),
      value: this.config![name] ?? STANDARD[name],
      change: (value) => this.change({ [name]: value === STANDARD[name] ? undefined : value }),
    });
  }

  private renderFloor(plan: Plan): TemplateResult {
    const { floor: id, rooms = [] } = this.config!;
    const floor = plan.floors.find((f) => f.id === id) ?? plan.floors[0]!;
    const toggle = (roomId: string): void => {
      const next = rooms.includes(roomId) ? rooms.filter((r) => r !== roomId) : [...rooms, roomId];
      // The ids of rooms only mean something together with their floor.
      this.change(next.length ? { rooms: next, floor: floor.id } : { rooms: undefined });
    };
    return html`${
      plan.floors.length > 1
        ? selectField({
            label: t("card_editor.floor"),
            value: id ?? "",
            options: [
              { value: "", label: t("card_editor.ground_floor") },
              ...plan.floors.map((f) => ({ value: f.id, label: f.name })),
            ],
            change: (value) => this.change({ floor: value || undefined, rooms: undefined }),
          })
        : nothing
    }
    ${
      plan.floors.length === 1 || id
        ? html`<div class="field">
            <span>${t("card_editor.rooms")}</span>
            <div class="chips" role="group" aria-label=${t("card_editor.rooms")}>
              ${floor.rooms.map(
                (r) =>
                  html`<button
                    type="button"
                    aria-pressed=${rooms.includes(r.id)}
                    @click=${() => toggle(r.id)}
                  >
                    ${r.name || t("room.title")}
                  </button>`,
              )}
            </div>
          </div>`
        : nothing
    }`;
  }

  private renderCamera(): TemplateResult | typeof nothing {
    const { view = "2d", show_view_toggle = true, kiosk = false, camera } = this.config!;
    if (view === "2d" && (!show_view_toggle || kiosk)) return nothing;
    const slider = (
      label: string,
      value: number,
      [min, max]: readonly [number, number],
      patch: (value: number) => Partial<CameraAngles>,
    ): TemplateResult =>
      html`<label class="field">
        <span>${label}: ${value}°</span>
        <input
          type="range"
          min=${min}
          max=${max}
          step="5"
          .value=${String(value)}
          @input=${(event: Event) =>
            this.change({
              camera: { ...camera!, ...patch(Number((event.target as HTMLInputElement).value)) },
            })}
        />
      </label>`;
    return html`${checkField({
      label: t("card_editor.camera"),
      value: camera !== undefined,
      change: (own) => this.change({ camera: own ? FIRST_CAMERA : undefined }),
    })}
    ${
      camera
        ? html`${slider(t("card_editor.azimuth"), camera.azimuth, [-180, 180], (azimuth) => ({
            azimuth,
          }))}
          ${slider(t("card_editor.polar"), camera.polar, [0, 80], (polar) => ({ polar }))}`
        : nothing
    }`;
  }

  static override styles = [
    planColors,
    fieldStyles,
    css`
      :host {
        display: block;
        color: var(--ph-text);
        font-size: 14px;
      }
      h3 {
        margin: 16px 0 0;
        font-size: 14px;
        font-weight: 500;
      }
      .help {
        margin: 0 0 8px;
        color: var(--ph-text-2);
        font-size: 13px;
      }
      .field input[type="range"] {
        height: 32px;
        padding: 0;
        border: none;
        accent-color: var(--ph-accent);
      }
      .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .chips button {
        min-height: 44px;
        padding: 0 16px;
        border: 1px solid var(--ph-line);
        border-radius: 22px;
        background: none;
        color: inherit;
        font: inherit;
        cursor: pointer;
      }
      .chips button[aria-pressed="true"] {
        border-color: var(--ph-accent);
        box-shadow: inset 0 0 0 1px var(--ph-accent);
        color: var(--ph-accent);
      }
      button:focus-visible {
        outline: 2px solid var(--ph-accent);
        outline-offset: 2px;
      }
    `,
  ];
}

define("exo-floor-planner-card-editor", ExoCardEditor);
