/**
 * Draws floors with three.js. Draws only when something changed: a state, the camera, or
 * an animation that is still running. When nothing happens, nothing is calculated.
 */
import {
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  ReplaceStencilOp,
  Scene,
  Vector3,
  WebGLRenderer,
  type Texture,
} from "three";
import { ScreenPictures } from "./screen-pictures.ts";
import { LiveSolar } from "./live-solar.ts";
import type { Pose } from "../core/travel.ts";
import type { LoadedModel } from "./own-models.ts";
import { FIELD_OF_VIEW, cameraAxes, type Box3, type Camera, type Point3 } from "../core/camera.ts";
import { toHex } from "../core/colors.ts";
import { wallLooks, type WallStyle } from "../core/cutaway.ts";
import type { States } from "../core/device-state.ts";
import type { FloorGeometry } from "../core/floor-geometry.ts";
import { commonParts } from "../core/geometry/cut.ts";
import type { Bounds } from "../core/geometry/polygon.ts";
import { roomKey } from "../core/energy.ts";
import type { RoofFace } from "../core/roof.ts";
import type { Daylight } from "../core/sun.ts";
import type { Finish } from "../core/surfaces.ts";
import type { Paint } from "../core/themes.ts";
import type { Floor, Hole } from "../core/types.ts";
import type { Size } from "../core/view.ts";
import type { RoomTints } from "../view/plan-view.ts";
import { EARTH, FloorModel, HOLE, MASK_ORDER, flat } from "./floor-model.ts";
import { finishTexture, groundGrid } from "./ground.ts";

export interface ShownFloor {
  readonly geometry: FloorGeometry;
  /** Height above zero in the picture. */
  readonly z: number;
  readonly walls: WallStyle;
  /** One only sees this floor through these holes in the next one. */
  readonly through?: readonly Hole[];
  /** Its roof, how high the walls below it are, and how high it is. */
  readonly roof?: ShownRoof | undefined;
  /** The next one, which its roof leaves free. */
  readonly above?: Floor | undefined;
  /** Its shape is the one of the roof when nothing is drawn on this floor. */
  readonly below?: Floor | undefined;
  readonly fromOutside?: boolean;
  /** Somebody stands below the ceiling. It has the holes of the floor above. */
  readonly ceiling?: readonly Hole[] | undefined;
}

export interface ShownRoof {
  readonly bounds: Bounds;
  readonly faces: readonly RoofFace[];
  readonly eaves: number;
  readonly top: number;
  readonly color: string | null;
}

/** How much the graphics chip has to do. Goes up by itself when it is too slow. */
interface Quality {
  readonly pixelRatio: number;
  /** Size of the shadow picture, 0 for none. */
  readonly shadows: number;
}
const QUALITIES: readonly Quality[] = [
  { pixelRatio: 2, shadows: 2048 },
  { pixelRatio: 1.25, shadows: 1024 },
  { pixelRatio: 1, shadows: 0 },
];
/** Frames slower than this feel bad. Milliseconds. */
const SLOW_FRAME = 45;
const FRAMES_TO_JUDGE = 14;

const NIGHT_SKY = new Color("#7d92c4");
const DAY_SKY = new Color("#ffffff");
const NIGHT_GROUND = new Color("#3b4258");
const DAY_GROUND = new Color("#d9cfc2");

const outerBounds = ({ bounds }: FloorGeometry): Bounds | null => bounds;

/** Plan coordinates to those of three.js. */
const vector = ([x, y, z]: Point3): Vector3 => new Vector3(x, z, y);

export interface SceneHost {
  /** Called on every frame, before drawing. Returns whether another frame is needed. */
  onFrame(now: number): boolean;
  /** The graphics chip is gone and does not come back. */
  onLost(): void;
}

export class PlanScene {
  readonly canvas: HTMLCanvasElement;
  /** Frames that were drawn. For tests, and to see that an idle plan is idle. */
  frames = 0;
  quality: number;

