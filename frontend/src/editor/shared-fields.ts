/** What several selected things have in common. One change here goes to all of them. */
import { html, nothing, type TemplateResult } from "lit";
import { hasTwoStates, domainOf } from "../core/device-state.ts";
import { toneColor } from "../core/colors.ts";
import { isRun } from "../core/fences.ts";
import { furnitureParts, rolesOf } from "../core/furniture.ts";
import { freeOf } from "../core/locks.ts";
import { inProportion } from "../core/model-shape.ts";
import { changeFront, frontOf } from "../core/piece-doors.ts";
import { givesLight, pieceButtons } from "../core/piece-buttons.ts";
import {
  DEVICE_DISPLAYS,
  MOST_DOORS,
  PLAIN_BUTTON,
  TEXT_RANGE,
  type ButtonColor,
  type ButtonStyle,
  type Device,
  type DeviceAction,
  type Floor,
  type Furniture,
} from "../core/types.ts";
import { normalizeDegrees } from "../core/geometry/vec.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { twoStates } from "../data/names.ts";
import { t } from "../i18n/editor.ts";
import { withStyle } from "./button-fields.ts";
import type { EditorState } from "./editor-state.ts";
import { countField, numberField, rangeField, selectField, unlessLocked } from "./fields.ts";
import { colorField, SIGNALS, usedColors } from "./finish-fields.ts";
import { actionField, lightField } from "./light-fields.ts";
import { sharedMarkFields } from "./mark-fields.ts";
import { resizing } from "./own-models.ts";
import { section } from "./section.ts";

/** The value that all of them have, or undefined when they are different. */
export function shared<T, V>(items: readonly T[], read: (item: T) => V): V | undefined {
  const [first, ...others] = items.map(read);
  const key = JSON.stringify(first);
  return others.every((value) => JSON.stringify(value) === key) ? first : undefined;
}

type Change<T> = (field: string, patch: (item: T) => Partial<T>) => void;

/** Typing or sliding in the same field again and again is one undo step. */
function changeAll(
  state: EditorState,
  field: string,
  change: (
    floor: Floor,
    isSelected: (kind: "furniture" | "device", id: string) => boolean,
  ) => Floor,
): void {
  const { selection } = state;
  const isSelected = (kind: string, id: string): boolean =>
    selection.some((r) => r.kind === kind && r.id === id);
  state.commitFloor(change(state.committedFloor, isSelected), {
    merge: `shared.${field}.${selection.map((r) => r.id).join()}`,
  });
}

const color = (
  label: string,
  value: string | null | undefined,
  standard: string,
  used: readonly string[],
  change: (color: string | null) => void,
  more: Partial<Parameters<typeof colorField>[0]> = {},
): TemplateResult =>
  colorField({
    label,
    value: value ?? null,
    mixed: value === undefined,
    standard,
    used,
    change,
    ...more,
  });

export function sharedFields(state: EditorState, hass: HomeAssistant): TemplateResult {
  const has = (kind: string, id: string): boolean => state.isSelected({ kind, id } as never);
  const pieces = state.floor.furniture.filter((f) => has("furniture", f.id));
  const devices = state.floor.devices.filter((d) => has("device", d.id));
  if (pieces.length + devices.length < state.selection.length) return html``;
  const heightField = numberField({
    label: t("device.z"),
    value: shared([...pieces, ...devices], (i) => i.z) ?? null,
    min: 0,
    max: 20,
    change: (z) =>
      changeAll(state, "z", (floor, isSelected) => ({
        ...floor,
        furniture: floor.furniture.map((f) => (isSelected("furniture", f.id) ? { ...f, z } : f)),
        devices: floor.devices.map((d) => (isSelected("device", d.id) ? { ...d, z } : d)),
      })),
  });
  if (devices.length === 0) return furnitureFields(state, pieces, heightField);
  if (pieces.length === 0) return deviceFields(state, hass, devices, heightField);
  return section("size", t("shared.height"), heightField, { icon: "ruler", open: true });
}

// ---------------------------------------------------------------------------------------
// Furniture

const TONES = ["main", "soft", "bloom", "leaf"] as const;

