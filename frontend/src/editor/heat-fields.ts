/** Which sensors measure a room, for heat maps and for people in it, and where the colours begin and end. */
import { css, html, nothing, type TemplateResult } from "lit";
import type { EnergySetup } from "../core/energy.ts";
import type { EntityState } from "../core/entity-state.ts";
import { USUAL_RANGE, changeRange, measureOf, rangeAtHome } from "../core/heat.ts";
import { isPresence } from "../core/people.ts";
import {
  HEAT_SCALES,
  ROOM_SENSORS,
  type HeatRange,
  type HeatScaleKind,
  type Plan,
  type Room,
  type RoomSensor,
} from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName } from "../data/names.ts";
import { findPresence } from "../data/room-presence.ts";
import { findRoomSensors } from "../data/room-sensors.ts";
import { degreesOf } from "../heat/rooms.ts";
import { t } from "../i18n/editor.ts";
import { button, numberField, selectField } from "./fields.ts";
import { icon } from "./icons.ts";

/** Many entities, and this is drawn again with every new state of the home. */
let last: { depends: readonly unknown[]; found: SensorsByRoom } | null = null;

type SensorsByRoom = ReadonlyMap<string, Readonly<Record<RoomSensor, readonly string[]>>>;

/** By `roomKey` */
export function sensorsOf(hass: HomeAssistant, plan: Plan, setup: EnergySetup): SensorsByRoom {
  const { entities, devices, areas, states } = hass;
  const depends = [plan, setup, entities, devices, areas, Object.keys(states).length];
  if (!last || depends.some((d, i) => d !== last!.depends[i])) {
    const presence = findPresence(hass, plan);
    const measures = findRoomSensors(hass, plan, setup).rooms;
    const found = [...measures].map(
      ([key, own]) => [key, { ...own, presence: presence.get(key) ?? [] }] as const,
    );
    last = { depends, found: new Map(found) };
  }
  return last.found;
}

/** What a sensor can tell about a room. */
export const kindOf = (state: EntityState | undefined): RoomSensor | null =>
  isPresence(state) ? "presence" : measureOf(state);

type Mode = "auto" | "own" | "none";

export function roomSensorFields(options: {
  hass: HomeAssistant;
  room: Room;
  /** What counts for this room now. */
  found: Readonly<Record<RoomSensor, readonly string[]>> | undefined;
  /** Opens the list of the entities that measure this. */
  pick: (measure: RoomSensor, title: string) => Promise<string | null>;
  change: (sensors: Room["sensors"]) => void;
}): TemplateResult {
  const { hass, room, found, pick, change } = options;
  const set = (measure: RoomSensor, ids: readonly string[] | null): void => {
    const { [measure]: _, ...others } = room.sensors;
    change(ids ? { ...others, [measure]: ids } : others);
  };
  const add = (measure: RoomSensor, now: readonly string[]): void => {
    void pick(measure, t("heat.pick", { what: t(`heat.${measure}`) })).then((id) => {
      if (id && !now.includes(id)) set(measure, [...now, id]);
      return id;
    });
  };
  const exists = new Set(Object.values(hass.states).map((state) => kindOf(state)));
  const names = (ids: readonly string[]): string =>
    ids.map((id) => entityName(hass, id)).join(", ");

  return html`<details class="more-fields">
    <summary>${t("heat.sensors")}</summary>
    <p class="help">${t("heat.sensors_help")}</p>
    ${ROOM_SENSORS.filter((m) => exists.has(m) || room.sensors[m]).map((measure) => {
      const own = room.sensors[measure];
      const now = found?.[measure] ?? [];
      const mode: Mode = !own ? "auto" : own.length > 0 ? "own" : "none";
      return html`${selectField<Mode>({
        label: t(`heat.${measure}`),
        value: mode,
        options: [
          {
            value: "auto",
            label: own
              ? t("heat.auto")
              : now.length > 0
                ? t("heat.auto_found", { names: names(now) })
                : t("heat.auto_none"),
          },
          { value: "own", label: t("heat.own") },
          { value: "none", label: t("heat.none") },
        ],
        change: (value) => {
          if (value === "auto") set(measure, null);
          else if (value === "none") set(measure, []);
          else if (now.length > 0) set(measure, now);
          else add(measure, []);
        },
      })}
      ${
        own && own.length > 0
          ? html`<ul class="sensors" aria-label=${t(`heat.${measure}`)}>
                ${own.map((id) => {
                  const name = entityName(hass, id);
                  const label = t("field.clear", { name });
                  return html`<li>
                    <span>${name}</span>
                    <button
                      type="button"
                      class="icon-button"
                      aria-label=${label}
                      title=${label}
                      @click=${() =>
                        set(
                          measure,
                          own.filter((other) => other !== id),
                        )}
                    >
                      ${icon("close")}
                    </button>
                  </li>`;
                })}
              </ul>
              <div class="buttons">
                ${button(t("heat.add"), () => add(measure, own), { icon: "plus" })}
              </div>`
          : nothing
      }`;
    })}
  </details>`;
}

