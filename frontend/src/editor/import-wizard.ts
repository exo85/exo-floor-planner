import { LitElement, css, html, nothing, svg, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { PART_MARGIN, type Analysis, type NamedPart } from "../core/import/analyse.ts";
import type { Detected } from "../core/import/detect.ts";
import {
  ROLES,
  turnDrawing,
  type Drawing,
  type DrawingLayer,
  type Role,
} from "../core/import/drawing.ts";
import { isRoomName } from "../core/import/names.ts";
import { cropsOf } from "../core/import/parts.ts";
import { isEmptyFloor } from "../core/import/place.ts";
import { outerSize, sheetFloor } from "../core/import/sheet.ts";
import { boundsOf, type Bounds } from "../core/geometry/polygon.ts";
import { distance } from "../core/geometry/vec.ts";
import { emptyFloor, emptyPlan } from "../core/ops.ts";
import type { Plan, Point } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { t } from "../i18n/editor.ts";
import { ImportError } from "../import/files.ts";
import type { DrawingReader } from "../import/reader.ts";
import { ROLE_COLORS, renderDrawing } from "../import/render-drawing.ts";
import { Menus } from "../ui/menus.ts";
import type { ExoEditorCanvas } from "./canvas.ts";
import { renderCounts } from "./counts.ts";
import { EditorState } from "./editor-state.ts";
import { button, checkField, parseNumber, selectField } from "./fields.ts";
import { distanceForm } from "./forms.ts";
import { icon } from "./icons.ts";
import type { LoadedPicture } from "./pictures.ts";
import { editorStyles } from "./styles.ts";
import { CropTool, PartsTool, type SheetPart } from "./tools/import-tools.ts";
import { ScaleTool } from "./tools/place-tools.ts";
import type { Tool, ToolHost } from "./tools/tool.ts";

/** A file that was read and waits for the user. */
export interface ImportSource {
  readonly name: string;
  readonly reader: DrawingReader;
  readonly analysis: Analysis;
}

export interface FoundFloor {
  readonly found: Detected;
  readonly name: string;
  /** The empty floor to fill, or null for a new one. */
  readonly target: string | null;
}

export type ImportChoice = {
  /** As the user turned it. */
  readonly drawing: Drawing;
  readonly turn: number;
  readonly roles: readonly Role[];
  readonly metresPerUnit: number;
  readonly sizeIsRight: boolean;
} & (
  | { readonly kind: "floors"; readonly floors: readonly FoundFloor[]; readonly newPlan: boolean }
  | { readonly kind: "trace" }
);

/** Pixels are enough to choose from. The final picture is drawn again, and larger. */
const PREVIEW_SIDE = 3000;

/**
 * Asks what to take from a drawing, checks its size, and shows what was found while the
 * user changes something.
 *
 * @fires import-chosen with an `ImportChoice`
 * @fires import-closed when the user stops
 */
export class ExoImport extends LitElement implements ToolHost {
  protected readonly menus = new Menus(this);
  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) source!: ImportSource;
  /** The plan in the editor. */
  @property({ attribute: false }) plan!: Plan;
  @property({ attribute: false }) firstFloor = "";
  @property({ type: Boolean, reflect: true }) dark = false;
  @property({ type: Boolean, reflect: true }) compact = false;

  @state() private drawing!: Drawing;
  @state() private turn = 0;
  @state() private roles: readonly Role[] = [];
  @state() private walls: "auto" | "double" | "single" = "auto";
  @state() private metresPerUnit = 1;
  @state() private sizeIsRight = false;
  @state() private parts: readonly NamedPart[] = [];
  @state() private chosen: ReadonlySet<number> = new Set();
  /** In units of the drawing. Used instead of the parts. */
  @state() private ownArea: Bounds | null = null;
  @state() private targets: readonly (string | null)[] = [];
  @state() private newPlan = false;
  /** Everything that was found, also when the furniture is not wanted. */
  @state() private all: readonly Detected[] = [];
  @state() private furniture = true;
  @state() private busy = false;
  @state() private failed: string | null = null;
  @state() private picture: LoadedPicture | null = null;
  @state() private measured: { a: Point; b: Point } | null = null;
  @state() private askForSize = false;

  state!: EditorState;
  @state() private tool!: Tool;
  /** Only the newest answer of the worker counts. */
  private turnOfWork = 0;
  private turnOfPicture = 0;

  // -------------------------------------------------------------------------------------
  // Life cycle

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (!changed.has("source")) return;
    const { drawing, roles, parts } = this.source.analysis;
    this.drawing = drawing;
    this.roles = roles;
    this.metresPerUnit = drawing.metresPerUnit;
    this.tool = this.partsTool();
    this.showSheet();
    this.takeParts(parts);
    void this.detect();
    void this.drawPicture();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this.picture) URL.revokeObjectURL(this.picture.url);
  }

  private get canvas(): ExoEditorCanvas | null {
    return this.renderRoot.querySelector("exo-floor-planner-editor-canvas");
  }

  redraw(): void {
    this.canvas?.requestUpdate();
    this.requestUpdate();
  }

  done(): void {
    this.tool = this.partsTool();
  }

  private partsTool(): Tool {
    return new PartsTool(
      () => this.sheetParts,
      (i) => this.togglePart(i),
    );
  }

  // -------------------------------------------------------------------------------------
  // What is taken

  private takeParts(parts: readonly NamedPart[]): void {
    this.parts = parts;
    this.chosen = new Set(parts.flatMap((p, i) => (p.likely ? [i] : [])));
    this.suggestTargets();
  }

  /** Empty floors first, beginning with the one that is open, then new ones. */
  private suggestTargets(): void {
    const { floors } = this.plan;
    const open = floors.findIndex((f) => f.id === this.firstFloor);
    const free = [...floors.slice(Math.max(0, open)), ...floors.slice(0, Math.max(0, open))]
      .filter(isEmptyFloor)
      .map((f) => f.id);
    this.targets = this.crops.map((_, i) => free[i] ?? null);
  }

  /** The areas to read, in units of the drawing. */
  private get crops(): readonly Bounds[] {
    if (this.ownArea) return [this.ownArea];
    return cropsOf(this.parts, PART_MARGIN / this.metresPerUnit).filter((_, i) =>
      this.chosen.has(i),
    );
  }

  private get sheetParts(): SheetPart[] {
    const k = this.metresPerUnit;
    const metres = (b: Bounds): Bounds => ({
      minX: b.minX * k,
      minY: b.minY * k,
      maxX: b.maxX * k,
      maxY: b.maxY * k,
    });
    if (this.ownArea) return [{ bounds: metres(this.ownArea), chosen: true }];
    return cropsOf(this.parts, 0.5 / k).map((bounds, i) => ({
      bounds: metres(bounds),
      chosen: this.chosen.has(i),
    }));
  }

  /** The found homes, not the whole paper with its frame and texts. */
  private get focusOn(): Bounds | null {
    return boundsOf(
      cropsOf(this.parts, 1.5 / this.metresPerUnit).flatMap((b): Point[] => [
        [b.minX * this.metresPerUnit, b.minY * this.metresPerUnit],
        [b.maxX * this.metresPerUnit, b.maxY * this.metresPerUnit],
      ]),
    );
  }

  private togglePart(i: number): void {
    const next = new Set(this.chosen);
    if (!next.delete(i)) next.add(i);
    this.chosen = next;
    this.suggestTargets();
    void this.detect();
  }

  private chooseArea(): void {
    this.tool = new CropTool(this, (area) => {
      const k = this.metresPerUnit;
      this.ownArea = {
        minX: area.minX / k,
        minY: area.minY / k,
        maxX: area.maxX / k,
        maxY: area.maxY / k,
      };
      this.suggestTargets();
      this.done();
      void this.detect();
    });
  }

  private turnSheet(): void {
    this.turn = (this.turn + 1) % 4;
    this.drawing = turnDrawing(this.source.analysis.drawing, this.turn);
    this.ownArea = null;
    void this.findParts();
    void this.drawPicture();
  }

  private setRole(layer: number, role: Role): void {
    this.roles = this.roles.map((r, i) => (i === layer ? role : r));
    void this.findParts();
    void this.drawPicture();
  }

  private startMeasure(): void {
    this.tool = new ScaleTool(this, (a, b) => {
      this.measured = { a, b };
    });
  }

  private applyMeasure(value: string): void {
    const real = parseNumber(value);
    if (!this.measured || !real || real <= 0) return;
    const { a, b } = this.measured;
    this.measured = null;
    this.metresPerUnit *= real / distance(a, b);
    this.sizeIsRight = true;
    this.askForSize = false;
    this.done();
    this.placePicture();
    void this.findParts();
  }

  // -------------------------------------------------------------------------------------
  // Work

  private async findParts(): Promise<void> {
    const { turn, roles, metresPerUnit } = this;
    const mine = ++this.turnOfWork;
    this.busy = true;
    try {
      const parts = await this.source.reader.ask("parts", { turn, roles, metresPerUnit });
      if (mine !== this.turnOfWork) return;
      const before = this.parts.length;
      const { chosen } = this;
      this.takeParts(parts);
      // Another layer does not change what the user has chosen.
      if (parts.length === before && chosen.size) this.chosen = chosen;
      await this.detect();
    } catch (error) {
      this.fail(error);
    }
  }

  private async detect(): Promise<void> {
    const { turn, roles, metresPerUnit, walls, crops } = this;
    const mine = ++this.turnOfWork;
    this.busy = true;
    try {
      const found = await this.source.reader.ask("detect", {
        turn,
        roles,
        metresPerUnit,
        walls,
        crops,
        areas: Object.values(this.hass.areas ?? {}).map(({ area_id, name }) => ({ area_id, name })),
      });
      if (mine !== this.turnOfWork) return;
      this.all = found;
      this.busy = false;
      this.showSheet();
    } catch (error) {
      this.fail(error);
    }
  }

  private get found(): readonly Detected[] {
    if (this.furniture) return this.all;
    return this.all.map((f) => ({
      ...f,
      floor: { ...f.floor, furniture: [] },
      notes: { ...f.notes, guesses: [] },
    }));
  }

  private fail(error: unknown): void {
    const key = error instanceof ImportError ? error.key : "error_damaged";
    if (key === "error_cancelled") return;
    this.busy = false;
    this.failed = t(`picture.${key}`);
  }

  /** The found walls as a floor on top of the drawing. */
  private showSheet(): void {
    const floor = sheetFloor(`sheet${this.turn}`, this.found, this.metresPerUnit);
    const plan = emptyPlan("", "");
    const scale = this.pictureScale * this.metresPerUnit;
    const background = { ...floor.background, image_id: "sheet", opacity: 0.9, scale };
    this.state = new EditorState({ ...plan, floors: [{ ...floor, background }] });
    this.redraw();
  }

  private pictureScale = 1;

  /** The picture has a fixed size in units of the drawing, whatever a unit is. */
  private placePicture(): void {
    const { floor } = this.state;
    const scale = this.pictureScale * this.metresPerUnit;
    if (floor.background.scale === scale) return;
    this.state.commitFloor({ ...floor, background: { ...floor.background, scale } });
    this.redraw();
    void this.updateComplete.then(() => this.canvas?.fit(false));
  }

  private async drawPicture(): Promise<void> {
    const mine = ++this.turnOfPicture;
    const { canvas, metresPerPixel } = renderDrawing(this.drawing, {
      view: this.drawing.bounds,
      place: (p) => p,
      // One unit is a metre here. `placePicture` brings it to the right size.
      metresPerUnit: 1,
      roles: this.roles,
      look: "overlay",
      // The found rooms show their names.
      withoutTexts: isRoomName,
      side: PREVIEW_SIDE,
    });
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve);
    });
    if (!blob || mine !== this.turnOfPicture || !this.isConnected) return;
    if (this.picture) URL.revokeObjectURL(this.picture.url);
    this.pictureScale = metresPerPixel;
    this.picture = {
      id: "sheet",
      url: URL.createObjectURL(blob),
      width: canvas.width,
      height: canvas.height,
    };
    this.placePicture();
  }

  // -------------------------------------------------------------------------------------
  // End

  private close(): void {
    this.dispatchEvent(new CustomEvent("import-closed"));
  }

  private get choice(): Omit<ImportChoice, "kind"> {
    const { drawing, turn, roles, metresPerUnit, sizeIsRight } = this;
    return { drawing, turn, roles, metresPerUnit, sizeIsRight };
  }

  private finish(): void {
    if (!this.sizeIsRight) {
      this.askForSize = true;
      void this.updateComplete.then(() =>
        this.renderRoot.querySelector("#size")?.scrollIntoView({ block: "center" }),
      );
      return;
    }
    const floors = this.found.map((found, i): FoundFloor => ({
      found,
      name: this.nameOf(i),
      target: this.newPlan ? null : (this.targets[i] ?? null),
    }));
    const detail = { ...this.choice, kind: "floors", floors, newPlan: this.newPlan };
    this.dispatchEvent(new CustomEvent("import-chosen", { detail }));
  }

  private trace(): void {
    const detail = { ...this.choice, kind: "trace" };
    this.dispatchEvent(new CustomEvent("import-chosen", { detail }));
  }

  private get chosenParts(): readonly NamedPart[] {
    return this.ownArea ? [] : this.parts.filter((_, i) => this.chosen.has(i));
  }

  private nameOf(i: number): string {
    const title = this.ownArea ? this.parts[0]?.title : this.chosenParts[i]?.title;
    const base = this.newPlan ? 0 : this.plan.floors.filter((f) => !isEmptyFloor(f)).length;
    return title ?? t("floor.new_name", { number: base + i + 1 });
  }

  /** The same words as in the list of drawings. */
  private labelOf(i: number): string {
    if (this.found.length < 2) return t("wizard.place_floor");
    const part = this.chosenParts[i];
    return part?.title ?? t("wizard.part", { number: part ? this.parts.indexOf(part) + 1 : i + 1 });
  }

  private get hasWalls(): boolean {
    return this.found.some((f) => f.floor.walls.length > 0);
  }

  // -------------------------------------------------------------------------------------
  // Rendering

  override render(): TemplateResult {
    const { state, compact } = this;
    return html`<div class=${compact ? "wizard compact" : "wizard"}>
        <header>
          <button
            type="button"
            class="icon-button"
            title=${t("wizard.cancel")}
            aria-label=${t("wizard.cancel")}
            @click=${this.close}
          >
            ${icon("close")}
          </button>
          <h1>${t("wizard.title", { name: this.source.name })}</h1>
          ${button(t("wizard.continue"), () => this.finish(), {
            look: "main",
            disabled: this.busy || !this.hasWalls,
          })}
        </header>
        <main>
          <exo-floor-planner-editor-canvas
            .hass=${this.hass}
            .editor=${state}
            .floor=${state.floor}
            .tool=${this.tool}
            .picture=${this.picture}
            .pictureOnTop=${true}
            .focusOn=${this.focusOn}
            .dark=${this.dark}
          ></exo-floor-planner-editor-canvas>
          <p class="hint">${this.tool.hint}</p>
        </main>
        <aside aria-label=${t("wizard.settings")}>
          <div class="panel">
            ${this.renderFound()} ${this.renderSize()} ${this.renderParts()} ${this.renderPlace()}
            ${this.renderLayers()} ${this.renderTrace()}
          </div>
        </aside>
      </div>
      ${
        this.measured
          ? html`<exo-floor-planner-dialog
              .heading=${t("picture.scale_title")}
              @dialog-closed=${() => {
                this.measured = null;
              }}
            >
              <div class="dialog">${distanceForm((value) => this.applyMeasure(value))}</div>
            </exo-floor-planner-dialog>`
          : nothing
      }`;
  }

  private renderFound(): TemplateResult {
    if (this.failed) return html`<p class="help bad" role="alert">${this.failed}</p>`;
    return html`<h2>${t("wizard.found")}</h2>
      ${
        this.hasWalls || this.busy
          ? renderCounts(
              this.found.map((f) => f.floor),
              this.busy,
            )
          : html`<p class="help bad" role="status">${t("wizard.no_walls")}</p>`
      }
      ${
        this.all.some((f) => f.floor.furniture.length > 0)
          ? checkField({
              label: t("wizard.furniture"),
              value: this.furniture,
              change: (furniture) => {
                this.furniture = furniture;
                this.showSheet();
              },
            })
          : nothing
      }`;
  }

  private renderSize(): TemplateResult | typeof nothing {
    const { scaleSource, scaleText } = this.source.analysis.drawing;
    const [first] = this.found;
    const size = first && outerSize(first.floor);
    if (!size) return nothing;
    const from: Record<typeof scaleSource, string> = {
      file: t("wizard.size_file"),
      text: t("wizard.size_text", { scale: scaleText ?? "" }),
      guess: t("wizard.size_guess"),
      none: t("wizard.size_guess"),
    };
    return html`<section id="size" class=${this.askForSize ? "asked" : ""}>
      <h2>${t("wizard.size")}</h2>
      <p class="size">
        ${t("wizard.size_text_metres", {
          width: size.width.toFixed(2),
          depth: size.depth.toFixed(2),
        })}
      </p>
      ${
        this.sizeIsRight
          ? html`<p class="help ok">${icon("check")} ${t("wizard.size_confirmed")}</p>`
          : html`<p class="help">${from[scaleSource]} ${t("wizard.size_check")}</p>`
      }
      ${
        this.askForSize && !this.sizeIsRight
          ? html`<p class="help bad" role="alert">${t("wizard.size_first")}</p>`
          : nothing
      }
      <div class="buttons">
        ${
          this.sizeIsRight
            ? nothing
            : button(
                t("wizard.size_yes"),
                () => {
                  this.sizeIsRight = true;
                  this.askForSize = false;
                },
                { icon: "check", look: "main" },
              )
        }
        ${button(t("wizard.size_measure"), () => this.startMeasure())}
      </div>
    </section>`;
  }

  private renderParts(): TemplateResult {
    const { parts, chosen, ownArea } = this;
    return html`<h2>${t("wizard.parts")}</h2>
      ${
        ownArea
          ? html`<p class="help">${t("wizard.own_area")}</p>`
          : parts.length > 1
            ? parts.map(({ title }, i) => {
                // The same size as above: the walls, without open doors.
                const found = this.found[[...chosen].sort((p, q) => p - q).indexOf(i)];
                const size = chosen.has(i) && found ? outerSize(found.floor) : null;
                return html`<label class="check">
                  <input
                    type="checkbox"
                    .checked=${chosen.has(i)}
                    @change=${() => this.togglePart(i)}
                  />
                  <span
                    >${title ?? t("wizard.part", { number: i + 1 })}
                    ${
                      size
                        ? html`<small>${size.width.toFixed(1)} × ${size.depth.toFixed(1)} m</small>`
                        : nothing
                    }</span
                  >
                </label>`;
              })
            : nothing
      }
      <div class="buttons">
        ${
          ownArea
            ? button(t("wizard.whole_sheet"), () => {
                this.ownArea = null;
                this.suggestTargets();
                void this.detect();
              })
            : button(t("wizard.choose_area"), () => this.chooseArea())
        }
        ${button(t("wizard.turn"), () => this.turnSheet(), { icon: "turn" })}
      </div>`;
  }

  private renderPlace(): TemplateResult | typeof nothing {
    if (!this.hasWalls) return nothing;
    const empty = this.plan.floors.filter(isEmptyFloor);
    return html`<h2>${t("wizard.place")}</h2>
      ${selectField({
        label: t("wizard.place_plan"),
        value: this.newPlan ? "new" : "this",
        options: [
          { value: "this", label: t("wizard.this_plan", { name: this.plan.name }) },
          { value: "new", label: t("wizard.new_plan") },
        ],
        change: (value) => {
          this.newPlan = value === "new";
        },
      })}
      ${
        this.newPlan || empty.length === 0
          ? html`<p class="help">
              ${t(this.newPlan ? "wizard.place_new_plan" : "wizard.place_new_floor")}
            </p>`
          : this.found.map((_, i) =>
              selectField({
                label: this.labelOf(i),
                value: this.targets[i] ?? "",
                options: [
                  ...empty
                    .filter((f) => f.id === this.targets[i] || !this.targets.includes(f.id))
                    .map((f) => ({ value: f.id, label: t("wizard.fill", { name: f.name }) })),
                  { value: "", label: t("wizard.new_floor") },
                ],
                change: (id) => {
                  this.targets = this.targets.map((old, j) => (j === i ? id || null : old));
                },
              }),
            )
      }`;
  }

  private renderLayers(): TemplateResult {
    const layers = this.drawing.layers
      .map((layer, i) => ({ layer, i, role: this.roles[i]! }))
      .filter(({ layer }) => layer.shapes + layer.texts > 0)
      .sort((p, q) => ROLES.indexOf(p.role) - ROLES.indexOf(q.role));
    return html`<details ?open=${!this.hasWalls && !this.busy}>
      <summary>${t("wizard.layers")}</summary>
      <p class="help">${t("wizard.layers_help")}</p>
      <ul class="layers">
        ${layers.map(
          ({ layer, i, role }) =>
            html`<li>
              ${renderSwatch(layer, role)}
              <span class="name" title=${layer.name}>${layerName(layer)}</span>
              <select
                aria-label=${t("wizard.role_of", { name: layerName(layer) })}
                @change=${(event: Event) =>
                  this.setRole(i, (event.target as HTMLSelectElement).value as Role)}
              >
                ${ROLES.map(
                  (r) =>
                    html`<option value=${r} ?selected=${r === role}>${t(`role.${r}`)}</option>`,
                )}
              </select>
            </li>`,
        )}
      </ul>
      ${selectField({
        label: t("wizard.walls_as"),
        value: this.walls,
        options: (["auto", "double", "single"] as const).map((value) => ({
          value,
          label: t(`walls.${value}`),
        })),
        change: (walls) => {
          this.walls = walls;
          void this.detect();
        },
      })}
    </details>`;
  }

  private renderTrace(): TemplateResult {
    const floor = this.plan.floors.find((f) => f.id === this.firstFloor) ?? emptyFloor("", "");
    return html`<h2>${t("wizard.trace")}</h2>
      <p class="help">${t("wizard.trace_help", { name: floor.name })}</p>
      <div class="buttons">
        ${button(t("wizard.trace_use"), () => this.trace(), {
          icon: "picture",
          look: this.hasWalls || this.busy ? "" : "main",
        })}
      </div>`;
  }

  static override styles = [
    editorStyles,
    css`
      .wizard {
        display: grid;
        grid-template: 56px minmax(0, 1fr) / minmax(0, 1fr) 360px;
        grid-template-areas: "header header" "main panel";
        height: 100%;
        background: var(--ph-surface);
      }
      .wizard.compact {
        grid-template: 56px minmax(180px, 42%) minmax(0, 1fr) / minmax(0, 1fr);
        grid-template-areas: "header" "main" "panel";
      }
      .wizard.compact aside {
        max-height: none;
      }
      section {
        margin: 0 -8px;
        padding: 0 8px;
        border-radius: 12px;
      }
      section.asked {
        outline: 2px solid var(--ph-error);
      }
      .size {
        margin: 0 0 4px;
        font-size: 18px;
      }
      .ok {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .ok svg {
        width: 18px;
        height: 18px;
        fill: var(--ph-accent);
      }
      .check small {
        color: var(--ph-text-2);
      }
      details {
        margin: 8px 0 16px;
      }
      summary {
        min-height: 44px;
        font-size: 16px;
        font-weight: 500;
        line-height: 44px;
        cursor: pointer;
      }
      .layers {
        margin: 0 0 16px;
        padding: 0;
        list-style: none;
      }
      .layers li {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 48px;
      }
      .layers .name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .layers svg {
        flex: none;
        width: 28px;
        height: 28px;
        border-radius: 6px;
        background: #fff;
      }
      .layers select {
        width: 124px;
        height: 40px;
        padding: 0 6px;
        border: 1px solid var(--ph-line);
        border-radius: 10px;
        background: var(--ph-surface);
        color: var(--ph-text);
        font: inherit;
        font-size: 16px;
      }
    `,
  ];
}