function furnitureFields(
  state: EditorState,
  pieces: readonly Furniture[],
  heightField: TemplateResult,
): TemplateResult {
  const change: Change<Furniture> = (field, patch) =>
    changeAll(state, field, (floor, isSelected) => ({
      ...floor,
      furniture: floor.furniture.map((f) =>
        isSelected("furniture", f.id) ? { ...f, ...patch(f) } : f,
      ),
    }));
  const length = (label: string, side: "w" | "d" | "h"): TemplateResult =>
    numberField({
      label,
      value: shared(pieces, (f) => f[side]) ?? null,
      min: side === "h" ? 0.01 : 0.05,
      max: side === "h" ? 20 : 50,
      change: (value) =>
        change(side, (f) =>
          f.model && resizing.keepsShape ? inProportion(f, { [side]: value }) : { [side]: value },
        ),
    });
  const someLocked = freeOf(state.floor, state.selection).length < state.selection.length;
  // A fence goes from one post to the next one.
  const size = html`${
      pieces.some(isRun)
        ? nothing
        : html`<div class="row three">
            ${length(t("furniture.width"), "w")} ${length(t("furniture.depth"), "d")}
            ${length(t("furniture.height"), "h")}
          </div>`
    }
    <div class="row">
      ${heightField}
      ${
        pieces.some(isRun)
          ? nothing
          : numberField({
              label: t("furniture.rotation"),
              value: shared(pieces, (f) => f.rotation) ?? null,
              unit: "°",
              digits: 0,
              min: -360,
              max: 360,
              change: (v) => change("rotation", () => ({ rotation: normalizeDegrees(v) })),
            })
      }
    </div>`;
  const colors = colorFields(state, pieces, change);
  return html`${section("size", t("furniture.size"), unlessLocked(someLocked, size), { icon: "ruler", open: true })}
  ${colors ? section("colors", t("furniture.colors"), colors, { icon: "palette" }) : nothing}
  ${frontFields(pieces, change)} ${buttonPieceFields(state, pieces, change)}`;
}

function colorFields(
  state: EditorState,
  pieces: readonly Furniture[],
  change: Change<Furniture>,
): TemplateResult | null {
  const used = usedColors(state.plan);
  const parts = pieces.map(furnitureParts);
  const tones = parts.map((all) => new Set(all.map((p) => p.tone)));
  const ownTones = tones.map((all) => TONES.find((tone) => all.has(tone)));
  const [first] = pieces;
  const own = ownTones[0];
  const hasOwn = own !== undefined && ownTones.every((tone) => tone !== undefined);
  const hasWood = tones.every((all) => all.has("wood"));
  const roles = rolesOf(parts[0]!).filter((role) =>
    parts.every((all) => rolesOf(all).includes(role)),
  );
  if (!hasOwn && !hasWood && roles.length === 0) return null;
  return html`${
    hasOwn
      ? color(
          t("furniture.color"),
          shared(pieces, (f) => f.color),
          first!.model?.color ?? toneColor(own, null, null),
          used,
          (value) => change("color", () => ({ color: value })),
        )
      : nothing
  }
  ${
    hasWood
      ? color(
          t("furniture.wood_color"),
          shared(pieces, (f) => f.wood_color),
          toneColor("wood", null, null),
          used,
          (value) => change("wood_color", () => ({ wood_color: value })),
        )
      : nothing
  }
  ${
    roles.length === 0
      ? nothing
      : html`<h4>${t("part_color.title")}</h4>
          ${roles.map((role) => {
            const { tone } = parts[0]!.find((p) => p.role === role)!;
            return color(
              t(`part_color.${role}`),
              shared(pieces, (f) => f.part_colors[role] ?? null),
              toneColor(tone, first!.color, first!.wood_color),
              used,
              (value) =>
                change(`part.${role}`, (f) => {
                  const { [role]: _, ...others } = f.part_colors;
                  return { part_colors: value ? { ...others, [role]: value } : others };
                }),
              { standardLabel: t("part_color.as_piece") },
            );
          })}`
  }`;
}

/** Only when all of them are cabinets of some kind. */
function frontFields(
  pieces: readonly Furniture[],
  change: Change<Furniture>,
): TemplateResult | typeof nothing {
  const fronts = pieces.flatMap((f) => frontOf(f) ?? []);
  if (fronts.length < pieces.length) return nothing;
  const count = (name: "doors" | "drawers"): TemplateResult =>
    countField({
      label: t(`furniture.${name}_count`),
      value: fronts[0]![name],
      mixed: shared(fronts, (front) => front[name]) === undefined,
      max: MOST_DOORS,
      change: (value) => change(name, (f) => changeFront(f, { [name]: value })),
    });
  const content = html`<div class="row">
    ${fronts.every((front) => front.canHaveDoors) ? count("doors") : nothing} ${count("drawers")}
  </div>`;
  return section("front", t("furniture.front"), content, { icon: "front" });
}

/** Only when one can tap all of them to switch something. */
function buttonPieceFields(
  state: EditorState,
  pieces: readonly Furniture[],
  change: Change<Furniture>,
): TemplateResult | typeof nothing {
  const all = pieceButtons(state.committedFloor);
  const own = pieces.flatMap((f) => all.find((b) => b.piece.id === f.id) ?? []);
  if (own.length < pieces.length) return nothing;
  const light = shared(pieces, (f) => f.light);
  return html`${
    // With an icon on the plan, the light comes from there.
    own.every((b) => givesLight(b) && !b.hasIcon)
      ? section(
          "light",
          t("light.title"),
          lightField(light, (next) => change("light", () => ({ light: next }))),
          { icon: "light" },
        )
      : nothing
  }
  ${sharedMarkFields(
    state.plan,
    {
      look: shared(pieces, (f) => f.mark),
      color: shared(pieces, (f) => f.mark_color),
      size: shared(pieces, (f) => f.mark_size),
    },
    (patch) => change(Object.keys(patch).join(), () => patch),
  )}`;
}

