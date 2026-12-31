import { ownModels } from "../core/own-model.ts";
import { loadModel } from "./own-models.ts";
import {
  css,
  html,
  nothing,
  type CSSResultGroup,
  type PropertyValues,
  type TemplateResult,
} from "lit";
import {
  mdiArrowDown,
  mdiArrowUp,
  mdiClose,
  mdiRotateLeft,
  mdiRotateRight,
  mdiStairsDown,
  mdiStairsUp,
  mdiWalk,
  mdiWhiteBalanceSunny,
} from "@mdi/js";
import { property, state } from "lit/decorators.js";
import {
  cameraAxes,
  ease,
  fitCamera,
  mixCameras,
  pointAtHeight,
  project,
  zoomOf,
  type Box3,
  type Camera,
  type CameraAngles,
  type CameraAxes,
  type CameraLimits,
  type Point3,
} from "../core/camera.ts";
import { WALL_MODES, type WallMode } from "../core/cutaway.ts";
import {
  findPlace,
  floorGeometry,
  isEmpty,
  roomAt,
  type FloorGeometry,
} from "../core/floor-geometry.ts";
import { boundsOf, hull, pointInPolygon, type Bounds } from "../core/geometry/polygon.ts";
import { powerText } from "../core/energy.ts";
import { eavesOf, floorUnder, roofFaces } from "../core/roof.ts";
import { cutRoofWindows } from "../core/roof-windows.ts";
import {
  neighboursOf,
  solarPart,
  solarWatts as mostWatts,
  type Neighbours,
} from "../core/solar.ts";
import type { Pose } from "../core/travel.ts";
import { DAYTIMES, type Floor, type Hole, type Point } from "../core/types.ts";
import type { QuarterTurn } from "../core/view.ts";
import {
  bestLook,
  canSee,
  groundHeight,
  isAtStairs,
  lookAt,
  standAt,
  startPlace,
  turnWalker,
  walk,
  walkCamera,
  walkTo,
  type Walker,
} from "../core/walk.ts";
import { weatherEntity } from "../core/weather.ts";
import { fireEvent } from "../data/actions.ts";
import { readSettings, writeSettings } from "../data/device-settings.ts";
import { t } from "../i18n/index.ts";
import { chooseLanguage, chosenLanguage, languageChoices } from "../i18n/language.ts";
import { ICONS, iconPath } from "../ui/icons.ts";
import { MENU_LOOKS, chooseMenus, fixedMenus, menuLook } from "../ui/menus.ts";
import { iconButtons, planColors } from "../ui/theme.ts";
import { ExoPlanView } from "../view/plan-view.ts";
import { readHardware } from "../view/hardware.ts";
import { markerStyles, stageStyles } from "../view/styles.ts";
import { Orbit, type OrbitHost, type Stroll } from "./orbit.ts";
import { SolarShine } from "./live-solar.ts";
import { PlanScene, type ShownFloor, type ShownRoof } from "./scene.ts";

export const FLOOR_MODES = ["one", "stacked", "apart", "outside"] as const;
/** Only this floor, also the ones below it, all with space in between, or the house with its roof. */
export type FloorMode = (typeof FLOOR_MODES)[number];

type Angles = CameraAngles;
/** From the side. The first one that fills the screen well is taken. */
const SIDES: readonly Angles[] = [25, 45, 65].map((azimuth) => ({ azimuth, polar: 48 }));
const TOP: Angles = { azimuth: 0, polar: 0 };
/** Into a room, one looks a little steeper. */
const ROOM_POLAR = 42;
const FLIGHT_MS = 650;
/** Free space between floors that are shown apart. Metres. */
const APART = 4;

/** What somebody who walks does as long as a button or a key is down. */
type Going = "ahead" | "back" | "left" | "right" | "aside_left" | "aside_right";
const KEYS: Readonly<Record<string, Going>> = {
  ArrowUp: "ahead",
  ArrowDown: "back",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "ahead",
  s: "back",
  a: "aside_left",
  d: "aside_right",
};
/** Metres and degrees in a second. */
const WALK_SPEED = 1.7;
const TURN_SPEED = 85;
/** Degrees for one pixel. The room follows the finger. */
const LOOK = 0.16;
/** Sizes of things that lie on the plan, as if one always stood so far away. Metres. */
const WALK_AWAY = 3;
const NO_HOLES: readonly Hole[] = [];

/**
 * The plan in 3D. Loaded only when somebody opens it.
 *
 * @fires room-selected with `{ roomId: string | null }`
 * @fires floor-wanted with the id of a floor, when somebody takes the stairs
 * @fires view-failed when there is no WebGL, or when it stopped working
 */
export class ExoView3d extends ExoPlanView implements OrbitHost {
  /** Quarter turns of the 2D plan. In 3D, one starts from the same side. */
  @property({ attribute: false }) rotation: QuarterTurn = 0;
  /** Look at the plan from above first, then fly to the side. Shows that it is the same. */
  @property({ type: Boolean }) flyIn = false;
  /** From the settings of the card. Otherwise the best side is found. */
  @property({ attribute: false }) startAngles: CameraAngles | null = null;
  /** The button to choose walls, floors and the camera. */
  @property({ attribute: false }) withOptions = true;
  /** One can choose the time of the day. */
  @property({ attribute: false }) withDaytime = false;
  /** The small preview in the editor: only for looking, taps never switch anything. */
  @property({ type: Boolean }) preview = false;
  /** Goes up when somebody works on the roof: then one sees the house from outside. 0: from inside. */
  @property({ attribute: false }) roofLooks = 0;

  @state() private walls: WallMode = oneOf(WALL_MODES, readSettings().walls);
  @state() private floorMode: FloorMode = oneOf(FLOOR_MODES, readSettings().floors);
  @state() private menuOpen = false;

  /** What the sun gives right now. Null when nobody knows. */
  @property({ attribute: false }) solarWatts: number | null = null;

