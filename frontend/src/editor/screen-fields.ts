/** What a TV or another screen shows, and when it shows something else. */
import { html, nothing, type TemplateResult } from "lit";
import { domainOf } from "../core/device-state.ts";
import { SCREEN_SOURCES, screenFace } from "../core/screens.ts";
import {
  MOST_SCREEN_RULES,
  type Furniture,
  type ScreenChoice,
  type ScreenRule,
} from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { entityName } from "../data/names.ts";
import { t } from "../i18n/editor.ts";
import { button, linkField, selectField, textField } from "./fields.ts";
import { section } from "./section.ts";

export interface ScreenHost {
  readonly hass: HomeAssistant;
  pick(title: string, filter: (id: string) => boolean): Promise<string | null>;
  /** Asks for a file, and stores it. Returns its id. */
  choosePicture(): Promise<string | null>;
}

const isSource = (id: string): boolean =>
  (SCREEN_SOURCES as readonly string[]).includes(domainOf(id));
/** They have a moment, and no state that stays. */
const isMoment = (id: string): boolean => /^(event|button|input_button)$/.test(domainOf(id));

export function screenSection(
  host: ScreenHost,
  f: Furniture,
  set: (screen: ScreenChoice | null) => void,
): TemplateResult | typeof nothing {
  if (!screenFace(f)) return nothing;
  const { hass } = host;
  const { shows, rules }: ScreenChoice = f.screen ?? { shows: null, rules: [] };
  const change = (patch: Partial<ScreenChoice>): void => {
    const next = { shows, rules, ...patch };
    set(next.shows === null && next.rules.length === 0 ? null : next);
  };
  const nameOf = (source: string): string =>
    source.includes(".") ? entityName(hass, source) : t("screen.own");
  const setRule = (i: number, patch: Partial<ScreenRule>): void =>
    change({ rules: rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const pickSource = (title: string): Promise<string | null> => host.pick(title, isSource);

  const addRule = async (): Promise<string | null> => {
    const entity = await host.pick(t("screen.pick_when"), () => true);
    if (!entity) return null;
    // Most people want to see who is at the door.
    const first = Object.keys(hass.states)
      .filter((id) => domainOf(id) === "camera")
      .sort()[0];
    const picture = first ?? (await host.choosePicture());
    if (!picture) return entity;
    change({ rules: [...rules, { entity, state: firstState(hass, entity), shows: picture }] });
    return entity;
  };

  const renderRule = (rule: ScreenRule, i: number): TemplateResult => {
    const { entity, state } = rule;
    const known = statesOf(hass, entity, state);
    const name = entityName(hass, entity);
    const label = t("screen.rule", { number: i + 1 });
    return html`<fieldset class="line">
      <legend>${label}</legend>
      ${linkField({
        label: t("screen.when"),
        value: name,
        placeholder: t("field.choose"),
        clearLabel: t("screen.remove", { name }),
        clear: () => change({ rules: rules.filter((_, j) => j !== i) }),
        choose: () => {
          void host
            .pick(t("screen.pick_when"), () => true)
            .then((id) => {
              if (id) setRule(i, { entity: id, state: firstState(hass, id) });
              return id;
            });
        },
      })}
      ${
        isMoment(entity)
          ? html`<p class="help">${t("screen.moment")}</p>`
          : known
            ? selectField({
                label: t("screen.state"),
                value: state,
                options: known.map((value) => ({ value, label: value })),
                change: (value) => setRule(i, { state: value }),
              })
            : textField({
                label: t("screen.state"),
                value: state,
                change: (value) => setRule(i, { state: value }),
              })
      }
      ${linkField({
        label: t("screen.then"),
        value: nameOf(rule.shows),
        placeholder: t("field.choose"),
        clearLabel: t("screen.remove", { name }),
        clear: () => change({ rules: rules.filter((_, j) => j !== i) }),
        choose: () => {
          void pickSource(t("screen.then")).then((id) => {
            if (id) setRule(i, { shows: id });
            return id;
          });
        },
      })}
      <div class="buttons">
        ${button(t("screen.choose_file"), () => {
          void host.choosePicture().then((id) => {
            if (id) setRule(i, { shows: id });
            return id;
          });
        })}
        ${
          i > 0
            ? button(
                t("screen.first"),
                () => change({ rules: [rule, ...rules.filter((_, j) => j !== i)] }),
                { icon: "up" },
              )
            : nothing
        }
      </div>
    </fieldset>`;
  };

  const usual =
    f.entity && isSource(f.entity)
      ? t("screen.usual", { name: entityName(hass, f.entity) })
      : t("field.choose");
  const content = html`${linkField({
      label: t("screen.shows"),
      value: shows && nameOf(shows),
      placeholder: usual,
      clearLabel: t("field.clear", { name: shows ? nameOf(shows) : "" }),
      clear: () => change({ shows: null }),
      choose: () => {
        void pickSource(t("screen.shows")).then((id) => {
          if (id) change({ shows: id });
          return id;
        });
      },
    })}
    <div class="buttons">
      ${button(t("screen.choose_file"), () => {
        void host.choosePicture().then((id) => {
          if (id) change({ shows: id });
          return id;
        });
      })}
    </div>
    <p class="help">${t("screen.help")}</p>
    ${rules.map(renderRule)}
    ${
      rules.length < MOST_SCREEN_RULES
        ? button(t("screen.add"), () => void addRule(), { icon: "plus" })
        : nothing
    }
    ${rules.length > 1 ? html`<p class="help">${t("screen.order")}</p>` : nothing}`;
  return section("screen", t("screen.title"), content, {
    icon: "screen",
    hint: [shows && nameOf(shows), rules.length > 0 && t("screen.rules", { count: rules.length })]
      .filter(Boolean)
      .join(", "),
  });
}

/** The states that one can choose from. `null`: nobody knows them. */
export function statesOf(hass: HomeAssistant, entity: string, now: string): string[] | null {
  const known: unknown = hass.states[entity]?.attributes["options"];
  const all = Array.isArray(known)
    ? known.map(String)
    : /^(binary_sensor|input_boolean|switch|light|schedule|calendar)$/.test(domainOf(entity))
      ? ["on", "off"]
      : null;
  return all && [...new Set([...all, now])];
}

const firstState = (hass: HomeAssistant, entity: string): string => {
  const states = statesOf(hass, entity, "on")!;
  return states?.[0] ?? "on";
};