// ---------------------------------------------------------------------------------------
// Devices

function deviceFields(
  state: EditorState,
  hass: HomeAssistant,
  devices: readonly Device[],
  heightField: TemplateResult,
): TemplateResult {
  const change: Change<Device> = (field, patch) =>
    changeAll(state, field, (floor, isSelected) => ({
      ...floor,
      devices: floor.devices.map((d) => (isSelected("device", d.id) ? { ...d, ...patch(d) } : d)),
    }));
  const every = (domain: string): boolean => devices.every((d) => domainOf(d.entity_id) === domain);
  const isLight = every("light");
  const basics = html`${selectField<Device["display"]>({
    label: t("device.display"),
    value: shared(devices, (d) => d.display) ?? null,
    options: DEVICE_DISPLAYS.filter(
      (v) =>
        devices.every((d) => d.display === v) ||
        (v === "hidden" ? isLight : v !== "picture" || every("camera")),
    ).map((value) => ({ value, label: t(`display.${value}`) })),
    change: (display) => change("display", () => ({ display })),
  })}
  ${heightField}`;
  const action = (name: "tap_action" | "hold_action", label: string): TemplateResult =>
    actionField(
      label,
      shared<Device, DeviceAction | null>(devices, (d) => d[name]),
      (value) => change(name, () => ({ [name]: value })),
    );
  return html`${section("device", t("device.display"), basics, { icon: "device", open: true })}
  ${
    isLight
      ? section(
          "light",
          t("light.title"),
          lightField(
            shared(devices, (d) => d.light),
            (light) => change("light", () => ({ light })),
          ),
          { icon: "light" },
        )
      : nothing
  }
  ${section("button_colors", t("device.button_colors"), lookFields(state, hass, devices, change), {
    icon: "palette",
  })}
  ${section(
    "actions",
    t("device.actions"),
    html`${action("tap_action", t("device.tap"))} ${action("hold_action", t("device.hold"))}`,
    { icon: "tap" },
  )}`;
}

function lookFields(
  state: EditorState,
  hass: HomeAssistant,
  devices: readonly Device[],
  change: Change<Device>,
): TemplateResult {
  const used = usedColors(state.plan);
  const changing = devices.filter((d) => hasTwoStates(d.entity_id));
  // "On", or "On / Open" for a lamp together with a blind.
  const word = (at: 0 | 1): string =>
    [...new Set(changing.map((d) => twoStates(hass, d.entity_id)[at]))].join(" / ");
  const field = (name: ButtonColor, label: string): TemplateResult =>
    color(
      label,
      shared(devices, (d) => d[name]),
      "#ffffff",
      used,
      (value) =>
        change(name, (d) => ({
          [name]: value,
          // Without the first colour, there is nothing for a gradient to start from.
          ...(value || !name.startsWith("color")
            ? {}
            : {
                style: withStyle(d.style, { [name === "color_on" ? "fill_on" : "fill_off"]: null }),
              }),
        })),
      { standardPaint: "var(--ph-surface)", palette: SIGNALS },
    );
  const both = (when: "on" | "off", state_: string | null): TemplateResult =>
    html`${field(
      `color_${when}`,
      state_ ? t("device.background_when", { state: state_ }) : t("device.background"),
    )}
    ${field(
      `outline_${when}`,
      state_ ? t("device.outline_when", { state: state_ }) : t("device.outline"),
    )}`;
  const style = <K extends keyof ButtonStyle>(name: K): ButtonStyle[K] | undefined =>
    shared(devices, (d) => (d.style ?? PLAIN_BUTTON)[name]);
  const range = (
    label: string,
    value: number | undefined,
    [min, max]: readonly [number, number],
    patch: (value: number) => Partial<ButtonStyle>,
  ): TemplateResult =>
    rangeField({
      label,
      value: value ?? 100,
      min,
      max,
      step: 5,
      shown: value === undefined ? t("rooms.different") : `${value} %`,
      change: (next) => change(label, (d) => ({ style: withStyle(d.style, patch(next)) })),
    });
  const opacity = style("opacity");
  return html`${
    changing.length === devices.length
      ? html`${both("on", word(0))} ${both("off", word(1))}`
      : changing.length === 0
        ? both("off", null)
        : nothing
  }
  ${range(t("button.size"), style("size"), TEXT_RANGE, (size) => ({ size }))}
  ${range(t("button.clear"), opacity === undefined ? undefined : 100 - opacity, [0, 100], (v) => ({
    opacity: 100 - v,
  }))}`;
}