  /** Somebody stands in the house and looks around. */
  @state() private walking = false;
  private walker: Walker | null = null;
  private readonly going = new Set<Going>();
  /** Where a tap on the floor sends them. */
  private goal: Point | null = null;
  private lastStep = 0;
  @state() private stairs: { readonly up: Floor | null; readonly down: Floor | null } = NO_STAIRS;

  camera: Camera = { target: [0, 0, 0], distance: 20, ...SIDES[0]! };
  scene: PlanScene | null = null;

  private axes: CameraAxes = cameraAxes(this.camera);
  private orbit?: Orbit;
  private shine: SolarShine | null = null;
  private flight: { from: Camera; to: Camera; start: number } | null = null;
  private resizeObserver?: ResizeObserver;
  private visibility?: IntersectionObserver;
  private onScreen = true;
  /** The user moved the camera, so a new size must not change it. */
  private arrived = false;
  private elevation = 0;
  /** What was drawn last. */
  private house: readonly ShownFloor[] = [];
  private lastMode: FloorMode = this.shownMode;
  /** Rain, snow and fog in front of the house. */
  @state() private weather = readSettings().weather !== false;

  protected override get editing(): boolean {
    return this.preview;
  }

  override onTap(point: Point): void {
    if (this.preview) return;
    // A tap on the house opens it.
    if (!this.showsInside && !this.deviceAt(point) && this.isOnHouse(point)) this.goInside();
    else super.onTap(point);
  }

  private isOnHouse(point: Point): boolean {
    const box = this.scene?.house;
    if (!box) return false;
    const corners = [box.minX, box.maxX].flatMap((x) =>
      [box.minY, box.maxY].flatMap((y) =>
        [box.minZ, box.maxZ].flatMap((z): Point[] => {
          const at = project(this.axes, this.size, [x, y, z]);
          return at ? [at] : [];
        }),
      ),
    );
    return pointInPolygon(point, hull(corners));
  }

  /** Only for now. The next time one sees the house from outside again. */
  private goInside(): void {
    this.floorMode = "one";
  }

  private get hasRoof(): boolean {
    return this.plan?.floors.some((f) => f.roof !== null) ?? false;
  }

  /** What somebody wants to see in a room is not below a roof. */
  private get shownMode(): FloorMode {
    if (this.walking) return "one";
    if (this.floorMode !== "outside") return this.floorMode;
    const wantsRooms =
      this.tints !== null ||
      this.selectedRoom !== null ||
      this.pins.length > 0 ||
      (this.overlay !== null && !this.showDevices);
    return this.hasRoof && !wantsRooms ? "outside" : "one";
  }

  protected override get showsInside(): boolean {
    return this.shownMode !== "outside";
  }

  override onHold(point: Point): boolean {
    return !this.preview && super.onHold(point);
  }

  override onDoubleTap(point: Point): void {
    if (this.preview) this.fit();
    else if (this.walking) this.onTap(point);
    else super.onDoubleTap(point);
  }

  // -------------------------------------------------------------------------------------
  // Walking through the house

  protected override get isWalking(): boolean {
    return this.walking;
  }

  private startWalk(): void {
    const { geometry, floor } = this;
    if (!geometry || !floor) return;
    const at = startPlace(geometry, this.selectedRoom);
    if (!at) return;
    this.walker = { at, azimuth: bestLook(geometry, at), polar: 86 };
    this.menuOpen = false;
    this.walking = true;
    void this.updateComplete.then(() => this.stage?.focus({ preventScroll: true }));
  }

  private stopWalk(): void {
    this.walking = false;
    this.halt();
    this.walker = null;
    this.stairs = NO_STAIRS;
  }

  private halt(): void {
    this.going.clear();
    this.goal = null;
    this.lastStep = 0;
  }

  private get walkedCamera(): Camera {
    const { walker, geometry } = this;
    return walkCamera(walker!, this.elevation + groundHeight(geometry!, walker!.at));
  }

  private put(walker: Walker): void {
    this.walker = walker;
    this.flight = null;
    this.setCamera(this.walkedCamera, false);
    this.findStairs();
  }

  private findStairs(): void {
    const { walker, geometry, plan } = this;
    if (!walker || !geometry) return;
    const floors = plan?.floors ?? [];
    const i = floors.findIndex((f) => f.id === geometry.floor.id);
    const below = i > 0 ? floors[i - 1]! : null;
    const up = (isAtStairs(geometry, walker.at) && floors[i + 1]) || null;
    const down = below && isAtStairs(floorGeometry(below), walker.at) ? below : null;
    if (up !== this.stairs.up || down !== this.stairs.down) this.stairs = { up, down };
  }

  readonly strolling: Stroll = {
    look: (dx, dy) => {
      if (this.walker) this.put(turnWalker(this.walker, dx * LOOK, dy * LOOK));
    },
    go: (ahead) => {
      this.goal = null;
      if (this.walker) this.put(walk(this.geometry!, this.walker, ahead, 0));
    },
  };

  get stroll(): Stroll | null {
    return this.walking ? this.strolling : null;
  }

  private start(what: Going): void {
    this.goal = null;
    this.going.add(what);
    this.scene?.invalidate();
  }

  protected override onFloorTap(point: Point): void {
    if (!this.walking) {
      super.onFloorTap(point);
      return;
    }
    this.goal = this.floorPoint(point);
    this.scene?.invalidate();
  }

  /** One picture further. Returns whether somebody still walks. */
  private stride(now: number): boolean {
    const { going, goal, geometry } = this;
    if (!this.walker || !geometry || (going.size === 0 && !goal)) {
      this.lastStep = 0;
      return false;
    }
    const seconds = this.lastStep ? Math.min(0.12, (now - this.lastStep) / 1000) : 0.016;
    this.lastStep = now;
    if (goal) {
      const next = walkTo(geometry, this.walker, goal, seconds * WALK_SPEED * 1.3);
      if (next) this.put(next);
      else this.goal = null;
      return true;
    }
    const way = (plus: Going, minus: Going): number =>
      Number(going.has(plus)) - Number(going.has(minus));
    const turned = turnWalker(this.walker, way("left", "right") * TURN_SPEED * seconds, 0);
    const metres = WALK_SPEED * seconds;
    this.put(
      walk(
        geometry,
        turned,
        way("ahead", "back") * metres,
        way("aside_right", "aside_left") * metres,
      ),
    );
    return true;
  }

