/** Where the power comes into the home: the main fuse box, and the connection from the street. */
import { html, nothing, type TemplateResult } from "lit";
import { mainBoxOf, piecesOf, type PlacedPiece } from "../core/energy-map.ts";
import { floorGeometry, placeAt } from "../core/floor-geometry.ts";
import type { Furniture } from "../core/types.ts";
import { t } from "../i18n/editor.ts";
import { button } from "./fields.ts";
import type { InspectorHost } from "./inspector.ts";
import { section } from "./section.ts";

/** Only with several fuse boxes there is something to choose. */
export function renderMainBox(
  state: InspectorHost["state"],
  f: Furniture,
): TemplateResult | typeof nothing {
  const { plan } = state;
  if (piecesOf(plan, "fuse_box").length < 2) return nothing;
  return mainBoxOf(plan)?.piece.id === f.id
    ? html`<p class="help">${t("supply.is_main")}</p>`
    : html`<div class="buttons">
        ${button(t("supply.make_main"), () => state.commit({ ...plan, main_box: f.id }), {
          icon: "check",
        })}
      </div>`;
}

/** The main fuse box, and where the power comes from the street. */
export function renderSupply(host: InspectorHost): TemplateResult {
  const { plan } = host.state;
  const row = (
    name: "box" | "connection",
    type: string,
    found: PlacedPiece | null,
  ): TemplateResult => {
    const room = found && placeAt(floorGeometry(found.floor), [found.piece.x, found.piece.y])?.name;
    return html`<p class="help">
        <b>${t(`supply.${name}`)}</b>:
        ${found ? [room, found.floor.name].filter(Boolean).join(", ") : t(`supply.no_${name}`)}
      </p>
      <div class="buttons">
        ${
          found
            ? button(
                t(`supply.show_${name}`),
                () => host.showPiece(found.floor.id, found.piece.id),
                { icon: "furniture" },
              )
            : button(t(`supply.place_${name}`), () => host.placePiece(type), { icon: "plus" })
        }
      </div>`;
  };
  const content = html`<p class="help">${t("supply.help")}</p>
    ${row("box", "fuse_box", mainBoxOf(plan))}
    ${row("connection", "grid_connection", piecesOf(plan, "grid_connection")[0] ?? null)}`;
  return section("supply", t("supply.title"), content, { icon: "wiring" });
}
