/** The check after an import: the found floors are open in the editor, but not in the plan yet. */
import { css, html, nothing, type TemplateResult } from "lit";
import { choose } from "../ui/confirm.ts";
import type { FloorNotes } from "../core/import/detect.ts";
import type { Drawing } from "../core/import/drawing.ts";
import { tidyName } from "../core/import/names.ts";
import { placeFloors } from "../core/import/place.ts";
import { closeGap, nameRooms, openChecks, renameParts, type Check } from "../core/import/review.ts";
import { outerBox, toFloor } from "../core/import/sheet.ts";
import { withMargin } from "../core/import/parts.ts";
import { deleteItems, emptyPlan, updateFloor } from "../core/ops.ts";
import {
  EMPTY_BACKGROUND,
  OPENING_TYPES,
  type Floor,
  type OpeningType,
  type Plan,
  type Point,
} from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { t, type EditorTextKey } from "../i18n/editor.ts";
import { canvasToPicture, type PreparedPicture } from "../import/picture.ts";
import { renderDrawing } from "../import/render-drawing.ts";
import { EditorState } from "./editor-state.ts";
import { button, checkField, textField } from "./fields.ts";
import type { Mark } from "./canvas.ts";
import { renderCounts } from "./counts.ts";
import { pieceName } from "./inspector.ts";
import type { ImportChoice } from "./import-wizard.ts";
import { uploadPicture, type LoadedPicture } from "./pictures.ts";

interface LocalPicture extends LoadedPicture {
  /** Draws it again with paper, for the server. */
  readonly paper: () => Promise<Blob>;
}

const areasOf = (hass: HomeAssistant): { area_id: string; name: string }[] =>
  Object.values(hass.areas ?? {}).map(({ area_id, name }) => ({ area_id, name }));

export class Review {
  /** The imported floors together with the rest of the plan. */
  readonly state: EditorState;
  /** What was open before. It does not change until the user says yes. */
  readonly main: EditorState;
  readonly newPlan: boolean;
  keepPicture = false;
  private readonly hass: HomeAssistant;
  private readonly notes: ReadonlyMap<string, FloorNotes>;
  private readonly pictures: ReadonlyMap<string, LocalPicture>;
  /** Checks that the user marked as fine. */
  private readonly done = new Set<string>();

  private constructor(options: {
    main: EditorState;
    plan: Plan;
    floorId: string;
    newPlan: boolean;
    hass: HomeAssistant;
    notes: ReadonlyMap<string, FloorNotes>;
    pictures: ReadonlyMap<string, LocalPicture>;
  }) {
    this.main = options.main;
    this.newPlan = options.newPlan;
    this.hass = options.hass;
    this.notes = options.notes;
    this.pictures = options.pictures;
    this.state = new EditorState(options.plan, { floorId: options.floorId });
  }

  static async begin(
    choice: Extract<ImportChoice, { kind: "floors" }>,
    main: EditorState,
    hass: HomeAssistant,
  ): Promise<Review> {
    const { drawing, roles, metresPerUnit, floors, newPlan } = choice;
    const pictures = new Map<string, LocalPicture>();
    const placed: { floor: Floor; notes: FloorNotes; name: string; target: string | null }[] = [];
    for (const { found, name, target } of floors) {
      if (found.floor.walls.length === 0) continue;
      const view = withMargin(outerBox(found.floor)!, 1);
      const place = toFloor(found, metresPerUnit);
      const shown = new Set(found.floor.rooms.map((r) => r.name));
      const { picture, scale } = await draw(
        drawing,
        { view, place, metresPerUnit, roles },
        (text) => shown.has(tidyName(text)),
      );
      const id = `local:${pictures.size}`;
      pictures.set(id, { ...picture, id });
      const corner: Point = [view.minX, view.minY];
      placed.push({
        floor: {
          ...found.floor,
          background: {
            ...EMPTY_BACKGROUND,
            image_id: id,
            x: corner[0],
            y: corner[1],
            scale,
            opacity: 0.9,
          },
        },
        notes: fromCorner(found.notes, corner),
        name,
        target: newPlan && placed.length === 0 ? "floor1" : target,
      });
    }
    const base = newPlan ? emptyPlan(t("plan.new_name"), "") : main.plan;
    const { plan, ids } = placeFloors(base, placed);
    return new Review({
      main,
      plan,
      floorId: ids[0]!,
      newPlan,
      hass,
      notes: new Map(ids.map((id, i) => [id, placed[i]!.notes])),
      pictures,
    });
  }

  close(): void {
    for (const { url } of this.pictures.values()) URL.revokeObjectURL(url);
  }

  picture(id: string): LoadedPicture | null {
    return this.pictures.get(id) ?? null;
  }

