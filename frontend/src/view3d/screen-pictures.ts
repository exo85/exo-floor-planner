/** Paints what TVs and other screens show, and does so again when that changes. */
import {
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Object3D,
} from "three";
import { darken } from "../core/colors.ts";
import { rotate } from "../core/geometry/vec.ts";
import {
  screensOf,
  shownOn,
  type OnScreen,
  type PlacedScreen,
  type ShownOnScreen,
} from "../core/screens.ts";
import type { Floor } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { t } from "../i18n/index.ts";
import { CAMERA_EVERY_MS, cameraAddress, ownPicture } from "../view/camera-picture.ts";
import { loadLogos, logoPath } from "../view/app-logo.ts";
import { loadOwnFile } from "./own-models.ts";

/** Pixels of the longer side. A TV is never large on the plan. */
const PIXELS = 512;
/** One letter of a title, as a part of the height of the screen. */
const LETTERS = 0.1;

interface Live extends PlacedScreen {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly context: CanvasRenderingContext2D;
  /** What is painted, or on its way. */
  key: string;
  /** Goes up, so that a slow picture does not replace a newer one. */
  turn: number;
  /** When its camera had its last picture. */
  asked: number;
}

export interface ScreenFloor {
  readonly floor: Floor;
  readonly group: Object3D;
  /** One only sees it through a hole. */
  readonly isBehind: boolean;
}

export class ScreenPictures {
  private screens: Live[] = [];
  private groups: readonly Object3D[] = [];
  private hass: HomeAssistant | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private visible = true;

  /** `changed` is called when the plan has to be drawn again. */
  constructor(private readonly changed: () => void) {}

  /** What every screen shows. For tests. */
  get shown(): Record<string, string> {
    return Object.fromEntries(this.screens.map((s) => [s.piece.id, s.key]));
  }

  /** After the floors have been built. */
  setFloors(floors: readonly ScreenFloor[]): void {
    const groups = floors.map((f) => f.group);
    if (groups.length === this.groups.length && groups.every((g, i) => g === this.groups[i])) {
      return;
    }
    this.groups = groups;
    this.clear();
    this.screens = floors.flatMap(({ floor, group, isBehind }) =>
      // They do not fit through a hole anyway.
      isBehind
        ? []
        : screensOf(floor).flatMap((placed) => {
            const live = build(placed);
            if (!live) return [];
            group.add(live.mesh);
            return [live];
          }),
    );
    this.look();
  }

  setHass(hass: HomeAssistant | undefined): void {
    this.hass = hass;
    this.look();
  }

  /** Nothing is loaded for a plan that nobody sees. */
  setVisible(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    this.look();
  }

  dispose(): void {
    this.visible = false;
    this.clear();
    this.groups = [];
  }

  private clear(): void {
    clearTimeout(this.timer);
    for (const live of this.screens) {
      live.turn++;
      live.mesh.material.map?.dispose();
      live.mesh.material.dispose();
      live.mesh.geometry.dispose();
      live.mesh.removeFromParent();
    }
    this.screens = [];
  }

  private readonly look = (): void => {
    clearTimeout(this.timer);
    const { hass } = this;
    if (!hass || !this.visible || this.screens.length === 0) return;
    const now = Date.now();
    let next = Infinity;
    for (const live of this.screens) {
      const shown = shownOn(live.piece, hass.states, now);
      if (!shown) continue;
      next = Math.min(next, shown.until ?? Infinity, this.show(live, shown, hass, now));
    }
    // One timer for all of them, and none when nothing moves.
    if (next < Infinity) this.timer = setTimeout(this.look, Math.max(250, next - Date.now()));
  };

  /** Returns when it needs a new picture. */
  private show(live: Live, { what }: ShownOnScreen, hass: HomeAssistant, now: number): number {
    const isCamera = what.kind === "camera" && what.entity.startsWith("camera.");
    const key = keyOf(what, hass);
    const isOld = isCamera && now - live.asked >= CAMERA_EVERY_MS - 100;
    if (key !== live.key || isOld) {
      const isNew = key !== live.key;
      live.key = key;
      live.asked = now;
      void this.paint(live, what, hass, isNew);
    }
    return isCamera ? live.asked + CAMERA_EVERY_MS : Infinity;
  }

