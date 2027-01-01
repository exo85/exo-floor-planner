import { isUpper } from "../core/balcony.ts";
import { OWN_MODEL, ownModels } from "../core/own-model.ts";
import { bringModel, isModelFile, ModelProblem, sameModel, type OwnPiece } from "./own-models.ts";
import { gridSteps, lengthUnit } from "../core/lengths.ts";
import { readMetres, setLengthUnit } from "./lengths.ts";
import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { backgroundCenter, freeSpot, rotateBackground, scaleBackground } from "../core/arrange.ts";
import { NO_ENERGY, type EnergySetup } from "../core/energy.ts";
import { floorGeometry } from "../core/floor-geometry.ts";
import { boundsOf } from "../core/geometry/polygon.ts";
import { entitiesOnPlan } from "../core/locate.ts";
import {
  GROUND_KINDS,
  addFloor,
  addGround,
  copyItems,
  moveItems,
  sendToFloor,
  swapPiece,
  updateItem,
  type GroundKind,
  type ItemRef,
} from "../core/ops.ts";
import { pasteWired } from "../core/wiring.ts";
import { parsePlan, type PlanProblem } from "../core/schema.ts";
import { mergeRooms, roomsFromWalls } from "../core/rooms.ts";
import { normalizeFloor } from "../core/topology.ts";
import {
  OPENING_TYPES,
  type Background,
  type Furniture,
  type OpeningType,
  type Plan,
  type Point,
  type Room,
  type WiringKind,
  type WiringPoint,
} from "../core/types.ts";
import { isBackup } from "../data/backup.ts";
import { SEARCH_ALL, type DeviceSearch } from "../data/device-search.ts";
import { loadSetup } from "../data/energy.ts";
import { areaOf, motionSensorOf } from "../data/entities.ts";
import type { HomeAssistant } from "../data/hass.ts";
import {
  toApiError,
  type LoadedPlan,
  type PlanClient,
  type PlanVersion,
} from "../data/plan-client.ts";
import { loadUsers, type HomeUser } from "../data/users.ts";
import { keepRights } from "../core/rights.ts";
import { t, type EditorTextKey } from "../i18n/editor.ts";
import { t as text } from "../i18n/index.ts";
import { chooseLanguage, chosenLanguage, languageChoices } from "../i18n/language.ts";
import { fenceAround, gateFor, insertGate, isGate, isRun } from "../core/fences.ts";
import type { FurnitureType } from "../core/furniture.ts";
import { FENCES, GATES } from "../core/furniture/fences.ts";
import type { Check } from "../core/import/review.ts";
import { trialOf } from "../core/lamps.ts";
import { isOpen, isStairs, openAbove, stairwell } from "../core/stairwell.ts";
import { ImportError, MAX_FILE_MB, fileKind, isSweetHome, type FileKind } from "../import/files.ts";
import type { PdfFile } from "../import/pdf.ts";
import { canvasToPicture, preparePicture, type PreparedPicture } from "../import/picture.ts";
import { DrawingReader } from "../import/reader.ts";
import { renderDrawing } from "../import/render-drawing.ts";
import { choose, confirm } from "../ui/confirm.ts";
import { readHardware } from "../view/hardware.ts";
import { chooseAccent, chosenAccent } from "../ui/accent.ts";
import { Menus, chooseMenus } from "../ui/menus.ts";
import type { ExoEditorCanvas } from "./canvas.ts";
import { readDraft, removeDraft, writeDraft } from "./drafts.ts";
import { EditorState } from "./editor-state.ts";
import { freeOf } from "../core/locks.ts";
import { button, checkField, numberField, selectField } from "./fields.ts";
import { piecePicture } from "./catalog.ts";
import { ACCENTS, colorField, groundKinds } from "./finish-fields.ts";
import { distanceForm } from "./forms.ts";
import { entityIconPath, iconPath } from "../ui/icons.ts";
import { PLANNED_KINDS, plannedId } from "../core/planned.ts";
import { icon } from "./icons.ts";
import type { ImportChoice, ImportSource } from "./import-wizard.ts";
import {
  deleteLabel,
  deleteSelection,
  duplicateLabel,
  duplicateSelection,
  lockLabel,
  lockOf,
  toggleLock,
  groupSelection,
  ungroupSelection,
  flipHinge,
  flipSwing,
  pieceName,
  renderInspector,
  selectionName,
  turnSelection,
} from "./inspector.ts";
import { loadPicture, uploadPicture, type LoadedPicture } from "./pictures.ts";
import { Review, type ReviewHost } from "./review.ts";
import { section } from "./section.ts";
import { editorStyles } from "./styles.ts";
import {
  FenceTool,
  GroundTool,
  HoleTool,
  OpeningTool,
  RoomTool,
  WallTool,
} from "./tools/draw-tools.ts";
import { finishTyping, isTyping } from "./typing.ts";
import { DivideTool, MoveFloorTool } from "./tools/import-tools.ts";
import {
  DeviceTool,
  FurnitureTool,
  GateTool,
  PictureTool,
  ScaleTool,
} from "./tools/place-tools.ts";
import { LookTool, SelectRoomsTool } from "./tools/room-tools.ts";
import { aboutStyles, installedVersion, renderAbout } from "./about.ts";
import { SelectMoreTool, SelectTool } from "./tools/select-tool.ts";
import { WiringLinkTool, WiringTool, type LinkTarget } from "./tools/wiring-tools.ts";
import { renderWiringPanel, type WiringHost } from "./wiring-panel.ts";
import { TOOLS, touchOnly, type Tool, type ToolHost, type ToolId } from "./tools/tool.ts";

type Dialog =
  | { readonly kind: "backup"; readonly file: File | null }
  | {
      readonly kind: "entity";
      readonly title: string;
      readonly area: string | null;
      readonly filter: (id: string) => boolean;
      readonly everything?: boolean;
      readonly done: (entity: string | null) => void;
    }
  | { readonly kind: "swap"; readonly id: string }
  | { readonly kind: "send"; readonly to: string }
  | { readonly kind: "scale"; readonly a: Point; readonly b: Point }
  | {
      readonly kind: "pages";
      readonly pages: readonly (string | null)[];
      readonly done: (page: number | null) => void;
    }
  | {
      readonly kind: "password";
      readonly wrong: boolean;
      readonly done: (password: string | null) => void;
    }
  | { readonly kind: "versions"; readonly versions: readonly PlanVersion[] }
  | { readonly kind: "problems"; readonly problems: readonly PlanProblem[] }
  | { readonly kind: "left"; readonly names: readonly string[] }
  | { readonly kind: "shortcuts" }
  | { readonly kind: "about"; readonly installed: string | null };

/** Tools with a list in the panel, as long as nothing is selected. */
type ListId = "furniture" | "device" | "wiring";

const KEY_TOOLS: Readonly<Record<string, ToolId>> = {
  v: "select",
  r: "room",
  w: "wall",
  d: "opening",
  g: "ground",
  f: "furniture",
  e: "device",
  l: "wiring",
  p: "picture",
};

/**
 * Draws and changes a plan. Only for admins; the server checks that as well.
 *
 * @fires editor-closed when the user is done
 * @fires plan-chosen with `{ id: string | null }` to go to another plan
 */