  /** The finished plan. Uploads the pictures when the user wants to keep them. */
  async finish(): Promise<Plan> {
    let { plan } = this.state;
    for (const floor of plan.floors) {
      const picture = this.pictures.get(floor.background.image_id ?? "");
      if (!picture) continue;
      let background = EMPTY_BACKGROUND;
      if (this.keepPicture) {
        const { image_id } = await uploadPicture(this.hass, await picture.paper());
        background = { ...floor.background, image_id, opacity: 0.5 };
      }
      plan = updateFloor(plan, floor.id, (f) => ({ ...f, background }));
    }
    return plan;
  }

  // -------------------------------------------------------------------------------------
  // Checks

  get checks(): Check[] {
    const { floor } = this.state;
    const notes = this.notes.get(floor.id);
    return notes ? openChecks(floor, notes, this.done) : [];
  }

  /** The same numbers as in the list, on the plan. */
  get marks(): Mark[] {
    return this.checks.map(({ at, kind }) => ({ at, below: kind === "names" }));
  }

  /** All floors together, for the question at the end. */
  get openCount(): number {
    return this.state.plan.floors.reduce((sum, floor) => {
      const notes = this.notes.get(floor.id);
      return sum + (notes ? openChecks(floor, notes, this.done).length : 0);
    }, 0);
  }

  accept(check: Check): void {
    this.done.add(check.key);
    this.state.set({});
  }

  private remove({ ref }: Check): void {
    const { state } = this;
    state.commitFloor(deleteItems(state.committedFloor, [ref!]));
  }

  fixGap(check: Check, what: OpeningType | "wall"): void {
    const { state } = this;
    state.commitFloor(this.name(closeGap(state.committedFloor, check.gap!, what)));
  }

  /** New rooms get the name that is written in the drawing. */
  name(floor: Floor): Floor {
    const notes = this.notes.get(floor.id);
    return notes ? nameRooms(floor, notes, areasOf(this.hass)) : floor;
  }

  nameParts(floor: Floor, ids: readonly string[]): Floor {
    const notes = this.notes.get(floor.id);
    return notes ? renameParts(floor, notes, ids, areasOf(this.hass)) : floor;
  }

  // -------------------------------------------------------------------------------------
  // Rendering

  render(host: ReviewHost): TemplateResult {
    const { state, checks } = this;
    const { floor } = state;
    const notes = this.notes.get(floor.id);
    if (!notes) {
      return html`<h2>${floor.name}</h2>
        <p class="help">${t("review.other_floor")}</p>`;
    }
    const { small, pillars } = notes.skipped;
    return html`
      <h2>${t("review.title")}</h2>
      ${renderCounts([floor])}
      <p class="help">${t("review.help")}</p>
      ${
        checks.length === 0
          ? html`<p class="help">${t("review.no_checks")}</p>`
          : html`<p class="help">${t("review.checks", { count: checks.length })}</p>
              <ol class="checks">
                ${checks.map((check, i) => this.renderCheck(check, i, host))}
              </ol>
              ${this.renderManyGuesses(checks)}`
      }
      ${
        small + pillars > 0
          ? html`<p class="help">
              ${t("review.skipped")}
              ${[
                small ? t("review.skipped_small", { count: small }) : "",
                pillars ? t("review.skipped_pillars", { count: pillars }) : "",
              ]
                .filter(Boolean)
                .join(", ")}.
            </p>`
          : nothing
      }
      ${textField({
        label: t("floor.name"),
        value: floor.name,
        change: (name) =>
          state.commit(
            updateFloor(state.plan, floor.id, (f) => ({ ...f, name })),
            { merge: "floor.name" },
          ),
      })}
      <div class="buttons">
        ${button(t("rooms.find"), () => host.findRooms())}
        ${
          state.plan.floors.some((f) => f.id !== floor.id && f.walls.length > 0)
            ? button(t("floor.move_all"), () => host.moveFloor())
            : nothing
        }
      </div>
      ${checkField({
        label: t("review.show_drawing"),
        value: state.showPicture,
        change: (showPicture) => state.set({ showPicture }),
      })}
      ${checkField({
        label: t("review.keep_drawing"),
        value: this.keepPicture,
        change: (keep) => {
          this.keepPicture = keep;
        },
      })}
    `;
  }

  /** One answer for all pieces that are only a guess, when there are many of them. */
  private renderManyGuesses(checks: readonly Check[]): TemplateResult | typeof nothing {
    const guesses = checks.filter((c) => c.kind === "furniture");
    if (guesses.length < 4) return nothing;
    const { state } = this;
    return html`<p class="help">${t("review.guesses", { count: guesses.length })}</p>
      <div class="buttons">
        ${button(t("review.keep_guesses"), () => {
          for (const { key } of guesses) this.done.add(key);
          state.set({});
        })}
        ${button(t("review.remove_guesses"), () =>
          state.commitFloor(
            deleteItems(
              state.committedFloor,
              guesses.map((c) => c.ref!),
            ),
          ),
        )}
      </div>`;
  }

