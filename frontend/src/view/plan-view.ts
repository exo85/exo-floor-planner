import { LitElement, html, nothing, type PropertyValues, type TemplateResult, svg } from "lit";
import { property } from "lit/decorators.js";
import type { DirectiveResult } from "lit/directive.js";
import { classMap } from "lit/directives/class-map.js";
import { repeat } from "lit/directives/repeat.js";
import { styleMap } from "lit/directives/style-map.js";
import {
  deviceState,
  domainOf,
  openContact,
  openingState,
  pieceDoorState,
  type States,
} from "../core/device-state.ts";
import { brightnessOf, canDim, dimCall, swipedTo } from "../core/dimming.ts";
import {
  floorGeometry,
  placeAt,
  type FloorGeometry,
  type OpeningGeometry,
  roomAt,
} from "../core/floor-geometry.ts";
import {
  boundsOf,
  hull,
  pointInPolygon,
  rectangle,
  type Bounds,
} from "../core/geometry/polygon.ts";
import { distance } from "../core/geometry/vec.ts";
import { besides, placeLabels, type Box, type LabelRequest } from "../core/labels.ts";
import { isCloth } from "../core/furniture/rolled.ts";
import { isPlaying, mediaNow } from "../core/media.ts";
import { pieceButtons, type PieceButton } from "../core/piece-buttons.ts";
import { pieceMarks, silhouette, type MarkedPiece } from "../core/piece-marks.ts";
import { sensorDoors, type SensorDoor } from "../core/piece-doors.ts";
import { choresOn, sayAll, type PieceChores } from "../core/chores.ts";
import { linkedDevices, shownDevices, type ShownDevice } from "../core/plates.ts";
import { daylight, fixedLight, sunIsDown, type Daylight } from "../core/sun.ts";
import { skyOf, type Sky } from "../core/weather.ts";
import { paintOf, type Paint } from "../core/themes.ts";
import {
  PLAIN_BUTTON,
  type Daytime,
  type Device,
  type Floor,
  type Furniture,
  type Plan,
  type Point,
  type ThemeId,
} from "../core/types.ts";
import type { Size } from "../core/view.ts";
import { callEntity, fireEvent, runDeviceAction, showMoreInfo } from "../data/actions.ts";
import { CountedValues } from "../data/counted-values.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { countedText, deviceName, entityName, problemName, stateText } from "../data/names.ts";
import { t } from "../i18n/index.ts";
import { roomNames } from "../data/room-names.ts";
import { choreTag } from "./chore-tag.ts";
import { isNoteTag, renderNoteTag, tagLetters, type NoteTag } from "./note-tag.ts";
import { travelTag } from "./travel-tag.ts";
import {
  canLeave,
  robotPose,
  travelNow,
  travelRoute,
  type Pose,
  type TravelNow,
} from "../core/travel.ts";
import { renderDeviceMarker } from "./device-marker.ts";
import {
  countedOf,
  extraLines,
  lettersOf,
  rowLetters,
  textRows,
  type ExtraLine,
} from "./extra-values.ts";
import { DOUBLE_TAP_MS } from "./taps.ts";

/** A tap this close to a device still counts, so small icons are easy to hit. */
const TAP_REACH = 14;
/** Small lamps are as easy to hit as a button. */
const PIECE_REACH = 20;
const LABEL_SIZE = 12;
/** Metres around places that somebody should look at, to see where that is. */
const PLACES_AROUND = 2.5;
const ALSO_AROUND = 0.7;
/** 15 pictures in a second are enough for a robot that drives slowly. */
const PICTURE_MS = 62;
/** Small text below the name of a room. Only on a large plan, in pixels for each metre. */
const NOTE_SIZE = 11;
const NOTES_FROM = 31;
/** On a heat map, the second line is what one wants to read. */
const VALUE_SIZE = 13;

/** The colours of rooms by `roomKey`, on all floors. Null: nobody knows, so it is hatched. */
export type RoomTints = ReadonlyMap<string, string | null>;

/** The colours of a theme for things around the plan. Nothing for the standard theme. */
export const stageVars = ({ stage, top, parts }: Paint): Record<string, string> =>
  stage
    ? {
        // What inherits its colour would take the one of Home Assistant otherwise.
        color: stage.text,
        "--ph-surface": stage.surface,
        "--ph-text": stage.text,
        "--ph-text-2": stage.quiet,
        "--ph-line": stage.border,
        "--ph-wall": top,
        "--ph-frame": parts.frame,
        "--ph-glass": parts.glass,
        "--ph-accent": stage.accent,
        "--ph-on-accent": stage.onAccent,
        // The theme of the plan wins from the choice of this device.
        "--ph-own-accent": stage.accent,
        "--ph-own-on-accent": stage.onAccent,
        // Home Assistant's name for text on top of the accent.
        "--text-primary-color": stage.onAccent,
        "--ph-chosen": stage.accent,
        "--ph-sight": "#1f9fd6",
        "--ph-plate": stage.plate,
        "--ph-on-plate": stage.onPlate ?? "#eef3ff",
      }
    : {};

/** A place that somebody should look at, for example where an alarm started. */
export interface Pin {
  readonly id: string;
  readonly floorId: string;
  readonly at: Point;
  /** Height above the floor. */
  readonly z: number;
  /** A number, or nothing for a ring that pulses. */
  readonly text: string;
  readonly label: string;
}

/** Something that lies on top of the plan and moves with it, for example the energy. */
export interface PlanOverlay extends HTMLElement {
  /** Called for every move, so it has to be quick. */
  place(
    size: Size,
    screenOf: (p: Point, z: number) => Point | null,
    pixelsPerMetre: number,
    /** Where the buttons of devices are. */
    devices: () => readonly Box[],
    /** One looks from the side, so things can stand above the plan. */
    isDeep: boolean,
  ): void;
  /** Returns whether the tap was for something in it. */
  tap(point: Point): boolean;
  /** What names of rooms should not cover, on the screen. */
  boxes(): readonly Box[];
  /** The view puts a function here that is called when these boxes are at other places. */
  onLayout: () => void;
}

/** Cards with what plays. They lie above the plan, and their buttons do not move it. */
export interface PlayerCards extends HTMLElement {
  /** Decides which players have a card. The others show their title next to their button. */
  choose(
    players: readonly { readonly device: Device; readonly at: Point | null }[],
    size: Size,
  ): ReadonlySet<string>;
  /** Called for every move, after `choose`. */
  place(devices: readonly Box[]): void;
  /** Where the cards are on the screen. */
  readonly boxes: readonly Box[];
  /** The view puts a function here that is called when other players should have a card. */
  onLayout: () => void;
}

