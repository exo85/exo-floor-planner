/** What stairs and a kitchen are made of. */
import { html, nothing, type TemplateResult } from "lit";
import { usualSteps } from "../core/furniture/stairs.ts";
import {
  addUnit,
  canAdd,
  isTall,
  moveUnit,
  removeUnit,
  setUnit,
  unitsOf,
} from "../core/own-kitchen.ts";
import {
  KITCHEN_ABOVE,
  KITCHEN_UNITS,
  RAILINGS,
  STAIR_TURNS,
  STEPS_RANGE,
  UNIT_WIDTH,
  USUAL_STAIRS,
  type Furniture,
  type KitchenUnit,
  type StairsBuild,
} from "../core/types.ts";
import { t } from "../i18n/editor.ts";
import { button, checkField, countField, numberField, selectField } from "./fields.ts";
import { icon } from "./icons.ts";

type Change = (patch: Partial<Furniture>) => void;

export function stairFields(f: Furniture, change: Change): TemplateResult {
  const build = f.stairs ?? USUAL_STAIRS;
  const set = (patch: Partial<StairsBuild>): void => change({ stairs: { ...build, ...patch } });
  const [min, max] = STEPS_RANGE;
  const spiral = f.type === "spiral_stairs";
  const usual = usualSteps(f);
  const steps = build.steps ?? usual;
  // The pole in the middle is on the other side.
  const railings = spiral ? (["none", "left"] as const) : RAILINGS;
  return html`${countField({
    label: t("stairs.steps"),
    value: steps,
    min,
    max,
    change: (value) => set({ steps: value === usual ? null : value }),
  })}
  ${selectField({
    label: t("stairs.railing"),
    value: spiral && build.railing !== "none" && build.railing !== "right" ? "left" : build.railing,
    options: railings.map((value) => ({
      value,
      label: t(spiral && value === "left" ? "stairs.railing_outside" : `stairs.railing_${value}`),
    })),
    change: (railing) => set({ railing }),
  })}
  ${
    f.type === "stairs"
      ? nothing
      : selectField({
          label: t("stairs.turn"),
          value: build.turn,
          options: STAIR_TURNS.map((value) => ({ value, label: t(`stairs.turn_${value}`) })),
          change: (turn) => set({ turn }),
        })
  }
  ${
    spiral
      ? nothing
      : checkField({
          label: t("stairs.closed"),
          value: build.closed,
          change: (closed) => set({ closed }),
        })
  }`;
}

export const stairsHint = (f: Furniture): string => {
  const steps = f.stairs?.steps ?? usualSteps(f);
  return t("stairs.count", { count: steps });
};

const NEW_UNIT: KitchenUnit = { kind: "doors", w: 0.6, above: "none" };

export function kitchenFields(f: Furniture, change: Change): TemplateResult {
  const units = unitsOf(f);
  const act = (
    label: string,
    name: "up" | "down" | "delete",
    click: () => void,
    disabled: boolean,
  ): TemplateResult =>
    html`<button
      type="button"
      class="icon-button"
      aria-label=${label}
      title=${label}
      ?disabled=${disabled}
      @click=${click}
    >
      ${icon(name)}
    </button>`;
  const last = units.length - 1;
  return html`<p class="help">${t("kitchen.help")}</p>
    ${units.map((unit, i) => {
      const number = i + 1;
      const isCorner = unit.kind === "corner";
      const others = units.filter((_, other) => other !== i);
      return html`<fieldset class="line">
        <legend>${t("kitchen.unit", { number })}</legend>
        <div class="acts">
          ${act(t("kitchen.up", { number }), "up", () => change(moveUnit(f, i, -1)), i === 0)}
          ${act(t("kitchen.down", { number }), "down", () => change(moveUnit(f, i, 1)), i === last)}
          ${act(
            t("kitchen.delete", { number }),
            "delete",
            () => change(removeUnit(f, i)),
            last === 0,
          )}
        </div>
        ${selectField({
          label: t("kitchen.kind"),
          value: unit.kind,
          options: KITCHEN_UNITS.filter(
            (kind) => kind === unit.kind || canAdd(others, { kind }),
          ).map((value) => ({ value, label: t(`kitchen.kind_${value}`) })),
          change: (kind) => change(setUnit(f, i, { kind })),
        })}
        <div class="row">
          ${
            isCorner
              ? nothing
              : numberField({
                  label: t("kitchen.width"),
                  value: unit.w * 100,
                  unit: "cm",
                  digits: 1,
                  min: UNIT_WIDTH[0] * 100,
                  max: UNIT_WIDTH[1] * 100,
                  change: (cm) => change(setUnit(f, i, { w: cm / 100 })),
                })
          }
          ${
            isTall(unit)
              ? nothing
              : selectField({
                  label: t("kitchen.above"),
                  value: isCorner && unit.above === "hood" ? "none" : unit.above,
                  options: KITCHEN_ABOVE.filter((a) => !isCorner || a !== "hood").map((value) => ({
                    value,
                    label: t(`kitchen.above_${value}`),
                  })),
                  change: (above) => change(setUnit(f, i, { above })),
                })
          }
        </div>
      </fieldset>`;
    })}
    ${
      canAdd(units, NEW_UNIT)
        ? html`<div class="buttons">
            ${button(
              t("kitchen.add"),
              () =>
                change(
                  addUnit(f, units.length, {
                    ...NEW_UNIT,
                    above: units.some((u) => u.above === "cabinet") ? "cabinet" : "none",
                  }),
                ),
              { icon: "plus" },
            )}
          </div>`
        : nothing
    }`;
}