  private renderCheck(check: Check, i: number, host: ReviewHost): TemplateResult {
    const fix = (label: string, click: () => void): TemplateResult => button(label, click);
    const text = (): string => {
      switch (check.kind) {
        case "gap":
          return t("check.gap");
        case "window":
          return t("check.window");
        case "names":
          return t("check.names", { names: check.names!.join(", ") });
        case "unnamed":
          return t("check.unnamed");
        case "furniture":
          return t("check.furniture", { name: pieceName(check.type!) });
      }
    };
    return html`<li>
      <button type="button" class="show" @click=${() => host.showCheck(check)}>
        <b>${i + 1}</b><span>${text()}</span>
      </button>
      <div class="buttons">
        ${
          check.kind === "gap"
            ? [...OPENING_TYPES.slice(0, 2), "opening" as const, "wall" as const].map((what) =>
                fix(t(what === "wall" ? "wall.title" : `type.${what}`), () =>
                  this.fixGap(check, what),
                ),
              )
            : nothing
        }
        ${
          check.kind === "names"
            ? fix(t("room.divide"), () => host.divideRoom(check.ref!.id))
            : nothing
        }
        ${check.kind === "unnamed" ? fix(t("check.give_name"), () => host.showCheck(check)) : nothing}
        ${fix(t(ACCEPT[check.kind]), () => this.accept(check))}
        ${check.kind === "window" ? fix(t("check.change"), () => host.showCheck(check)) : nothing}
        ${
          check.kind === "furniture"
            ? html`${fix(t("check.other"), () => host.swapPiece(check.ref!.id))}
              ${fix(t("check.remove"), () => this.remove(check))}`
            : nothing
        }
      </div>
    </li>`;
  }

  /** Asks before the found floors are thrown away. */
  static async mayStop(): Promise<boolean> {
    const answer = await choose({
      title: t("review.stop_title"),
      text: t("review.stop_text"),
      choices: [
        { value: "stop", label: t("review.stop"), style: "danger" },
        { value: "stay", label: t("review.stay"), style: "main" },
      ],
    });
    return answer === "stop";
  }
}

const ACCEPT: Readonly<Record<Check["kind"], EditorTextKey>> = {
  gap: "check.leave_open",
  window: "check.right",
  names: "check.one_room",
  unnamed: "check.no_name",
  furniture: "check.right",
};

export interface ReviewHost {
  showCheck(check: Check): void;
  divideRoom(roomId: string): void;
  findRooms(): void;
  moveFloor(): void;
  /** Opens the catalogue to choose another piece for this place. */
  swapPiece(id: string): void;
}

/** Points of the notes are measured from the corner of the picture. */
function fromCorner(notes: FloorNotes, corner: Point): FloorNotes {
  const move = ([x, y]: Point): Point => [x - corner[0], y - corner[1]];
  return {
    ...notes,
    texts: notes.texts.map((text) => ({ ...text, at: move(text.at) })),
    gaps: notes.gaps.map((gap) => ({ ...gap, a: move(gap.a), b: move(gap.b) })),
  };
}

async function draw(
  drawing: Drawing,
  options: Omit<Parameters<typeof renderDrawing>[1], "look">,
  withoutTexts: (text: string) => boolean,
): Promise<{ picture: Omit<LocalPicture, "id">; scale: number }> {
  const render = async (look: "overlay" | "paper"): Promise<PreparedPicture & { k: number }> => {
    const { canvas, metresPerPixel } = renderDrawing(drawing, {
      ...options,
      look,
      ...(look === "overlay" ? { withoutTexts } : {}),
    });
    return { ...(await canvasToPicture(canvas, false)), k: metresPerPixel };
  };
  const { blob, width, height, k } = await render("overlay");
  return {
    picture: {
      url: URL.createObjectURL(blob),
      width,
      height,
      paper: async () => (await render("paper")).blob,
    },
    scale: k,
  };
}

export const reviewStyles = css`
  .counts {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    gap: 6px;
    margin: 0 0 16px;
    text-align: center;
  }
  .counts.many {
    grid-auto-flow: row;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .counts[aria-busy="true"] {
    opacity: 0.4;
  }
  .counts div {
    display: flex;
    flex-direction: column;
    padding: 8px 1px;
    border-radius: 12px;
    background: var(--ph-line);
  }
  .counts dd {
    margin: 0;
    font-size: 20px;
    font-weight: 500;
  }
  .counts dt {
    font-size: 11px;
    color: var(--ph-text-2);
  }
  .checks {
    margin: 0 0 16px;
    padding: 0;
    list-style: none;
  }
  .checks li {
    padding: 4px 0;
    border-top: 1px solid var(--ph-line);
  }
  .checks .show {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 44px;
    padding: 4px 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  .checks b {
    flex: none;
    width: 26px;
    border-radius: 13px;
    background: #c2185b;
    color: #fff;
    line-height: 26px;
    text-align: center;
  }
  .checks .buttons {
    margin: 0 0 8px 38px;
  }
  .checks .button {
    min-height: 36px;
    padding: 0 12px;
  }
`;