  private async paint(
    live: Live,
    what: OnScreen,
    hass: HomeAssistant,
    isNew: boolean,
  ): Promise<void> {
    const turn = ++live.turn;
    if (what.kind === "off") {
      live.mesh.visible = false;
      this.changed();
      return;
    }
    if (what.kind === "player" && what.brand?.logo) {
      await loadLogos();
      if (turn !== live.turn) return;
    }
    // The title is there at once. Its picture comes a little later.
    if (isNew && what.kind === "player") this.put(live, what, null);
    let picture: CanvasImageSource | null = null;
    try {
      picture = await load(what, hass);
    } catch {
      // One lost picture of a camera is normal: then the last one stays.
      if (!isNew) return;
    }
    if (turn !== live.turn) {
      if (picture && "close" in picture) (picture as ImageBitmap).close();
      return;
    }
    if (picture || what.kind !== "player") this.put(live, what, picture);
    if (picture && "close" in picture) (picture as ImageBitmap).close();
  }

  private put(live: Live, what: OnScreen, picture: CanvasImageSource | null): void {
    const { context, mesh } = live;
    try {
      paintScreen(context, what, picture);
      // Pictures from another address can not be used in 3D.
      if (picture) context.getImageData(0, 0, 1, 1);
    } catch {
      const { canvas } = context;
      canvas.width = Math.max(1, canvas.width);
      paintScreen(context, what, null);
    }
    mesh.material.map!.needsUpdate = true;
    mesh.visible = true;
    this.changed();
  }
}

/** The same key: the same picture, at least until a camera has a new one. */
function keyOf(what: OnScreen, hass: HomeAssistant): string {
  if (what.kind === "off") return "off";
  if (what.kind === "own") return `own ${what.id}`;
  if (what.kind === "camera") {
    // An image has a new address, or a new state, when it is another one.
    const state = what.entity.startsWith("image.") ? hass.states[what.entity]?.state : "";
    return `camera ${what.entity} ${state}`.trim();
  }
  const { title, detail, app, picture } = what;
  return `player ${JSON.stringify([title, detail, app, picture])}`;
}

function build({ piece, face }: PlacedScreen): Live | null {
  const canvas = document.createElement("canvas");
  const most = Math.max(face.w, face.h);
  canvas.width = Math.max(16, Math.round((face.w / most) * PIXELS));
  canvas.height = Math.max(16, Math.round((face.h / most) * PIXELS));
  // The browser keeps it in its own memory: it is read when it goes to the graphics chip.
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new Mesh(
    new PlaneGeometry(face.w, face.h),
    // A screen has its own light.
    new MeshBasicMaterial({ map, toneMapped: false }),
  );
  const [x, y] = rotate([face.x, face.y], piece.rotation);
  mesh.position.set(piece.x + x, piece.z + face.z + face.h / 2, piece.y + y);
  mesh.rotation.y = (-piece.rotation * Math.PI) / 180;
  mesh.visible = false;
  return { piece, face, mesh, context, key: "", turn: 0, asked: 0 };
}

