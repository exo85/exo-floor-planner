/** The roof above a floor. */
import { html, nothing, type TemplateResult } from "lit";
import { PLAIN_ROOF, ROOF_COLOR } from "../core/roof.ts";
import { ROOF_SIDES, ROOF_STYLES, type Floor, type Roof, type RoofStyle } from "../core/types.ts";
import { t } from "../i18n/editor.ts";
import { button, checkField, numberField, selectField } from "./fields.ts";
import { colorField } from "./finish-fields.ts";

/** For somebody who says that the walls are low. */
const LOW_WALLS = 1;

export function roofFields(options: {
  floor: Floor;
  used: readonly string[];
  change: (roof: Roof | null, merge: string) => void;
  /** Shows the house from outside. */
  show: () => void;
}): TemplateResult {
  const { floor, used, change, show } = options;
  const { roof } = floor;
  // Without them, the roof stands on the floor.
  const hasWalls = floor.walls.length > 0;
  const set = (patch: Partial<Roof>, merge: string): void =>
    change({ ...(roof ?? PLAIN_ROOF), ...patch }, `roof.${merge}`);
  return html`${selectField<RoofStyle | "none">({
      label: t("roof.style"),
      value: roof?.style ?? "none",
      options: (["none", ...ROOF_STYLES] as const).map((value) => ({
        value,
        label: t(`roof.${value}`),
      })),
      change: (style) => (style === "none" ? change(null, "roof.style") : set({ style }, "style")),
    })}
    ${
      roof
        ? html`${
              roof.style === "flat"
                ? nothing
                : html`${numberField({
                      label: t("roof.pitch"),
                      value: roof.pitch,
                      unit: "°",
                      digits: 0,
                      min: 1,
                      max: 70,
                      change: (pitch) => set({ pitch }, "pitch"),
                    })}
                    <div class="buttons">
                      ${button(
                        t("roof.turn_90"),
                        () => set({ turn: (roof.turn + 90) % 360 }, "turn"),
                        { icon: "turn" },
                      )}
                    </div>`
            }
            ${numberField({
              label: t("roof.overhang"),
              value: roof.overhang,
              min: 0,
              max: 3,
              change: (overhang) => set({ overhang }, "overhang"),
            })}
            ${
              hasWalls
                ? checkField({
                    label: t("roof.low_walls"),
                    value: roof.eaves !== null,
                    change: (low) =>
                      set({ eaves: low ? Math.min(LOW_WALLS, floor.height) : null }, "low"),
                  })
                : html`<p class="help">${t("roof.on_floor")}</p>`
            }
            ${
              roof.eaves === null || !hasWalls
                ? nothing
                : numberField({
                    label: t("roof.eaves"),
                    value: roof.eaves,
                    min: 0,
                    max: floor.height,
                    change: (eaves) => set({ eaves }, "eaves"),
                  })
            }
            ${colorField({
              label: t("roof.color"),
              value: roof.color,
              standard: ROOF_COLOR,
              used,
              change: (color) => set({ color }, "color"),
            })}
            <h4>${t("roof.solar")}</h4>
            ${
              roof.style === "flat"
                ? checkField({
                    label: t("roof.solar_flat"),
                    value: roof.solar.length > 0,
                    change: (on) => set({ solar: on ? ["bottom"] : [] }, "solar"),
                  })
                : ROOF_SIDES.map((side) =>
                    checkField({
                      label: t(`roof.solar_${side}`),
                      value: roof.solar.includes(side),
                      change: (on) =>
                        set(
                          {
                            solar: ROOF_SIDES.filter((s) =>
                              s === side ? on : roof.solar.includes(s),
                            ),
                          },
                          "solar",
                        ),
                    }),
                  )
            }
            <p class="help">${t("roof.solar_help")}</p>
            <div class="buttons">${button(t("roof.show"), show, { icon: "roof" })}</div>`
        : nothing
    }
    <p class="help">${t("roof.help")}</p>`;
}
