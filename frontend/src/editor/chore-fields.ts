/** What bins, a letterbox, a plant or a machine tell about the work at home. */
import { html, nothing, type TemplateResult } from "lit";
import { USUAL_LIMIT, choreKind, choreNotes, type ChoreKind } from "../core/chores.ts";
import { domainOf } from "../core/device-state.ts";
import { MOST_CHORES, type Chore, type Furniture } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName } from "../data/names.ts";
import { t } from "../i18n/editor.ts";
import { choreText } from "../view/chore-tag.ts";
import { button, linkField, numberField, textField } from "./fields.ts";
import { colorField } from "./finish-fields.ts";
import { section } from "./section.ts";

export interface ChoreHost {
  readonly hass: HomeAssistant;
  pick(title: string, filter: (id: string) => boolean): Promise<string | null>;
}

const DOMAINS: Readonly<Record<ChoreKind, readonly string[]>> = {
  waste: ["calendar", "sensor", "input_datetime", "input_number"],
  mail: ["binary_sensor", "input_boolean", "sensor", "counter", "input_number"],
  plant: ["sensor", "binary_sensor", "plant", "input_number"],
  machine: ["sensor", "timer", "input_datetime", "input_number"],
};

export function choreSection(
  { hass, pick }: ChoreHost,
  f: Furniture,
  set: (chores: readonly Chore[]) => void,
): TemplateResult | typeof nothing {
  const kind = choreKind(f.type);
  if (!kind) return nothing;
  const { chores } = f;
  const choose = async (i: number): Promise<void> => {
    const entity = await pick(t(`chores.${kind}`), (id) => DOMAINS[kind].includes(domainOf(id)));
    if (!entity) return;
    const known = chores[i];
    if (known) set(chores.map((c, j) => (j === i ? { ...known, entity } : c)));
    else set([...chores, { entity, name: null, color: null, limit: null }]);
  };
  const change = (i: number, patch: Partial<Chore>): void =>
    set(chores.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const remove = (i: number): void => set(chores.filter((_, j) => j !== i));
  const link = (i: number): TemplateResult => {
    const name = chores[i] ? entityName(hass, chores[i].entity) : null;
    return linkField({
      label: t(`chores.${kind}`),
      value: name,
      placeholder: t("field.choose"),
      clearLabel: t("field.clear", { name: name ?? "" }),
      clear: () => remove(i),
      choose: () => void choose(i),
    });
  };
  const says = (chore: Chore): string => {
    const [note] = choreNotes({ type: f.type, chores: [chore] }, hass.states, Date.now());
    return note ? t("chores.says", { words: choreText(note) }) : t("chores.says_nothing");
  };
  const limit = (chore: Chore, i: number): TemplateResult | typeof nothing =>
    kind === "waste" || (kind === "plant" && !/^(binary_sensor|plant)\./.test(chore.entity))
      ? numberField({
          label: t(`chores.limit_${kind}`),
          value: chore.limit ?? USUAL_LIMIT[kind],
          unit: t(`chores.unit_${kind}`),
          min: 0,
          max: kind === "waste" ? 14 : 100,
          digits: 0,
          change: (value) =>
            change(i, { limit: value === USUAL_LIMIT[kind] ? null : Math.round(value) }),
        })
      : nothing;
  const content =
    kind === "waste"
      ? html`${chores.map(
          (chore, i) =>
            html`<fieldset class="line">
              <legend>${t("chores.bin", { number: i + 1 })}</legend>
              ${link(i)}
              ${textField({
                label: t("chores.name"),
                value: chore.name ?? "",
                placeholder: chore.entity.startsWith("calendar.") ? t("chores.name_calendar") : "",
                change: (name) => change(i, { name: name || null }),
              })}
              ${colorField({
                label: t("chores.color"),
                value: chore.color,
                standard: "#5f6b73",
                used: chores.flatMap((c) => c.color ?? []),
                change: (color) => change(i, { color }),
              })}
              ${limit(chore, i)}
              <p class="help">${says(chore)}</p>
            </fieldset>`,
        )}
        ${
          chores.length < MOST_CHORES
            ? button(t("chores.add"), () => void choose(chores.length), { icon: "plus" })
            : nothing
        }`
      : html`${link(0)}
        ${
          chores[0]
            ? html`${limit(chores[0], 0)}
                <p class="help">${says(chores[0])}</p>`
            : nothing
        }`;
  return section(
    "chores",
    t("chores.title"),
    html`${content}
      <p class="help">${t(`chores.help_${kind}`)}</p>`,
    { icon: "chores", hint: chores.map((c) => c.name ?? entityName(hass, c.entity)).join(", ") },
  );
}