export class ExoEditor extends LitElement implements ToolHost, WiringHost, ReviewHost {
  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) client!: PlanClient;
  /** The newest saved version. */
  @property({ attribute: false }) loaded!: LoadedPlan;
  @property({ attribute: false }) firstFloor: string | null = null;
  @property({ type: Boolean, reflect: true }) dark = false;
  @property({ type: Boolean, reflect: true }) compact = false;

  /** The meter of the home is not a device of one room. */
  @state() energySetup: EnergySetup = NO_ENERGY;
  @state() users: readonly HomeUser[] | null = null;
  @state() private toolId: ToolId = "select";
  @state() private openingType: OpeningType | "hole" = "door";
  /** What the tool for the garden draws. Fences and gates are pieces of the catalogue. */
  /** One draws other things around the house than on the floors above. */
  @state() private groundKinds: { garden: GroundKind; upper: GroundKind } = {
    garden: "lawn",
    upper: "balcony",
  };
  @state() private fenceType: string | null = null;
  /** The breaker whose settings are open. */
  @state() openCircuit: string | null = null;
  @state() private lastCircuit: string | null = null;
  @state() private picture: LoadedPicture | null = null;
  @state() private pictureFailed = false;
  @state() private dialog: Dialog | null = null;
  @state() private saving = false;
  /** Somebody types a number that is not taken over yet. */
  @state() private typing = false;
  @state() private busy: string | null = null;
  /** With `undo`, a button brings back what was there before. It is the plan of that moment. */
  @state() private message: { text: string; bad: boolean; undo?: Plan } | null = null;
  @state() private menuOpen = false;
  private readonly menus = new Menus(this);
  @state() private settingsOpen = false;
  /** The 3D view next to the plan. `loading` until its code is there. */
  /** The small 3D picture shows the roof until something is selected. */
  @state() private roofLooks = 0;
  @state() private preview: "off" | "loading" | "on" = "off";
  /** A file that was read. The user chooses what to take from it. */
  @state() private source: (ImportSource & { readonly pdf: PdfFile | null; page: number }) | null =
    null;
  /** Found floors that are not in the plan yet. `state` belongs to it as long as it is there. */
  @state() private review: Review | null = null;

  state!: EditorState;
  tool!: Tool;

  /** The version that our changes are based on. */
  private revision = 0;
  private planId = "";
  private stopListening: (() => void) | null = null;
  private reader: DrawingReader | null = null;
  private draftTimer: ReturnType<typeof setTimeout> | undefined;
  private messageTimer: ReturnType<typeof setTimeout> | undefined;
  private resizeObserver?: ResizeObserver;
  private pointerAt: Point | null = null;
  /**
   * A list makes room for the settings of what was just placed. It comes back as it was: with
   * the search word and the filters, and at the same place.
   */
  private furnitureQuery = "";
  private deviceSearch = SEARCH_ALL;
  private readonly listTop: Record<ListId, number> = { furniture: 0, device: 0, wiring: 0 };
  private shownList: ListId | null = null;

  // -------------------------------------------------------------------------------------
  // Life cycle

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("keydown", this.onKeyDown, { capture: true });
    this.addEventListener("input", this.onTyping);
    this.addEventListener("focusout", this.onTyping);
    this.addEventListener("pointerdown", this.onPress, { capture: true });
    window.addEventListener("beforeunload", this.onBeforeUnload);
    this.resizeObserver = new ResizeObserver(([entry]) => {
      this.compact = entry!.contentRect.width < 820;
    });
    this.resizeObserver.observe(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("keydown", this.onKeyDown, { capture: true });
    this.removeEventListener("input", this.onTyping);
    this.removeEventListener("focusout", this.onTyping);
    this.removeEventListener("pointerdown", this.onPress, { capture: true });
    window.removeEventListener("beforeunload", this.onBeforeUnload);
    this.resizeObserver?.disconnect();
    clearTimeout(this.messageTimer);
    this.closeSource();
    // Leaving the page keeps the work in this browser.
    this.keepDraft();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("loaded")) this.takeLoaded();
    this.useLengths();
    // On another floor, one draws other things.
    const { tool } = this;
    if (tool instanceof GroundTool && tool.kind !== this.groundKind) {
      this.useTool(this.gardenTool, "ground");
    }
    if (this.state.selection.length > 0) this.roofLooks = 0;
    const { shownList } = this;
    // Last moment to ask: the next content of the panel can be shorter.
    if (shownList && shownList !== this.list) {
      this.listTop[shownList] = this.aside?.scrollTop ?? 0;
    }
  }

  /** Metres or feet. The grid has steps of the same kind. */
  private useLengths(): void {
    const { plan, grid } = this.state;
    const unit = lengthUnit(plan.lengths, this.hass.config?.unit_system?.length);
    setLengthUnit(unit);
    const steps = gridSteps(unit);
    if (!steps.some((s) => s.value === grid)) this.state.grid = steps[1]!.value;
  }

  protected override firstUpdated(): void {
    void loadSetup(this.hass).then((setup) => {
      this.energySetup = setup;
      return setup;
    });
    void loadUsers(this.hass).then((users) => {
      this.users = users;
      return users;
    });
  }

  protected override updated(): void {
    const { list, shownList } = this;
    if (list === shownList) return;
    this.shownList = list;
    void this.scrollPanel(list ? this.listTop[list] : 0);
  }

  private takeLoaded(): void {
    if (this.planId !== this.loaded.id) {
      this.planId = this.loaded.id;
      this.start(this.loaded.plan, this.loaded.revision, this.firstFloor ?? undefined);
      void this.offerDraft();
      void this.updateComplete.then(() => this.canvas?.fit(false));
    } else if (
      this.loaded.revision > this.revision &&
      !this.state.dirty &&
      !this.saving &&
      !this.review
    ) {
      // Somebody else saved, and nothing of ours can get lost.
      this.start(this.loaded.plan, this.loaded.revision, this.state.floorId);
    }
  }

  private start(plan: Plan, revision: number, floorId?: string, saved?: Plan): void {
    this.revision = revision;
    this.edit(new EditorState(plan, { saved, floorId }));
  }

  private edit(state: EditorState): void {
    this.stopListening?.();
    this.state = state;
    this.stopListening = state.subscribe(() => this.onStateChanged());
    this.useTool(new SelectTool(this), "select");
    this.updatePicture();
  }

  /** What gets saved. During the check of an import, that is not what is on the screen. */
  private get main(): EditorState {
    return this.review?.main ?? this.state;
  }

  private onStateChanged(): void {
    // After another change, "Undo" would undo that one.
    if (this.message?.undo && this.message.undo !== this.state.plan) this.message = null;
    this.updatePicture();
    this.requestUpdate();
    this.redraw();
    clearTimeout(this.draftTimer);
    this.draftTimer = setTimeout(() => this.keepDraft(), 800);
  }

  private keepDraft(): void {
    clearTimeout(this.draftTimer);
    if (this.main.dirty) {
      writeDraft(this.planId, {
        plan: this.main.plan,
        revision: this.revision,
        time: Date.now(),
      });
    } else {
      removeDraft(this.planId);
    }
  }

  private async offerDraft(): Promise<void> {
    const draft = readDraft(this.planId);
    if (!draft) return;
    const time = new Date(draft.time).toLocaleString(this.hass.language);
    const answer = await choose({
      title: t("draft.title"),
      text:
        t("draft.text", { time }) +
        (draft.revision === this.revision ? "" : `\n\n${t("draft.outdated")}`),
      choices: [
        { value: "discard", label: t("draft.discard") },
        { value: "continue", label: t("draft.continue"), style: "main" },
      ],
    });
    if (answer === "continue") {
      this.start(draft.plan, draft.revision, this.state.floorId, this.loaded.plan);
    } else if (answer === "discard") removeDraft(this.planId);
  }

  private readonly onBeforeUnload = (event: BeforeUnloadEvent): void => {
    this.takeTyped();
    this.keepDraft();
    if (this.main.dirty || this.review) event.preventDefault();
  };

  private readonly togglePreview = async (): Promise<void> => {
    if (this.preview !== "off") {
      this.preview = "off";
      return;
    }
    this.preview = "loading";
    try {
      if (!readHardware().webgl) throw new Error("no WebGL");
      await import("../view3d/index.ts");
      if (this.preview === "loading") this.preview = "on";
    } catch (error) {
      console.warn("Exo Floor Planner: 3D could not be loaded.", error);
      this.stopPreview();
    }
  };

  private readonly stopPreview = (): void => {
    this.preview = "off";
    this.say(t("editor.no_3d"), true);
  };

  private trial: { hass: HomeAssistant; key: string; shown: HomeAssistant } | null = null;

  /** The small 3D picture shows the selected light as if it were on, like the plan. */
  private previewHass(): HomeAssistant {
    const { hass, state } = this;
    const [ref, ...more] = state.selection;
    const lit = ref && more.length === 0 ? trialOf(state.committedFloor, ref, hass.states) : null;
    if (!lit) return hass;
    const key = Object.keys(lit).join();
    if (this.trial?.hass !== hass || this.trial.key !== key) {
      const states = { ...hass.states, ...lit } as HomeAssistant["states"];
      this.trial = { hass, key, shown: { ...hass, states } };
    }
    return this.trial.shown;
  }

  // -------------------------------------------------------------------------------------
  // Panel

  private get aside(): HTMLElement | null {
    return this.renderRoot.querySelector("aside");
  }

  /** The list in the panel, if it shows one. */
  private get list(): ListId | null {
    const { toolId, state } = this;
    const hasList = toolId === "furniture" || toolId === "device" || toolId === "wiring";
    return hasList && state.selection.length === 0 ? toolId : null;
  }

  private async scrollPanel(top: number): Promise<void> {
    // A list that is new has no height yet.
    await this.aside?.querySelector<LitElement>(".list")?.updateComplete;
    this.aside?.scrollTo({ top });
  }

  // -------------------------------------------------------------------------------------
  // Tools

  private get canvas(): ExoEditorCanvas | null {
    return this.renderRoot.querySelector("exo-floor-planner-editor-canvas");
  }

  redraw(): void {
    this.canvas?.requestUpdate();
    this.requestUpdate();
  }

  done(): void {
    const { toolId } = this;
    if (this.choosesMore) {
      this.keepSelection(new SelectTool(this));
      return;
    }
    // The list stays open, so the next piece is one tap away.
    this.useTool(toolId === "wiring" ? this.wiringTool(null) : new SelectTool(this), toolId);
  }

  private useTool(tool: Tool, id: ToolId): void {
    this.tool?.cancel?.();
    this.tool = tool;
    this.toolId = id;
    // Nobody sees them with the other tools.
    if (id !== "wiring" && this.state.selection.some((r) => r.kind === "wiring")) {
      this.state.select(this.state.selection.filter((r) => r.kind !== "wiring"));
    }
    this.requestUpdate();
  }

  /** One import after the other. */
  private get tools(): readonly ToolId[] {
    return this.review ? TOOLS.filter((id) => id !== "picture") : TOOLS;
  }

  private chooseTool(id: ToolId): void {
    if (!this.tools.includes(id)) return;
    this.settingsOpen = false;
    switch (id) {
      case "room":
        this.useTool(new RoomTool(this), id);
        break;
      case "wall":
        this.useTool(new WallTool(this), id);
        break;
      case "opening":
        this.useTool(this.openingTool, id);
        break;
      case "ground":
        this.useTool(this.gardenTool, id);
        break;
      case "wiring":
        this.openCircuit = null;
        this.useTool(this.wiringTool(null), id);
        break;
      default:
        this.useTool(new SelectTool(this), id);
    }
    if (id !== "select") this.state.select([]);
  }

  private wiringTool(kind: WiringKind | null): WiringTool {
    return new WiringTool(this, kind, () => this.nextCircuit);
  }

  get wiringKind(): WiringKind | null {
    return this.tool instanceof WiringTool ? this.tool.kind : null;
  }

  get linking(): LinkTarget | null {
    return this.tool instanceof WiringLinkTool ? this.tool.target : null;
  }

  /** The one that was used last, as long as it is there. */
  get nextCircuit(): string | null {
    const { circuits } = this.state.plan;
    return circuits.some((c) => c.id === this.lastCircuit) ? this.lastCircuit : null;
  }

  setNextCircuit(id: string | null): void {
    this.lastCircuit = id;
  }

  setOpenCircuit(id: string | null): void {
    this.openCircuit = id;
    if (id) this.lastCircuit = id;
  }

  chooseWiring(kind: WiringKind | null): void {
    this.state.select([]);
    this.useTool(this.wiringTool(kind), "wiring");
  }

  link(target: LinkTarget | null): void {
    const before = this.linking;
    this.useTool(target ? new WiringLinkTool(this, target) : this.wiringTool(null), "wiring");
    // Back to the switch where it began.
    if (before && "switch" in before) this.state.select([{ kind: "wiring", id: before.switch }]);
  }

  setWiring(id: string, patch: Partial<WiringPoint>): void {
    const { state } = this;
    state.commitFloor(updateItem(state.committedFloor, { kind: "wiring", id }, patch), {
      merge: `wiring.${id}.${Object.keys(patch).join()}`,
    });
  }

  private get openingTool(): Tool {
    const { openingType: type } = this;
    return type === "hole" ? new HoleTool(this) : new OpeningTool(this, type);
  }

  private chooseOpening(type: OpeningType | "hole"): void {
    this.openingType = type;
    this.state.select([]);
    this.useTool(this.openingTool, "opening");
  }

  openAbove(piece: Furniture): void {
    const { state } = this;
    const opened = openAbove(state.plan, state.floorId, piece);
    if (!opened) return;
    state.commit(opened.plan);
    this.say(t("hole.done", { floor: opened.floor.name }), false, state.plan);
  }

  sendToFloor(): void {
    const { floors } = this.state.plan;
    const i = floors.findIndex((f) => f.id === this.state.floorId);
    const to = floors[i + 1] ?? floors[i - 1];
    if (to) this.dialog = { kind: "send", to: to.id };
  }

  /** Goes along to the other floor, so that one sees where the things are now. */
  private send(to: string, keep: boolean): void {
    const { state } = this;
    const sent = sendToFloor(state.plan, state.floorId, state.selection, to, keep);
    this.dialog = null;
    if (!sent) return;
    state.commit(sent.plan, { floorId: to, select: sent.refs });
    const { name } = state.committedFloor;
    this.say(t(keep ? "send.copied" : "send.moved", { floor: name }), false, state.plan);
  }

  /** Above all stairs that come up from the floor below. */
  private readonly openStairwells = (): void => {
    const { state } = this;
    const { floorBelow } = state;
    if (!floorBelow) return;
    let plan = state.plan;
    for (const piece of floorBelow.furniture) {
      plan = openAbove(plan, floorBelow.id, piece)?.plan ?? plan;
    }
    state.commit(plan);
  };

  private get isUpper(): boolean {
    return isUpper(this.state.plan, this.state.floorId);
  }

  private get groundKind(): GroundKind {
    return this.groundKinds[this.isUpper ? "upper" : "garden"];
  }

  private get gardenTool(): Tool {
    const { fenceType: type } = this;
    if (!type) return new GroundTool(this, this.groundKind);
    return isGate({ type }) ? new GateTool(this, type) : new FenceTool(this, type);
  }

  private chooseGround(kind: GroundKind): void {
    this.groundKinds = { ...this.groundKinds, [this.isUpper ? "upper" : "garden"]: kind };
    this.fenceType = null;
    this.state.select([]);
    this.useTool(this.gardenTool, "ground");
  }

  private chooseFence(type: string): void {
    this.fenceType = type;
    this.state.select([]);
    this.useTool(this.gardenTool, "ground");
  }

  setGate(fence: Furniture): void {
    const { state } = this;
    const set = insertGate(state.committedFloor, fence.id, fence.w / 2, gateFor(fence.type));
    if (set) state.commitFloor(set.floor, { select: [{ kind: "furniture", id: set.id }] });
  }

  private readonly addFenceAround = (): void => {
    const { state } = this;
    const type = this.fenceType;
    const fence = type && !isGate({ type }) ? type : FENCES[0]!.type;
    const added = fenceAround(state.committedFloor, fence);
    if (added) state.commitFloor(added.floor, { select: [] });
  };

  /** One tap for what most people want first: a lawn with some space on all sides. */
  private readonly addLawn = (): void => {
    const { state } = this;
    const box = floorGeometry(state.committedFloor).bounds;
    if (!box) return;
    const [x0, y0, x1, y1] = [box.minX - 5, box.minY - 5, box.maxX + 5, box.maxY + 5].map((v) =>
      Math.round(v),
    ) as [number, number, number, number];
    const corners: Point[] = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
    const { floor, id } = addGround(state.committedFloor, corners, GROUND_KINDS.lawn);
    state.commitFloor(floor, { select: [{ kind: "ground", id }] });
    // The canvas has to know about the lawn before it can show all of it.
    void this.updateComplete.then(() => this.canvas?.fit());
  };

  private chooseModel(own: OwnPiece): void {
    this.state.select([]);
    const tool = new FurnitureTool(this, OWN_MODEL, own);
    this.useTool(tool, "furniture");
    if (touchOnly()) this.putInTheMiddle(tool);
  }

  /** An own 3D model. Then somebody taps where it stands. */
  private async addModel(file: File): Promise<void> {
    if (this.busy || this.source || this.review) return;
    this.busy = t("picture.busy", { name: file.name });
    try {
      this.chooseModel(await bringModel(this.hass, file));
    } catch (error) {
      if (!(error instanceof ModelProblem)) console.warn("Exo Floor Planner:", error);
      this.say(error instanceof ModelProblem ? error.message : t("model.damaged"), true);
    } finally {
      this.busy = null;
    }
  }

  private chooseFurniture(type: string): void {
    if (isRun({ type })) {
      this.chooseFence(type);
      return;
    }
    this.state.select([]);
    const tool = new FurnitureTool(this, type);
    this.useTool(tool, "furniture");
    // Without a mouse there is nothing to follow.
    if (touchOnly()) this.putInTheMiddle(tool);
  }

  private putInTheMiddle(tool: Tool): void {
    const at = this.canvas?.middle;
    if (at) tool.tap?.({ at, tolerance: 0.3, alt: false, more: false, touch: true });
  }

  /** The user points at the place. The room of its area is offered as a quick way. */
  private chooseDevice(entityId: string): void {
    const { state } = this;
    const { rooms, grounds } = state.committedFloor;
    const area = areaOf(this.hass, entityId);
    const place = area && [...rooms, ...grounds].find((r) => r.area_id === area);
    const at = place && freeSpot(state.committedFloor, place.id);
    const suggestion = at
      ? { at, name: place.name || t("device.its_room"), floorId: state.floorId }
      : null;
    state.select([]);
    const tool = new DeviceTool(this, entityId, motionSensorOf(this.hass, entityId), suggestion);
    this.useTool(tool, "device");
    // Without a mouse there is nothing to follow. One can drag it from there.
    if (!touchOnly()) return;
    if (suggestion) tool.offer?.run();
    else this.putInTheMiddle(tool);
  }

  pickEntity(options: {
    title: string;
    area: string | null;
    filter: (id: string) => boolean;
    everything?: boolean;
  }): Promise<string | null> {
    return new Promise((resolve) => {
      this.dialog = { kind: "entity", ...options, done: resolve };
    });
  }

  placePiece(type: string): void {
    this.chooseFurniture(type);
  }

  showPiece(floorId: string, id: string): void {
    const { state } = this;
    state.showFloor(floorId);
    state.select([{ kind: "furniture", id }]);
    // The canvas has to know the floor before it can show all of it.
    void this.updateComplete.then(() => this.canvas?.fit());
  }

  swapPiece(id: string): void {
    this.dialog = { kind: "swap", id };
  }

  private closeDialog(): void {
    const { dialog } = this;
    this.dialog = null;
    if (dialog && "done" in dialog) dialog.done(null);
  }

  private answer<T>(done: (value: T) => void, value: T): void {
    this.dialog = null;
    done(value);
  }

  // -------------------------------------------------------------------------------------
  // Keyboard

  private readonly onTyping = (event: Event): void => {
    this.typing = event.type === "input" && isTyping(event.composedPath()[0]);
  };

  /** Not every browser leaves a field when one touches something else. */
  private readonly onPress = (event: Event): void => {
    if (this.typing && !isTyping(event.composedPath()[0])) this.takeTyped();
  };

  /** What somebody types right now counts as well. */
  private takeTyped(): void {
    finishTyping();
    this.typing = false;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const path = event.composedPath();
    const target = path[0] as HTMLElement;
    // Only while the editor has the focus, or nothing has it. Dialogs work on their own.
    if (this.dialog || this.source) return;
    if (target !== document.body && !path.includes(this)) return;
    // The fields of Home Assistant know what to do with their keys. Here, Backspace would delete the device.
    if (path.some((node) => (node as Element).localName === "ha-icon-picker")) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName ?? "");
    const command = event.ctrlKey || event.metaKey;
    if (typing && !(command && event.key.toLowerCase() === "s")) {
      // Home Assistant opens its own search with single letters.
      if (event.key.length === 1) event.stopPropagation();
      return;
    }
    // Enter and space press the button that has the focus.
    if (target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ")) return;
    if (this.handleKey(event, command)) {
      event.preventDefault();
      event.stopPropagation();
    } else if (event.key.length === 1 && !command) {
      event.stopPropagation();
    }
  };

  private handleKey(event: KeyboardEvent, command: boolean): boolean {
    const { state } = this;
    const key = event.key.toLowerCase();
    if (command) {
      const actions: Record<string, () => void> = {
        z: () => (event.shiftKey ? state.redo() : state.undo()),
        y: () => state.redo(),
        s: () => void this.save(),
        a: () => this.selectAll(),
        c: () => this.copy(),
        x: () => {
          this.copy();
          this.removeSelected();
        },
        v: () => this.paste(),
        d: () => duplicateSelection(state),
        g: () => (event.shiftKey ? ungroupSelection(state) : groupSelection(state)),
      };
      const action = actions[key];
      action?.();
      return action !== undefined;
    }
    if (this.tool.key?.(event)) return true;
    const arrows: Record<string, Point> = {
      arrowleft: [-1, 0],
      arrowright: [1, 0],
      arrowup: [0, -1],
      arrowdown: [0, 1],
    };
    const arrow = arrows[key];
    if (arrow) {
      this.nudge(arrow, event.shiftKey ? 0.1 : 0.01);
      return true;
    }
    if (event.altKey) return false;
    const tool = KEY_TOOLS[key];
    if (tool) {
      this.chooseTool(tool);
      return true;
    }
    switch (key) {
      case "escape":
        if (this.menuOpen) this.menuOpen = false;
        else if (!this.tool.cancel?.() && !(this.toolId === "select" && this.tool.rests)) {
          this.chooseTool("select");
        }
        return true;
      case "delete":
      case "backspace":
        this.removeSelected();
        return true;
      case "k":
        toggleLock(state);
        return true;
      case "t":
        if (this.saysLocked()) return true;
        turnSelection(state, event.shiftKey ? -90 : 90);
        return true;
      case "x":
        flipHinge(state);
        return true;
      case "y":
        flipSwing(state);
        return true;
      case "+":
      case "=":
        this.canvas?.zoomBy(1.3);
        return true;
      case "-":
        this.canvas?.zoomBy(1 / 1.3);
        return true;
      case "0":
        this.canvas?.fit();
        return true;
      case "?":
        this.dialog = { kind: "shortcuts" };
        return true;
      default:
        return false;
    }
  }

  private nudge(direction: Point, step: number): void {
    const { state } = this;
    if (state.selection.length === 0 || this.saysLocked()) return;
    const by: Point = [direction[0] * step, direction[1] * step];
    const free = freeOf(state.committedFloor, state.selection);
    const moved = moveItems(state.committedFloor, free, by);
    state.commitFloor(normalizeFloor(moved), { merge: "nudge" });
  }

  private selectAll(): void {
    const { floor } = this.state;
    if (this.toolId === "wiring") {
      this.useTool(this.wiringTool(null), "wiring");
      this.state.select(floor.wiring.map(({ id }): ItemRef => ({ kind: "wiring", id })));
      return;
    }
    const refs: ItemRef[] = [
      ...floor.rooms.map(({ id }): ItemRef => ({ kind: "room", id })),
      ...floor.walls.map(({ id }): ItemRef => ({ kind: "wall", id })),
      ...floor.grounds.map(({ id }): ItemRef => ({ kind: "ground", id })),
      ...floor.furniture.map(({ id }): ItemRef => ({ kind: "furniture", id })),
      ...floor.devices.map(({ id }): ItemRef => ({ kind: "device", id })),
    ];
    this.useTool(new SelectTool(this), "select");
    this.state.select(refs);
  }

  private copy(): void {
    const { state } = this;
    state.clipboard = copyItems(state.committedFloor, state.selection) ?? state.clipboard;
  }

  /** Under the mouse, or a little next to the original. Also on another floor. */
  private paste(): void {
    const { state } = this;
    const { clipboard } = state;
    if (!clipboard) return;
    const at = this.pointerAt ?? [clipboard.center[0] + 0.5, clipboard.center[1] + 0.5];
    const snapped: Point = [Math.round(at[0] * 20) / 20, Math.round(at[1] * 20) / 20];
    const { floor, refs } = pasteWired(state.plan, state.committedFloor, clipboard, snapped);
    if (refs.every((r) => r.kind === "wiring")) this.useTool(this.wiringTool(null), "wiring");
    else this.useTool(new SelectTool(this), "select");
    state.commitFloor(floor, { select: refs });
  }

  // -------------------------------------------------------------------------------------
  // Saving

  private say(text: string, bad = false, undo?: Plan): void {
    this.message = undo ? { text, bad, undo } : { text, bad };
    clearTimeout(this.messageTimer);
    this.messageTimer = setTimeout(
      () => {
        this.message = null;
      },
      bad ? 9000 : undo ? 6000 : 2500,
    );
  }

  /** The button on the plan is easy to hit, so its message has an "Undo". */
  private readonly deleteSelected = (): void => {
    const { state } = this;
    const name = selectionName(this);
    this.removeSelected();
    if (state.selection.length === 0) this.say(t("editor.deleted", { name }), false, state.plan);
    this.canvas?.focusPlan();
  };

  /** All that is not locked. */
  removeSelected(): void {
    const { state } = this;
    if (this.saysLocked()) return;
    deleteSelection(state);
    const count = state.selection.length;
    if (count > 0) this.say(t("editor.locked_stay", { count }), false, state.plan);
  }

  /** So that nobody wonders why nothing happens. */
  private saysLocked(): boolean {
    const locked = lockOf(this.state) === true;
    if (locked) this.say(t("editor.is_locked"));
    return locked;
  }

  /** Returns whether everything is saved now. */
  async save(): Promise<boolean> {
    if (this.saving || this.review) return false;
    this.takeTyped();
    this.state.preview(null);
    const { state } = this;
    const { plan } = state;
    this.saving = true;
    try {
      const summary = await this.client.save(this.planId, this.revision, plan);
      this.revision = summary.revision;
      state.markSaved(plan);
      this.keepDraft();
      this.say(t("editor.saved"));
      return !state.dirty;
    } catch (error) {
      const { code, message } = toApiError(error);
      if (code === "revision_conflict") return await this.solveConflict(plan);
      if (code === "not_found") {
        await this.saveAsNew(plan);
        this.say(t("conflict.gone"));
        return true;
      }
      if (code === "unauthorized") this.say(t("error.not_allowed"), true);
      else this.say(t("error.save", { message: message || code }), true);
      return false;
    } finally {
      this.saving = false;
    }
  }

  private async saveAsNew(plan: Plan): Promise<void> {
    const summary = await this.client.create(plan);
    removeDraft(this.planId);
    this.state.markSaved(this.state.plan);
    this.openPlan(summary.id);
  }

  private async solveConflict(mine: Plan): Promise<boolean> {
    const answer = await choose({
      title: t("conflict.title"),
      text: t("conflict.text"),
      choices: [
        { value: "theirs", label: t("conflict.theirs") },
        { value: "copy", label: t("conflict.copy") },
        { value: "mine", label: t("conflict.mine"), style: "main" },
      ],
    });
    if (!answer) return false;
    if (answer === "copy") {
      await this.saveAsNew({ ...mine, name: t("conflict.copy_name", { name: mine.name }) });
      return true;
    }
    const state = this.client.state;
    const newest =
      state.status === "ready" ? state.plans.find((p) => p.id === this.planId) : undefined;
    const theirs = await this.client.load(this.planId, newest?.revision ?? this.revision + 1);
    if (answer === "theirs") {
      removeDraft(this.planId);
      this.start(theirs.plan, theirs.revision, this.state.floorId);
      return true;
    }
    // Their version stays in the list of earlier versions.
    this.revision = theirs.revision;
    this.saving = false;
    return this.save();
  }

  /** Asks what to do with unsaved changes. Returns false to stay. */
  private async mayLeave(): Promise<boolean> {
    this.takeTyped();
    if (!this.state.dirty) return true;
    const answer = await choose({
      title: t("unsaved.title"),
      text: t("unsaved.text"),
      choices: [
        { value: "discard", label: t("unsaved.discard") },
        { value: "save", label: t("unsaved.save"), style: "main" },
      ],
    });
    if (answer === "save") return this.save();
    if (answer === "discard") {
      this.state.markSaved(this.state.plan);
      removeDraft(this.planId);
      return true;
    }
    return false;
  }

  private async close(): Promise<void> {
    if (await this.mayLeave()) {
      this.dispatchEvent(
        new CustomEvent("editor-closed", { detail: { floorId: this.state.floorId } }),
      );
    }
  }

  private openPlan(id: string | null): void {
    this.dispatchEvent(new CustomEvent("plan-chosen", { detail: { id } }));
  }

  // -------------------------------------------------------------------------------------
  // Files, versions and plans

  private exportPlan(): void {
    const { plan } = this.state;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `exo-floor-planner-${plan.name.replace(/[^\p{L}\p{N}]+/gu, "-") || "plan"}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  /** Tells what an import could not take over. */
  showLeft(names: readonly string[]): void {
    if (names.length > 0) this.dialog = { kind: "left", names };
  }

  private async importHome(file: File): Promise<void> {
    const { HomeError, openHome } = await import("../import/sweet-home.ts");
    try {
      const { plan, left } = await openHome(file, Object.values(this.hass?.areas ?? {}));
      if (!(await this.mayLeave())) return;
      const summary = await this.client.import(plan);
      this.openPlan(summary.id);
      this.say(t("import.done"));
      this.showLeft(left);
    } catch (error) {
      this.say(
        error instanceof HomeError
          ? t(error.key)
          : t("error.general", { message: toApiError(error).message }),
        true,
      );
    }
  }

  async importPlan(file: File): Promise<void> {
    if (isSweetHome(file)) return this.importHome(file);
    if (await isBackup(file)) {
      this.dialog = { kind: "backup", file };
      return;
    }
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      this.dialog = { kind: "problems", problems: [] };
      return;
    }
    const result = parsePlan(data);
    if (!result.ok) {
      this.dialog = { kind: "problems", problems: result.problems };
      return;
    }
    if (!(await this.mayLeave())) return;
    try {
      const summary = await this.client.import(data);
      this.openPlan(summary.id);
      this.say(t("import.done"));
    } catch (error) {
      this.say(t("error.general", { message: toApiError(error).message }), true);
    }
  }

  private onRestored({ ids, missingPictures }: { ids: string[]; missingPictures: number }): void {
    this.dialog = null;
    this.say(
      missingPictures > 0
        ? t("backup.done_missing", { count: missingPictures })
        : t("backup.done", { count: ids.length }),
      missingPictures > 0,
    );
    // The plan that is open changes by itself.
    if (ids[0] && !ids.includes(this.planId)) this.openPlan(ids[0]);
  }

  private async showVersions(): Promise<void> {
    try {
      this.dialog = { kind: "versions", versions: await this.client.versions(this.planId) };
    } catch (error) {
      this.say(t("error.general", { message: toApiError(error).message }), true);
    }
  }

  private async openVersion(revision: number): Promise<void> {
    this.dialog = null;
    try {
      const { plan } = await this.client.loadVersion(this.planId, revision);
      this.state.commit(keepRights(this.state.plan, plan), {
        select: [],
        floorId: plan.floors[0]!.id,
      });
    } catch (error) {
      this.say(t("error.general", { message: toApiError(error).message }), true);
    }
  }

  private async deletePlan(): Promise<void> {
    const ok = await confirm({
      title: t("menu.delete_plan"),
      text: t("menu.delete_plan_text", { name: this.state.plan.name }),
      confirm: t("menu.delete_plan_yes"),
      danger: true,
    });
    if (!ok) return;
    try {
      await this.client.remove(this.planId);
      this.state.markSaved(this.state.plan);
      removeDraft(this.planId);
      this.openPlan(null);
    } catch (error) {
      this.say(t("error.general", { message: toApiError(error).message }), true);
    }
  }

  // -------------------------------------------------------------------------------------
  // Floors

  private async addFloor(): Promise<void> {
    const { plan, floor } = this.state;
    const answer = await choose({
      title: t("editor.add_floor"),
      text: "",
      choices: [
        { value: "copy", label: t("floor.copy", { name: floor.name }) },
        { value: "empty", label: t("floor.empty"), style: "main" },
      ],
    });
    if (!answer) return;
    const added = addFloor(
      plan,
      answer === "copy"
        ? t("floor.copy_name", { name: floor.name })
        : t("floor.new_name", { number: plan.floors.length + 1 }),
      answer === "copy" ? { copyFrom: floor.id } : { above: floor.id },
    );
    this.state.commit(added.plan, { select: [], floorId: added.id });
    this.settingsOpen = true;
  }

  // -------------------------------------------------------------------------------------
  // Background picture

  private updatePicture(): void {
    const { image_id } = this.state.floor.background;
    const local = image_id && this.review?.picture(image_id);
    if (local) {
      this.picture = local;
      this.pictureFailed = false;
      return;
    }
    if (!image_id) {
      this.picture = null;
      this.pictureFailed = false;
      return;
    }
    if (this.picture?.id === image_id) return;
    this.pictureFailed = false;
    loadPicture(this.hass, image_id)
      .then((picture) => {
        if (this.state.floor.background.image_id === picture.id) this.picture = picture;
        return picture;
      })
      .catch(() => {
        this.pictureFailed = true;
      });
  }

  private setBackground(patch: Partial<Background>, merge?: string): void {
    const floor = this.state.committedFloor;
    this.state.commitFloor(
      { ...floor, background: { ...floor.background, ...patch } },
      merge ? { merge: `background.${merge}` } : {},
    );
  }

  private readonly onFileChosen = (event: Event): void => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (file) void this.importFile(file);
  };

  private readonly onDrop = (event: DragEvent): void => {
    const file = event.dataTransfer?.files[0];
    if (!file) return;
    event.preventDefault();
    if (isModelFile(file)) void this.addModel(file);
    else if (/\.(json|zip|sh3[dx])$/i.test(file.name)) void this.importPlan(file);
    else void this.importFile(file);
  };

  /** A floor plan in any format: a drawing to read, or a picture to draw on top of. */
  async importFile(file: File): Promise<void> {
    if (this.busy || this.source || this.review) return;
    this.busy = t("picture.busy", { name: file.name });
    try {
      if (file.size > MAX_FILE_MB * 1024 * 1024) throw new ImportError("error_large");
      const kind = await fileKind(file);
      if (kind === "pdf") await this.openPdf(file);
      else if (kind === "dxf") await this.openDxf(file);
      else await this.addPicture(await readPicture(file, kind));
    } catch (error) {
      const key = error instanceof ImportError ? error.key : "error_damaged";
      if (!(error instanceof ImportError)) console.warn("Exo Floor Planner: import failed.", error);
      if (key !== "error_cancelled") this.say(t(`picture.${key}`, { max: MAX_FILE_MB }), true);
      this.closeSource();
    } finally {
      this.busy = null;
    }
  }

  private async openDxf(file: File): Promise<void> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    this.reader = new DrawingReader();
    const analysis = await this.reader.ask("dxf", bytes, (done) => {
      this.busy = `${t("picture.busy", { name: file.name })} ${Math.round(done * 100)} %`;
    });
    this.source = { name: file.name, reader: this.reader, analysis, pdf: null, page: 1 };
  }

  private async openPdf(file: File): Promise<void> {
    // pdf.js is large. It is only loaded now.
    const { PdfFile } = await import("../import/pdf.ts");
    const pdf = await PdfFile.open(
      file,
      (wrong) =>
        new Promise((resolve) => {
          this.dialog = { kind: "password", wrong, done: resolve };
        }),
    );
    if (!pdf) return;
    let keep = false;
    try {
      const page = pdf.pages > 1 ? await this.choosePage(pdf) : 1;
      if (page === null) return;
      const lines = await pdf.lines(page);
      this.reader = new DrawingReader();
      const analysis = await this.reader.ask("pdf", lines);
      if (lines.images > 0 && analysis.parts.length === 0) {
        this.closeSource();
        const use = await choose({
          title: t("picture.scan_title"),
          text: t("picture.scan_text"),
          choices: [{ value: "use", label: t("picture.scan_use"), style: "main" }],
        });
        if (use) await this.addPicture(await pdf.picture(page));
        return;
      }
      if (lines.shapes.length === 0) throw new ImportError("error_empty");
      this.source = { name: file.name, reader: this.reader, analysis, pdf, page };
      keep = true;
    } finally {
      if (!keep) pdf.close();
    }
  }

  /** Forgets the file. Nothing of it stays in memory. */
  private readonly closeSource = (): void => {
    this.reader?.close();
    this.reader = null;
    this.source?.pdf?.close();
    this.source = null;
  };

  private async addPicture(
    picture: PreparedPicture | null,
    metresPerPixel: number | null = null,
  ): Promise<void> {
    if (!picture) return;
    this.busy = t("picture.upload");
    try {
      const { image_id, width, height } = await uploadPicture(this.hass, picture.blob);
      this.placePicture(image_id, width, height, metresPerPixel);
    } catch (error) {
      this.say(t("picture.error_upload", { message: toApiError(error).message }), true);
    }
  }

  private choosePage(pdf: PdfFile): Promise<number | null> {
    // Enough to choose from. Nobody has a plan with more floors than this.
    const count = Math.min(pdf.pages, 60);
    const previews: (string | null)[] = Array.from({ length: count }, () => null);
    return new Promise((resolve) => {
      const show = (): void => {
        this.dialog = { kind: "pages", pages: [...previews], done: resolve };
      };
      show();
      const draw = async (): Promise<void> => {
        for (let i = 0; i < count; i++) {
          if (this.dialog?.kind !== "pages") return;
          const canvas = await pdf.draw(i + 1, 280);
          // It can be closed by now.
          if ((this.dialog as Dialog | null)?.kind !== "pages") return;
          previews[i] = canvas.toDataURL("image/jpeg", 0.8);
          show();
        }
      };
      draw().catch(() => undefined);
    });
  }

  /**
   * Puts a new picture in the middle. When nobody knows its scale, it gets about as large as a
   * house, and the user is asked.
   */
  private placePicture(
    image_id: string,
    width: number,
    height: number,
    metresPerPixel: number | null,
  ): void {
    const floor = this.state.committedFloor;
    const box = boundsOf(floor.rooms.flatMap((r) => r.points));
    const center: Point = box
      ? [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2]
      : (this.canvas?.middle ?? [0, 0]);
    const scale = metresPerPixel ?? 14 / Math.max(width, height);
    this.setBackground({
      image_id,
      scale,
      x: center[0] - (width * scale) / 2,
      y: center[1] - (height * scale) / 2,
      rotation: 0,
      opacity: 0.6,
    });
    this.state.set({ showPicture: true });
    if (metresPerPixel === null) this.startScale();
    void this.updateComplete.then(() => this.canvas?.fit());
  }

  private startScale(): void {
    this.state.set({ showPicture: true });
    this.useTool(
      new ScaleTool(this, (a, b) => {
        this.dialog = { kind: "scale", a, b };
      }),
      "picture",
    );
  }

  private applyScale(a: Point, b: Point, value: string): void {
    const distance = readMetres(value);
    if (!distance || distance <= 0) return;
    this.dialog = null;
    this.useTool(new SelectTool(this), "picture");
    this.setBackground(scaleBackground(this.state.committedFloor.background, a, b, distance));
    void this.updateComplete.then(() => this.canvas?.fit());
  }

  private turnPicture(degrees: number): void {
    const { picture } = this;
    if (!picture) return;
    const { background } = this.state.committedFloor;
    const middle = backgroundCenter(background, picture.width, picture.height);
    this.setBackground(rotateBackground(background, degrees, middle), "rotation");
  }

  // -------------------------------------------------------------------------------------
  // Import: from what the user chose to the check, and into the plan

  private async onImportChosen({ detail: choice }: CustomEvent<ImportChoice>): Promise<void> {
    const { source } = this;
    if (!source || this.busy) return;
    this.busy = t("picture.busy", { name: source.name });
    try {
      if (choice.kind === "trace") {
        const { picture, scale } = await this.traceable(choice);
        this.closeSource();
        await this.addPicture(picture, choice.sizeIsRight ? scale : null);
        return;
      }
      const review = await Review.begin(choice, this.state, this.hass);
      this.closeSource();
      this.review = review;
      this.edit(review.state);
      this.settingsOpen = true;
      void this.updateComplete.then(() => this.canvas?.fit(false));
    } catch (error) {
      console.warn("Exo Floor Planner: import failed.", error);
      this.say(t("error.general", { message: toApiError(error).message }), true);
    } finally {
      this.busy = null;
    }
  }

  /** A page of a PDF looks best as it is. Everything else is drawn from its lines. */
  private async traceable(
    choice: ImportChoice,
  ): Promise<{ picture: PreparedPicture; scale: number }> {
    const { drawing, metresPerUnit: k, roles, turn } = choice;
    const { pdf, page } = this.source!;
    if (pdf && turn === 0) {
      const picture = await pdf.picture(page);
      return { picture, scale: ((await pdf.width(page)) * k) / picture.width };
    }
    const { maxX, maxY } = drawing.bounds;
    const { canvas, metresPerPixel } = renderDrawing(drawing, {
      view: { minX: 0, minY: 0, maxX: maxX * k, maxY: maxY * k },
      place: ([x, y]) => [x * k, y * k],
      metresPerUnit: k,
      roles,
      look: "paper",
    });
    return { picture: await canvasToPicture(canvas, false), scale: metresPerPixel };
  }

  private endReview(): void {
    const { review } = this;
    if (!review) return;
    this.review = null;
    review.close();
    this.settingsOpen = false;
    this.edit(review.main);
  }

  private async stopReview(): Promise<void> {
    if (await Review.mayStop()) this.endReview();
  }

  /** The whole import is one step that can be undone. */
  private async acceptReview(): Promise<void> {
    const { review } = this;
    if (!review || this.busy) return;
    const count = review.openCount;
    if (count > 0) {
      const ok = await confirm({
        title: t("review.open_title"),
        text: t("review.open_text", { count }),
        confirm: t("review.open_yes"),
      });
      if (!ok) return;
    }
    this.busy = t("picture.upload");
    try {
      const plan = await review.finish();
      const { floorId } = review.state;
      if (review.newPlan) {
        const summary = await this.client.create(plan);
        // Unsaved work on the other plan waits as a draft.
        this.keepDraft();
        this.endReview();
        this.openPlan(summary.id);
        this.say(t("import.done"));
      } else {
        this.endReview();
        this.state.commit(plan, { select: [], floorId });
        this.say(t("review.done"));
      }
      void this.updateComplete.then(() => this.canvas?.fit(false));
    } catch (error) {
      this.say(t("error.general", { message: toApiError(error).message }), true);
    } finally {
      this.busy = null;
    }
  }

  showCheck(check: Check): void {
    this.useTool(new SelectTool(this), "select");
    this.canvas?.show(check.at);
    // A room without a name: its field is what is needed now.
    if (check.ref && check.kind !== "names") this.state.select([check.ref]);
  }

  divideRoom(roomId: string): void {
    this.useTool(
      new DivideTool(this, roomId, (floor, newId) => {
        this.useTool(new SelectTool(this), "select");
        const named = this.review?.nameParts(floor, [roomId, newId]) ?? floor;
        this.state.commitFloor(named, {
          select: this.review ? [] : [{ kind: "room", id: newId }],
        });
      }),
      "select",
    );
  }

  copyLook(room: Room): void {
    this.state.select([]);
    this.useTool(new LookTool(this, room), "select");
  }

  selectRooms(): void {
    const rooms = this.state.selection.filter((r) => r.kind === "room");
    // The old tool takes its selection along.
    this.useTool(new SelectRoomsTool(this), "select");
    this.state.select(rooms);
  }

  get choosesRooms(): boolean {
    return this.tool instanceof SelectRoomsTool;
  }

  selectMore(): void {
    this.keepSelection(new SelectMoreTool(this));
  }

  get choosesMore(): boolean {
    return this.tool instanceof SelectMoreTool;
  }

  /** The old tool takes its selection along. */
  private keepSelection(tool: Tool): void {
    const { selection } = this.state;
    this.useTool(tool, "select");
    this.state.select(selection);
  }

  mergeSelectedRooms(): void {
    const { state } = this;
    const merged = mergeRooms(
      state.committedFloor,
      state.selection.map((r) => r.id),
    );
    if (merged) state.commitFloor(merged);
    else this.say(t("rooms.merge_failed"), true);
  }

  findRooms(): void {
    const { state } = this;
    const { floor, added } = roomsFromWalls(state.committedFloor);
    if (floor !== state.committedFloor) state.commitFloor(this.review?.name(floor) ?? floor);
    this.say(added.length ? t("rooms.found", { count: added.length }) : t("rooms.none_found"));
  }

  moveFloor(): void {
    this.state.select([]);
    this.state.set({ showBelow: true });
    this.useTool(new MoveFloorTool(this), "select");
  }

  // -------------------------------------------------------------------------------------
  // Rendering

  override render(): TemplateResult {
    const { state, compact } = this;
    const panel = this.renderPanel();
    return html`<div class=${compact ? "editor compact" : "editor"}>
        ${this.renderHeader()}
        <nav class="tools" aria-label=${t("editor.tools")}>
          ${this.tools.map(
            (id) =>
              html`<button
                type="button"
                aria-pressed=${id === this.toolId}
                @click=${() => this.chooseTool(id)}
              >
                ${icon(id === "ground" && this.isUpper ? "balcony" : id)}<span
                  >${t(id === "ground" && this.isUpper ? "tool.balcony" : `tool.${id}`)}</span
                >
              </button>`,
          )}
        </nav>
        <main
          class=${this.preview === "on" ? "split" : ""}
          @dragover=${(event: DragEvent) => event.preventDefault()}
          @drop=${this.onDrop}
          @pointermove=${this.onPointerMove}
        >
          <exo-floor-planner-editor-canvas
            .hass=${this.hass}
            .editor=${state}
            .plan=${state.plan}
            .floor=${state.floor}
            .tool=${this.tool}
            .wiring=${this.toolId === "wiring" ? { target: this.linking } : null}
            .picture=${this.picture}
            .pictureOnTop=${this.review !== null}
            .marks=${this.review?.marks ?? []}
            .dark=${this.dark}
            .deleteLabel=${state.selection.length > 0 ? deleteLabel(this) : ""}
            .duplicateLabel=${duplicateLabel(this)}
            .lockLabel=${lockLabel(this)}
            .locked=${lockOf(state) === true}
            @locking-selected=${() => toggleLock(state)}
            @delete-selected=${this.deleteSelected}
            @duplicate-selected=${() => duplicateSelection(state)}
          ></exo-floor-planner-editor-canvas>
          ${
            this.preview === "on"
              ? html`<exo-floor-planner-view-3d
                  preview
                  .hass=${this.previewHass()}
                  .plan=${state.plan}
                  .floor=${state.committedFloor}
                  .dark=${this.dark}
                  .theme=${state.plan.theme}
                  .accent=${state.plan.accent}
                  .daytime=${state.plan.daytime}
                  .roofLooks=${this.roofLooks}
                  @view-failed=${this.stopPreview}
                ></exo-floor-planner-view-3d>`
              : nothing
          }
          ${this.renderFloors()}
          <p class="hint">
            ${this.tool.hint}
            ${
              this.tool.offer
                ? html`<button @click=${() => this.tool.offer?.run()}>
                    ${this.tool.offer.label}
                  </button>`
                : nothing
            }
          </p>
          ${
            this.busy
              ? html`<div class="busy" role="status">
                  <span class="spinner"></span>${this.busy}
                  ${
                    this.reader && !this.source
                      ? button(t("picture.cancel"), this.closeSource)
                      : nothing
                  }
                </div>`
              : nothing
          }
          ${
            this.message
              ? html`<p class=${this.message.bad ? "message bad" : "message"} role="status">
                  ${this.message.text}
                  ${
                    this.message.undo
                      ? html`<button
                          type="button"
                          @click=${() => {
                            this.message = null;
                            state.undo();
                          }}
                        >
                          ${t("editor.undo")}
                        </button>`
                      : nothing
                  }
                </p>`
              : nothing
          }
        </main>
        ${
          panel
            ? html`<aside class=${this.list ? "with-list" : ""} aria-label=${t("editor.panel")}>
                ${
                  compact
                    ? html`<button
                        type="button"
                        class="icon-button hide"
                        aria-label=${t("editor.hide_panel")}
                        @click=${this.hidePanel}
                      >
                        ${icon("close")}
                      </button>`
                    : nothing
                }
                <div class="panel">${panel}</div>
              </aside>`
            : nothing
        }
      </div>
      ${
        this.source
          ? html`<exo-floor-planner-import
              .hass=${this.hass}
              .source=${this.source}
              .plan=${state.plan}
              .firstFloor=${state.floorId}
              .dark=${this.dark}
              .compact=${compact}
              @import-closed=${this.closeSource}
              @import-chosen=${this.onImportChosen}
            ></exo-floor-planner-import>`
          : nothing
      }
      ${this.renderDialog()}
      <input
        id="picture-file"
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp,application/pdf,.pdf,.dxf,.dwg"
        @change=${this.onFileChosen}
      />
      <input
        id="model-file"
        type="file"
        hidden
        accept=".glb,model/gltf-binary"
        @change=${(event: Event) => {
          const input = event.target as HTMLInputElement;
          const file = input.files?.[0];
          input.value = "";
          if (file) void this.addModel(file);
        }}
      />
      <input
        id="plan-file"
        type="file"
        hidden
        accept="application/json,application/zip,.json,.zip,.sh3d,.sh3x"
        @change=${(event: Event) => {
          const input = event.target as HTMLInputElement;
          const file = input.files?.[0];
          input.value = "";
          if (file) void this.importPlan(file);
        }}
      />`;
  }

  private onPointerMove(event: PointerEvent): void {
    this.pointerAt = event.pointerType === "mouse" ? (this.canvas?.planPoint(event) ?? null) : null;
  }

  showRoof(): void {
    this.roofLooks += 1;
    if (this.preview === "off") void this.togglePreview();
  }

  async choosePicture(): Promise<string | null> {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    const file = await new Promise<File | null>((resolve) => {
      input.addEventListener("change", () => resolve(input.files?.[0] ?? null));
      input.addEventListener("cancel", () => resolve(null));
      input.click();
    });
    if (!file) return null;
    this.busy = t("picture.upload");
    try {
      // Larger ones only take longer: the screen on the plan is small.
      const { blob } = await preparePicture(file, file.type !== "image/png", 1024);
      return (await uploadPicture(this.hass, blob)).image_id;
    } catch (error) {
      this.say(t("picture.error_upload", { message: toApiError(error).message }), true);
      return null;
    } finally {
      this.busy = null;
    }
  }

  chooseImport(): void {
    this.openFile("picture-file");
  }

  private openFile(id: "picture-file" | "plan-file" | "model-file"): void {
    this.renderRoot.querySelector<HTMLInputElement>(`#${id}`)?.click();
  }

  private renderHeader(): TemplateResult {
    const { state } = this;
    const iconButton = (
      name: Parameters<typeof icon>[0],
      label: string,
      click: () => void,
      options: { disabled?: boolean; pressed?: boolean } = {},
    ): TemplateResult =>
      html`<button
        type="button"
        class="icon-button"
        title=${label}
        aria-label=${label}
        aria-pressed=${options.pressed ?? nothing}
        ?disabled=${options.disabled ?? false}
        @click=${click}
      >
        ${icon(name)}
      </button>`;
    const { review } = this;
    return html`<header>
      ${
        review
          ? iconButton("close", t("review.cancel"), () => void this.stopReview())
          : iconButton("close", t("editor.close"), () => void this.close())
      }
      <h1>${review ? t("review.title") : state.plan.name}</h1>
      ${iconButton("undo", t("editor.undo"), () => state.undo(), { disabled: !state.canUndo })}
      ${iconButton("redo", t("editor.redo"), () => state.redo(), { disabled: !state.canRedo })}
      ${
        // On a phone, the name of the plan needs the space. The menu has it as well.
        this.compact
          ? nothing
          : iconButton("snap", t("editor.snap"), this.toggleSnapping, { pressed: state.snapping })
      }
      <button
        type="button"
        class="icon-button letters"
        title=${t("editor.preview")}
        aria-label=${t("editor.preview")}
        aria-pressed=${this.preview !== "off"}
        aria-busy=${this.preview === "loading"}
        @click=${this.togglePreview}
      >
        3D
      </button>
      <div class="menu-anchor" ?hidden=${review !== null}>
        <button
          type="button"
          class="button options"
          title=${t("editor.more")}
          aria-label=${t("editor.more")}
          aria-haspopup="menu"
          aria-expanded=${this.menuOpen}
          @click=${() => {
            this.menuOpen = !this.menuOpen;
          }}
        >
          ${icon("settings")}<span>${t("editor.more")}</span>${icon("opens")}
        </button>
        ${this.menuOpen ? this.renderMenu() : nothing}
      </div>
      ${
        review
          ? button(t("review.accept"), () => void this.acceptReview(), {
              look: "main",
              disabled: this.busy !== null,
            })
          : this.renderSave()
      }
    </header>`;
  }

  private readonly toggleSnapping = (): void => {
    this.state.set({ snapping: !this.state.snapping });
  };

  private renderSave(): TemplateResult {
    const isNew = this.state.dirty || this.typing;
    return button(
      this.saving ? t("editor.saving") : t(isNew ? "editor.save" : "editor.saved"),
      () => void this.save(),
      { look: "main", disabled: this.saving || !isNew },
    );
  }

  private renderMenu(): TemplateResult {
    const { state } = this;
    const isAdmin = this.hass.user?.is_admin === true;
    const entry = (
      name: Parameters<typeof icon>[0],
      key: EditorTextKey,
      action: () => void,
      look = "",
    ): TemplateResult =>
      html`<button
        type="button"
        role="menuitem"
        class=${look}
        @click=${() => {
          this.menuOpen = false;
          action();
        }}
      >
        ${icon(name)}<span>${t(key)}</span>
      </button>`;
    return html`<div
        class="backdrop"
        @click=${() => {
          this.menuOpen = false;
        }}
      ></div>
      <div class="menu" role="menu">
        ${
          this.compact
            ? entry(state.snapping ? "check" : "snap", "editor.snap", this.toggleSnapping)
            : nothing
        }
        ${entry("home", "menu.home", () => void this.showHome())}
        <button
          type="button"
          role="menuitemcheckbox"
          class="toggle"
          aria-checked=${this.menus.isModern}
          @click=${() => chooseMenus(this.menus.isModern ? "classic" : "modern")}
        >
          ${icon("menus")}<span>${t("menu.modern")}</span>
        </button>
        <div class="accent">
          ${colorField({
            label: t("menu.accent"),
            value: chosenAccent(),
            standard: "#009ac7",
            standardPaint: "var(--primary-color, #009ac7)",
            standardLabel: t("menu.accent_usual"),
            palette: ACCENTS,
            used: [],
            change: (color) => {
              chooseAccent(color);
              this.requestUpdate();
            },
          })}
        </div>
        <label class="pick">
          ${icon("language")}<span>${text("language.title")}</span>
          <select
            @change=${({ target }: Event) => {
              const { value } = target as HTMLSelectElement;
              const found = languageChoices().find(([name]) => name === value);
              void chooseLanguage(found?.[0] ?? null);
            }}
          >
            ${[["", text("language.auto")] as const, ...languageChoices()].map(
              ([value, name]) =>
                html`<option value=${value} ?selected=${value === (chosenLanguage() ?? "")}>
                  ${name}
                </option>`,
            )}
          </select>
        </label>
        <hr />
        ${entry("versions", "menu.versions", () => void this.showVersions())}
        ${
          isAdmin
            ? entry("backup", "menu.backup", () => {
                this.dialog = { kind: "backup", file: null };
              })
            : nothing
        }
        ${entry("export", "menu.export", () => this.exportPlan())}
        ${isAdmin ? entry("import", "menu.import", () => this.openFile("plan-file")) : nothing}
        <hr />
        ${entry("keyboard", "menu.shortcuts", () => {
          this.dialog = { kind: "shortcuts" };
        })}
        ${entry("about", "menu.about", () => void this.showAbout())}
        ${
          isAdmin
            ? html`<hr />
                ${entry("delete", "menu.delete_plan", () => void this.deletePlan(), "danger")}`
            : nothing
        }
      </div>`;
  }

  private renderFloors(): TemplateResult {
    const { state } = this;
    return html`<div class="floors" role="group" aria-label=${t("editor.floors")}>
      ${state.plan.floors.map(
        (f) =>
          html`<button
            type="button"
            class="floor"
            aria-pressed=${f.id === state.floorId}
            @click=${() => {
              if (f.id === state.floorId) this.showSettings();
              else state.showFloor(f.id);
            }}
          >
            ${f.name || "–"}
          </button>`,
      )}
      <button
        type="button"
        class="icon-button"
        title=${t("editor.add_floor")}
        aria-label=${t("editor.add_floor")}
        @click=${() => void this.addFloor()}
      >
        ${icon("addFloor")}
      </button>
      ${
        this.compact
          ? html`<button
              type="button"
              class="icon-button"
              title=${t("editor.settings")}
              aria-label=${t("editor.settings")}
              @click=${this.showSettings}
            >
              ${icon("settings")}
            </button>`
          : nothing
      }
    </div>`;
  }

  private readonly showSettings = (): void => {
    this.chooseTool("select");
    this.state.select([]);
    this.settingsOpen = true;
  };

  private async showAbout(): Promise<void> {
    this.dialog = { kind: "about", installed: null };
    const installed = await installedVersion(this.hass);
    if (this.dialog?.kind === "about") this.dialog = { kind: "about", installed };
  }

  /** What belongs to the whole home, below the settings of the floor. */
  private async showHome(): Promise<void> {
    this.showSettings();
    await this.updateComplete;
    this.renderRoot.querySelector("#home-settings")?.scrollIntoView({ block: "start" });
  }

  private readonly hidePanel = (): void => {
    this.settingsOpen = false;
    this.chooseTool("select");
    this.state.select([]);
  };

  /** Null when there is nothing to show. On a phone, the plan then gets all the space. */
  private renderPanel(): TemplateResult | null {
    const { state, tool, toolId, compact } = this;
    if (tool instanceof LookTool) return this.renderCopyLook(tool);
    if (toolId === "wiring") return renderWiringPanel(this);
    const selected = state.selection.length > 0 || this.choosesMore ? renderInspector(this) : null;
    switch (toolId) {
      case "opening":
        return html`${this.renderOpeningTypes()} ${selected ?? nothing}`;
      case "ground":
        return html`${this.renderGroundKinds()} ${selected ?? nothing}`;
      case "furniture":
        return (
          selected ??
          html`<exo-floor-planner-catalog
            class="list"
            .chosen=${
              this.tool instanceof FurnitureTool
                ? (this.tool.own.model?.id ?? this.tool.type)
                : null
            }
            .own=${ownModels(state.plan.floors)}
            @own-model-wanted=${() => this.openFile("model-file")}
            @own-model-picked=${(event: CustomEvent<{ piece: Furniture }>) =>
              this.chooseModel(sameModel(event.detail.piece))}
            .dark=${this.dark}
            .query=${this.furnitureQuery}
            @query-changed=${(event: CustomEvent<{ query: string }>) => {
              this.furnitureQuery = event.detail.query;
              void this.scrollPanel(0);
            }}
            @piece-picked=${(event: CustomEvent<{ type: string }>) =>
              this.chooseFurniture(event.detail.type)}
          ></exo-floor-planner-catalog>`
        );
      case "device":
        return (
          selected ??
          html`${this.renderPlannedKinds()}<exo-floor-planner-entity-list
              class="list"
              .hass=${this.hass}
              .placed=${this.placedEntities}
              filters
              ?compact=${compact}
              .search=${this.deviceSearch}
              @search-changed=${(event: CustomEvent<{ search: DeviceSearch }>) => {
                this.deviceSearch = event.detail.search;
                void this.scrollPanel(0);
              }}
              @entity-picked=${(event: CustomEvent<{ entityId: string }>) =>
                this.chooseDevice(event.detail.entityId)}
            ></exo-floor-planner-entity-list>`
        );
      case "picture":
        return this.renderPicturePanel();
      case "room":
      case "wall":
        return selected ?? (compact ? null : renderInspector(this));
      case "select":
        if (selected) return selected;
        if (compact && !this.settingsOpen) return null;
        return this.review?.render(this) ?? renderInspector(this);
    }
  }

  private renderCopyLook(tool: LookTool): TemplateResult {
    const take = (part: "floor" | "walls", label: string): TemplateResult =>
      checkField({
        label,
        value: tool[part],
        change: (value) => {
          tool[part] = value;
          this.redraw();
        },
      });
    return html`<h2>${t("look.title")}</h2>
      <p class="help">${t("look.help", { name: tool.name })}</p>
      ${take("floor", t("look.floor"))} ${take("walls", t("look.walls"))}
      <div class="buttons">${button(t("editor.done"), () => this.done(), { look: "main" })}</div>`;
  }

  /** For things that somebody only thinks about buying. */
  private renderPlannedKinds(): TemplateResult {
    const content = html`<p class="help">${t("planned.list_help")}</p>
      <div class="wiring-kinds">
        ${PLANNED_KINDS.map((kind) => {
          const id = plannedId(kind);
          return html`<button type="button" @click=${() => this.chooseDevice(id)}>
            ${iconPath(entityIconPath(id))}<span>${t(`planned.${kind}`)}</span>
          </button>`;
        })}
      </div>`;
    return section("planned", t("planned.title"), content, { icon: "camera" });
  }

  private get placedEntities(): ReadonlySet<string> {
    return entitiesOnPlan(this.state.plan);
  }

  private renderOpeningTypes(): TemplateResult {
    return html`<div class="types" role="radiogroup" aria-label=${t("door.type")}>
        ${[...OPENING_TYPES, "hole" as const].map(
          (type) =>
            html`<button
              type="button"
              role="radio"
              aria-checked=${type === this.openingType}
              @click=${() => this.chooseOpening(type)}
            >
              ${t(type === "hole" ? "hole.title" : `type.${type}`)}
            </button>`,
        )}
      </div>
      ${this.openingType === "hole" && this.state.selection.length === 0 ? this.renderHoleHelp() : nothing}`;
  }

  private renderHoleHelp(): TemplateResult {
    const { floorBelow, floor } = this.state;
    const closed =
      floorBelow?.furniture.filter((f) => isStairs(f) && !isOpen(floor, stairwell(f))) ?? [];
    return html`<p class="help">${t("hole.help")}</p>
      ${
        closed.length > 0
          ? html`<div class="buttons">
              ${button(t("hole.above_stairs", { floor: floorBelow!.name }), this.openStairwells, {
                icon: "stairs",
                look: "main",
              })}
            </div>`
          : nothing
      }`;
  }

  private renderGroundKinds(): TemplateResult {
    const { isUpper } = this;
    return html`${
      this.state.floor.grounds.length === 0
        ? html`<p class="help">${t(isUpper ? "balcony.help" : "ground.help")}</p>
            ${
              !isUpper && floorGeometry(this.state.floor).bounds
                ? html`<div class="buttons">
                    ${button(t("ground.around"), this.addLawn, { look: "main" })}
                  </div>`
                : nothing
            }`
        : nothing
    }
    ${groundKinds(this.fenceType ? null : this.groundKind, (kind) => this.chooseGround(kind), isUpper)}
    ${this.renderFences(
      t("fence.title"),
      FENCES,
      !isUpper && this.state.floor.grounds.length > 0
        ? html`<div class="buttons">
            ${button(t("fence.around"), this.addFenceAround, { icon: "ground" })}
          </div>`
        : nothing,
    )}
    ${this.renderFences(t("fence.gates"), GATES)}`;
  }

  private renderFences(
    title: string,
    types: readonly FurnitureType[],
    more: TemplateResult | typeof nothing = nothing,
  ): TemplateResult {
    return html`<h3>${title}</h3>
      ${more}
      <div class="fences" role="radiogroup" aria-label=${title}>
        ${types.map(
          (f) =>
            html`<button
              type="button"
              role="radio"
              aria-checked=${f.type === this.fenceType}
              @click=${() => this.chooseFence(f.type)}
            >
              ${piecePicture(f, this.dark)}<span>${pieceName(f.type)}</span>
            </button>`,
        )}
      </div>`;
  }

  private renderPicturePanel(): TemplateResult {
    const { state } = this;
    const { background } = state.floor;
    const add = (label: string, look = ""): TemplateResult =>
      button(label, () => this.openFile("picture-file"), { icon: "picture", look });
    if (!background.image_id) {
      return html`<h2>${t("picture.import_title")}</h2>
        <p class="help">${t("picture.add_help")}</p>
        <div class="buttons">${add(t("picture.add"), "main")}</div>`;
    }
    return html`
      <h2>${t("picture.title")}</h2>
      ${this.pictureFailed ? html`<p class="help bad">${t("picture.missing")}</p>` : nothing}
      <p class="help">${t("picture.scale_help")}</p>
      <div class="buttons">
        ${button(t("picture.scale"), () => this.startScale(), { look: "main" })}
        ${button(t("picture.move"), () => this.useTool(new PictureTool(this), "picture"))}
      </div>
      ${checkField({
        label: t("picture.show"),
        value: state.showPicture,
        change: (showPicture) => state.set({ showPicture }),
      })}
      <label class="field">
        <span>${t("picture.opacity")}</span>
        <input
          type="range"
          min="0.05"
          max="1"
          step="0.05"
          .value=${String(background.opacity)}
          @input=${(event: Event) =>
            this.setBackground(
              { opacity: Number((event.target as HTMLInputElement).value) },
              "opacity",
            )}
        />
      </label>
      ${numberField({
        label: t("picture.rotation"),
        value: background.rotation,
        unit: "°",
        digits: 2,
        min: -360,
        max: 360,
        change: (degrees) => this.turnPicture(degrees - background.rotation),
      })}
      <div class="buttons">
        ${button(t("picture.turn"), () => this.turnPicture(90), { icon: "turn" })}
        ${add(t("picture.replace"))}
        ${button(t("picture.remove"), () => this.setBackground({ image_id: null }), {
          icon: "delete",
          look: "danger",
        })}
      </div>
    `;
  }

  // -------------------------------------------------------------------------------------
  // Dialogs

  private renderDialog(): TemplateResult | typeof nothing {
    const { dialog } = this;
    if (!dialog) return nothing;
    const frame = (heading: string, content: TemplateResult): TemplateResult =>
      html`<exo-floor-planner-dialog .heading=${heading} @dialog-closed=${this.closeDialog}>
        <div class="dialog">${content}</div>
      </exo-floor-planner-dialog>`;
    switch (dialog.kind) {
      case "backup":
        return html`<exo-floor-planner-backup
          .hass=${this.hass}
          .file=${dialog.file}
          .count=${this.client.state.status === "ready" ? this.client.state.plans.length : 1}
          .mayRestore=${() => this.mayLeave()}
          @dialog-closed=${this.closeDialog}
          @backup-restored=${(event: CustomEvent<{ ids: string[]; missingPictures: number }>) =>
            this.onRestored(event.detail)}
        ></exo-floor-planner-backup>`;
      case "entity":
        return frame(
          dialog.title,
          html`<exo-floor-planner-entity-list
            autofocus
            .hass=${this.hass}
            .filter=${dialog.filter}
            .everything=${dialog.everything ?? false}
            .firstArea=${dialog.area}
            .placed=${this.placedEntities}
            @entity-picked=${(event: CustomEvent<{ entityId: string }>) =>
              this.answer(dialog.done, event.detail.entityId)}
          ></exo-floor-planner-entity-list>`,
        );
      case "send": {
        const others = this.state.plan.floors.filter((f) => f.id !== this.state.floorId);
        return frame(
          t("item.to_floor"),
          html`<p class="help">${t("send.help", { name: selectionName(this) })}</p>
            ${selectField({
              label: t("send.floor"),
              value: dialog.to,
              options: others.map((f) => ({ value: f.id, label: f.name })),
              change: (to) => {
                this.dialog = { kind: "send", to };
              },
            })}
            <div class="buttons">
              ${button(t("send.move"), () => this.send(dialog.to, false), { look: "main" })}
              ${button(t("send.copy"), () => this.send(dialog.to, true), { icon: "copy" })}
            </div>`,
        );
      }
      case "swap": {
        const { id } = dialog;
        return frame(
          t("furniture.swap"),
          html`<exo-floor-planner-catalog
            autofocus
            .chosen=${this.state.floor.furniture.find((f) => f.id === id)?.type ?? null}
            .dark=${this.dark}
            @piece-picked=${(event: CustomEvent<{ type: string }>) => {
              const { state } = this;
              this.dialog = null;
              state.commitFloor(swapPiece(state.committedFloor, id, event.detail.type), {
                select: [{ kind: "furniture", id }],
              });
            }}
          ></exo-floor-planner-catalog>`,
        );
      }
      case "scale":
        return frame(
          t("picture.scale_title"),
          distanceForm((value) => this.applyScale(dialog.a, dialog.b, value)),
        );
      case "pages":
        return frame(
          t("picture.pages_title"),
          html`<p class="help">${t("picture.pages_text", { count: dialog.pages.length })}</p>
            <div class="pages">
              ${dialog.pages.map(
                (preview, i) =>
                  html`<button type="button" @click=${() => this.answer(dialog.done, i + 1)}>
                    ${
                      preview
                        ? html`<img src=${preview} alt="" />`
                        : html`<span class="spinner"></span>`
                    }
                    <span>${t("picture.page", { number: i + 1 })}</span>
                  </button>`,
              )}
            </div>`,
        );
      case "password":
        return frame(
          t("picture.password_title"),
          html`<form
            @submit=${(event: SubmitEvent) => {
              event.preventDefault();
              const form = new FormData(event.target as HTMLFormElement);
              this.answer(dialog.done, String(form.get("password")));
            }}
          >
            ${
              dialog.wrong
                ? html`<p class="help bad" role="alert">${t("picture.password_wrong")}</p>`
                : nothing
            }
            <label class="field">
              <span>${t("picture.password")}</span>
              <input name="password" type="password" autocomplete="off" autofocus />
            </label>
            <div class="buttons end">
              <button type="submit" class="button main">${t("picture.password_open")}</button>
            </div>
          </form>`,
        );
      case "versions":
        return frame(t("versions.title"), this.renderVersions(dialog.versions));
      case "problems":
        return frame(
          t("import.title"),
          dialog.problems.length === 0
            ? html`<p>${t("import.not_json")}</p>`
            : html`<ul class="problems">
                ${dialog.problems
                  .slice(0, 20)
                  .map((p) => html`<li><code>${p.path}</code> ${p.message}</li>`)}
              </ul>`,
        );
      case "left":
        return frame(
          t("sweet.left_title"),
          html`<p>${t("sweet.left_text")}</p>
            <ul class="problems">
              ${dialog.names.slice(0, 20).map((name) => html`<li>${name}</li>`)}
              ${
                dialog.names.length > 20
                  ? html`<li>${t("sweet.more", { count: dialog.names.length - 20 })}</li>`
                  : nothing
              }
            </ul>`,
        );
      case "shortcuts":
        return frame(t("keys.title"), renderShortcuts());
      case "about":
        return frame(t("menu.about"), renderAbout(this.hass, this.state.plan, dialog.installed));
    }
  }

  private renderVersions(versions: readonly PlanVersion[]): TemplateResult {
    if (versions.length < 2) return html`<p class="help">${t("versions.none")}</p>`;
    const describe = (v: PlanVersion): string => {
      const time = new Date(v.updated_at).toLocaleString(this.hass.language);
      return v.updated_by ? t("versions.by", { time, user: v.updated_by }) : time;
    };
    return html`<p class="help">${t("versions.text")}</p>
      <div class="versions">
        ${versions.map(
          (v, i) =>
            html`<button type="button" @click=${() => void this.openVersion(v.revision)}>
              <strong>${i === 0 ? t("versions.current") : `#${v.revision}`}</strong>
              <span>${describe(v)}</span>
            </button>`,
        )}
      </div>`;
  }

  static override styles = [editorStyles, aboutStyles];
}

