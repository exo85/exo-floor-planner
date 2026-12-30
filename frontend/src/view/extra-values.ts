/** More values in the button of a device: "430 W", or "Used 23 kWh this month". */
import { html, nothing, type TemplateResult } from "lit";
import { ROW_STATE, type ButtonRow } from "../core/types.ts";
import { mediaNow } from "../core/media.ts";
import { deviceState, problemOf } from "../core/device-state.ts";
import type { Device, ExtraValue } from "../core/types.ts";
import type { Counted } from "../data/counted-values.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { styleMap } from "lit/directives/style-map.js";
import {
  countedText,
  deviceName,
  entityName,
  nameInRoom,
  problemName,
  stateText,
  valueText,
} from "../data/names.ts";

/** What a counter has counted. The same as `CountedValues.of`. */
export type CountOf = (value: Pick<Device, "entity_id" | "period">) => Counted | null | undefined;

export interface ExtraLine {
  readonly entity: string;
  /** Before the value, when somebody has chosen a word for it. */
  readonly name: string | null;
  readonly value: string;
  /** Null as well when nobody wants to see it. */
  readonly period: string | null;
  readonly isProblem: boolean;
  /** Everything that is known, for a tooltip, a screen reader and the list of a room. */
  readonly words: string;
}

/** What `CountedValues` has to ask for. */
export const countedOf = (d: Device): Pick<Device, "entity_id" | "period">[] => [
  d,
  ...d.values.map(({ entity, period }) => ({ entity_id: entity, period })),
];

export function extraLines(hass: HomeAssistant, device: Device, countOf: CountOf): ExtraLine[] {
  return device.values.map((extra) => lineOf(hass, device, extra, countOf));
}

function lineOf(
  hass: HomeAssistant,
  device: Device,
  { entity, name, period }: ExtraValue,
  countOf: CountOf,
): ExtraLine {
  const state = hass.states[entity];
  const problem = problemOf(state);
  // "Washing machine power" next to the washing machine is only "Power".
  const said = name ?? nameInRoom(entityName(hass, entity), deviceName(hass, device));
  if (!state || problem) {
    const value = problemName(problem ?? "missing");
    return { entity, name, value, period: null, isProblem: true, words: `${said}: ${value}` };
  }
  const text = countedText(hass, state, countOf({ entity_id: entity, period }));
  const words = [text.value, text.period, text.problem && `(${text.problem})`];
  return {
    entity,
    name,
    value: text.value,
    period: device.show_period ? text.period : null,
    isProblem: false,
    words: `${said}: ${words.filter(Boolean).join(" ")}`,
  };
}

/** Own words in front of a value. */
export const renderCaption = (words: readonly string[]): TemplateResult | typeof nothing =>
  words.length === 0 ? nothing : html`<i class="extras caption">${words.map(renderWords)}</i>`;

// A line without words still needs its height.
const renderWords = (words: string): TemplateResult => html`<u>${words || "\u00a0"}</u>`;

export const renderExtras = (
  lines: readonly ExtraLine[],
  words: readonly string[] = [],
): TemplateResult | typeof nothing =>
  lines.length + words.length === 0
    ? nothing
    : html`<i class="extras"
        >${words.map(renderWords)}${lines.map(
          (line) =>
            html`<b class=${line.isProblem ? "wrong" : ""} data-value=${line.entity}
              >${line.name ? html`<em>${line.name}</em> ` : nothing}<span>${line.value}</span>${
                line.period ? html` <small>${line.period}</small>` : nothing
              }</b
            >`,
        )}</i
      >`;

/** About as many letters as the longest line has. Small ones count less. */
export const lettersOf = (lines: readonly ExtraLine[]): number =>
  lines.reduce(
    (most, { name, value, period }) =>
      Math.max(
        most,
        value.length + (name ? name.length + 1 : 0) + (period ? 0.82 * period.length + 1 : 0),
      ),
    0,
  );

/** One line that somebody has put together. */
export interface TextRow {
  readonly icon: string | null;
  readonly text: string;
  readonly size: number;
  readonly parts: readonly Pick<ExtraLine, "entity" | "value" | "period" | "isProblem">[];
}

/** What the lines of a button say now. A value that the button does not have is left out. */
export function textRows(
  hass: HomeAssistant,
  device: Device,
  rows: readonly ButtonRow[],
  extras: readonly ExtraLine[],
  counted: Counted | null | undefined,
): TextRow[] {
  return rows.map(({ icon, text, shows, size }) => ({
    icon,
    text,
    size: size / 100,
    parts: shows.flatMap((id) =>
      id === ROW_STATE
        ? [stateOf(hass, device, counted)]
        : extras.filter((line) => line.entity === id),
    ),
  }));
}

/** The state of the device itself: what it measures, what it plays, or "On". */
function stateOf(
  hass: HomeAssistant,
  device: Device,
  counted: Counted | null | undefined,
): TextRow["parts"][number] {
  const entity = device.entity_id;
  const state = hass.states[entity];
  const { problem, domain } = deviceState(device, hass.states);
  const say = (value: string, period: string | null = null): TextRow["parts"][number] => ({
    entity,
    value,
    period,
    isProblem: problem !== null,
  });
  if (!state || problem) return say(problemName(problem ?? "missing"));
  if (domain === "sensor") {
    const { value, period } = countedText(hass, state, counted);
    return say(value, device.show_period ? period : null);
  }
  if (domain === "media_player") return say(mediaNow(state).title ?? stateText(hass, state));
  return say(domain === "climate" ? valueText(hass, state) : stateText(hass, state));
}

export const renderRows = (rows: readonly TextRow[]): TemplateResult =>
  html`<i class="extras rows"
    >${rows.map(
      ({ icon, text, size, parts }) =>
        html`<u class="line" style=${size === 1 ? nothing : styleMap({ "font-size": `${size}em` })}
          >${icon && customElements.get("ha-icon") ? html`<ha-icon .icon=${icon}></ha-icon>` : nothing}${
            text ? html`<span>${text}</span>` : nothing
          }${parts.map(
            (part) =>
              html`<b class=${part.isProblem ? "wrong" : ""} data-value=${part.entity}
                >${part.value}${part.period ? html` <small>${part.period}</small>` : nothing}</b
              >`,
          )}${icon || text || parts.length > 0 ? nothing : "\u00a0"}</u
        >`,
    )}</i
  >`;

/** About as many letters as a line of the usual size would have. */
export const rowLetters = ({ icon, text, size, parts }: TextRow): number => {
  const words = [
    ...(icon ? [2.3] : []),
    ...(text ? [text.length] : []),
    ...parts.map(({ value, period }) => value.length + (period ? 0.82 * period.length + 1 : 0)),
  ];
  return size * (words.reduce((sum, n) => sum + n, 0) + 0.65 * Math.max(0, words.length - 1));
};