async function load(what: OnScreen, hass: HomeAssistant): Promise<CanvasImageSource | null> {
  if (what.kind === "own") return createImageBitmap(await loadOwnFile(hass, what.id));
  const url =
    what.kind === "camera"
      ? cameraAddress(hass, what.entity, PIXELS)
      : what.kind === "player"
        ? ownPicture(hass, what.picture)
        : null;
  if (!url) {
    if (what.kind === "camera") throw new Error("no picture");
    return null;
  }
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

const sizeOf = (picture: CanvasImageSource): [number, number] => {
  const { naturalWidth, naturalHeight, width, height } = picture as HTMLImageElement;
  return [naturalWidth || width || 1, naturalHeight || height || 1];
};

/** Fills a place with a picture. What does not fit is cut off. */
function cover(
  c: CanvasRenderingContext2D,
  picture: CanvasImageSource,
  [x, y, w, h]: readonly [number, number, number, number],
): void {
  const [pw, ph] = sizeOf(picture);
  const scale = Math.max(w / pw, h / ph);
  const [sw, sh] = [w / scale, h / scale];
  c.drawImage(picture, (pw - sw) / 2, (ph - sh) / 2, sw, sh, x, y, w, h);
}

function paintScreen(
  c: CanvasRenderingContext2D,
  what: OnScreen,
  picture: CanvasImageSource | null,
): void {
  const { width: w, height: h } = c.canvas;
  c.globalAlpha = 1;
  if (what.kind === "player") {
    paintPlayer(c, what, picture);
    return;
  }
  c.fillStyle = "#20242b";
  c.fillRect(0, 0, w, h);
  if (picture) cover(c, picture, [0, 0, w, h]);
  else {
    const size = h * LETTERS;
    c.textAlign = "center";
    write(c, t("camera.no_picture"), w / 2, h / 2 + size / 3, w * 0.9, size, "#aeb6c2");
  }
}

function paintPlayer(
  c: CanvasRenderingContext2D,
  what: OnScreen & { kind: "player" },
  picture: CanvasImageSource | null,
): void {
  const { width: w, height: h } = c.canvas;
  const color = what.brand?.color ?? "#2c5b86";
  const back = c.createLinearGradient(0, 0, w, h);
  back.addColorStop(0, color);
  back.addColorStop(1, darken(color, 0.7));
  c.fillStyle = back;
  c.fillRect(0, 0, w, h);
  const size = h * LETTERS;
  const pad = h * 0.08;
  c.textAlign = "left";
  const [pw, ph] = picture ? sizeOf(picture) : [1, 1];
  const isWide = picture !== null && pw / ph > 1.45;
  if (picture && isWide) cover(c, picture, [0, 0, w, h]);
  else if (picture) {
    // Posters and records: the picture large and soft behind, and whole on the left.
    c.globalAlpha = 0.45;
    cover(c, picture, [-w * 0.1, -h * 0.1, w * 1.2, h * 1.2]);
    c.globalAlpha = 1;
    c.fillStyle = "rgba(10,12,16,0.45)";
    c.fillRect(0, 0, w, h);
    const high = h - 2 * pad;
    const wide = Math.min(w * 0.45, (high * pw) / ph);
    cover(c, picture, [pad, pad, wide, high]);
    const x = pad * 2 + wide;
    write(c, what.title, x, h * 0.45, w - x - pad, size * 1.15, "#ffffff", true);
    write(c, what.detail, x, h * 0.6, w - x - pad, size * 0.85, "#d5dae2");
    write(c, what.app, x, h - pad, w - x - pad, size * 0.7, "#aeb6c2");
    return;
  }
  if (!what.title) return;
  const logo = picture ? null : logoPath(what.brand);
  // Nothing but the app is known.
  const isApp = !picture && !what.detail && !what.app && (logo !== null || what.brand !== null);
  if (logo) {
    const large = Math.min(w, h) * (isApp ? 0.5 : 0.38);
    c.save();
    c.translate((w - large) / 2, h * (isApp ? 0.5 : 0.36) - large / 2);
    c.scale(large / 24, large / 24);
    c.fillStyle = "#ffffff";
    const drawing = new Path2D(logo);
    // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- not an array
    c.fill(drawing);
    c.restore();
  } else if (what.brand && !picture) {
    c.textAlign = "center";
    const large = h * (isApp ? 0.24 : 0.17);
    write(
      c,
      what.brand.name,
      w / 2,
      h * (isApp ? 0.5 : 0.36) + large / 3,
      w - 2 * pad,
      large,
      "#ffffff",
      true,
    );
    c.textAlign = "left";
  }
  if (isApp) return;
  const shade = c.createLinearGradient(0, h * 0.5, 0, h);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.75)");
  c.fillStyle = shade;
  c.fillRect(0, h * 0.5, w, h * 0.5);
  const below = what.detail ?? what.app;
  write(
    c,
    what.title,
    pad,
    h - pad - (below ? size * 1.2 : 0),
    w - 2 * pad,
    size * 1.2,
    "#fff",
    true,
  );
  write(c, below, pad, h - pad, w - 2 * pad, size * 0.8, "#d5dae2");
}

/** One line. What is too long ends with dots. */
function write(
  c: CanvasRenderingContext2D,
  text: string | null,
  x: number,
  y: number,
  most: number,
  size: number,
  color: string,
  bold = false,
): void {
  if (!text || most < size) return;
  c.font = `${bold ? "600 " : ""}${Math.round(size)}px system-ui, sans-serif`;
  c.fillStyle = color;
  let shown = text.slice(0, 120);
  if (c.measureText(shown).width > most) {
    while (shown.length > 1 && c.measureText(`${shown}…`).width > most) shown = shown.slice(0, -1);
    shown = `${shown.trimEnd()}…`;
  }
  c.fillText(shown, x, y);
}
