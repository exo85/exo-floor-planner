/** Conditions that change how a button or a piece of furniture looks. */
import { html, nothing, type TemplateResult } from "lit";
import {
  LOOK_OUTLINES,
  LOOK_TESTS,
  MOST_LOOKS,
  type LookOutline,
  type LookRule,
  type LookTest,
  type Plan,
} from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName } from "../data/names.ts";
import { t } from "../i18n/editor.ts";
import { button, linkField, selectField, textField } from "./fields.ts";
import { colorField, SIGNALS, usedColors } from "./finish-fields.ts";
import { statesOf } from "./screen-fields.ts";
import { section } from "./section.ts";

export interface LookHost {
  readonly hass: HomeAssistant;
  readonly plan: Plan;
  pick(title: string): Promise<string | null>;
}

interface Thing {
  readonly looks: readonly LookRule[];
  /** Its own device */
  readonly entity: string | null;
  /** Without a button, there is no background. */
  readonly hasButton: boolean;
  /** Where the outline is */
  readonly kind: "device" | "furniture";
  readonly change: (looks: readonly LookRule[]) => void;
}

const RED = "#e53935";

export function lookSection(host: LookHost, thing: Thing): TemplateResult {
  const { hass, plan } = host;
  const { looks, entity: own, hasButton, kind, change } = thing;
  const used = usedColors(plan);
  const setRule = (i: number, patch: Partial<LookRule>): void =>
    change(looks.map((rule, j) => (j === i ? { ...rule, ...patch } : rule)));
  const startOf = (id: string): Pick<LookRule, "test" | "value"> => {
    const now = hass.states[id]?.state ?? "";
    if (now !== "" && Number.isFinite(Number(now))) return { test: "below", value: "1" };
    return { test: "is", value: statesOf(hass, id, now)?.includes("off") ? "off" : now };
  };

  const add = async (): Promise<string | null> => {
    const id = own ?? (await host.pick(t("looks.pick")));
    if (!id) return null;
    const entity = id === own ? null : id;
    const rule = {
      entity,
      ...startOf(id),
      color: null,
      outline: "on",
      outline_color: RED,
    } as const;
    change([...looks, rule]);
    return id;
  };

  const renderRule = (rule: LookRule, i: number): TemplateResult => {
    const { test, value } = rule;
    const entity = rule.entity ?? own;
    const name = entity ? entityName(hass, entity) : "";
    const remove = (): void => change(looks.filter((_, j) => j !== i));
    const isWord = test === "is" || test === "is_not";
    const known = isWord && entity ? statesOf(hass, entity, value) : null;
    const set = (next: string): void => setRule(i, { value: next });
    return html`<fieldset class="line">
      <legend>${t("looks.rule", { number: i + 1 })}</legend>
      ${linkField({
        label: t("screen.when"),
        value: name || null,
        placeholder: t("field.choose"),
        clearLabel: t("looks.remove", { number: i + 1 }),
        clear: remove,
        choose: () => {
          void host.pick(t("looks.pick")).then((id) => {
            if (id) setRule(i, { entity: id === own ? null : id, ...startOf(id) });
            return id;
          });
        },
      })}
      ${selectField<LookTest>({
        label: t("looks.test"),
        value: test,
        options: LOOK_TESTS.map((kindOf) => ({ value: kindOf, label: t(`looks.${kindOf}`) })),
        change: (next) => setRule(i, { test: next }),
      })}
      ${
        known
          ? selectField({
              label: t("looks.value"),
              value,
              options: [...new Set([...known, "unavailable"])].map((state) => ({
                value: state,
                label: state,
              })),
              change: set,
            })
          : textField({ label: t("looks.value"), value, change: set })
      }
      ${
        hasButton || rule.color
          ? colorField({
              label: t("looks.color"),
              value: rule.color,
              standard: "#ffffff",
              standardLabel: t("looks.same"),
              palette: SIGNALS,
              used,
              change: (color) => setRule(i, { color }),
            })
          : nothing
      }
      ${selectField<LookOutline>({
        label: t(`looks.outline_${kind}`),
        value: rule.outline,
        options: LOOK_OUTLINES.map((o) => ({ value: o, label: t(`looks.${o}`) })),
        change: (outline) => setRule(i, { outline }),
      })}
      ${
        rule.outline === "on"
          ? colorField({
              label: t("looks.outline_color"),
              value: rule.outline_color === RED ? null : rule.outline_color,
              standard: RED,
              standardLabel: t("looks.red"),
              palette: SIGNALS,
              used,
              change: (color) => setRule(i, { outline_color: color ?? RED }),
            })
          : nothing
      }
      <div class="buttons">
        ${button(t("looks.remove", { number: i + 1 }), remove, { icon: "delete" })}
        ${
          i > 0
            ? button(t("screen.first"), () => change([rule, ...looks.filter((_, j) => j !== i)]), {
                icon: "up",
              })
            : nothing
        }
      </div>
    </fieldset>`;
  };

  const content = html`<p class="help">${t(`looks.help_${kind}`)}</p>
    ${looks.map(renderRule)}
    ${
      looks.length < MOST_LOOKS
        ? button(t("looks.add"), () => void add(), { icon: "plus" })
        : nothing
    }
    ${looks.length > 1 ? html`<p class="help">${t("screen.order")}</p>` : nothing}`;
  return section("looks", t("looks.title"), content, {
    icon: "looks",
    hint: looks.length > 0 ? t("screen.rules", { count: looks.length }) : null,
  });
}