const UNITS = { humidity: "%", co2: "ppm", power: "W" } as const;
/** What an own scale for the power starts with. Without one, it fits the largest value. */
const POWER: HeatRange = { from: 0, to: 1000 };

export function heatScaleFields(options: {
  hass: HomeAssistant;
  heat: Plan["heat"];
  change: (heat: Plan["heat"], merge?: string) => void;
}): TemplateResult {
  const { hass, heat, change } = options;
  const fahrenheit = degreesOf(hass) === "°F";
  const unitOf = (kind: HeatScaleKind): string =>
    kind === "temperature" || kind === "difference" ? (fahrenheit ? "°F" : "°C") : UNITS[kind];
  const usualOf = (kind: HeatScaleKind): HeatRange =>
    kind === "power" ? POWER : USUAL_RANGE[kind];
  return html`<details class="more-fields">
    <summary>${t("heat.scales")}</summary>
    <p class="help">${t("heat.scales_help")}</p>
    ${HEAT_SCALES.map((kind) => {
      const own = heat[kind];
      const unit = unitOf(kind);
      const usual = rangeAtHome(kind, usualOf(kind), fahrenheit);
      const field = (end: "from" | "to"): TemplateResult =>
        numberField({
          label: t(`heat.${end}`),
          value: rangeAtHome(kind, own!, fahrenheit)[end],
          unit,
          digits: 1,
          min: kind === "temperature" || kind === "difference" ? -200 : 0,
          max: 100_000,
          change: (value) =>
            change(
              { ...heat, [kind]: changeRange(kind, own!, end, value, fahrenheit) },
              `${kind}.${end}`,
            ),
        });
      return html`${selectField<"usual" | "own">({
        label: t(`heat.${kind}`),
        value: own ? "own" : "usual",
        options: [
          {
            value: "usual",
            label:
              kind === "power"
                ? t("heat.usual_power")
                : t("heat.usual", {
                    from: String(Math.round(usual.from)),
                    to: String(Math.round(usual.to)),
                    unit,
                  }),
          },
          { value: "own", label: t("heat.own_scale") },
        ],
        change: (value) => {
          const { [kind]: _, ...others } = heat;
          change(value === "own" ? { ...others, [kind]: usualOf(kind) } : others);
        },
      })}
      ${own ? html`<div class="row">${field("from")} ${field("to")}</div>` : nothing}`;
    })}
  </details>`;
}

export const heatFieldStyles = css`
  .more-fields {
    margin: 0 0 16px;
    border: 1px solid var(--ph-line);
    border-radius: 12px;
  }
  .more-fields summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
    padding: 0 12px;
    font-weight: 500;
    cursor: pointer;
  }
  .more-fields summary::-webkit-details-marker {
    display: none;
  }
  .more-fields summary::after {
    content: "";
    width: 8px;
    height: 8px;
    margin: 0 4px 4px 0;
    border: solid var(--ph-text-2);
    border-width: 0 2px 2px 0;
    transform: rotate(45deg);
  }
  .more-fields[open] summary::after {
    margin-bottom: -4px;
    transform: rotate(225deg);
  }
  .more-fields > :not(summary) {
    margin-inline: 12px;
  }
  .person {
    margin-block: 0 14px;
    padding-top: 4px;
    border-top: 1px solid var(--ph-line);
  }
  .person h3 {
    margin: 8px 0 4px;
    font-size: 14px;
    font-weight: 500;
  }
  .sensors {
    margin-block: -4px 4px;
    padding: 0;
    list-style: none;
  }
  .sensors li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
  }
  .sensors span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
`;