function renderShortcuts(): TemplateResult {
  const rows: readonly (readonly [string, EditorTextKey])[] = [
    ["V", "tool.select"],
    ["R", "tool.room"],
    ["W", "tool.wall"],
    ["D", "tool.opening"],
    ["G", "tool.ground"],
    ["F", "tool.furniture"],
    ["E", "tool.device"],
    ["P", "tool.picture"],
    ["Alt", "keys.free"],
    ["Ctrl Z / Ctrl Y", "keys.undo"],
    ["Ctrl C / X / V", "keys.copy"],
    ["Ctrl D", "keys.duplicate"],
    ["Ctrl G", "keys.group"],
    ["Ctrl Shift G", "keys.ungroup"],
    ["K", "keys.lock"],
    ["Del", "keys.delete"],
    ["Ctrl A", "keys.all"],
    ["T", "keys.turn"],
    ["X / Y", "keys.flip"],
    ["← ↑ → ↓", "keys.nudge"],
    ["+ / − / 0", "keys.zoom"],
    ["Esc", "keys.escape"],
    ["Ctrl S", "keys.save"],
  ];
  return html`<dl class="keys">
    ${rows.map(
      ([keys, text]) =>
        html`<div>
          <dt>${keys}</dt>
          <dd>${t(text)}</dd>
        </div>`,
    )}
  </dl>`;
}

async function readPicture(file: File, kind: FileKind): Promise<PreparedPicture> {
  switch (kind) {
    case "png":
      return preparePicture(file, false);
    case "jpeg":
    case "webp":
      return preparePicture(file, true);
    case "dwg":
      throw new ImportError("error_dwg");
    default:
      throw new ImportError("error_type");
  }
}