  /** On another floor, or when somebody moved the walls, one still has to stand somewhere. */
  private standAgain(): void {
    const { walker, geometry } = this;
    const at = walker && geometry && standAt(geometry, walker.at);
    if (at) this.put({ ...walker, at });
    else this.stopWalk();
  }

  // -------------------------------------------------------------------------------------
  // For the shared buttons

  protected override screenOf(p: Point, z: number): Point | null {
    const at: Point3 = [p[0], p[1], z + this.elevation];
    if (!this.showsInside && this.isBehindHouse(at)) return null;
    if (this.walker && this.walking && !canSee(this.geometry!, this.walker.at, p)) return null;
    return project(this.axes, this.size, at);
  }

  /** Something in the garden, when the house stands between it and the eye. */
  private isBehindHouse(at: Point3): boolean {
    const floors = this.house;
    const { eye } = this.axes;
    const top = Math.max(...floors.map((f) => f.z + (f.roof?.top ?? f.geometry.floor.height)));
    if (eye[2] <= at[2]) return false;
    // From the thing to where the look leaves the height of the house.
    const until = Math.min(1, (top - at[2]) / (eye[2] - at[2]));
    const way = Math.hypot(eye[0] - at[0], eye[1] - at[1]) * until;
    const steps = Math.min(60, Math.ceil(way / 0.5));
    for (let i = 1; i <= steps; i++) {
      const part = (until * i) / steps;
      const [x, y, z] = at.map((v, k) => v + (eye[k]! - v) * part) as unknown as Point3;
      const hides = floors.some(
        (f) => z > f.z && z < f.z + f.geometry.floor.height && roomAt(f.geometry, [x, y]),
      );
      if (hides) return true;
    }
    return false;
  }

  protected override floorPoint(p: Point): Point | null {
    return pointAtHeight(this.axes, this.size, p, this.elevation);
  }

  protected override get pixelsPerMetre(): number {
    return zoomOf(this.camera, this.size) / (this.walking ? WALK_AWAY : 1);
  }

  protected override get isDeep(): boolean {
    // From above, a card would only hide what is below it.
    return this.camera.polar > 12;
  }

  protected override get look(): readonly number[] {
    const { azimuth, polar } = this.camera;
    return [Math.log(this.pixelsPerMetre) / 0.15, azimuth / 24, polar / 12];
  }

  // -------------------------------------------------------------------------------------
  // Life cycle

  override connectedCallback(): void {
    super.connectedCallback();
    // Home Assistant moves cards around: the same element comes back.
    if (this.hasUpdated) {
      this.requestUpdate();
      void this.updateComplete.then(() => this.attach());
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.orbit?.disconnect();
    this.orbit = undefined;
    this.resizeObserver?.disconnect();
    this.visibility?.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.scene?.dispose();
    this.scene = null;
    this.shine?.dispose();
    this.shine = null;
    // A canvas can not be used again after its context was given back.
    this.renderRoot.querySelector("canvas")?.remove();
  }

  protected override firstUpdated(): void {
    this.attach();
  }

  private attach(): void {
    const { stage } = this;
    if (!stage || this.scene || !this.isConnected) return;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    stage.prepend(canvas);
    try {
      this.scene = new PlanScene(canvas, this, startQuality());
    } catch (error) {
      console.warn("Exo Floor Planner: 3D does not work here.", error);
      canvas.remove();
      this.fail();
      return;
    }
    this.shine = new SolarShine(canvas);
    this.orbit = new Orbit(stage, this);
    this.orbit.connect();
    this.showAll();
    this.resizeObserver = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      this.resize(Math.round(width), Math.round(height));
    });
    this.resizeObserver.observe(stage);
    this.visibility = new IntersectionObserver(([entry]) => {
      this.onScreen = entry!.isIntersecting;
      this.onVisibility();
    });
    this.visibility.observe(stage);
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  private readonly onVisibility = (): void => {
    const isSeen = this.onScreen && !document.hidden;
    this.scene?.setVisible(isSeen);
    this.shine?.setVisible(isSeen);
  };

  private fail(): void {
    fireEvent(this, "view-failed", {});
  }

  onLost(): void {
    this.fail();
  }

  private resize(width: number, height: number): void {
    if (width === this.size.width && height === this.size.height) return;
    this.size = { width, height };
    this.scene?.setSize(this.size);
    if (width === 0 || height === 0) return;
    if (this.walking) this.setCamera(this.camera, false);
    else if (!this.arrived) this.arrive();
    else if (!this.touched) this.fit(this.flight !== null);
    else this.setCamera(this.camera, false);
  }

  /** The first look: from above like the 2D plan, then to the side. */
  private arrive(): void {
    const above = this.flyIn ? this.fitted(this.turned(TOP)) : null;
    if (above) this.setCamera(above, false);
    this.lookFrom(this.angled, above !== null);
    this.arrived = true;
  }