  private readonly host: SceneHost;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly floors = new Group();
  private readonly lens = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.5, 200);
  private readonly sky = new HemisphereLight(DAY_SKY, DAY_GROUND, 2);
  private readonly sun = new DirectionalLight("#ffffff", 2);
  private readonly mask = new Mesh(
    new BufferGeometry(),
    new MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      side: DoubleSide,
      stencilWrite: true,
      stencilRef: HOLE,
      stencilZPass: ReplaceStencilOp,
    }),
  );
  private readonly grid = new LineSegments(
    new BufferGeometry(),
    new LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  );
  /** Floors and walls with the same finish share their picture. */
  private readonly textures = new Map<string, Texture>();
  private readonly ownModels = new Map<string, LoadedModel>();
  readonly screens = new ScreenPictures(() => this.invalidate());
  readonly solar = new LiveSolar(() => this.invalidate());
  private models: { floor: ShownFloor; model: FloorModel }[] = [];
  private size: Size = { width: 0, height: 0 };
  private camera: Camera | null = null;
  private frame = 0;
  private lastFrame = 0;
  private slow: number[] = [];
  private visible = true;
  private lost = false;
  private lostTimer: ReturnType<typeof setTimeout> | undefined;
  private shadowsOld = true;

  /** Throws when there is no WebGL. */
  constructor(canvas: HTMLCanvasElement, host: SceneHost, quality: number) {
    this.canvas = canvas;
    this.host = host;
    this.quality = quality;
    this.renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: quality < 2,
      stencil: true,
      powerPreference: "low-power",
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.lens.matrixAutoUpdate = false;
    this.lens.matrixWorldAutoUpdate = false;
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 2.5;
    this.mask.renderOrder = MASK_ORDER;
    this.mask.frustumCulled = false;
    this.mask.visible = false;
    this.grid.frustumCulled = false;
    this.scene.add(this.floors, this.mask, this.grid, this.sky, this.sun, this.sun.target);
    this.applyQuality();
    canvas.addEventListener("webglcontextlost", this.onContextLost);
    canvas.addEventListener("webglcontextrestored", this.onContextRestored);
  }

  // -------------------------------------------------------------------------------------
  // What is shown

  setFloors(shown: readonly ShownFloor[], states: States | null, paint: Paint): void {
    const before = this.models;
    const reusable = new Map(
      before.filter((m) => m.model.paint === paint).map((m) => [m.floor.geometry, m.model]),
    );
    const outdated = before.filter((m) => m.model.paint !== paint);
    this.models = shown.map((floor) => {
      const isBehind = floor.through !== undefined;
      const found = reusable.get(floor.geometry);
      const known = found?.isBehind === isBehind ? found : undefined;
      if (known) reusable.delete(floor.geometry);
      const model =
        known ??
        new FloorModel(floor.geometry, paint, this.textureOf, isBehind, (id) =>
          this.ownModels.get(id),
        );
      model.group.position.set(0, floor.z, 0);
      model.setRoof(floor.roof?.faces ?? null, floor.roof?.color ?? null, !floor.fromOutside);
      model.setFromOutside(floor.fromOutside ?? false);
      model.setCeiling(floor.ceiling ?? null);
      model.setSnow(this.snow);
      if (!known) {
        this.lightUp(model);
        model.setStates(states);
        model.showSights(this.withSights);
        this.floors.add(model.group);
      }
      return { floor, model };
    });
    for (const model of [...reusable.values(), ...outdated.map((m) => m.model)]) model.dispose();
    this.setMask(shown);
    this.setGrid(paint.grid);
    this.dropTextures();
    this.screens.setFloors(
      this.models.map(({ floor: { geometry }, model }) => ({
        floor: geometry.floor,
        group: model.group,
        isBehind: model.isBehind,
      })),
    );
    this.solar.setFloors(
      this.models.map(({ floor, model }) => ({
        floor: floor.geometry.floor,
        above: floor.above,
        below: floor.below,
        group: model.group,
        z: floor.z,
        hasRoof: floor.roof !== undefined,
        isBehind: model.isBehind,
      })),
    );
    this.updateWalls(before.length === 0);
    this.setTravellers(this.poses);
    this.fitSun();
    this.redrawShadows();
  }

  /** An own 3D model of the plan has arrived. */
  setModel(id: string, model: LoadedModel): void {
    if (this.ownModels.get(id) === model) return;
    this.ownModels.set(id, model);
    const shown = this.models.filter(({ model: floor }) => floor.showModel(id, model));
    if (shown.length > 0) this.redrawShadows();
  }

  /** Marks the pixels where one looks through a hole. The floor below is only drawn there. */
  private setMask(shown: readonly ShownFloor[]): void {
    const i = shown.findIndex((f) => f.through);
    const [below, above] = [shown[i], shown[i + 1]];
    this.mask.visible = below !== undefined && above !== undefined;
    this.mask.geometry.dispose();
    if (!below || !above) return;
    const parts = above.geometry.rooms.flatMap(({ room }) =>
      below.through!.flatMap((h) => commonParts(room.points, h.points)),
    );
    this.mask.geometry = flat(parts, above.z, () => [0, 0]);
  }

  private setGrid(color: string | null): void {
    const { box } = this;
    this.grid.visible = color !== null && box !== null;
    this.grid.geometry.dispose();
    if (!color || !box) return;
    this.grid.geometry = groundGrid(box, color);
    this.grid.position.y = box.minZ - EARTH - 0.05;
  }

  private readonly textureOf = (finish: Finish): Texture => {
    let texture = this.textures.get(finish.picture);
    if (!texture) {
      const sharp = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      texture = finishTexture(finish, sharp);
      this.textures.set(finish.picture, texture);
    }
    return texture;
  };

  /** Somebody tries many colours in the editor. Pictures that nobody uses are given back. */
  private dropTextures(): void {
    if (this.textures.size < 40) return;
    const used = new Set(this.models.flatMap(({ model }) => [...model.finishes]));
    for (const [key, texture] of this.textures) {
      if (used.has(key)) continue;
      texture.dispose();
      this.textures.delete(key);
    }
  }

  /** Cards can hide all devices, and then also what cameras see. */
  showSights(visible: boolean): void {
    this.withSights = visible;
    for (const { model } of this.models) model.showSights(visible);
    this.invalidate();
  }
  private withSights = true;

  setStates(states: States | null): void {
    for (const { model } of this.models) {
      const { lamps, doors } = model.setStates(states);
      if (doors) this.shadowsOld = true;
      if (lamps || doors) this.invalidate();
    }
  }

  /** Where robots and vehicles are, by `floor/piece`. */
  setTravellers(poses: ReadonlyMap<string, Pose | null>): void {
    this.poses = poses;
    for (const { floor, model } of this.models) {
      // Through a hole, one does not see it well enough to care.
      if (model.isBehind) continue;
      const { id } = floor.geometry.floor;
      const { moved, shadows } = model.setTravellers((piece) => poses.get(`${id}/${piece}`));
      if (shadows) this.shadowsOld = true;
      if (moved) this.invalidate();
    }
  }
  private poses: ReadonlyMap<string, Pose | null> = new Map();

  /** The colours of a heat map by `roomKey`, or null for the floors as they are. */
  setTints(tints: RoomTints | null, noValue: string): void {
    for (const { floor, model } of this.models) {
      const { id } = floor.geometry.floor;
      model.setTints(tints && ((roomId) => tints.get(roomKey(id, roomId)) ?? noValue));
    }
    this.invalidate();
  }

  setSelected(floorId: string, roomId: string | null, color: string): void {
    for (const { floor, model } of this.models) {
      model.setSelected(floor.geometry.floor.id === floorId ? roomId : null, color);
    }
    this.invalidate();
  }

  setDaylight({ direction, day, sun, color }: Daylight): void {
    // At night the plan stays readable, but lamps are what one sees.
    this.sky.intensity = 0.55 + 1.65 * day;
    this.sky.color.lerpColors(NIGHT_SKY, DAY_SKY, day);
    this.sky.groundColor.lerpColors(NIGHT_GROUND, DAY_GROUND, day);
    this.sun.intensity = 1.9 * sun;
    this.lampPower = 1.5 - 0.55 * day;
    this.day = { day, sun };
    for (const { model } of this.models) this.lightUp(model);
    this.sun.color.set(toHex(color));
    this.sun.visible = sun > 0.01;
    this.sunFrom = direction;
    this.fitSun();
    this.redrawShadows();
  }

  setSnow(much: number): void {
    if (much === this.snow) return;
    this.snow = much;
    for (const { model } of this.models) model.setSnow(much);
    this.invalidate();
  }
  private snow = 0;
  private sunFrom: Point3 = [0.4, 0.4, 0.8];
  private lampPower = 1;
  private day = { day: 1, sun: 1 };

  private lightUp(model: FloorModel): void {
    const { day, sun } = this.day;
    model.setLight(this.lampPower, sun, day);
  }

  /** The sun has to see everything, but nothing more: its picture has few pixels. */
  private fitSun(): void {
    // What one sees through a hole needs its light too.
    const box = this.boxOf(outerBounds, true);
    if (!box) return;
    const center: Point3 = [
      (box.minX + box.maxX) / 2,
      (box.minY + box.maxY) / 2,
      (box.minZ + box.maxZ) / 2,
    ];
    const reach =
      Math.hypot(box.maxX - box.minX, box.maxY - box.minY, box.maxZ - box.minZ) / 2 + 0.5;
    this.sun.target.position.copy(vector(center));
    this.sun.position
      .copy(vector(this.sunFrom))
      .multiplyScalar(reach * 2)
      .add(this.sun.target.position);
    const { camera } = this.sun.shadow;
    camera.left = -reach;
    camera.right = reach;
    camera.top = reach;
    camera.bottom = -reach;
    camera.near = reach * 0.5;
    camera.far = reach * 3.5;
    camera.updateProjectionMatrix();
  }

  /** Everything that is shown, or null when there is nothing. */
  get box(): Box3 | null {
    return this.boxOf(outerBounds);
  }

  /** Without the garden. */
  get house(): Box3 | null {
    return this.boxOf(({ house }) => house);
  }

  private boxOf(
    boundsOfFloor: (geometry: FloorGeometry) => Bounds | null,
    withBehind = false,
  ): Box3 | null {
    const boxes = this.models.flatMap(({ floor }): Box3[] => {
      if (floor.through && !withBehind) return [];
      // An attic where nothing is drawn has only its roof.
      const b = boundsOfFloor(floor.geometry) ?? floor.roof?.bounds;
      return b
        ? [
            {
              ...b,
              minZ: floor.z,
              maxZ: floor.z + Math.max(floor.geometry.floor.height, floor.roof?.top ?? 0),
            },
          ]
        : [];
    });
    if (boxes.length === 0) return null;
    const least = (key: keyof Box3): number => Math.min(...boxes.map((b) => b[key]));
    const most = (key: keyof Box3): number => Math.max(...boxes.map((b) => b[key]));
    return {
      minX: least("minX"),
      minY: least("minY"),
      minZ: least("minZ"),
      maxX: most("maxX"),
      maxY: most("maxY"),
      maxZ: most("maxZ"),
    };
  }

  // -------------------------------------------------------------------------------------
  // Camera

  setSize(size: Size): void {
    this.size = size;
    if (size.width === 0 || size.height === 0) return;
    this.renderer.setSize(size.width, size.height, false);
    this.lens.aspect = size.width / size.height;
    this.invalidate();
  }

  setCamera(camera: Camera): void {
    this.camera = camera;
    this.updateWalls(false);
    this.invalidate();
  }

  private updateWalls(now: boolean): void {
    if (!this.camera) return;
    const { eye } = cameraAxes(this.camera);
    for (const { floor, model } of this.models) {
      const { geometry, walls, roof } = floor;
      const looks = wallLooks(geometry, walls, eye, this.camera.polar, model.wantedLooks);
      // The walls of an attic end below its roof.
      const under = roof
        ? looks.map((look, i) =>
            i < geometry.walls.length
              ? { ...look, height: Math.min(look.height, roof.eaves) }
              : look,
          )
        : looks;
      model.setLooks(under, now);
    }
  }

  private placeLens(camera: Camera): void {
    const { eye, right, up, forward } = cameraAxes(camera);
    const back: Point3 = [-forward[0], -forward[1], -forward[2]];
    for (const { model } of this.models) model.setInside(camera.view !== undefined);
    this.lens.fov = camera.view ?? FIELD_OF_VIEW;
    // Who walks can stand right in front of a wall.
    this.lens.near = camera.distance < 2 ? 0.05 : Math.max(0.2, camera.distance * 0.06);
    this.lens.far = camera.distance * 5 + 60;
    this.lens.updateProjectionMatrix();
    this.lens.matrixWorld
      .copy(new Matrix4().makeBasis(vector(right), vector(up), vector(back)))
      .setPosition(vector(eye));
    this.lens.matrixWorldInverse.copy(this.lens.matrixWorld).invert();
  }

  // -------------------------------------------------------------------------------------
  // Drawing

  /** Asks for a new frame. Costs nothing when one is already on its way. */
  invalidate(): void {
    if (this.frame || !this.visible || this.lost) return;
    this.frame = requestAnimationFrame(this.draw);
  }

  redrawShadows(): void {
    this.shadowsOld = true;
    this.invalidate();
  }

  /** Nothing is drawn for a tab or a card that nobody sees. */
  setVisible(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    this.lastFrame = 0;
    this.screens.setVisible(visible);
    if (visible) this.invalidate();
    else {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
  }

  private readonly draw = (now: number): void => {
    this.frame = 0;
    // The first frame after a rest has no time before it.
    const passed = this.lastFrame ? Math.min(100, now - this.lastFrame) : 16;
    let more = this.host.onFrame(now);
    // Who does not like motion sees the result at once.
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const { model } of this.models) {
      const { moving, doors } = model.step(calm ? Infinity : passed / 1000);
      more ||= moving;
      this.shadowsOld ||= doors;
    }
    if (this.camera && this.size.width > 0) {
      this.placeLens(this.camera);
      if (this.shadowsOld && QUALITIES[this.quality]!.shadows > 0) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.shadowsOld = false;
      this.renderer.render(this.scene, this.lens);
      this.frames++;
    }
    this.lastFrame = more ? now : 0;
    if (more) {
      this.judge(passed);
      this.invalidate();
    }
  };

  /** Uses less when frames take too long. Never goes back up, or it would jump all the time. */
  private judge(passed: number): void {
    this.slow.push(passed);
    if (this.slow.length < FRAMES_TO_JUDGE) return;
    const average = this.slow.reduce((sum, v) => sum + v, 0) / this.slow.length;
    this.slow = [];
    if (average < SLOW_FRAME || this.quality >= QUALITIES.length - 1) return;
    this.quality++;
    this.applyQuality();
  }

  private applyQuality(): void {
    const { pixelRatio, shadows } = QUALITIES[this.quality]!;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, pixelRatio));
    this.renderer.shadowMap.enabled = shadows > 0;
    if (shadows > 0) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.mapSize.set(shadows, shadows);
    }
    this.sun.castShadow = shadows > 0;
    if (this.size.width > 0) this.setSize(this.size);
    this.redrawShadows();
  }

  /** What is still in the memory of the graphics chip. For tests. */
  get memory(): { geometries: number; textures: number; calls: number } {
    const { memory, render } = this.renderer.info;
    return { ...memory, calls: render.calls };
  }

  // -------------------------------------------------------------------------------------
  // The graphics chip can disappear, for example when a tablet sleeps

  private readonly onContextLost = (event: Event): void => {
    // Without this, the browser never gives it back.
    event.preventDefault();
    this.lost = true;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.lostTimer = setTimeout(() => this.host.onLost(), 4000);
  };

  private readonly onContextRestored = (): void => {
    clearTimeout(this.lostTimer);
    this.lost = false;
    this.redrawShadows();
  };

  dispose(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.lostTimer);
    this.visible = false;
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);
    this.screens.dispose();
    this.solar.dispose();
    for (const { model } of this.models) model.dispose();
    this.models = [];
    this.mask.geometry.dispose();
    this.mask.material.dispose();
    this.grid.geometry.dispose();
    this.grid.material.dispose();
    for (const texture of this.textures.values()) texture.dispose();
    this.sun.shadow.map?.dispose();
    this.sun.dispose();
    this.sky.dispose();
    this.renderer.dispose();
    // Browsers only allow about 16 of them, so it is given back at once.
    this.renderer.forceContextLoss();
  }
}
