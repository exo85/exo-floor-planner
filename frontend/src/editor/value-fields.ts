/** More values in one button, and what a piece of furniture tells about its device. */
import { html, nothing, type TemplateResult } from "lit";
import { followValues } from "../core/button-look.ts";
import { domainOf } from "../core/device-state.ts";
import { takeOver, updateItem, type ItemRef } from "../core/ops.ts";
import { isCounter } from "../core/periods.ts";
import {
  COUNT_PERIODS,
  MOST_VALUES,
  type ButtonStyle,
  type CountPeriod,
  type Device,
  type ExtraValue,
} from "../core/types.ts";
import { relatedValues } from "../data/entities.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { deviceName, entityName, nameInRoom } from "../data/names.ts";
import { t } from "../i18n/editor.ts";
import { t as word } from "../i18n/index.ts";
import { button, checkField, linkField, selectField, textField } from "./fields.ts";
import type { InspectorHost } from "./inspector.ts";

/** A device, or a piece of furniture. */
interface Values {
  readonly values: readonly ExtraValue[];
  readonly style: ButtonStyle | null;
  readonly show_period: boolean;
}
type Target = ItemRef & { readonly kind: "device" | "furniture" };

/** So many suggestions are easy to read. Some devices have a hundred sensors. */
const MOST_IDEAS = 5;

export const valueNames = (hass: HomeAssistant, { values }: Values, name: string): string =>
  values.map((v) => v.name ?? nameInRoom(entityName(hass, v.entity), name)).join(", ");

export const periodField = (
  { show_period }: Values,
  change: (patch: { show_period: boolean }) => void,
): TemplateResult =>
  checkField({
    label: t("values.show_period", { period: word("count.month") }),
    value: show_period,
    change: (next) => change({ show_period: next }),
  });

/** `main` is the entity that the button is for. */
export function valueFields(
  host: InspectorHost,
  into: Target,
  item: Values,
  main: string,
): TemplateResult {
  const { hass, state } = host;
  const { values } = item;
  const change = (patch: Partial<Values>): void =>
    state.commitFloor(
      updateItem(state.committedFloor, into, {
        ...patch,
        ...(patch.values ? { style: followValues(item.style, values, patch.values) } : {}),
      }),
      { merge: `${into.kind}.${into.id}.${Object.keys(patch).join()}` },
    );
  const setValue = (index: number, patch: Partial<ExtraValue>): void =>
    change({ values: values.map((v, i) => (i === index ? { ...v, ...patch } : v)) });
  const add = (entity: string): void => {
    if (values.some((v) => v.entity === entity)) return;
    // A counter usually counts from the day when somebody set it up, which says little.
    const period = isCounter(hass.states[entity]) ? "month" : null;
    change({ values: [...values, { entity, name: null, period }] });
  };
  const pick = async (then: (entity: string) => void): Promise<void> => {
    const filter = (id: string): boolean => id !== main && !values.some((v) => v.entity === id);
    const entity = await host.pickEntity({
      title: t("values.add"),
      area: null,
      filter,
      everything: true,
    });
    if (entity) then(entity);
  };

  const mainName = entityName(hass, main);
  const short = (id: string): string => nameInRoom(entityName(hass, id), mainName);
  const related = relatedValues(hass, main).filter((id) => !values.some((v) => v.entity === id));
  /** Its other buttons on the plan, for example one that shows what it has used. */
  const placed = state.plan.floors.flatMap((floor) =>
    floor.devices
      .filter((d) => related.includes(d.entity_id))
      .map((device) => ({ floorId: floor.id, device })),
  );
  const ideas = related
    .filter((id) => !placed.some((p) => p.device.entity_id === id))
    .slice(0, MOST_IDEAS);
  const hasSpace = values.length < MOST_VALUES;
  const counts = values.some((v) => isCounter(hass.states[v.entity]));

  return html`<p class="help">
      ${t(into.kind === "device" ? "values.help" : "furniture.values_help")}
    </p>
    ${values.map((value, i) => {
      const name = entityName(hass, value.entity);
      return html`<div class="one-value">
        ${linkField({
          label: t("values.value", { number: i + 1 }),
          value: name,
          placeholder: "",
          clearLabel: t("field.clear", { name }),
          clear: () => change({ values: values.filter((_, other) => other !== i) }),
          choose: () => void pick((entity) => setValue(i, { entity, period: null })),
        })}
        <div class="row words">
          ${textField({
            label: t("values.word"),
            value: value.name ?? "",
            placeholder: t("values.no_word"),
            change: (text) => setValue(i, { name: text || null }),
          })}
          ${
            isCounter(hass.states[value.entity])
              ? selectField<CountPeriod | "meter">({
                  label: t("device.period"),
                  value: value.period ?? "meter",
                  options: [
                    { value: "meter", label: t("device.period_meter") },
                    ...COUNT_PERIODS.map((period) => ({
                      value: period,
                      label: t(`device.period_${period}`),
                    })),
                  ],
                  change: (period) => setValue(i, { period: period === "meter" ? null : period }),
                })
              : nothing
          }
        </div>
      </div>`;
    })}
    ${
      // The main value has the same switch in its own box.
      counts && !(into.kind === "device" && isCounter(hass.states[main]))
        ? periodField(item, change)
        : nothing
    }
    ${
      hasSpace
        ? html`${
              placed.length > 0 ? html`<p class="help">${t("values.combine_help")}</p>` : nothing
            }
            <div class="buttons">
              ${placed.map(({ floorId, device }) =>
                button(
                  t("values.combine", { name: device.label ?? short(device.entity_id) }),
                  () =>
                    state.commit(
                      takeOver(state.plan, state.floorId, into, {
                        floorId,
                        id: device.id,
                      }),
                    ),
                  { icon: "merge" },
                ),
              )}
              ${ideas.map((id) =>
                button(t("values.add_one", { name: short(id) }), () => add(id), { icon: "plus" }),
              )}
              ${button(t("values.add"), () => void pick(add), { icon: "device" })}
            </div>`
        : nothing
    }
    ${into.kind === "device" ? renderMove(host, into.id, main) : nothing}`;
}

/** From the other side: a value goes into the button of the thing that it belongs to. */
function renderMove(
  { hass, state }: InspectorHost,
  id: string,
  main: string,
): TemplateResult | typeof nothing {
  const own = hass.entities?.[main]?.device_id;
  if (!own || domainOf(main) !== "sensor") return nothing;
  const targets = state.plan.floors.flatMap((floor) =>
    floor.devices
      .filter(
        (d: Device) =>
          domainOf(d.entity_id) !== "sensor" &&
          domainOf(d.entity_id) !== "binary_sensor" &&
          hass.entities?.[d.entity_id]?.device_id === own &&
          d.values.length < MOST_VALUES,
      )
      .map((device) => ({ floorId: floor.id, device })),
  );
  if (targets.length === 0) return nothing;
  return html`<div class="buttons">
    ${targets.map(({ floorId, device }) => {
      const into = { kind: "device", id: device.id } as const;
      return button(
        t("values.move", { name: deviceName(hass, device) }),
        () =>
          state.commit(takeOver(state.plan, floorId, into, { floorId: state.floorId, id }), {
            floorId,
            select: [into],
          }),
        { icon: "merge" },
      );
    })}
  </div>`;
}