  // -------------------------------------------------------------------------------------
  // What is shown

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    if (changed.has("roofLooks")) {
      if (this.roofLooks > 0) this.floorMode = "outside";
      else if (changed.get("roofLooks")) this.floorMode = "one";
    }
    this.elevation = this.shownFloors().find((f) => f.geometry === this.geometry)?.z ?? 0;
  }

  protected override get travelFloors(): readonly Floor[] {
    return this.shownFloors().map(({ geometry }) => geometry.floor);
  }

  protected override placeTravellers(poses: ReadonlyMap<string, Pose | null>): void {
    this.scene?.setTravellers(poses);
  }

  /** From the bottom to the top. */
  private shownFloors(): ShownFloor[] {
    const { geometry, plan, shownMode: floorMode, below } = this;
    if (!geometry) return [];
    const walls = this.walls === "auto" ? this.paint.frontWalls : this.walls;
    const floors = plan?.floors ?? [];
    const active = floors.findIndex((f) => f.id === geometry.floor.id);
    if (this.walking && active >= 0) {
      const near = neighboursOf(floors, active);
      const base = floors[0]!.elevation;
      // What is below is seen through the windows, and through the hole of the stairs.
      return floors.slice(0, active + 1).map((f, i) => {
        const isHere = i === active;
        // Below another floor there is a ceiling, and below a roof one sees that.
        const roof = isHere && !near.above ? roofOf(geometry, near) : undefined;
        return {
          geometry: isHere ? geometry : floorGeometry(f),
          z: f.elevation - base,
          walls: "full",
          roof,
          ceiling: isHere && !roof ? (floors[active + 1]?.holes ?? NO_HOLES) : undefined,
        };
      });
    }
    if (floorMode === "one" || active < 0 || (floors.length < 2 && floorMode !== "outside")) {
      const shown = { geometry, z: 0, walls };
      if (!below) return [shown];
      const z = below.floor.elevation - geometry.floor.elevation;
      return [{ geometry: below, z, walls: "full", through: geometry.floor.holes }, shown];
    }
    const base = floors[0]!.elevation;
    const geometryOf = (i: number) => (i === active ? geometry : floorGeometry(floors[i]!));
    if (floorMode === "apart") {
      return floors.map((f, i) => ({
        geometry: geometryOf(i),
        z: f.elevation - base + i * APART,
        walls,
      }));
    }
    if (floorMode === "outside") {
      return floors.map((f, i) => {
        const roof = roofOf(geometryOf(i), neighboursOf(floors, i));
        return {
          geometry: roof?.geometry ?? geometryOf(i),
          z: f.elevation - base,
          walls: "full",
          fromOutside: true,
          roof,
          ...neighboursOf(floors, i),
        };
      });
    }
    // One looks into the top one. The walls below carry it.
    return floors.slice(0, active + 1).map((f, i) => ({
      geometry: geometryOf(i),
      z: f.elevation - base,
      walls: i === active ? walls : "full",
    }));
  }

  /** Everything again, for a new scene. */
  private showAll(): void {
    const { scene } = this;
    if (!scene) return;
    scene.setDaylight(this.light);
    scene.setSnow(this.sky.falls === "snow" ? 1 : 0);
    scene.showSights(this.showDevices && this.showsInside);
    this.showFloors(scene);
    this.applyTints();
    this.applySelection();
    if (this.size.width > 0) {
      scene.setSize(this.size);
      this.setCamera(this.camera, false);
    }
  }

  private showFloors(scene: PlanScene): void {
    this.house = this.shownFloors();
    scene.setFloors(this.house, this.hass?.states ?? null, this.paint);
    this.applySun(scene);
    const { hass } = this;
    scene.screens.setHass(hass);
    if (!hass) return;
    for (const { model } of ownModels(this.house.map(({ geometry }) => geometry.floor))) {
      void loadModel(hass, model!.id).then(
        // The scene can be another one by now.
        (loaded) => this.scene?.setModel(model!.id, loaded),
        (error: unknown) => console.warn("Exo Floor Planner: a 3D model is missing.", error),
      );
    }
  }

  /** Solar modules glow with what they give. */
  private applySun(scene: PlanScene): void {
    const { plan, solarWatts } = this;
    const part = plan && scene.solar.panes.length > 0 ? solarPart(solarWatts, mostWatts(plan)) : 0;
    scene.solar.setPart(part);
    this.shine?.setPart(part);
  }

  /** Light runs over the modules, and in front of the house one reads what they give. */
  private placeShine(): void {
    const { scene, shine, showsInside } = this;
    if (!scene || !shine) return;
    const { panes } = scene.solar;
    const on = (p: Point3): Point | null => project(this.axes, this.size, p);
    const { eye } = this.axes;
    shine.place(panes, eye, on, (p) => this.walking || (!showsInside && this.isBehindHouse(p)));
    const note = this.renderRoot.querySelector<HTMLElement>(".sun-note");
    if (!note) return;
    const middles = panes.map(({ corners: [a, , c], z }): Point3 => [
      (a[0] + c[0]) / 2,
      (a[1] + c[1]) / 2,
      (a[2] + c[2]) / 2 + z,
    ]);
    const top = middles.reduce<Point3 | null>((a, b) => (a && a[2] >= b[2] ? a : b), null);
    const count = middles.length;
    const mean = (k: 0 | 1): number => middles.reduce((sum, m) => sum + m[k], 0) / count;
    const at = top && on([mean(0), mean(1), top[2] + 0.9]);
    note.hidden = !at;
    if (at) note.style.transform = `translate(${at[0]}px, ${at[1]}px) translate(-50%, -100%)`;
  }

  private renderSunNote(): TemplateResult | typeof nothing {
    const { solarWatts, preview, showsInside, hass } = this;
    if (preview || showsInside || solarWatts === null || !this.hasModules) return nothing;
    const text = powerText(solarWatts, hass?.language);
    return html`<div class="sun-note" role="img" aria-label=${`${t("view3d.sun")}: ${text}`}>
      ${iconPath(mdiWhiteBalanceSunny)} ${text}
    </div>`;
  }

  private get hasModules(): boolean {
    return this.plan !== undefined && mostWatts(this.plan) > 0;
  }

  private applyTints(): void {
    this.scene?.setTints(this.tints, this.paint.dark ? "#2b2f35" : "#d9dce0");
  }

  private applySelection(): void {
    const { floor, scene } = this;
    if (!floor || !scene) return;
    const accent = getComputedStyle(this).getPropertyValue("--ph-accent").trim() || "#009ac7";
    scene.setSelected(floor.id, this.selectedRoom, accent);
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const { scene } = this;
    if (!scene) return;
    const own = changed as PropertyValues;
    const sameFloor = (changed.get("floor") as { id: string } | undefined)?.id === this.floor?.id;
    const mode = this.shownMode;
    const otherMode = mode !== this.lastMode;
    this.lastMode = mode;
    const repaint = ["dark", "theme", "accent", "daytime"].some((key) => own.has(key));
    if (repaint) scene.setDaylight(this.light);
    if (
      repaint ||
      otherMode ||
      ["floor", "plan", "walls", "floorMode", "walking"].some((key) => own.has(key))
    ) {
      this.showFloors(scene);
      this.applyTints();
      this.applySelection();
    } else if (changed.has("tints")) this.applyTints();
    if (changed.has("hass")) {
      const before = changed.get("hass");
      scene.setStates(this.hass?.states ?? null);
      scene.screens.setHass(this.hass);
      const id = weatherEntity(this.plan?.weather ?? "off", this.hass?.states ?? null);
      const isNew = ["sun.sun", id].some(
        (e) => e && before?.states[e]?.state !== this.hass?.states[e]?.state,
      );
      if (isNew || before?.states["sun.sun"] !== this.hass?.states["sun.sun"]) {
        scene.setDaylight(this.light);
      }
      scene.setSnow(this.sky.falls === "snow" ? 1 : 0);
    }
    if (changed.has("plan")) scene.setDaylight(this.light);
    if (own.has("solarWatts")) this.applySun(scene);
    if (changed.has("showDevices") || otherMode) {
      scene.showSights(this.showDevices && this.showsInside);
    }
    if (changed.has("selectedRoom") || changed.has("dark")) this.applySelection();

    const otherFloor = changed.has("floor") && !sameFloor;
    if (this.walking) {
      if (own.has("walking")) {
        this.touched = true;
        this.flyTo(this.walkedCamera);
        this.findStairs();
      } else if (changed.has("floor")) this.standAgain();
      else this.placeMarkers();
    } else if (this.arrived && own.has("walking") && own.get("walking")) this.fit();
    else if (this.arrived && changed.has("startAngles")) this.lookFrom(this.angled);
    else if (
      this.arrived &&
      (otherFloor ||
        changed.has("selectedRoom") ||
        otherMode ||
        own.has("floorMode") ||
        own.has("wholeGarden"))
    ) {
      this.fit();
    } else if (this.arrived && changed.has("alsoShow") && !this.touched) {
      this.fit();
    } else if (this.arrived && this.preview && changed.has("floor") && !this.touched) {
      // The home grows while somebody draws.
      this.fit();
    } else this.placeMarkers();
    this.placeShine();
  }

  // -------------------------------------------------------------------------------------
  // Camera

  get limits(): CameraLimits | null {
    const box = this.scene?.box;
    if (!box) return null;
    const whole = fitCamera(box, this.size, SIDES[0]!, 8);
    return { box, maxDistance: whole.distance * 1.6 };
  }

  private fitted(angles: Angles): Camera | null {
    const box = this.fitsAll ? this.scene?.box : this.scene?.house;
    if (!box || this.size.width === 0) return null;
    return fitCamera(this.withAlso(box), this.size, angles, this.margin);
  }

  /** A wide house on a tall phone looks better from the corner. */
  private get angled(): Angles {
    if (this.startAngles) return this.startAngles;
    let best = this.turned(SIDES[0]!);
    let distance = this.fitted(best)?.distance ?? 0;
    for (const side of SIDES.slice(1)) {
      const angles = this.turned(side);
      const other = this.fitted(angles)?.distance ?? Infinity;
      if (other > distance * 0.88) continue;
      best = angles;
      distance = other;
    }
    return best;
  }

  private turned({ azimuth, polar }: Angles): Angles {
    return { azimuth: azimuth + this.rotation, polar };
  }

  private get margin(): number {
    return Math.min(28, this.size.width / 14, this.size.height / 12);
  }

  /** The selected room, or everything. Keeps the direction from which one looks. */
  override fit(animate = true): void {
    if (this.walking) return;
    if (this.camera.view) {
      // Back from a walk: one was looking straight ahead.
      this.lookFrom(this.angled, animate);
      return;
    }
    const { azimuth, polar } = this.flight?.to ?? this.camera;
    this.lookFrom(this.arrived ? { azimuth, polar } : this.angled, animate);
  }

  override home(): void {
    if (this.walking) this.stopWalk();
    this.floorMode = oneOf(FLOOR_MODES, readSettings().floors);
    this.lookFrom(this.angled);
  }

  private lookFrom(angles: Angles, animate = true): void {
    const place = this.floor && findPlace(this.floor, this.selectedRoom);
    const bounds = place && boundsOf(place.points);
    let to = this.fitted(angles);
    if (bounds && to) {
      const box: Box3 = { ...bounds, minZ: this.elevation, maxZ: this.elevation + 1.2 };
      const polar = angles.polar === 0 ? 0 : Math.min(angles.polar, ROOM_POLAR);
      to = fitCamera(box, this.size, { ...angles, polar }, this.margin * 1.6);
    }
    if (!to) return;
    this.touched = false;
    this.flyTo(to, animate);
  }

  private flyTo(to: Camera, animate = true): void {
    if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.flight = { from: this.camera, to, start: 0 };
      this.scene?.invalidate();
    } else {
      this.flight = null;
      this.setCamera(to, false);
    }
  }

  protected override showArea(area: Bounds): void {
    if (this.walking && this.geometry) {
      const middle: Point = [(area.minX + area.maxX) / 2, (area.minY + area.maxY) / 2];
      const at = standAt(this.geometry, middle);
      if (!at) return;
      this.halt();
      const isThere = Math.hypot(at[0] - middle[0], at[1] - middle[1]) < 0.3;
      const azimuth = isThere ? bestLook(this.geometry, at) : lookAt(at, middle);
      this.walker = { at, azimuth, polar: 82 };
      this.flyTo(this.walkedCamera);
      this.findStairs();
      return;
    }
    const { azimuth, polar } = this.camera;
    const box: Box3 = { ...area, minZ: this.elevation, maxZ: this.elevation + 1.2 };
    const angles = { azimuth, polar: Math.min(polar, ROOM_POLAR) };
    this.touched = true;
    this.flyTo(fitCamera(box, this.size, angles, this.margin));
  }

  /** From the gestures, unless `byUser` is false. */
  setCamera(camera: Camera, byUser = true): void {
    if (byUser) {
      this.touched = true;
      this.flight = null;
    }
    this.camera = camera;
    this.axes = cameraAxes(camera);
    this.scene?.setCamera(camera);
    // Buttons move in the same frame as the picture.
  }

  onFrame(now: number): boolean {
    const { flight } = this;
    if (flight) {
      flight.start ||= now;
      const t = Math.min(1, (now - flight.start) / FLIGHT_MS);
      if (t >= 1) this.flight = null;
      this.setCamera(mixCameras(flight.from, flight.to, ease(t)), false);
    }
    const walks = this.walking && !this.flight && this.stride(now);
    this.placeMarkers();
    this.placeShine();
    return walks || this.flight !== null;
  }

  // -------------------------------------------------------------------------------------
  // Keyboard

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Escape" && this.menuOpen) this.menuOpen = false;
    else if (event.key === "Escape" && this.walking) this.stopWalk();
    else if (event.key === "Escape" && this.selectedRoom) {
      fireEvent(this, "room-selected", { roomId: null });
    } else if ((event.target as HTMLElement).closest(".controls, .pad")) return;
    else if (this.walking) {
      const what = KEYS[event.key] ?? KEYS[event.key.toLowerCase()];
      if (!what) return;
      this.start(what);
    } else if (event.key === "0") this.fitNext();
    else if (!this.orbit?.key(event)) return;
    event.preventDefault();
    event.stopPropagation();
  }

  private onKeyUp(event: KeyboardEvent): void {
    const what = KEYS[event.key] ?? KEYS[event.key.toLowerCase()];
    if (what) this.going.delete(what);
  }

  /** Outside of the plan, one does not hear when the key goes up. */
  private onFocusOut(event: FocusEvent): void {
    const to = event.relatedTarget as Node | null;
    if (!to || !this.stage?.contains(to)) this.going.clear();
  }

  private onFocusIn(event: FocusEvent): void {
    // Only what one sees has a button. The room does not have to turn for it.
    if (this.walking) return;
    const device = this.focusedDevice(event);
    if (!device) return;
    this.setCamera({ ...this.camera, target: [device.x, device.y, this.elevation] });
  }

  // -------------------------------------------------------------------------------------
  // Rendering

  override render(): TemplateResult | typeof nothing {
    const { floor, hass } = this;
    if (!floor || !hass) return nothing;
    return html`<div
        class=${`${this.stageClass}${this.scrollPage && !this.walking ? " scrolls" : ""}${this.skyClass}`}
        style=${this.stageStyle}
        tabindex="0"
        role="group"
        aria-label=${t("view.plan", { floor: floor.name })}
        @click=${this.onClick}
        @keydown=${this.onKeyDown}
        @keyup=${this.onKeyUp}
        @focusin=${this.onFocusIn}
        @focusout=${this.onFocusOut}
      >
        ${this.renderWeather()} ${this.renderSunNote()}
        ${isEmpty(floor) && this.showsInside ? html`<p class="empty">${t("view.empty_floor")}</p>` : nothing}
        ${this.renderMarkers()} ${this.withOptions ? this.renderControls() : nothing}
        ${this.walking ? this.renderPad() : nothing}
      </div>
      ${this.renderPlayers()}`;
  }

  /** Pictures that the browser moves by itself. The house is not drawn again for them. */
  private renderWeather(): TemplateResult | typeof nothing {
    const { falls, heavy, fog } = this.sky;
    if (!this.weather || this.preview || this.walking || this.tints || (!falls && !fog))
      return nothing;
    const still = startQuality() > 1;
    return html`<div class=${`weather${still ? " still" : ""}`} aria-hidden="true">
      ${fog ? html`<i class="fog" style=${`opacity:${fog * 0.75}`}></i>` : nothing}
      ${
        falls === "rain" || falls === "sleet"
          ? html`<i class=${heavy ? "rain heavy" : "rain"}></i>`
          : nothing
      }
      ${falls === "snow" || falls === "sleet" ? html`<i class="flakes"></i>` : nothing}
    </div>`;
  }

  /** Behind the windows. Themes have a background of their own. */
  private get skyClass(): string {
    if (!this.walking || this.paint.stage) return "";
    return this.light.day < 0.5 ? " sky night" : " sky";
  }

  /** For a finger that stays on a button, and for one key press on it. */
  private renderPad(): TemplateResult {
    const hold = (what: Going, path: string, label: string): TemplateResult => {
      const stop = (): void => void this.going.delete(what);
      return html`<button
        type="button"
        class="icon-button"
        title=${label}
        aria-label=${label}
        @pointerdown=${(event: PointerEvent) => {
          if (event.button === 0) this.start(what);
        }}
        @pointerup=${stop}
        @pointerleave=${stop}
        @pointercancel=${stop}
        @contextmenu=${(event: Event) => event.preventDefault()}
        @click=${(event: MouseEvent) => {
          // From the keyboard or a screen reader, nothing is held down.
          if (event.detail > 0 || !this.walker) return;
          if (what === "left" || what === "right") {
            this.put(turnWalker(this.walker, what === "left" ? 30 : -30, 0));
          } else this.strolling.go(what === "ahead" ? 0.6 : -0.6);
        }}
      >
        ${iconPath(path)}
      </button>`;
    };
    const take = (floor: Floor | null, path: string, key: "up" | "down") =>
      floor
        ? html`<button
            type="button"
            class="stairs"
            @click=${() => {
              this.halt();
              this.dispatchEvent(new CustomEvent("floor-wanted", { detail: floor.id }));
            }}
            aria-label=${t(`view3d.walk_${key}`, { floor: floor.name })}
          >
            ${iconPath(path)} ${floor.name}
          </button>`
        : nothing;
    return html`<div class="pad" role="group" aria-label=${t("view3d.walk")}>
      <div>
        ${take(this.stairs.up, mdiStairsUp, "up")} ${take(this.stairs.down, mdiStairsDown, "down")}
      </div>
      <div>
        ${hold("left", mdiRotateLeft, t("view3d.walk_left"))}
        ${hold("back", mdiArrowDown, t("view3d.walk_back"))}
        ${hold("ahead", mdiArrowUp, t("view3d.walk_ahead"))}
        ${hold("right", mdiRotateRight, t("view3d.walk_right"))}
      </div>
    </div>`;
  }

  private renderControls(): TemplateResult {
    const top = this.camera.polar < 5;
    const choice = <T extends string>(
      label: string,
      options: readonly (readonly [T, string])[],
      value: T | null,
      choose: (value: T) => void,
    ): TemplateResult =>
      html`<div class="choice" role="group" aria-label=${label}>
        <span>${label}</span>
        <div>
          ${options.map(
            ([id, name]) =>
              html`<button type="button" aria-pressed=${id === value} @click=${() => choose(id)}>
                ${name}
              </button>`,
          )}
        </div>
      </div>`;
    return html`<div class="controls">
      <button
        type="button"
        class="icon-button"
        aria-expanded=${this.menuOpen}
        title=${t("view3d.options")}
        aria-label=${t("view3d.options")}
        @click=${() => {
          this.menuOpen = !this.menuOpen;
        }}
      >
        ${iconPath(ICONS.eye)}
      </button>
      ${
        (this.floor?.rooms.length ?? 0) > 0
          ? html`<button
              type="button"
              class="icon-button walk"
              aria-pressed=${this.walking}
              title=${t(this.walking ? "view3d.walk_stop" : "view3d.walk")}
              aria-label=${t(this.walking ? "view3d.walk_stop" : "view3d.walk")}
              @click=${() => (this.walking ? this.stopWalk() : this.startWalk())}
            >
              ${iconPath(this.walking ? mdiClose : mdiWalk)}
            </button>`
          : nothing
      }
      ${
        this.menuOpen
          ? html`<div class="options">
              ${choice(
                t("view3d.camera"),
                [
                  ["angled", t("view3d.angled")],
                  ["top", t("view3d.top")],
                ],
                top ? "top" : "angled",
                (from) => {
                  if (this.walking) this.stopWalk();
                  this.lookFrom(from === "top" ? this.turned(TOP) : this.angled);
                  this.requestUpdate();
                },
              )}
              ${choice(
                t("view3d.walls"),
                WALL_MODES.map((mode) => [mode, t(`view3d.walls_${mode}`)] as const),
                this.walls,
                (walls) => {
                  this.walls = walls;
                  writeSettings({ walls });
                },
              )}
              ${
                (this.plan?.floors.length ?? 0) > 1 || this.hasRoof
                  ? choice(
                      t("view3d.floors"),
                      FLOOR_MODES.filter((mode) => mode !== "outside" || this.hasRoof).map(
                        (mode) => [mode, t(`view3d.floors_${mode}`)] as const,
                      ),
                      this.shownMode,
                      (floors) => {
                        this.floorMode = floors;
                        writeSettings({ floors });
                      },
                    )
                  : nothing
              }
              ${
                this.withDaytime
                  ? choice(
                      t("view3d.daytime"),
                      DAYTIMES.map((time) => [time, t(`daytime.${time}`)] as const),
                      this.daytime,
                      (detail) => this.dispatchEvent(new CustomEvent("daytime-chosen", { detail })),
                    )
                  : nothing
              }
              ${
                weatherEntity(this.plan?.weather ?? "off", this.hass?.states ?? null)
                  ? choice(
                      t("view3d.weather"),
                      [
                        ["on", t("view3d.weather_on")],
                        ["off", t("view3d.weather_off")],
                      ],
                      this.weather ? "on" : "off",
                      (weather) => {
                        this.weather = weather === "on";
                        writeSettings({ weather: this.weather });
                      },
                    )
                  : nothing
              }
              ${
                fixedMenus(this)
                  ? nothing
                  : choice(
                      t("menus.title"),
                      MENU_LOOKS.map((look) => [look, t(`menus.${look}`)] as const),
                      menuLook(),
                      (look) => {
                        chooseMenus(look);
                        this.requestUpdate();
                      },
                    )
              }
              ${choice(
                t("language.title"),
                [["auto", t("language.auto")] as const, ...languageChoices()],
                chosenLanguage() ?? "auto",
                (name) => void chooseLanguage(name === "auto" ? null : name),
              )}
            </div>`
          : nothing
      }
    </div>`;
  }

  static override styles: CSSResultGroup = [
    planColors,
    iconButtons,
    stageStyles,
    markerStyles,
    css`
      canvas {
        position: absolute;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }
      .shine {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }
      .sun-note {
        position: absolute;
        top: 0;
        left: 0;
        display: flex;
        align-items: center;
        gap: 5px;
        padding: 3px 10px;
        border-radius: 16px;
        background: var(--ph-surface);
        box-shadow: 0 1px 5px rgba(0, 0, 0, 0.28);
        color: var(--ph-text);
        font-size: 14px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        pointer-events: none;
      }
      .sun-note[hidden] {
        display: none;
      }
      .sun-note svg {
        width: 18px;
        height: 18px;
        fill: #c98500;
      }
      .weather,
      .weather i {
        position: absolute;
        inset: 0;
        overflow: hidden;
        pointer-events: none;
      }
      .weather i {
        inset: -260px 0 0;
        animation: fall 0.75s linear infinite;
        will-change: transform;
      }
      .weather .rain {
        opacity: 0.4;
        background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='260'%3E%3Cpath d='M22 10v24M95 70v30M160 30v22M60 150v28M130 190v24M185 130v26M12 215v22M100 235v18' stroke='%2390a9c4' stroke-width='1.6' stroke-linecap='round'/%3E%3C/svg%3E");
      }
      .weather .rain.heavy {
        opacity: 0.6;
        background-size: 120px 260px;
        animation-duration: 0.55s;
      }
      .weather .flakes {
        opacity: 0.9;
        background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='260'%3E%3Cg fill='%23fff' stroke='%23b9c8d8' stroke-width='.5'%3E%3Ccircle cx='20' cy='30' r='2.4'/%3E%3Ccircle cx='90' cy='80' r='3'/%3E%3Ccircle cx='170' cy='40' r='2'/%3E%3Ccircle cx='60' cy='160' r='2.2'/%3E%3Ccircle cx='140' cy='190' r='2.8'/%3E%3Ccircle cx='200' cy='130' r='2.3'/%3E%3Ccircle cx='30' cy='230' r='2'/%3E%3C/g%3E%3C/svg%3E");
        animation-duration: 6s;
      }
      .weather .fog {
        inset: 0;
        background: linear-gradient(rgba(222, 228, 234, 0.95), rgba(222, 228, 234, 0.45));
        animation: none;
      }
      .weather.still i {
        animation: none;
      }
      @media (prefers-reduced-motion: reduce) {
        .weather i {
          animation: none;
        }
      }
      @keyframes fall {
        to {
          transform: translateY(260px);
        }
      }
      /* Moving a finger up and down scrolls the page, from side to side turns the plan. */
      .stage.scrolls {
        touch-action: pan-y;
      }
      .controls {
        position: absolute;
        right: 8px;
        bottom: 8px;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 8px;
        /* The cards of the players lie on the plan, and not on this. */
        z-index: 2;
        max-width: calc(100% - 16px);
        /* Below the buttons at the top. */
        max-height: calc(100% - 72px);
        cursor: default;
      }
      .controls button {
        position: static;
      }
      .controls .icon-button {
        flex: none;
        order: 2;
        background: var(--ph-surface);
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
      }
      .controls .walk {
        order: 1;
      }
      .controls .walk[aria-pressed="true"] {
        background: var(--ph-surface);
        color: var(--ph-text);
      }
      /* What one sees above the garden through a window. */
      .pad {
        position: absolute;
        bottom: 8px;
        left: 50%;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        width: max-content;
        max-width: calc(100% - 16px);
        transform: translateX(-50%);
        cursor: default;
        pointer-events: none;
      }
      .pad > div {
        display: flex;
        justify-content: center;
        gap: 6px;
      }
      .pad button {
        position: static;
        background: var(--ph-surface);
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
        pointer-events: auto;
        touch-action: none;
        -webkit-touch-callout: none;
        user-select: none;
      }
      .pad .stairs {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 44px;
        padding: 0 16px;
        border: 0;
        border-radius: 22px;
        color: var(--ph-text);
        font: inherit;
        font-weight: 500;
        cursor: pointer;
      }
      .stairs svg {
        width: 22px;
        height: 22px;
        fill: currentColor;
      }
      .stage.sky {
        background: linear-gradient(#b9d7ee, #edf4f8 60%);
      }
      .stage.sky.night {
        background: linear-gradient(#0f1626, #26314a 60%);
      }
      .options {
        box-sizing: border-box;
        max-width: 100%;
        min-height: 0;
        padding: 12px;
        overflow: auto;
        border-radius: 16px;
        background: var(--ph-surface);
        box-shadow: 0 2px 16px rgba(0, 0, 0, 0.3);
      }
      .choice + .choice {
        margin-top: 10px;
      }
      .choice > span {
        display: block;
        margin-bottom: 4px;
        font-size: 12px;
        color: var(--ph-text-2);
      }
      .choice > div {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .choice button {
        flex: 1;
        min-height: 44px;
        padding: 0 12px;
        border-radius: 12px;
        font-size: 14px;
        white-space: nowrap;
      }
      .choice button[aria-pressed="true"] {
        color: var(--ph-accent);
        box-shadow: inset 0 0 0 1.5px var(--ph-accent);
      }
    `,
  ];
}

