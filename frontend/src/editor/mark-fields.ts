/** How one sees which furniture is a button: for the whole home, and for one piece. */
import { html, nothing, type TemplateResult } from "lit";
import {
  MARK_SIZES,
  PIECE_MARKS,
  type Furniture,
  type PieceMark,
  type Plan,
} from "../core/types.ts";
import { t } from "../i18n/editor.ts";
import { button, rangeField, selectField } from "./fields.ts";
import { colorField, SIGNALS, usedColors } from "./finish-fields.ts";
import { section } from "./section.ts";

const looks = (): { value: PieceMark; label: string }[] =>
  PIECE_MARKS.map((value) => ({ value, label: t(`mark.${value}`) }));
const AUTOMATIC = "linear-gradient(90deg, var(--ph-accent, #03a9f4) 50%, #ffc107 50%)";

const markColor = (
  plan: Plan,
  value: string | null | undefined,
  label: string,
  change: (color: string | null) => void,
): TemplateResult =>
  colorField({
    label: t("mark.color"),
    value: value ?? null,
    mixed: value === undefined,
    standard: "#03a9f4",
    standardPaint: AUTOMATIC,
    standardLabel: label,
    palette: SIGNALS,
    used: usedColors(plan),
    change,
  });

const sizeField = (value: number, shown: string, change: (size: number) => void): TemplateResult =>
  rangeField({
    label: t("mark.size"),
    value,
    min: MARK_SIZES[0],
    max: MARK_SIZES[1],
    step: 0.5,
    shown,
    change,
  });
const pixels = (size: number): string => t("mark.pixels", { size });

/** `null` is what the home says. Undefined: several pieces that are different. */
export const pieceSize = (
  plan: Plan,
  size: number | null | undefined,
  change: (patch: Partial<Furniture>) => void,
): TemplateResult =>
  html`${sizeField(
    size ?? plan.piece_mark_size,
    size === undefined
      ? t("rooms.different")
      : size === null
        ? t("mark.as_home", { look: pixels(plan.piece_mark_size) })
        : pixels(size),
    (mark_size) => change({ mark_size }),
  )}
  ${size === null ? nothing : button(t("mark.reset_size"), () => change({ mark_size: null }))}`;

export function homeMarkFields(
  plan: Plan,
  change: (patch: Partial<Plan>, merge: string) => void,
): TemplateResult {
  const content = html`<p class="help">${t("mark.home_help")}</p>
    ${selectField<PieceMark>({
      label: t("mark.look"),
      value: plan.piece_mark,
      options: looks(),
      change: (piece_mark) => change({ piece_mark }, "plan.piece_mark"),
    })}
    ${
      plan.piece_mark === "none"
        ? nothing
        : markColor(plan, plan.piece_mark_color, t("mark.auto_color"), (piece_mark_color) =>
            change({ piece_mark_color }, "plan.piece_mark_color"),
          )
    }
    ${sizeField(plan.piece_mark_size, pixels(plan.piece_mark_size), (piece_mark_size) =>
      change({ piece_mark_size }, "plan.piece_mark_size"),
    )}`;
  return section("mark", t("mark.home"), content, {
    icon: "mark",
    hint: t(`mark.${plan.piece_mark}`),
  });
}

/** For several pieces. Undefined is what is different. */
export function sharedMarkFields(
  plan: Plan,
  now: {
    readonly look: PieceMark | null | undefined;
    readonly color: string | null | undefined;
    readonly size: number | null | undefined;
  },
  change: (patch: Partial<Furniture>) => void,
): TemplateResult {
  const content = html`${selectField<PieceMark | "">({
    label: t("mark.look"),
    value: now.look === undefined ? null : (now.look ?? ""),
    options: [
      { value: "", label: t("mark.as_home", { look: t(`mark.${plan.piece_mark}`) }) },
      ...looks(),
    ],
    change: (mark) => change({ mark: mark || null }),
  })}
  ${
    now.look === "none"
      ? nothing
      : html`${markColor(plan, now.color, t("mark.home_color"), (mark_color) => change({ mark_color }))}
        ${pieceSize(plan, now.size, change)}`
  }`;
  return section("mark", t("mark.piece"), content, { icon: "mark" });
}

export function pieceMarkFields(
  plan: Plan,
  f: Furniture,
  hasIcon: boolean,
  change: (patch: Partial<Furniture>) => void,
): TemplateResult {
  const usual = hasIcon ? "none" : plan.piece_mark;
  const look = f.mark ?? usual;
  const content = html`${selectField<PieceMark | "">({
    label: t("mark.look"),
    value: f.mark ?? "",
    options: [{ value: "", label: t("mark.as_home", { look: t(`mark.${usual}`) }) }, ...looks()],
    change: (mark) => change({ mark: mark || null }),
  })}
  ${
    look === "none"
      ? nothing
      : html`${markColor(plan, f.mark_color, t("mark.home_color"), (mark_color) => change({ mark_color }))}
        ${pieceSize(plan, f.mark_size, change)}`
  }`;
  return section("mark", t("mark.piece"), content, { icon: "mark", hint: t(`mark.${look}`) });
}
