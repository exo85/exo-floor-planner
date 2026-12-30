/** The list of presets. Loaded when somebody opens it. */
import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import { domainOf, problemOf } from "../core/device-state.ts";
import { riskOfRun } from "../core/presets.ts";
import type { Preset, PresetIcon } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName } from "../data/names.ts";
import { t as shared } from "../i18n/index.ts";
import { t } from "../i18n/presets.ts";
import { confirm } from "../ui/confirm.ts";
import { define } from "../ui/define.ts";
import { icon } from "../ui/icons.ts";
import { presetIcon } from "../ui/preset-icons.ts";
import { Menus, modernMenus } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";

export const presetName = (preset: Preset): string => preset.name || t("unnamed");

/** A scene is "unknown" until somebody uses it for the first time. */
const canStart = (hass: HomeAssistant, id: string): boolean => {
  const problem = problemOf(hass.states[id]);
  return problem === null || (problem === "unknown" && domainOf(id) === "scene");
};

/**
 * @fires preset-chosen with the id of a preset, `auto` or `none`
 * @fires presets-closed
 */
export class ExoPresets extends LitElement {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ type: Boolean, reflect: true }) dark = false;
  @property({ attribute: false }) presets: readonly Preset[] = [];
  /** What somebody chose: an id, `auto` or `none`. */
  @property({ attribute: false }) choice = "auto";
  /** The one that is shown now. */
  @property({ attribute: false }) now: Preset | null = null;

  private readonly say = (type: string, detail?: string): void => {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  };

  /** The scene only starts here, when somebody taps a preset. */
  private async choose(preset: Preset): Promise<void> {
    const { hass } = this;
    const { run } = preset;
    if (run && canStart(hass, run)) {
      const risks = riskOfRun(run, hass.states);
      if (risks.length > 0) {
        const names = risks.map((id) => entityName(hass, id)).join(", ");
        const sure = await confirm({
          title: t("ask_title", { name: entityName(hass, run) }),
          text: risks.includes(run) ? t("ask_script") : t("ask_scene", { names }),
          confirm: shared("confirm.yes"),
          careful: true,
        });
        if (!sure) return;
      }
      hass.callService(domainOf(run), "turn_on", {}, { entity_id: run }).catch(() => {
        // Home Assistant already shows a message when an action fails.
      });
    }
    this.say("preset-chosen", preset.id);
  }

  private momentOf(preset: Preset): string | null {
    const { when, from, to, when_entity } = preset;
    if (!when) return null;
    if (when !== "entity") return t(`when_${when}`, { from, to });
    return when_entity ? t("when_entity", { name: entityName(this.hass, when_entity) }) : null;
  }

  private startOf({ run }: Preset): string | null {
    if (!run) return null;
    const { hass } = this;
    if (!hass.states[run]) return t("missing", { name: run });
    return t(canStart(hass, run) ? "starts" : "broken", { name: entityName(hass, run) });
  }

  private renderRow(
    picture: PresetIcon,
    name: string,
    lines: readonly (string | null)[],
    pressed: boolean,
    choose: () => void,
  ): TemplateResult {
    return html`<li>
      <button type="button" aria-pressed=${pressed} @click=${choose}>
        ${presetIcon(picture)}
        <span>
          <b>${name}</b>
          ${lines.map((line) => (line ? html`<small>${line}</small>` : nothing))}
        </span>
      </button>
    </li>`;
  }

  override render(): TemplateResult {
    const { presets, choice, now } = this;
    const canGoByItself = presets.some((p) => p.when);
    return html`<section aria-label=${t("title")}>
      <header>
        <h2>${t("title")}</h2>
        <button
          type="button"
          class="icon-button"
          aria-label=${t("close")}
          title=${t("close")}
          @click=${() => this.say("presets-closed")}
        >
          ${icon("close")}
        </button>
      </header>
      <ul>
        ${
          canGoByItself
            ? this.renderRow(
                "star",
                t("auto"),
                [
                  choice === "auto"
                    ? now
                      ? t("auto_now", { name: presetName(now) })
                      : t("auto_usual")
                    : null,
                ],
                choice === "auto",
                () => this.say("preset-chosen", "auto"),
              )
            : nothing
        }
        ${this.renderRow(
          "home",
          t("none"),
          [t("none_text")],
          choice === "none" || (choice === "auto" && !canGoByItself),
          () => this.say("preset-chosen", "none"),
        )}
        ${repeat(
          presets,
          (p) => p.id,
          (p) =>
            this.renderRow(
              p.icon,
              presetName(p),
              [this.startOf(p), this.momentOf(p)],
              choice === p.id,
              () => void this.choose(p),
            ),
        )}
      </ul>
    </section>`;
  }

  static override styles = [
    planColors,
    iconButtons,
    css`
      :host {
        display: block;
        min-height: 100%;
        color: var(--ph-text);
        background: var(--ph-surface);
        font-size: 14px;
      }
      section {
        padding: 0 16px 16px;
      }
      header {
        position: sticky;
        top: 0;
        z-index: 1;
        display: flex;
        align-items: center;
        min-height: 52px;
        margin-right: -12px;
        background: var(--ph-surface);
      }
      h2 {
        flex: 1;
        margin: 0;
        font-size: 18px;
        font-weight: 500;
      }
      ul {
        display: grid;
        gap: 8px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li button {
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        box-sizing: border-box;
        min-height: 52px;
        padding: 6px 14px 6px 12px;
        border: 1px solid var(--ph-line);
        border-radius: 14px;
        background: none;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      li button[aria-pressed="true"] {
        border-color: var(--ph-accent);
        box-shadow: inset 0 0 0 1px var(--ph-accent);
      }
      li svg {
        flex: none;
        width: 24px;
        height: 24px;
        fill: var(--ph-text-2);
      }
      li button[aria-pressed="true"] svg {
        fill: var(--ph-accent);
      }
      span {
        min-width: 0;
        overflow-wrap: anywhere;
      }
      b {
        display: block;
        font-size: 15px;
        font-weight: 500;
      }
      small {
        display: block;
        color: var(--ph-text-2);
        font-size: 13px;
        line-height: 1.4;
      }
      @media (hover: hover) {
        li button:hover {
          background: var(--ph-line);
        }
      }
    `,
    modernMenus,
  ];
}

export const PRESETS_WINDOW = "exo-floor-planner-presets";
define(PRESETS_WINDOW, ExoPresets);
