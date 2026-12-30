/** The presets of a plan: ready-made ones to start with, and everything that one can change. */
import { css, html, nothing, type TemplateResult } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { domainOf } from "../core/device-state.ts";
import { isHeatKind } from "../core/heat.ts";
import { idMaker } from "../core/ids.ts";
import { newPreset } from "../core/presets.ts";
import {
  DAYTIMES,
  PRESET_ICONS,
  PRESET_LAYERS,
  PRESET_MOMENTS,
  PRESET_VIEWS,
  THEMES,
  type Plan,
  type Preset,
  type PresetIcon,
} from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName } from "../data/names.ts";
import { t } from "../i18n/editor.ts";
import { presetIcon } from "../ui/preset-icons.ts";
import { button, checkField, linkField, selectField, textField } from "./fields.ts";
import { section } from "./section.ts";

const MOST = 30;

/** Only what is needed to understand the idea. Nothing switches something in the house. */
const READY: readonly (Partial<Preset> & { readonly icon: PresetIcon })[] = [
  { icon: "day", when: "day" },
  { icon: "night", when: "night", theme: "night" },
  { icon: "away", when: "away", theme: "focus" },
  { icon: "holiday", layer: "security", theme: "day" },
  { icon: "security", layer: "security" },
  { icon: "energy", layer: "energy" },
];

function readyPresets(plan: Plan): Preset[] {
  const id = idMaker("p", plan.presets);
  return READY.filter(({ icon }) => !plan.presets.some((p) => p.icon === icon)).map((ready) => ({
    ...newPreset(id(), t(`preset.ready.${ready.icon as "day"}`)),
    ...ready,
    // Who has chosen a theme for the night wants to see that one.
    ...(ready.icon === "night" && plan.theme_night ? { theme: plan.theme_night } : {}),
  }));
}

const nameOf = (preset: Preset): string => preset.name || t("preset.unnamed");

/** The one that was just made is open, so that one can start right away. */
let fresh: string | null = null;

const timeField = (label: string, value: string, change: (value: string) => void): TemplateResult =>
  html`<label class="field">
    <span>${label}</span>
    <input
      type="time"
      required
      .value=${value}
      @change=${(event: Event) => {
        const input = event.target as HTMLInputElement;
        if (/^\d\d:\d\d$/.test(input.value)) change(input.value);
        else input.value = value;
      }}
    />
  </label>`;