/** PDF files have no names, so the look of the line has to say it. */
function layerName({ name, kind, style }: DrawingLayer): string {
  switch (kind) {
    case "layer":
      return name;
    case "block":
      return t("layer.block", { name });
    case "hatch":
      return t("layer.hatch", { name });
    case "style":
      if (!style) return t("layer.texts");
      if (style.fill && style.width === 0) return t("layer.area");
      return t(style.fill ? "layer.filled" : style.dashed ? "layer.dashed" : "layer.line", {
        width: style.width.toFixed(2),
      });
  }
}

/** The colour that this layer has in the preview, and how its lines look in the file. */
const renderSwatch = ({ style }: DrawingLayer, role: Role): TemplateResult =>
  html`<svg viewBox="0 0 28 28" aria-hidden="true">
    ${
      style?.fill
        ? svg`<rect x="6" y="6" width="16" height="16" fill=${ROLE_COLORS[role]} fill-opacity="0.3" />`
        : nothing
    }
    <path
      d="M4 20 24 8"
      stroke=${ROLE_COLORS[role]}
      stroke-width=${style ? Math.max(1, Math.min(5, style.width * 2)) : 3}
      stroke-dasharray=${style?.dashed ? "4 3" : "none"}
      stroke-linecap="round"
    />
  </svg>`;
