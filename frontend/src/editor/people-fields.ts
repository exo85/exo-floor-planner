/** How people are shown on the plan, and which sensor knows their room. */
import { html, nothing, type TemplateResult } from "lit";
import { domainOf } from "../core/device-state.ts";
import { PERSON_ICONS, type Person, type PersonIcon, type Plan } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName } from "../data/names.ts";
import { peopleOf, roomSensorOf } from "../data/room-presence.ts";
import { t } from "../i18n/editor.ts";
import { button, checkField, linkField, selectField } from "./fields.ts";
import { section } from "./section.ts";
import { colorField } from "./finish-fields.ts";

const usual = (entity: string): Person => ({
  entity,
  room_entity: null,
  color: null,
  icon: null,
  hidden: false,
});

const isUsual = (p: Person): boolean => !p.room_entity && !p.color && !p.icon && !p.hidden;

export function peopleFields(options: {
  hass: HomeAssistant;
  plan: Plan;
  used: readonly string[];
  pick: (title: string, filter: (id: string) => boolean) => Promise<string | null>;
  change: (people: Plan["people"], merge?: string) => void;
}): TemplateResult {
  const { hass, plan, used, pick, change } = options;
  // Also the hidden ones, or nobody could bring them back.
  const all = peopleOf(hass, {
    ...plan,
    people: plan.people.map((p) => ({ ...p, hidden: false })),
  });
  /** Only what differs from the usual is saved. A tracker is on the list because it is saved. */
  const set = (entity: string, patch: Partial<Person>, merge?: string): void => {
    const old = plan.people.find((p) => p.entity === entity);
    const next = { ...(old ?? usual(entity)), ...patch };
    const keep = !isUsual(next) || domainOf(entity) !== "person";
    change(
      old
        ? plan.people.flatMap((p) => (p !== old ? [p] : keep ? [next] : []))
        : [...plan.people, next],
      merge && `${entity}.${merge}`,
    );
  };
  const content = html`<p class="help">${t("people.help")}</p>
    ${all.map(({ entity, color }) => {
      const own = plan.people.find((p) => p.entity === entity) ?? usual(entity);
      const name = entityName(hass, entity);
      const found = roomSensorOf(hass, entity);
      return html`<section class="person" aria-label=${name}>
        <h3>${name}</h3>
        ${checkField({
          label: t("people.shown"),
          value: !own.hidden,
          change: (shown) => set(entity, { hidden: !shown }),
        })}
        ${
          own.hidden
            ? nothing
            : html`${linkField({
                label: t("people.room"),
                value: own.room_entity ? entityName(hass, own.room_entity) : null,
                placeholder: found
                  ? t("people.room_found", { name: entityName(hass, found) })
                  : t("people.room_none"),
                clearLabel: t("field.clear", {
                  name: own.room_entity ? entityName(hass, own.room_entity) : "",
                }),
                clear: () => set(entity, { room_entity: null }),
                choose: () => {
                  void pick(
                    t("people.pick_room", { name }),
                    (id) =>
                      ["sensor", "input_select", "input_text"].includes(domainOf(id)) &&
                      !hass.states[id]?.attributes["unit_of_measurement"],
                  ).then((id) => {
                    if (id) set(entity, { room_entity: id });
                    return id;
                  });
                },
              })}
              ${selectField<PersonIcon | "">({
                label: t("people.icon"),
                value: own.icon ?? "",
                options: [
                  { value: "", label: t("people.icon_auto") },
                  ...PERSON_ICONS.map((value) => ({ value, label: t(`people.icon.${value}`) })),
                ],
                change: (icon) => set(entity, { icon: icon || null }),
              })}
              ${colorField({
                label: t("people.color"),
                value: own.color,
                standard: color,
                used,
                change: (value) => set(entity, { color: value }, "color"),
              })}`
        }
        ${
          domainOf(entity) === "person"
            ? nothing
            : html`<div class="buttons">
                ${button(
                  t("people.remove", { name }),
                  () => change(plan.people.filter((p) => p.entity !== entity)),
                  { icon: "delete" },
                )}
              </div>`
        }
      </section>`;
    })}
    <p class="help">${t("people.room_help")}</p>
    <div class="buttons">
      ${button(
        t("people.add"),
        () => {
          void pick(
            t("people.pick_tracker"),
            (id) => domainOf(id) === "device_tracker" && !all.some((p) => p.entity === id),
          ).then((id) => {
            if (id) set(id, {});
            return id;
          });
        },
        { icon: "plus" },
      )}
    </div>`;
  return section("people", t("people.title"), content, {
    icon: "people",
    hint: all.map(({ entity }) => entityName(hass, entity)).join(", "),
  });
}