/** A roof, and the floor without what would stick out of it. */
type OwnRoof = ShownRoof & { readonly geometry: FloorGeometry };
const roofs = new WeakMap<FloorGeometry, Neighbours & { roof: OwnRoof | undefined }>();

/** Calculated once for a floor and those next to it. */
function roofOf(geometry: FloorGeometry, { above, below }: Neighbours): OwnRoof | undefined {
  const known = roofs.get(geometry);
  if (known && known.above === above && known.below === below) return known.roof;
  const { roof } = geometry.floor;
  const near = (f: Floor | undefined) => (f ? floorGeometry(f) : null);
  const faces = roof
    ? cutRoofWindows(roofFaces(geometry, roof, near(above), near(below)), geometry.floor)
    : [];
  const shown =
    roof && faces.length > 0
      ? {
          geometry: floorGeometry(floorUnder(geometry.floor, faces)),
          faces,
          bounds: boundsOf(faces.flatMap((f) => f.points.map(([x, y]): Point => [x, y])))!,
          eaves: above ? geometry.floor.height : eavesOf(geometry, roof),
          top: Math.max(...faces.flatMap((f) => f.points.map((p) => p[2]))),
          color: roof.color,
        }
      : undefined;
  roofs.set(geometry, { above, below, roof: shown });
  return shown;
}

const NO_STAIRS = { up: null, down: null };

/** Stored settings can come from another version. The first option is the normal one. */
const oneOf = <T>(options: readonly T[], value: unknown): T =>
  options.find((o) => o === value) ?? options[0]!;

/** Without a graphics chip, the processor draws. Then every pixel counts. */
function startQuality(): number {
  const { cores, software } = readHardware();
  return software ? 2 : cores < 6 ? 1 : 0;
}
