/** Where a robot or a vehicle is, how full its battery is, and whether it charges. */
import { html, nothing, type TemplateResult } from "lit";
import { domainOf } from "../core/device-state.ts";
import { floorGeometry } from "../core/floor-geometry.ts";
import { travelKind, travelNow } from "../core/travel.ts";
import type { Floor, Furniture, Travel } from "../core/types.ts";
import { entityName } from "../data/names.ts";
import { roomNames } from "../data/room-names.ts";
import { t } from "../i18n/editor.ts";
import { travelLines } from "../view/travel-tag.ts";
import type { ChoreHost } from "./chore-fields.ts";
import { linkField } from "./fields.ts";
import { section } from "./section.ts";

const TEXTS = ["sensor", "input_select", "input_text", "select"];
const PLACES = {
  robot: TEXTS,
  vehicle: ["device_tracker", "person", "binary_sensor", "input_boolean", ...TEXTS],
};
const LEVELS = ["sensor", "input_number"];
const CHARGING = ["binary_sensor", "sensor", "input_boolean", "switch"];

const NOTHING: Travel = { place: null, battery: null, charging: null };

export function travelSection(
  { hass, pick }: ChoreHost,
  floor: Floor,
  f: Furniture,
  change: (patch: Partial<Furniture>) => void,
): TemplateResult | typeof nothing {
  const kind = travelKind(f.type);
  if (!kind) return nothing;
  const travel = f.travel ?? NOTHING;
  const link = (
    label: string,
    value: string | null,
    domains: readonly string[],
    set: (entity: string | null) => void,
  ): TemplateResult =>
    linkField({
      label,
      value: value && entityName(hass, value),
      placeholder: t("field.choose"),
      clearLabel: t("field.clear", { name: value ? entityName(hass, value) : "" }),
      clear: () => set(null),
      choose: () =>
        void pick(label, (id) => domains.includes(domainOf(id))).then((id) => id && set(id)),
    });
  const own = (
    key: keyof Travel,
    domains: readonly string[],
    label: string = t(`travel.${key}`),
  ): TemplateResult =>
    link(label, travel[key], domains, (entity) => {
      const next = { ...travel, [key]: entity };
      change({ travel: Object.values(next).some(Boolean) ? next : null });
    });
  const isRobot = kind === "robot";
  const isMower = f.type === "mower_station";
  const now = travelNow(f, hass.states, roomNames(hass, floor), floorGeometry(floor));
  const lines = now?.note ? travelLines(now.note).map(({ text }) => text) : [];
  return section(
    "travel",
    t(isRobot ? "travel.title_robot" : "travel.title_vehicle"),
    html`${
        isRobot
          ? link(
              t(isMower ? "travel.mower" : "travel.vacuum"),
              f.entity,
              [isMower ? "lawn_mower" : "vacuum"],
              (entity) => change({ entity }),
            )
          : nothing
      }
      ${own("place", PLACES[kind], t(isRobot ? "travel.room" : "travel.place"))}
      ${own("battery", LEVELS)} ${own("charging", CHARGING)}
      ${
        now
          ? html`<p class="help">
              ${
                lines.length > 0
                  ? t("chores.says", { words: lines.join(", ") })
                  : t("chores.says_nothing")
              }
            </p>`
          : nothing
      }
      <p class="help">
        ${t(isMower ? "travel.help_mower" : isRobot ? "travel.help_robot" : "travel.help_vehicle")}
      </p>`,
    {
      icon: isRobot ? "robot" : "car",
      hint: [isRobot ? f.entity : null, ...Object.values(travel)]
        .filter((id) => id !== null)
        .map((id) => entityName(hass, id))
        .join(", "),
    },
  );
}