export function presetFields(options: {
  hass: HomeAssistant;
  plan: Plan;
  pick: (title: string, filter: (id: string) => boolean) => Promise<string | null>;
  change: (change: (presets: Plan["presets"]) => Plan["presets"], merge?: string) => void;
}): TemplateResult {
  const { hass, plan, pick, change } = options;
  const { presets } = plan;

  const renderPreset = (preset: Preset, index: number): TemplateResult => {
    const { id, when } = preset;
    const name = nameOf(preset);
    const set = (patch: Partial<Preset>, merge?: string): void =>
      change(
        (all) => all.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        merge && `${id}.${merge}`,
      );
    const move = (by: 1 | -1): void =>
      change((all) => {
        const next = [...all];
        const from = next.findIndex((p) => p.id === id);
        const [moved] = next.splice(from, 1);
        next.splice(from + by, 0, moved!);
        return next;
      });
    const entity = preset.when_entity;
    const known = entity ? hass.states[entity]?.attributes["options"] : null;
    const states = Array.isArray(known)
      ? [...new Set([...known.map(String), preset.when_state])]
      : null;
    return html`<details class="preset" ?open=${fresh === id}>
      <summary>
        ${presetIcon(preset.icon)}
        <div>
          <h4>${name}</h4>
          ${when ? html`<small>${t(`preset.when.${when}`)}</small>` : nothing}
        </div>
      </summary>
      <div class="content">
        <div class="row">
          ${textField({
            label: t("preset.name"),
            value: preset.name,
            change: (value) => set({ name: value }, "name"),
          })}
          ${selectField({
            label: t("preset.icon"),
            value: preset.icon,
            options: PRESET_ICONS.map((value) => ({ value, label: t(`preset.icon.${value}`) })),
            change: (icon) => set({ icon }),
          })}
        </div>
        <div class="row">
          ${selectField({
            label: t("plan.theme"),
            value: preset.theme ?? "",
            options: [
              { value: "", label: t("preset.usual") },
              ...THEMES.map((value) => ({ value, label: t(`theme.${value}`) })),
            ],
            change: (theme) => set({ theme: theme || null }, "theme"),
          })}
          ${selectField({
            label: t("plan.daytime"),
            value: preset.daytime ?? "",
            options: [
              { value: "", label: t("preset.usual") },
              ...DAYTIMES.map((value) => ({ value, label: t(`plan.daytime_${value}`) })),
            ],
            change: (daytime) => set({ daytime: daytime || null }),
          })}
          ${selectField({
            label: t("preset.view"),
            value: preset.view ?? "",
            options: [
              { value: "", label: t("preset.usual") },
              ...PRESET_VIEWS.map((value) => ({ value, label: value.toUpperCase() })),
            ],
            change: (view) => set({ view: view || null }),
          })}
          ${selectField({
            label: t("preset.layer"),
            value: preset.layer ?? "",
            options: [
              { value: "", label: t("preset.layer_none") },
              ...PRESET_LAYERS.map((value) => ({
                value,
                label: isHeatKind(value)
                  ? t("preset.layer_heat", { name: t(`preset.heat.${value}`) })
                  : t(`preset.layer.${value}`),
              })),
            ],
            change: (layer) => set({ layer: layer || null }),
          })}
        </div>
        ${checkField({
          label: t("preset.devices"),
          value: preset.devices,
          change: (devices) => set({ devices }),
        })}
        ${checkField({
          label: t("preset.names"),
          value: preset.names,
          change: (names) => set({ names }),
        })}
        ${linkField({
          label: t("preset.run"),
          value: preset.run && entityName(hass, preset.run),
          placeholder: t("field.none"),
          clearLabel: t("field.clear", { name: preset.run ? entityName(hass, preset.run) : "" }),
          clear: () => set({ run: null }),
          choose: () => {
            void pick(t("preset.pick_run", { name }), (e) =>
              ["scene", "script"].includes(domainOf(e)),
            ).then((run) => {
              if (run) set({ run });
              return run;
            });
          },
        })}
        ${preset.run ? html`<p class="help">${t("preset.run_help")}</p>` : nothing}
        ${selectField({
          label: t("preset.when"),
          value: when ?? "",
          options: [
            { value: "", label: t("preset.when_never") },
            ...PRESET_MOMENTS.map((value) => ({ value, label: t(`preset.when.${value}`) })),
          ],
          change: (value) => set({ when: value || null }),
        })}
        ${
          when === "time"
            ? html`${timeField(t("preset.from"), preset.from, (from) => set({ from }))}
              ${timeField(t("preset.to"), preset.to, (to) => set({ to }))}`
            : nothing
        }
        ${
          when === "armed" && !plan.alarm_entity
            ? html`<p class="help">${t("preset.no_alarm")}</p>`
            : nothing
        }
        ${
          when === "entity"
            ? html`${linkField({
                  label: t("preset.entity"),
                  value: entity && entityName(hass, entity),
                  placeholder: t("field.choose"),
                  clearLabel: t("field.clear", { name: entity ? entityName(hass, entity) : "" }),
                  clear: () => set({ when_entity: null }),
                  choose: () => {
                    void pick(t("preset.pick_entity", { name }), () => true).then((when_entity) => {
                      if (when_entity) {
                        const first = hass.states[when_entity]?.attributes["options"];
                        const when_state = Array.isArray(first) ? String(first[0] ?? "") : "on";
                        set({ when_entity, when_state });
                      }
                      return when_entity;
                    });
                  },
                })}
                ${
                  states
                    ? selectField({
                        label: t("preset.state"),
                        value: preset.when_state,
                        options: states.map((value) => ({ value, label: value })),
                        change: (when_state) => set({ when_state }),
                      })
                    : textField({
                        label: t("preset.state"),
                        value: preset.when_state,
                        change: (when_state) => set({ when_state }, "state"),
                      })
                }
                <p class="help">${t("preset.entity_help")}</p>`
            : nothing
        }
        <div class="buttons">
          ${button(t("preset.up"), () => move(-1), { icon: "up", disabled: index === 0 })}
          ${button(t("preset.down"), () => move(1), {
            icon: "down",
            disabled: index === presets.length - 1,
          })}
          ${button(t("preset.delete"), () => change((all) => all.filter((p) => p.id !== id)), {
            icon: "delete",
            look: "danger",
          })}
        </div>
      </div>
    </details>`;
  };

  const ready = readyPresets(plan);
  const content = html`<p class="help">${t("preset.help")}</p>
    ${repeat(presets, (p) => p.id, renderPreset)}
    <div class="buttons">
      ${
        ready.length > 0 && presets.length + ready.length <= MOST
          ? button(
              t("preset.add_ready"),
              () => {
                fresh = null;
                change((all) => [...all, ...ready]);
              },
              { icon: "presets", look: presets.length === 0 ? "main" : "" },
            )
          : nothing
      }
      ${button(
        t("preset.add"),
        () => {
          const id = idMaker("p", presets)();
          fresh = id;
          change((all) => [...all, newPreset(id, "")]);
        },
        { icon: "plus", disabled: presets.length >= MOST },
      )}
    </div>
    ${presets.some((p) => p.when) ? html`<p class="help">${t("preset.when_help")}</p>` : nothing}`;
  return section("presets", t("preset.title"), content, {
    icon: "presets",
    hint: presets.map(nameOf).join(", "),
  });
}

export const presetStyles = css`
  .preset {
    margin: 0 0 8px;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
  }
  .preset > summary {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    padding: 4px 12px;
    box-sizing: border-box;
    border-radius: 12px;
    list-style: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .preset > summary::-webkit-details-marker {
    display: none;
  }
  .preset > summary:focus-visible {
    outline: 2px solid var(--ph-accent);
    outline-offset: 2px;
  }
  .preset > summary > svg {
    flex: none;
    width: 22px;
    height: 22px;
    fill: var(--ph-text-2);
  }
  .preset[open] > summary > svg {
    fill: var(--ph-accent);
  }
  .preset > summary > div {
    flex: 1;
    min-width: 0;
  }
  .preset h4 {
    margin: 0;
    overflow-wrap: anywhere;
    font-size: 14px;
    font-weight: 500;
  }
  .preset small {
    display: block;
    font-size: 13px;
    color: var(--ph-text-2);
  }
  .preset > summary::after {
    flex: none;
    width: 7px;
    height: 7px;
    margin: -4px 4px 0 0;
    border: solid var(--ph-text-2);
    border-width: 0 2px 2px 0;
    transform: rotate(45deg);
    content: "";
  }
  .preset[open] > summary::after {
    margin-top: 6px;
    transform: rotate(225deg);
  }
  .preset > .content {
    padding: 8px 12px 0;
  }
`;