/**
 * What the 2D and the 3D view have in common: the buttons of devices, doors and rooms on
 * top of the picture, and what happens when they are tapped. The views only say where a
 * point of the plan is on the screen.
 *
 * @fires room-selected with `{ roomId: string | null }`
 * @fires room-double-tapped with `{ roomId: string }`. Prevented when it did something.
 */
export abstract class ExoPlanView extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @property({ attribute: false }) floor?: Floor;
  /** All floors: one sees the lower ones through holes, and 3D can show several at once. */
  @property({ attribute: false }) plan?: Plan;
  @property({ attribute: false }) selectedRoom: string | null = null;
  /** Home Assistant is dark. A theme can be dark or light anyway: see `paint`. */
  @property({ type: Boolean, reflect: true }) dark = false;
  @property({ attribute: false }) theme: ThemeId = "home";
  /** Another colour for the glowing lines of some themes. */
  @property({ attribute: false }) accent: string | null = null;
  /** Day or night, whatever the sun does. */
  @property({ attribute: false }) daytime: Daytime = "auto";
  /** On a dashboard, one finger can also scroll the page. */
  @property({ type: Boolean }) scrollPage = false;
  @property({ type: Boolean }) showRoomNames = true;
  @property({ type: Boolean }) showDevices = true;
  /** On all floors. Pins with numbers are connected in their order. */
  @property({ attribute: false }) pins: readonly Pin[] = [];
  @property({ attribute: false }) overlay: PlanOverlay | null = null;
  @property({ attribute: false }) players: PlayerCards | null = null;
  /** A small second line below the name of a room. */
  @property({ attribute: false }) roomNotes: ReadonlyMap<string, string> | null = null;
  /** A heat map: every room has one colour instead of its floor. */
  @property({ attribute: false }) tints: RoomTints | null = null;
  /** Places outside of the house that one has to see as well. */
  @property({ attribute: false }) alsoShow: readonly Point[] | null = null;
  /** Start with the whole garden, not only with the house. */
  @property({ type: Boolean }) wholeGarden = false;

  private spots: ReadonlyMap<string, Point | null> = new Map();
  /** Lines from values that had to move away to their piece of furniture. */
  private leads = "";
  /** Devices with a card. */
  private carded: ReadonlySet<string> = new Set();
  /** Where something that plays went, away from other devices. */
  private readonly places = new Map<string, number>();
  private readonly widths = new Map<string, Point>();
  private widthsFor = "";
  private dimming: { entity: string; start: Point; from: number; to: number } | null = null;
  private roomTimer: ReturnType<typeof setTimeout> | undefined;
  size: Size = { width: 0, height: 0 };
  protected geometry?: FloorGeometry;
  private labels: { look: readonly number[]; places: Map<string, Point | null> } | null = null;

  /** Where a point of the plan is on the screen, `z` metres above the floor. */
  protected abstract screenOf(p: Point, z: number): Point | null;
  /** The point on the floor under a point of the screen. */
  protected abstract floorPoint(p: Point): Point | null;
  protected abstract get pixelsPerMetre(): number;
  protected get isDeep(): boolean {
    return false;
  }
  /**
   * Describes from where one looks. Names of rooms get new places when one of the numbers
   * changed by more than 1. Until then they keep their place in the plan.
   */
  protected abstract get look(): readonly number[];
  /** Moves close to some places on this floor, so that one sees all of them. */
  showPlaces(places: readonly { readonly at: Point }[]): void {
    const box = boundsOf(places.map((p) => p.at));
    if (!box || this.size.width === 0) return;
    this.showArea({
      minX: box.minX - PLACES_AROUND,
      minY: box.minY - PLACES_AROUND,
      maxX: box.maxX + PLACES_AROUND,
      maxY: box.maxY + PLACES_AROUND,
    });
  }

  protected abstract showArea(area: Bounds): void;

  /** Shows the whole floor: the house, or with `wholeGarden` everything around it as well. */
  abstract fit(animate?: boolean): void;

  /** Somebody moved the plan, so a new size must not fit it again. */
  protected touched = false;
  /** Everything was asked for, not only the house. */
  private withGarden = false;

  /** What `fit` shows. */
  protected get fitsAll(): boolean {
    return this.wholeGarden || this.withGarden || this.editing;
  }

  protected withAlso<T extends Bounds>(box: T): T {
    const more = boundsOf(this.alsoShow ?? []);
    if (!more) return box;
    return {
      ...box,
      minX: Math.min(box.minX, more.minX - ALSO_AROUND),
      minY: Math.min(box.minY, more.minY - ALSO_AROUND),
      maxX: Math.max(box.maxX, more.maxX + ALSO_AROUND),
      maxY: Math.max(box.maxY, more.maxY + ALSO_AROUND),
    };
  }

  /**
   * For the button and a double tap: the house first, then everything around it, and back.
   * After somebody moved the plan, it first goes back to where it was.
   */
  fitNext(): void {
    const { geometry } = this;
    const hasGarden = geometry !== undefined && geometry.house !== geometry.bounds;
    if (hasGarden && !this.touched && !this.selectedRoom) this.withGarden = !this.withGarden;
    this.fit();
  }

  /** Back to the first look, for example when nobody uses a wall tablet. */
  home(): void {
    this.withGarden = false;
    this.fit();
  }

  /** In the editor, taps change the plan and never switch a real lamp. */
  protected get editing(): boolean {
    return false;
  }

  protected isSelected(_device: Device): boolean {
    return false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // What a machine still needs has changed in the meantime.
    if (this.hasUpdated && this.minute === undefined) this.followChores();
    if (this.hasUpdated) this.followTravellers();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.roomTimer);
    clearTimeout(this.minute);
    this.minute = undefined;
    cancelAnimationFrame(this.driving);
    this.driving = 0;
  }

  /** All colours of the plan. The same object as long as nothing changes. */
  protected get paint(): Paint {
    return paintOf(this.theme, this.accent, this.dark, this.daytime);
  }

  /** What the weather is like there. */
  protected get sky(): Sky {
    return skyOf(this.plan?.weather ?? "off", this.hass?.states ?? null);
  }

  /** The light from outside. Some themes have the same one all the time. */
  protected get light(): Daylight {
    const { light } = this.paint;
    const north = this.plan?.north ?? 0;
    return light === "real"
      ? daylight(this.hass?.states ?? null, north, this.sky.sun)
      : fixedLight(light, north);
  }

  /** One stands in the house, so names on the floor would only be in the way. */
  protected get isWalking(): boolean {
    return false;
  }

  /** One sees into the rooms. Otherwise only the roof, and what stands around the house. */
  protected get showsInside(): boolean {
    return true;
  }

  private readonly isInView = ([x, y]: Point): boolean =>
    this.showsInside || !this.geometry || !roomAt(this.geometry, [x, y]);

  private get pieceButtons(): readonly PieceButton[] {
    if (!this.floor) return [];
    return pieceButtons(this.floor).filter(({ piece }) => this.isInView([piece.x, piece.y]));
  }

  private get pieceMarks(): readonly MarkedPiece[] {
    if (!this.plan || !this.floor || !this.showDevices) return [];
    return pieceMarks(this.plan, this.floor, this.hass?.states ?? null).filter(({ piece }) =>
      this.isInView([piece.x, piece.y]),
    );
  }

  private get sensorDoors(): readonly SensorDoor[] {
    if (!this.floor) return [];
    // An awning is a button itself.
    return sensorDoors(this.floor).filter(
      ({ center, door }) => !isCloth(door.kind) && this.isInView(center),
    );
  }

  private get openings(): readonly OpeningGeometry[] {
    return this.showsInside ? (this.geometry?.openings ?? []) : [];
  }

  /** A theme brings its own colours for everything on top of the plan. */
  protected get stageClass(): string {
    return `stage${this.paint.stage ? " plates" : ""}${this.tints ? " heated" : ""}`;
  }

  protected get stageStyle(): DirectiveResult | typeof nothing {
    const { stage } = this.paint;
    if (!stage) return nothing;
    const isNight = stage.nightBack && sunIsDown(this.hass?.states);
    const background = isNight ? stage.nightBack : stage.back;
    return styleMap({ background, ...stageVars(this.paint) });
  }

  /** The floor that one sees through the holes of this one. */
  protected get below(): FloorGeometry | null {
    const { floor, plan } = this;
    if (!floor || floor.holes.length === 0) return null;
    const i = plan?.floors.findIndex((f) => f.id === floor.id) ?? -1;
    return i > 0 ? floorGeometry(plan!.floors[i - 1]!) : null;
  }

  private readonly counted = new CountedValues(this);

  /** What furniture tells about the work at home, and when one has to look again. */
  private noteTags: readonly NoteTag[] = [];
  private choresFor = "";
  private minute: ReturnType<typeof setTimeout> | undefined;

  /** Returns whether one reads something else now. */
  private findChores(): boolean {
    const { floor, hass } = this;
    const found: PieceChores[] =
      floor && hass && !this.editing ? choresOn(floor, hass.states, Date.now()) : [];
    const words = found.map(({ piece, notes }) => `${piece.id}${sayAll(notes)}`).join();
    const isNew = words !== this.choresFor;
    this.choresFor = words;
    this.noteTags = found.map(choreTag);
    return isNew;
  }

  /** Minutes go by without any news from Home Assistant, and at midnight, "tomorrow" is over. */
  private readonly followChores = (): void => {
    this.minute = undefined;
    const tags = this.noteTags;
    if (this.findChores()) this.requestUpdate();
    else this.noteTags = tags;
    if (this.editing || !this.isConnected) return;
    if (!this.floor?.furniture.some((f) => f.chores.length > 0)) return;
    this.minute = setTimeout(this.followChores, 60_000 - (Date.now() % 60_000) + 50);
  };

  // -------------------------------------------------------------------------------------
  // Robots and vehicles

  /** The floors that one sees. */
  protected get travelFloors(): readonly Floor[] {
    return this.floor ? [this.floor] : [];
  }

  /** What is not where it was drawn, by `floor/piece`. Null: it is not here at all. */
  protected absent: ReadonlyMap<string, TravelNow> = new Map();
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  private driving = 0;
  private lastPicture = 0;

  private findTravellers(): void {
    const { hass, floor } = this;
    const absent = new Map<string, TravelNow>();
    if (hass && !this.editing) {
      for (const one of this.travelFloors) {
        const movable = one.furniture.filter((f) => f.travel || canLeave(f));
        if (movable.length === 0) continue;
        const geometry = floorGeometry(one);
        const rooms = roomNames(hass, one);
        for (const piece of movable) {
          const now = travelNow(piece, hass.states, rooms, geometry);
          if (!now) continue;
          const hasLeft =
            now.isAway || (now.room !== null && travelRoute(geometry, now.room, piece) !== null);
          if (hasLeft) absent.set(`${one.id}/${piece.id}`, now);
          if (now.note && one === floor)
            this.noteTags = [...this.noteTags, travelTag(piece, now.note)];
        }
      }
    }
    this.absent = absent;
  }

  /** Puts them where they are. Cheap, because it runs many times in a second. */
  protected abstract placeTravellers(poses: ReadonlyMap<string, Pose | null>): void;

  private showTravellers(): void {
    const poses = new Map<string, Pose | null>();
    for (const [key, now] of this.absent) {
      const floor = this.travelFloors.find((f) => key === `${f.id}/${now.piece.id}`);
      if (!floor) continue;
      const time = this.calm.matches ? now.since : Date.now();
      poses.set(key, now.isAway ? null : robotPose(floorGeometry(floor), now, time));
    }
    this.placeTravellers(poses);
  }

  private readonly drive = (time: number): void => {
    this.driving = requestAnimationFrame(this.drive);
    if (time - this.lastPicture < PICTURE_MS) return;
    this.lastPicture = time;
    this.showTravellers();
  };

  private followTravellers(): void {
    const drives =
      this.isConnected && !this.calm.matches && [...this.absent.values()].some((n) => n.drives);
    if (drives === this.driving > 0) return;
    cancelAnimationFrame(this.driving);
    this.driving = drives ? requestAnimationFrame(this.drive) : 0;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (this.floor) this.geometry = floorGeometry(this.floor);
    if (this.hass) {
      this.counted.follow(this.hass, this.showDevices ? this.shownDevices.flatMap(countedOf) : []);
    }
    this.findChores();
    if (this.minute === undefined) this.followChores();
    this.findTravellers();
    if (this.players) this.players.onLayout = () => this.placeMarkers();
    if (changed.has("overlay") && this.overlay) {
      this.overlay.onLayout = () => {
        this.labels = null;
        if (this.geometry) this.placeNames(this.geometry);
      };
    }
  }

  protected override updated(_changed: PropertyValues<this>): void {
    this.showTravellers();
    this.followTravellers();
    this.labels = null;
    this.widths.clear();
  }

  protected get stage(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(".stage");
  }

  // -------------------------------------------------------------------------------------
  // Places on the screen

  /** Puts all buttons in place. Cheap, because it runs on every frame while moving. */
  protected placeMarkers(): void {
    const { geometry, renderRoot: root, stage } = this;
    if (!geometry || !stage || this.size.width === 0) return;
    stage.style.setProperty("--marker", `${this.markerSize}px`);
    stage.style.setProperty("--player", `${this.playerSize}px`);
    stage.classList.toggle("no-notes", !this.hasNotes);
    stage.classList.toggle("edits", this.editing);
    this.spots = this.findSpots();
    this.renderRoot.querySelector(".leads path")?.setAttribute("d", this.leads);
    for (const element of root.querySelectorAll<HTMLElement>("[data-device]")) {
      const id = element.dataset["device"]!;
      if (this.spots.has(id)) put(element, this.spots.get(id)!);
      element.classList.toggle("carded", this.carded.has(id));
    }
    for (const element of root.querySelectorAll<HTMLElement>("[data-opening]")) {
      const g = geometry.openings.find((o) => o.opening.id === element.dataset["opening"]);
      if (!g) continue;
      put(element, this.screenOf(g.center, g.opening.sill + g.opening.height / 2));
      const reach = Math.max(24, (g.to - g.from) * this.pixelsPerMetre);
      element.style.width = `${reach}px`;
      element.style.height = `${reach}px`;
    }
    const doors = new Map(this.sensorDoors.map((d) => [d.id, d]));
    for (const element of root.querySelectorAll<HTMLElement>("[data-piece-door]")) {
      const door = doors.get(element.dataset["pieceDoor"]!);
      if (!door) continue;
      put(element, this.screenOf(door.center, door.z));
      const reach = Math.max(24, door.door.parts[0]!.w * this.pixelsPerMetre);
      element.style.width = `${reach}px`;
      element.style.height = `${reach}px`;
    }
    const lamps = new Map(this.pieceButtons.map((b) => [b.device.id, b.piece]));
    for (const element of root.querySelectorAll<HTMLElement>("[data-piece]")) {
      const piece = lamps.get(element.dataset["piece"]!);
      if (piece) this.placePiece(element, this.outlineOf(piece));
    }
    this.placeMarks();
    this.placePins();
    this.overlay?.place(
      this.size,
      (p, z) => this.screenOf(p, z),
      this.pixelsPerMetre,
      () => this.deviceBoxes(),
      this.isDeep,
    );
    // Also people and what else is on the plan should not be below a card.
    this.players?.place([...this.deviceBoxes(), ...(this.overlay?.boxes() ?? [])]);
    this.placeNames(geometry);
  }

  /** As large as the piece. Only what is really on the piece reacts to the mouse. */
  private placePiece(element: HTMLElement, outline: readonly Point[]): void {
    if (outline.length === 0) {
      element.hidden = true;
      return;
    }
    const { minX, minY, maxX, maxY } = boundsOf(outline)!;
    put(element, [(minX + maxX) / 2, (minY + maxY) / 2]);
    element.style.width = `${(maxX - minX).toFixed(1)}px`;
    element.style.height = `${(maxY - minY).toFixed(1)}px`;
    const corners = outline.map(
      ([x, y]) => `${(x - minX).toFixed(1)}px ${(y - minY).toFixed(1)}px`,
    );
    element.querySelector("i")!.style.clipPath = `polygon(${corners.join()})`;
  }

  private placeMarks(): void {
    const elements = this.renderRoot.querySelectorAll<SVGGElement>("[data-mark]");
    if (elements.length === 0) return;
    const marks = new Map(this.pieceMarks.map((m) => [m.id, m]));
    for (const element of elements) {
      const mark = marks.get(element.dataset["mark"]!);
      if (!mark) continue;
      const { piece, device, look, size } = mark;
      const at = look === "dot" ? this.screenOf([device.x, device.y], device.z) : null;
      if (at) element.setAttribute("transform", `translate(${at.map((n) => n.toFixed(1)).join()})`);
      const line = look === "dot" ? "" : this.markLine(piece, size);
      element.toggleAttribute("hidden", !at && !line);
      if (line) for (const path of element.querySelectorAll("path")) path.setAttribute("d", line);
    }
  }

  /** Around the piece with a little space, and never too small to see. */
  private markLine(piece: Furniture, width: number): string {
    const seen = hull(
      silhouette(piece).flatMap(([x, y, z]): Point[] => {
        const at = this.screenOf([x, y], z);
        return at ? [at] : [];
      }),
    );
    if (seen.length < 3) return "";
    const { minX, minY, maxX, maxY } = boundsOf(seen)!;
    const [cx, cy] = [(minX + maxX) / 2, (minY + maxY) / 2];
    const grow = (size: number): number => Math.max(size + width + 3.5, 18) / Math.max(size, 1);
    const [gx, gy] = [grow(maxX - minX), grow(maxY - minY)];
    const points = seen.map(
      ([x, y]) => `${(cx + (x - cx) * gx).toFixed(1)} ${(cy + (y - cy) * gy).toFixed(1)}`,
    );
    return `M${points.join("L")}Z`;
  }

  private get hasNotes(): boolean {
    return this.tints !== null || this.pixelsPerMetre >= NOTES_FROM;
  }

  private get floorPins(): readonly Pin[] {
    return this.pins.filter((p) => p.floorId === this.floor?.id);
  }

  /** The numbers, and the line from one to the next. */
  private placePins(): void {
    const pins = this.floorPins;
    if (pins.length === 0) return;
    const spots = new Map(pins.map((p) => [p.id, this.screenOf(p.at, p.z)] as const));
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>("[data-pin]")) {
      put(element, spots.get(element.dataset["pin"]!) ?? null);
    }
    const line = pins.flatMap((p) => {
      const at = p.text ? spots.get(p.id) : null;
      return at ? [`${at[0].toFixed(1)} ${at[1].toFixed(1)}`] : [];
    });
    this.renderRoot
      .querySelector(".way path")
      ?.setAttribute("d", line.length > 1 ? `M${line.join("L")}` : "");
  }

  private get markerSize(): number {
    return Math.round(Math.min(40, Math.max(20, this.pixelsPerMetre * 0.5)));
  }

  private placeNames(geometry: FloorGeometry): void {
    const { look } = this;
    if (!this.labels || look.some((v, i) => Math.abs(v - this.labels!.look[i]!) > 1)) {
      this.labels = { look, places: this.findNamePlaces(geometry) };
    }
    const { places } = this.labels;
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>("[data-room]")) {
      const at = places.get(element.dataset["room"]!) ?? null;
      put(element, at && this.screenOf(at, 0));
    }
  }

  /** Players stay large enough to read what they play. */
  private get playerSize(): number {
    return this.editing ? this.markerSize : Math.max(28, this.markerSize);
  }

  /** The editor also shows what is only planned. */
  private get shownDevices(): readonly ShownDevice[] {
    const floor = this.geometry?.floor;
    if (!floor) return [];
    const all = this.editing
      ? [...floor.devices, ...linkedDevices(floor)]
      : this.noteTags.length > 0
        ? [...shownDevices(floor), ...this.noteTags]
        : shownDevices(floor);
    return this.showsInside ? all : all.filter((d) => this.isInView([d.x, d.y]));
  }

  private plays({ entity_id, display }: Device): boolean {
    return (
      domainOf(entity_id) === "media_player" &&
      /^(auto|label)$/.test(display) &&
      isPlaying(this.hass?.states[entity_id])
    );
  }

  /** Where every device is on the screen. Something that plays moves away from others. */
  private findSpots(): Map<string, Point | null> {
    const spots = new Map<string, Point | null>();
    const { editing } = this;
    /** What finds a place next to other devices: titles of players, and values on furniture. */
    const movers: ShownDevice[] = [];
    const all: { device: Device; at: Point | null }[] = [];
    for (const device of this.shownDevices) {
      const at = this.screenOf([device.x, device.y], device.z);
      spots.set(device.id, at);
      if (editing) continue;
      if (device.plate) movers.push(device);
      if (domainOf(device.entity_id) !== "media_player") continue;
      all.push({ device, at });
      if (this.plays(device)) movers.push(device);
    }
    this.carded = this.players?.choose(all, this.size) ?? new Set();
    this.leads = "";
    if (movers.length === 0) return spots;
    const boxes = new Map<string, Box>();
    for (const device of this.shownDevices) {
      const at = spots.get(device.id);
      if (at && device.display !== "hidden") boxes.set(device.id, this.boxAt(device, at));
    }
    for (const mover of movers) {
      const { id, plate } = mover;
      const weight = isNoteTag(mover) ? 4 : 1;
      const [at, box] = [spots.get(id), boxes.get(id)];
      if (!at || !box || this.carded.has(id)) continue;
      boxes.delete(id);
      const found = besides(box, [...boxes.values()], this.size.width, this.places.get(id), weight);
      this.places.set(id, found.place);
      boxes.set(id, found.box);
      spots.set(id, [found.box.x + box.w / 2, found.box.y + box.h / 2]);
      if (plate) this.leads += leadOf(at, found.box);
    }
    return spots;
  }

  /** What a player shows next to its cover. */
  private titleOf({ entity_id, display }: Device): string | null {
    if (domainOf(entity_id) !== "media_player" || display === "icon") return null;
    const state = this.hass?.states[entity_id];
    const { title } = mediaNow(state);
    return title ?? (state && isPlaying(state) ? stateText(this.hass!, state) : null);
  }

  private get letterWidth(): number {
    return (this.markerSize * 0.2 + 6) * 0.56;
  }

  /** A counter also says which time its number is about. */
  private counterWidth(device: Device): number {
    const state = this.hass?.states[device.entity_id];
    if (!state || device.display === "icon") return 0;
    const { value, period } = countedText(this.hass!, state, this.counted.of(device, this.hass!));
    const letters = value.length + 0.82 * (period?.length ?? 0);
    return period && device.show_period
      ? this.markerSize * 0.66 + 2 + this.letterWidth * letters
      : 0;
  }

  private extrasOf(device: Device): ExtraLine[] {
    const { hass } = this;
    if (!hass || device.values.length === 0) return [];
    return extraLines(hass, device, (value) => this.counted.of(value, hass));
  }

  /** The values that one sees next to the button. From far away, only some of them. */
  private linesNow(device: ShownDevice): ExtraLine[] {
    if (device.display === "picture") return [];
    const lines = this.extrasOf(device);
    if (this.hasNotes) return lines;
    const saysMore = device.plate === "state" || saysValue(device) || this.plays(device);
    return saysMore ? [] : lines.slice(0, 1).map((line) => ({ ...line, name: null, period: null }));
  }

  private boxAt(device: ShownDevice, [x, y]: Point): Box {
    // The same for every frame while the plan turns.
    const look = `${this.markerSize} ${this.hasNotes}`;
    if (look !== this.widthsFor) this.widths.clear();
    this.widthsFor = look;
    // Its card says everything. What is left is a round button.
    if (this.carded.has(device.id)) {
      const r = this.playerSize / 2 + 2;
      return { x: x - r, y: y - r, w: 2 * r, h: 2 * r };
    }
    let size = this.widths.get(device.id);
    if (!size) this.widths.set(device.id, (size = this.sizeOf(device)));
    const [w, h] = size;
    return { x: x - w / 2 - 2, y: y - h / 2 - 2, w: w + 4, h: h + 4 };
  }

  private sizeOf(device: ShownDevice): Point {
    const { markerSize: marker } = this;
    if (isNoteTag(device)) {
      const high = device.lines.length * (marker * 0.2 + 6) * 1.35 + 6;
      return [
        marker * 0.6 + this.letterWidth * tagLetters(device.lines),
        Math.max(marker * 0.8, high),
      ];
    }
    const style = device.style ?? PLAIN_BUTTON;
    const size = style.size / 100;
    if (style.rows && this.hass && device.display !== "picture") {
      const { hass } = this;
      const counted = this.counted.of(device, hass);
      const rows = textRows(hass, device, style.rows, this.extrasOf(device), counted);
      const wide = this.letterWidth * size * Math.max(0, ...rows.map(rowLetters));
      const high =
        rows.reduce((sum, row) => sum + row.size, 0) * (marker * 0.2 + 6) * 1.25 * size + 6;
      const icon = style.show_icon ? marker : 0;
      return style.stacked
        ? [Math.max(icon, wide + marker * 0.6), icon + high]
        : [icon + marker * 0.6 + wide, Math.max(marker, high)];
    }
    const [width, h] = this.mainSizeOf(device);
    const w = width > marker ? width * size : width;
    const lines = this.linesNow(device);
    const words = device.display === "picture" ? [] : (style.text ?? "").trim().split("\n");
    const own = words.reduce((most, line) => Math.max(most, line.length), 0);
    const count = lines.length + (own > 0 ? words.length : 0);
    if (count === 0) return [w, Math.max(h, (marker * 0.2 + 6) * 1.25 * size)];
    const wide = this.letterWidth * size * Math.max(own, lettersOf(lines));
    const high = count * (marker * 0.2 + 6) * 1.25 * size + 6;
    return style.stacked
      ? [Math.max(w, wide + marker * 0.6), h + high]
      : [w + marker * 0.5 + wide, Math.max(h, high)];
  }

  /** Without the other values. */
  private mainSizeOf(device: ShownDevice): Point {
    if (device.plate === "values") return [0, this.markerSize];
    const plays = this.plays(device);
    const marker = plays ? this.playerSize : this.markerSize;
    if (device.display === "picture") return [marker * 3.2, marker * 1.8];
    const readable = this.hasNotes || (plays && !this.editing);
    const title = readable ? this.titleOf(device) : null;
    const isValue = device.plate === "state" || saysValue(device);
    const w = title
      ? Math.min(marker * 2.6 + 46, marker * 1.4 + title.length * (marker * 0.07 + 3.8))
      : isValue
        ? Math.max(marker * 1.9, this.counterWidth(device))
        : marker;
    return [w, marker];
  }

  /** Where the buttons of devices are on the screen. */
  private deviceBoxes(): Box[] {
    if (!this.showDevices) return [];
    return this.shownDevices.flatMap((device) => {
      const at = this.spots.get(device.id);
      return at && (this.editing || device.display !== "hidden") ? [this.boxAt(device, at)] : [];
    });
  }

  /** Returns plan points. */
  private findNamePlaces(geometry: FloorGeometry): Map<string, Point | null> {
    const devices = [
      ...this.deviceBoxes(),
      ...(this.overlay?.boxes() ?? []),
      ...(this.players?.boxes ?? []),
    ];
    const spaces = [
      ...geometry.rooms.map(({ room, inner, label }) => ({ room, inner, label })),
      ...geometry.grounds.map(({ ground, label }) => ({
        room: ground,
        inner: ground.points,
        label,
      })),
    ].filter((g) => g.room.name);
    const noteSize = this.tints ? VALUE_SIZE : NOTE_SIZE;
    const labels = spaces.flatMap((g): LabelRequest[] => {
      const corners = g.inner.map((p) => this.screenOf(p, 0));
      const { name_at } = g.room;
      const at = this.screenOf(name_at ?? g.label, 0);
      if (!at || corners.includes(null)) return [];
      const xs = corners.map((p) => p![0]);
      const ys = corners.map((p) => p![1]);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      const note = this.hasNotes ? (this.roomNotes?.get(g.room.id) ?? "") : "";
      return [
        {
          id: g.room.id,
          at,
          fixed: name_at !== null,
          w: Math.max(g.room.name.length * LABEL_SIZE, note.length * noteSize) * 0.56 + 8,
          h: LABEL_SIZE + 6 + (note ? noteSize + 2 : 0),
          room: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y },
        },
      ];
    });
    const places = placeLabels(labels, devices, this.editing);
    return new Map(
      spaces.map(({ room, label }) => {
        const p = places.get(room.id);
        if (p) return [room.id, room.name_at ?? this.floorPoint(p)];
        // Without space for it, one could not drag it.
        return [room.id, this.isNameMovable(room.id) ? (room.name_at ?? label) : null];
      }),
    );
  }

  /** The name of a room at a screen point, and where its middle is on the plan. */
  protected nameAt([x, y]: Point, reach: number): { id: string; at: Point } | null {
    const box = this.getBoundingClientRect();
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>("[data-room]")) {
      const id = element.dataset["room"]!;
      const at = this.labels?.places.get(id);
      if (!at || element.hidden) continue;
      const r = element.getBoundingClientRect();
      const [left, top] = [r.left - box.left, r.top - box.top];
      if (
        x >= left - reach &&
        x <= left + r.width + reach &&
        y >= top - reach &&
        y <= top + r.height + reach
      ) {
        return { id, at };
      }
    }
    return null;
  }

  /** In the editor, one can drag the name of what is selected. */
  protected isNameMovable(_id: string): boolean {
    return false;
  }

  // -------------------------------------------------------------------------------------
  // Taps

  /** The device at a screen point. Of two that are close, the nearer one wins. */
  protected deviceAt(point: Point, reach = TAP_REACH): Device | null {
    const { geometry } = this;
    if (!geometry || !this.showDevices) return null;
    const box = this.getBoundingClientRect();
    let best: Device | null = null;
    let bestDistance = reach;
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>("[data-device]")) {
      if (element.hidden) continue;
      const r = element.getBoundingClientRect();
      const dx = Math.max(r.left - box.left - point[0], 0, point[0] - (r.right - box.left));
      const dy = Math.max(r.top - box.top - point[1], 0, point[1] - (r.bottom - box.top));
      // What plays lies on top of other devices.
      const d = Math.hypot(dx, dy) - (element.classList.contains("playing") ? 0.5 : 0);
      if (d <= bestDistance) {
        const device = this.shownDevices.find((i) => i.id === element.dataset["device"]);
        if (device) {
          best = device;
          bestDistance = d - 0.01;
        }
      }
    }
    return best;
  }

  /** A view that draws signs for locks tells here which one is at a screen point. */
  protected lockAt(_point: Point): string | null {
    return null;
  }

  /**
   * What a tap next to the devices means: a lock, the entity of a door or window, or the
   * sensor on a door of a piece of furniture. The nearest one wins.
   */
  private sensorAt(point: Point): string | null {
    const { geometry, floor } = this;
    if (!geometry || !floor) return null;
    const lock = this.lockAt(point);
    if (lock) return lock;
    const near: { entity: string; gap: number }[] = [];
    for (const g of this.openings) {
      const entity = mainEntity(g, this.hass?.states ?? null);
      const at = entity && this.screenOf(g.center, g.opening.sill + g.opening.height / 2);
      if (!at) continue;
      const gap = distance(at, point);
      if (gap < Math.max(20, ((g.to - g.from) / 2) * this.pixelsPerMetre)) {
        near.push({ entity, gap });
      }
    }
    for (const { center, z, piece, sensor } of this.sensorDoors) {
      const at = this.screenOf(center, z);
      if (!at) continue;
      const gap = distance(at, point);
      if (gap < 18 || pointInPolygon(point, this.outlineOf(piece))) {
        near.push({ entity: sensor, gap });
      }
    }
    return near.sort((a, b) => a.gap - b.gap)[0]?.entity ?? null;
  }

  /** The lamp or other piece at a screen point that switches something. Of two, the smaller one. */
  private pieceAt(point: Point, reach: number): Device | null {
    if (!this.floor || !this.showDevices) return null;
    let best: Device | null = null;
    let smallest = Infinity;
    for (const { piece, device } of this.pieceButtons) {
      const outline = this.outlineOf(piece);
      if (outline.length === 0) continue;
      const { minX, minY, maxX, maxY } = boundsOf(outline)!;
      const isNear = distance(point, [(minX + maxX) / 2, (minY + maxY) / 2]) <= reach;
      if (!isNear && !pointInPolygon(point, outline)) continue;
      const area = (maxX - minX) * (maxY - minY);
      if (area < smallest) [best, smallest] = [device, area];
    }
    return best;
  }

  /** What a tap switches or opens: exactly there first, then a little next to it. */
  private targetAt(point: Point): Device | null {
    return (
      this.deviceAt(point, 0) ??
      this.pieceAt(point, 0) ??
      this.deviceAt(point) ??
      this.pieceAt(point, PIECE_REACH)
    );
  }

  /** A piece of furniture as it is on the screen. */
  private outlineOf(f: Furniture): Point[] {
    const corners = rectangle([f.x, f.y], f.w, f.d, f.rotation);
    return hull(
      corners.flatMap((p) =>
        [f.z, f.z + f.h].flatMap((z): Point[] => {
          const at = this.screenOf(p, z);
          return at ? [at] : [];
        }),
      ),
    );
  }

  onTap(point: Point, _event?: PointerEvent): void {
    clearTimeout(this.roomTimer);
    if (this.overlay?.tap(point)) return;
    const device = this.targetAt(point);
    if (device) {
      this.act(device, "tap");
      return;
    }
    const sensor = this.sensorAt(point);
    // Who walks goes through the door. Its sensor is there for a longer press.
    if (sensor && !this.isWalking) {
      this.showSensor(sensor);
      return;
    }
    this.onFloorTap(point);
  }

  /** There is no button and nothing to switch at this point. */
  protected onFloorTap(point: Point): void {
    const at = this.floorPoint(point);
    const place = at && this.geometry ? placeAt(this.geometry, at) : null;
    // Lamps react at once. A room waits, because two taps mean "show everything".
    this.roomTimer = setTimeout(() => {
      fireEvent(this, "room-selected", { roomId: place?.id ?? null });
    }, DOUBLE_TAP_MS);
  }

  onDoubleTap(point: Point, _event?: PointerEvent): void {
    clearTimeout(this.roomTimer);
    const device = this.targetAt(point);
    if (device) {
      this.act(device, "tap");
      return;
    }
    const at = this.floorPoint(point);
    const place = !this.editing && at && this.geometry ? placeAt(this.geometry, at) : null;
    // Whoever shows the plan can use it for the lights of a room. Otherwise, it shows everything.
    const event = new CustomEvent("room-double-tapped", {
      detail: { roomId: place?.id },
      cancelable: true,
    });
    if (!place || this.dispatchEvent(event)) this.fitNext();
  }

  /** From one side to the other, starting at a lamp: it gets darker or brighter. */
  onSwipeStart(start: Point, now: Point): boolean {
    if (this.editing || Math.abs(now[0] - start[0]) <= Math.abs(now[1] - start[1])) return false;
    const device = this.deviceAt(start, 0) ?? this.pieceAt(start, 0);
    const lamp = device && this.hass?.states[device.entity_id];
    if (!device || device.tap_action?.action === "none" || !canDim(lamp ?? undefined)) return false;
    const from = brightnessOf(lamp!);
    this.dimming = { entity: device.entity_id, start, from, to: from };
    this.onSwipe(now);
    return true;
  }

  onSwipe(point: Point): void {
    const { dimming } = this;
    if (!dimming) return;
    const { start, from } = dimming;
    dimming.to = swipedTo(from, point[0] - start[0]);
    this.showDimming();
  }

  /** Home Assistant only hears about the end. Some lamps would not follow. */
  onSwipeEnd(isDone: boolean): void {
    const { dimming, hass } = this;
    this.dimming = null;
    this.showDimming();
    if (!isDone || !dimming || !hass || dimming.to === dimming.from) return;
    const { service, data } = dimCall(dimming.to);
    callEntity(hass, dimming.entity, service, data).catch(() => {
      // Home Assistant already shows a message when an action fails.
    });
  }

  /** Not a part of the rendering: it changes with every move of the finger. */
  private showDimming(): void {
    const bubble = this.renderRoot.querySelector<HTMLElement>(".dimming");
    if (!bubble) return;
    const { dimming, size } = this;
    bubble.hidden = dimming === null;
    if (!dimming) return;
    const [x, y] = dimming.start;
    const half = 70;
    // Above the finger, or below it at the top of the plan.
    put(bubble, [Math.min(size.width - half, Math.max(half, x)), y < 90 ? y + 62 : y - 62]);
    bubble.style.setProperty("--part", `${dimming.to}%`);
    bubble.querySelector("b")!.textContent = dimming.to > 0 ? `${dimming.to} %` : t("dim.off");
  }

  onHold(point: Point, _event?: PointerEvent): boolean {
    const device = this.targetAt(point);
    if (device) {
      this.act(device, "hold");
      return true;
    }
    const sensor = this.isWalking ? this.sensorAt(point) : null;
    if (sensor) this.showSensor(sensor);
    return Boolean(sensor);
  }

  private findDevice(id: string): Device | undefined {
    const pieces = this.floor ? pieceButtons(this.floor) : [];
    return (
      this.shownDevices.find((d) => d.id === id) ?? pieces.find((b) => b.device.id === id)?.device
    );
  }

  private act(device: Device, gesture: "tap" | "hold"): void {
    if (!this.hass) return;
    runDeviceAction(this, this.hass, device, gesture).catch(() => {
      // Home Assistant already shows a message when an action fails.
    });
  }

  private showSensor(entity: string | null): void {
    if (entity && this.hass?.states[entity]) showMoreInfo(this, entity);
  }

  /** Clicks without a pointer: from the keyboard or a screen reader. */
  protected onClick(event: MouseEvent): void {
    if (event.detail !== 0 || this.editing) return;
    const target = event.target as HTMLElement;
    const button = target.closest<HTMLElement>(
      "[data-device],[data-piece],[data-opening],[data-piece-door],[data-room]",
    );
    const { piece, opening, pieceDoor, room } = button?.dataset ?? {};
    const device = button?.dataset["device"] ?? piece;
    if (device) {
      const found = this.findDevice(device);
      if (found) this.act(found, "tap");
    } else if (opening) {
      const found = this.geometry?.openings.find((o) => o.opening.id === opening);
      if (found) this.showSensor(mainEntity(found, this.hass?.states ?? null));
    } else if (pieceDoor) {
      const doors = this.floor ? sensorDoors(this.floor) : [];
      this.showSensor(doors.find((d) => d.id === pieceDoor)?.sensor ?? null);
    } else if (room) {
      fireEvent(this, "room-selected", { roomId: room });
    }
  }

  /** A button that gets the focus with the keyboard must be visible. */
  protected focusedDevice(event: FocusEvent): Device | null {
    const { dataset } = event.target as HTMLElement;
    const device = dataset["device"] ?? dataset["piece"];
    const found = device ? this.findDevice(device) : undefined;
    if (!found) return null;
    const at = this.screenOf([found.x, found.y], found.z);
    const { width, height } = this.size;
    const visible = at && at[0] >= 0 && at[1] >= 0 && at[0] <= width && at[1] <= height;
    return visible ? null : found;
  }

  // -------------------------------------------------------------------------------------
  // Rendering

  /** All buttons on top of the plan. `placeMarkers` puts them in place. */
  protected renderMarkers(): TemplateResult | typeof nothing {
    const { geometry, hass, floor } = this;
    if (!geometry || !hass || !floor) return nothing;
    return html`${
      this.showRoomNames && !this.isWalking
        ? repeat(
            [...(this.showsInside ? floor.rooms : []), ...floor.grounds].filter((r) => r.name),
            (r) => r.id,
            (r) =>
              html`<button
                type="button"
                class=${classMap({
                  "room-name": true,
                  selected: r.id === this.selectedRoom,
                  movable: this.isNameMovable(r.id),
                  above: this.overlay !== null,
                  measured: this.tints !== null && (this.roomNotes?.has(r.id) ?? false),
                })}
                data-room=${r.id}
                aria-pressed=${r.id === this.selectedRoom}
              >
                ${r.name}${
                  this.roomNotes?.has(r.id)
                    ? html`<small>${this.roomNotes.get(r.id)}</small>`
                    : nothing
                }
              </button>`,
          )
        : nothing
    }
    ${repeat(
      this.editing ? [] : this.openings.filter((g) => mainEntity(g, this.hass?.states ?? null)),
      (g) => g.opening.id,
      (g) => this.renderOpeningButton(g),
    )}
    ${repeat(
      this.editing ? [] : this.sensorDoors,
      (d) => d.id,
      (d) => this.renderPieceDoorButton(d),
    )}
    ${this.renderMarks()}
    ${repeat(
      this.editing || !this.showDevices ? [] : this.pieceButtons,
      (b) => b.device.id,
      (b) => this.renderPieceButton(b),
    )}
    ${
      this.showDevices && this.shownDevices.some((d) => d.plate)
        ? html`<svg class="leads" aria-hidden="true"><path /></svg>`
        : nothing
    }
    ${(this.showsInside && this.overlay) || nothing}
    ${this.floorPins.length > 0 ? this.renderPins() : nothing}
    ${
      this.showDevices
        ? repeat(
            this.shownDevices.filter((d) => this.editing || d.display !== "hidden"),
            (d) => d.id,
            (d) =>
              isNoteTag(d)
                ? renderNoteTag(d, entityName(hass, d.entity_id))
                : renderDeviceMarker(
                    hass,
                    d,
                    hass.states,
                    this.isSelected(d),
                    this.counted.of(d, hass),
                    this.extrasOf(d),
                  ),
          )
        : nothing
    }
    ${this.editing ? nothing : html`<div class="dimming" aria-hidden="true" hidden><b></b><i></i></div>`}`;
  }

  /** They are not in the stage, because it takes every touch to move the plan. */
  protected renderPlayers(): TemplateResult | typeof nothing {
    if (!this.players || !this.showDevices) return nothing;
    return html`<div class="players" style=${styleMap(stageVars(this.paint))}>
      ${this.players}
    </div>`;
  }

  private renderPins(): TemplateResult {
    return html`<svg class="way" aria-hidden="true"><path /></svg> ${repeat(
        this.floorPins,
        (p) => p.id,
        (p) =>
          html`<div
            class=${p.text ? "pin step" : "pin"}
            data-pin=${p.id}
            role="img"
            aria-label=${p.text ? `${p.text}: ${p.label}` : p.label}
          >
            ${p.text ? html`<b>${p.text}</b>` : nothing}
          </div>`,
      )}`;
  }

  /** Invisible, but lets the keyboard and screen readers reach doors and windows. */
  private renderOpeningButton(g: OpeningGeometry): TemplateResult {
    const state = openingState(g.opening, this.hass!.states);
    const words = [
      t(`opening.${g.opening.type}`),
      state.problem ? problemName(state.problem) : null,
      state.open === null ? null : t(state.open > 0.02 ? "state.open" : "state.closed"),
      state.locked === null ? null : t(state.locked ? "state.locked" : "state.unlocked"),
    ];
    return html`<button
      type="button"
      class="opening-button"
      data-opening=${g.opening.id}
      aria-label=${words.filter(Boolean).join(", ")}
    ></button>`;
  }

  /** Where one can tap on furniture. Also in the editor, so that one sees what one chooses. */
  private renderMarks(): TemplateResult | typeof nothing {
    const marks = this.pieceMarks;
    if (marks.length === 0) return nothing;
    return html`<svg class="marks" aria-hidden="true">
      ${repeat(
        marks,
        (m) => m.id,
        ({ id, look, color, size, isOn }) =>
          svg`<g
            data-mark=${id}
            class=${isOn ? `${look} on` : look}
            style=${`--line: ${size}px${color ? `; --mark: ${color}` : ""}`}
          >
            ${
              look === "dot"
                ? svg`<circle r=${3.5 + size} />`
                : svg`${look === "outline" ? svg`<path class="edge" />` : nothing}<path class="line" />`
            }
          </g>`,
      )}
    </svg>`;
  }

  /** The piece itself is the button. One only sees something when it can not be switched. */
  private renderPieceButton({ device }: PieceButton): TemplateResult {
    const hass = this.hass!;
    const state = hass.states[device.entity_id];
    const { problem } = deviceState(device, hass.states);
    const now = problem ? problemName(problem) : state ? stateText(hass, state) : "";
    const words = `${deviceName(hass, device)}, ${now}`;
    return html`<button
      type="button"
      class=${problem ? "piece-button problem" : "piece-button"}
      data-piece=${device.id}
      aria-label=${words}
      title=${words}
    >
      <i></i>${problem ? html`<b aria-hidden="true">!</b>` : nothing}
    </button>`;
  }

  private renderPieceDoorButton(door: SensorDoor): TemplateResult {
    const { id, sensor } = door;
    const { open, problem } = pieceDoorState(door, this.hass!.states);
    const state = problem ? problemName(problem) : t(open > 0.02 ? "state.open" : "state.closed");
    return html`<button
      type="button"
      class="opening-button"
      data-piece-door=${id}
      aria-label=${`${entityName(this.hass!, sensor)}, ${state}`}
    ></button>`;
  }
}

/** Puts the middle of an element at a point on the screen, or hides it. */
function put(element: HTMLElement, at: Point | null): void {
  element.hidden = at === null;
  if (!at) return;
  element.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px) translate(-50%, -50%)`;
}

const saysValue = ({ entity_id }: Device): boolean => /^(sensor|climate)\./.test(entity_id);

/** From the nearest edge of a box to a point, with a dot there. Nothing when the box covers it. */
function leadOf([x, y]: Point, { x: left, y: top, w, h }: Box): string {
  const from: Point = [
    Math.min(left + w - h / 2, Math.max(left + h / 2, x)),
    Math.min(top + h, Math.max(top, y)),
  ];
  if (x > left && x < left + w && y > top && y < top + h) return "";
  const text = (p: Point): string => p.map((n) => n.toFixed(1)).join(" ");
  return `M${text(from)}L${text([x, y])}m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0`;
}

/** The entity that opens when a door or window is tapped. */
function mainEntity({ opening }: OpeningGeometry, states: States | null): string | null {
  return opening.cover_entity ?? opening.lock_entity ?? openContact(opening, states ?? {});
}
