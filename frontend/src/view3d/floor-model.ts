/** One floor in 3D, built from the same geometry as the 2D plan. */
import { leanOf } from "../core/leaning.ts";
import { isCloth } from "../core/furniture/rolled.ts";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  EqualStencilFunc,
  Group,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import { furnitureParts } from "../core/furniture.ts";
import { placeModel, type LoadedModel } from "./own-models.ts";
import { darken, mixRgb, toHex } from "../core/colors.ts";
import { outsideFences, type OutsideFence, type WallLook } from "../core/cutaway.ts";
import {
  domainOf,
  openingState,
  wingsOpen,
  pieceDoorState,
  type OpeningState,
  type Rgb,
  type States,
} from "../core/device-state.ts";
import {
  doorLeafEnd,
  type FloorGeometry,
  type OpeningGeometry,
  type RoomGeometry,
  roomAt,
  standingOutside,
} from "../core/floor-geometry.ts";
import { ball, box, round } from "../core/furniture/parts.ts";
import type { Part } from "../core/furniture.ts";
import type { Bounds } from "../core/geometry/polygon.ts";
import { cutOut, edgeInside } from "../core/geometry/cut.ts";
import { area, edges, pointInPolygon, signedArea } from "../core/geometry/polygon.ts";
import {
  add,
  along,
  distance,
  middle,
  pointKey,
  rotate,
  scale,
  sub,
  unit,
} from "../core/geometry/vec.ts";
import type { WallGeometry } from "../core/geometry/walls.ts";
import { lampsOf, type Lamp } from "../core/lamps.ts";
import { wingShapes, type WingShape } from "../core/wings.ts";
import { glowsOf, pieceButtons, type PieceGlow } from "../core/piece-buttons.ts";
import { SLAB } from "../core/ops.ts";
import {
  doorMotion,
  drawerWay,
  sensorDoors,
  type PieceDoor,
  type SensorDoor,
  type Vertex,
} from "../core/piece-doors.ts";
import { ROOF_COLOR, type RoofFace } from "../core/roof.ts";
import { findFaces } from "../core/rooms.ts";
import { sightsOf, type Sight } from "../core/sights.ts";
import type { Finish } from "../core/surfaces.ts";
import {
  canLeave,
  homePose,
  leavingParts,
  robotMiddle,
  stayingParts,
  travelKind,
  type Pose,
} from "../core/travel.ts";
import { pieceColor, type EdgeLines, type Paint, type PartColors } from "../core/themes.ts";
import type { Floor, Furniture, Ground, Hole, Point } from "../core/types.ts";
import { shadeTexture } from "./ground.ts";
import { LampMap } from "./lamp-map.ts";
import {
  MAX_WALLS,
  floorUniforms,
  glassMaterial,
  glowMaterial,
  groundMaterial,
  lineMaterial,
  roofMaterial,
  solidMaterial,
  wallMaterials,
  type FloorUniforms,
  type WallPicture,
} from "./materials.ts";
import { LineBuilder, MeshBuilder, triangulate, type Surface } from "./mesh-builder.ts";

const middleOf = (points: readonly Point[]): Point => {
  const [x, y] = points.reduce<Point>((sum, p) => add(sum, p), [0, 0]);
  return [x / points.length, y / points.length];
};
const BULB = ball(0, 0, 0, 0.17, 0.17, 0.14);

/** Space around the walls that the soft shadows need. */
const MARGIN = 1.4;
/** Seconds for a door to open. */
const DOOR_TIME = 0.5;
/** Seconds for a wall to go down. */
const WALL_TIME = 0.28;

/**
 * Where walls meet. When one of them is lowered, its end leaves a notch in the others. This
 * piece fills it, as high as the highest wall there.
 */
interface Corner {
  readonly walls: number[];
  readonly shapes: (readonly Point[])[];
}

/** The number of a pixel where one looks through a hole. */
export const HOLE = 1;
/** First everything else, then the holes, and then what is behind them. */
export const MASK_ORDER = 5;

/** A door of a wardrobe, a fridge and so on that has a sensor. */
interface MovingPiece {
  readonly at: SensorDoor;
  problem: boolean;
  open: number;
  openTo: number;
}

interface Moving {
  readonly g: OpeningGeometry;
  readonly wings: readonly WingShape[];
  readonly wall: number;
  /** A door between rooms, or to a closet that is too small to be a room. */
  readonly inside: boolean;
  state: OpeningState;
  /** How far each wing is open now, and how far it should be. The same for the blind. */
  open: readonly number[];
  openTo: readonly number[];
  shade: number;
  shadeTo: number;
}

export class FloorModel {
  readonly group = new Group();
  readonly geometry: FloorGeometry;
  readonly bounds: Bounds;
  private readonly uniforms: FloorUniforms;
  private readonly solid: Material;
  private readonly glass: Material;
  /** Roofs that one looks through. */
  private readonly sheer: Material;
  /** The walls once more, for those that one looks through. */
  private readonly clearWalls: Mesh[] = [];
  private readonly bright = new MeshBasicMaterial({ vertexColors: true });
  /** For the colours of a heat map, which no lamp changes. */
  private readonly tintMaterial = new MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  private readonly selection = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
  });
  private readonly sightMaterial = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
  private readonly others: (Material | Texture)[] = [];
  private readonly textureOf: (finish: Finish) => Texture;
  /** Keys of the pictures that it uses. */
  readonly finishes = new Set<string>();
  private readonly lampMap: LampMap;
  private readonly doors: Mesh;
  private readonly panes: Mesh;
  /** Cloths of awnings that move. */
  private readonly cloths: Mesh;
  private readonly bulbs: Mesh;
  /** Windows with light behind them, and its colour by room. */
  private readonly lit: Mesh;
  private readonly litMaterial: Material;
  private litRooms = new Map<RoomGeometry, Rgb>();
  private roof: { faces: readonly RoofFace[]; fromBelow: boolean; mesh: Mesh } | null = null;
  private readonly sights: Mesh;
  /** What the cameras see, as it was drawn. */
  private seen = "";
  private glowing = "";
  private isInside = false;
  private readonly selected: Mesh;
  private readonly tinted: Mesh;
  private readonly moving: readonly Moving[];
  private readonly pieces: readonly MovingPiece[];
  private readonly corners: readonly Corner[];
  /** They go down like walls. Their numbers come after the ones of walls and corners. */
  private readonly fences: readonly OutsideFence[];
  /** Gates with a sensor, solid and as glass. */
  private readonly gates: readonly Mesh[];
  /** Height and clearness of all walls, then of all corners, then of all fences. */
  private readonly looks: Float32Array;
  private wanted: readonly WallLook[] = [];
  private looksTo: readonly WallLook[] = [];
  private statesKnown = false;
  /** Pieces with an own 3D model, by their id. */
  private readonly own = new Map<
    string,
    { objects: readonly (Mesh | LineSegments)[]; materials: readonly Material[] }
  >();

  constructor(
    geometry: FloorGeometry,
    readonly paint: Paint,
    textureOf: (finish: Finish) => Texture,
    /** One only sees it through the holes of the floor above. */
    readonly isBehind = false,
    modelOf: (id: string) => LoadedModel | undefined = () => undefined,
  ) {
    this.textureOf = (finish) => {
      this.finishes.add(finish.picture);
      return textureOf(finish);
    };
    this.geometry = geometry;
    this.uniforms = floorUniforms(paint.shade);
    this.solid = solidMaterial(this.uniforms, paint);
    this.glass = glassMaterial(this.uniforms, paint);
    this.sheer = glassMaterial(this.uniforms, paint, 0.55);
    // Also with what stands outside, so that the light of lamps there has a place.
    const box = geometry.bounds ?? { minX: 0, minY: 0, maxX: 10, maxY: 8 };
    this.bounds = {
      minX: box.minX - MARGIN,
      minY: box.minY - MARGIN,
      maxX: box.maxX + MARGIN,
      maxY: box.maxY + MARGIN,
    };
    this.lampMap = new LampMap(this.bounds, this.uniforms);
    this.looks = this.uniforms.cuts.value.image.data as Float32Array;
    this.corners = findCorners(geometry);
    this.fences = outsideFences(geometry);

    const index = new Map(geometry.walls.map((w, i) => [w.wall.id, i]));
    const closets = findFaces(geometry.floor.walls).small;
    const leadsToCloset = ({ center, wall }: OpeningGeometry): boolean =>
      [1, -1].some((side) => {
        const p = add(center, scale(wall.normal, side * (wall.wall.thickness / 2 + 0.05)));
        return closets.some((c) => pointInPolygon(p, c));
      });
    this.moving = geometry.openings.map((g): Moving => ({
      g,
      wings: wingShapes(g),
      wall: index.get(g.wall.wall.id)!,
      inside: g.inside || leadsToCloset(g),
      state: openingState(g.opening, null),
      open: wingShapes(g).map(() => 0),
      openTo: wingShapes(g).map(() => 0),
      shade: 1,
      shadeTo: 1,
    }));

    this.pieces = sensorDoors(geometry.floor).map((at) => ({
      at,
      problem: false,
      open: 0,
      openTo: 0,
    }));

    const solids = new MeshBuilder();
    const glass = new MeshBuilder();
    this.addWalls();
    this.setLooks(
      [...geometry.walls, ...this.fences].map(({ height }) => ({ height, clear: false })),
      true,
    );
    this.addSlab(solids);
    const sheer = new MeshBuilder();
    this.addFurniture(solids, glass, sheer);
    this.addCameras(solids);
    this.addPosts(solids);
    for (const { g, wall } of this.moving) addFrame(solids, g, wall, paint.parts);
    this.add(solids.build(), this.solid, true);
    this.addGround();
    this.addSurroundings();
    if (paint.lines) this.addLines(paint.lines);
    if (!glass.isEmpty) this.add(glass.build(), this.glass);
    if (!sheer.isEmpty) this.add(sheer.build(), this.sheer).renderOrder = 3;

    this.doors = this.add(new BufferGeometry(), this.solid, true);
    const hasGates = this.pieces.some((p) => this.fenceNumber(p.at.piece) >= 0);
    this.gates = hasGates ? this.addWallMesh(new MeshBuilder(), null) : [];
    this.panes = this.add(new BufferGeometry(), this.glass);
    this.panes.renderOrder = 2;
    this.cloths = this.add(new BufferGeometry(), this.sheer);
    this.cloths.renderOrder = 3;
    this.bulbs = this.add(new BufferGeometry(), this.bright);
    this.litMaterial = glowMaterial(this.uniforms, paint);
    this.others.push(this.litMaterial);
    this.lit = this.add(new BufferGeometry(), this.litMaterial);
    this.lit.renderOrder = 3;
    this.sights = this.add(new BufferGeometry(), this.sightMaterial);
    this.sights.renderOrder = 1;
    this.tinted = this.add(new BufferGeometry(), this.tintMaterial);
    this.tinted.visible = false;
    this.selected = this.add(new BufferGeometry(), this.selection);
    this.selected.visible = false;
    this.selected.renderOrder = 1;
    for (const f of geometry.floor.furniture) if (!f.model && canLeave(f)) this.addTraveller(f);
    if (isBehind) this.group.traverse(hideBehindHole);
    for (const piece of geometry.floor.furniture) {
      if (piece.model) this.placeOwn(piece, modelOf(piece.model.id) ?? null);
    }
  }

  /** A robot or a vehicle is drawn on its own, around its middle, and then put where it is. */
  private addTraveller(piece: Furniture): void {
    const [x, y] = travelKind(piece.type) === "robot" ? robotMiddle(piece) : [0, 0];
    const middle: Point = [-x, -y];
    const solid = new MeshBuilder();
    const glass = new MeshBuilder();
    const lines = new LineBuilder(this.paint.lines?.strength[3]);
    for (const part of leavingParts(piece)) {
      const lifted = raised(part, piece.z);
      const target = part.tone === "glass" || part.clear ? glass : solid;
      target.part(middle, 0, lifted, this.colorOf(part, piece));
      if (this.paint.lines) lines.part(middle, 0, lifted, this.paint.lines.pieces);
    }
    // A robot is low, and its shadow would need a new picture every time it moves.
    const objects: (Mesh | LineSegments)[] = [
      this.add(solid.build(), this.solid, travelKind(piece.type) === "vehicle"),
    ];
    if (!glass.isEmpty) objects.push(this.add(glass.build(), this.glass));
    if (!lines.isEmpty) {
      const material = lineMaterial(this.uniforms, this.paint);
      this.others.push(material);
      const mesh = new LineSegments(lines.build(), material);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = 4;
      this.group.add(mesh);
      objects.push(mesh);
    }
    const drawn = objects.map(({ geometry }) =>
      ["position", "normal"].map((name) => geometry.getAttribute(name).array.slice()),
    );
    const traveller: Traveller = { piece, objects, drawn, pose: null };
    this.travellers.push(traveller);
    putAt(traveller, homePose(piece));
  }

  /**
   * Puts robots and vehicles where they are, by the ids of their pieces. Null: not here. What is
   * missing is where it was drawn. Returns whether something moved, and whether shadows changed.
   */
  setTravellers(poseOf: (id: string) => Pose | null | undefined): {
    moved: boolean;
    shadows: boolean;
  } {
    let [moved, shadows] = [false, false];
    for (const traveller of this.travellers) {
      const { piece, pose: before } = traveller;
      const next = poseOf(piece.id);
      const pose = next === undefined ? homePose(piece) : next;
      if (samePose(pose, before)) continue;
      putAt(traveller, pose);
      moved = true;
      shadows ||= pose === null || before === null;
    }
    const gone = new Set(
      this.geometry.floor.furniture
        .filter((f) => f.model && poseOf(f.id) === null)
        .map((f) => f.id),
    );
    for (const [id, { objects }] of this.own) {
      if (gone.has(id) === this.gone.has(id)) continue;
      for (const object of objects) object.visible = !gone.has(id);
      moved = shadows = true;
    }
    this.gone = gone;
    return { moved, shadows };
  }
  private readonly travellers: Traveller[] = [];
  /** Vehicles with an own 3D model that are away. */
  private gone: ReadonlySet<string> = new Set();

  /** The file of an own 3D model is there. Returns whether a piece on this floor has it. */
  showModel(id: string, model: LoadedModel): boolean {
    const pieces = this.geometry.floor.furniture.filter((f) => f.model?.id === id);
    for (const piece of pieces) this.placeOwn(piece, model);
    return pieces.length > 0;
  }

  /** A piece with an own 3D model. Without its file, one sees its shape on the plan, as a block. */
  private placeOwn(piece: Furniture, model: LoadedModel | null): void {
    const before = this.own.get(piece.id);
    for (const thing of before?.objects ?? []) {
      thing.geometry.dispose();
      thing.removeFromParent();
    }
    for (const material of before?.materials ?? []) material.dispose();

    const { paint, uniforms } = this;
    const at: Point = [piece.x, piece.y];
    const objects: (Mesh | LineSegments)[] = [];
    const materials: Material[] = [];
    const lines = new LineBuilder(paint.lines?.strength[3]);
    if (model) {
      const placed = placeModel(model, piece, paint, uniforms);
      objects.push(...placed.meshes);
      materials.push(...placed.materials);
      const edges = placed.edges ?? [];
      for (let i = 0; i < edges.length; i += 6) {
        const [a, b] = [i, i + 3].map((k): Vertex => [edges[k]!, edges[k + 2]!, edges[k + 1]!]);
        lines.line(a!, b!, paint.lines!.pieces, -1, piece.z);
      }
    } else {
      const block = new MeshBuilder();
      for (const part of furnitureParts(piece)) {
        const lifted = raised(part, piece.z);
        block.part(at, piece.rotation, lifted, this.colorOf(part, piece));
        if (paint.lines) lines.part(at, piece.rotation, lifted, paint.lines.pieces);
      }
      const mesh = new Mesh(block.build(), this.solid);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      objects.push(mesh);
    }
    if (!lines.isEmpty) {
      const material = lineMaterial(uniforms, paint);
      materials.push(material);
      const mesh = new LineSegments(lines.build(), material);
      mesh.renderOrder = 4;
      objects.push(mesh);
    }
    for (const thing of objects) {
      thing.frustumCulled = false;
      thing.matrixAutoUpdate = false;
      if (this.isBehind) hideBehindHole(thing);
      thing.visible = !this.gone.has(piece.id);
      this.group.add(thing);
    }
    this.own.set(piece.id, { objects, materials });
  }

  private add(geometry: BufferGeometry, material: Material, shadows = false): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    // Walls are cut in the shader, so three.js does not know the real size.
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    return mesh;
  }

  // -------------------------------------------------------------------------------------
  // What never moves

  private addWalls(): void {
    const { walls, rooms, floor } = this.geometry;
    const { cap, parts } = this.paint;
    const plain = new MeshBuilder();
    const pictures = new Map<string, { finish: Finish; mesh: MeshBuilder }>();
    const topSurface = { lit: 0.1 };
    walls.forEach((wall, i) => {
      const finishOn = sideFinishes(wall, rooms, floor, this.paint);
      const surface: Surface = { wall: i < MAX_WALLS ? i : -1 };
      const along = (p: Point): number =>
        (p[0] - wall.wall.a[0]) * wall.direction[0] + (p[1] - wall.wall.a[1]) * wall.direction[1];
      for (const piece of wall.pieces) {
        plain.prism(
          piece.outline,
          piece.z0,
          piece.z1,
          {
            // Under a window, one sees its sill.
            top: piece.z1 > wall.height - 1e-3 ? cap : parts.frame,
            side: (a, b) => {
              const found = finishOn(a, b);
              if (!found) return parts.wall;
              const { finish, normal } = found;
              if (!finish.pattern) return finish.base;
              // Sides with a picture go into a mesh of their own.
              const picture = pictures.get(finish.key) ?? { finish, mesh: new MeshBuilder() };
              pictures.set(finish.key, picture);
              const { w, turn } = finish.pattern;
              // A slanted pattern leans to the same side, from wherever one looks at the wall.
              const isBack = turn && normal[0] * wall.normal[0] + normal[1] * wall.normal[1] < 0;
              const u = (p: Point): number => (along(p) / w) * (isBack ? -1 : 1);
              picture.mesh.side(a, b, [piece.z0, piece.z1], normal, u, surface);
              return null;
            },
          },
          surface,
          { ...surface, ...topSurface },
        );
      }
    });
    this.corners.forEach(({ shapes, walls: meeting }, i) => {
      const wall = walls.length + i;
      if (wall >= MAX_WALLS) return;
      const height = Math.max(...meeting.map((w) => walls[w]!.height));
      for (const shape of shapes) {
        const colors = { top: cap, side: () => parts.wall };
        plain.prism(shape, 0, height, colors, { wall, lit: 1 }, { wall, ...topSurface });
      }
    });
    if (!plain.isEmpty) this.addWallMesh(plain, null);
    for (const { finish, mesh } of pictures.values()) {
      this.addWallMesh(mesh, { map: this.textureOf(finish), ...finish.pattern! });
    }
  }

  private addWallMesh(builder: MeshBuilder, picture: WallPicture | null): Mesh[] {
    const { solid, clear } = wallMaterials(this.uniforms, this.paint, picture);
    this.others.push(solid, clear);
    const geometry = builder.build();
    const mesh = this.add(geometry, solid, true);
    const twin = this.add(geometry, clear);
    twin.renderOrder = 3;
    this.clearWalls.push(twin);
    return [mesh, twin];
  }

  /** Thin lines along the edges of walls, openings and furniture. */
  private addLines({ walls: top, soft, pieces: thin, strength }: EdgeLines): void {
    const lines = new LineBuilder(strength[3]);
    const [atTop, atCorner, atFloor] = strength;
    const { walls, openings, grounds, floor } = this.geometry;
    const numberOf = (i: number): number => (i < MAX_WALLS ? i : -1);
    walls.forEach(({ pieces, wall, normal, height }, i) => {
      for (const { outline, z0, z1 } of pieces) {
        outline.forEach((a, k) => {
          const b = outline[(k + 1) % outline.length]!;
          const d = sub(middle(a, b), wall.a);
          // Only along the wall. Pieces of a wall touch each other at their ends.
          if (Math.abs(d[0] * normal[0] + d[1] * normal[1]) < wall.thickness * 0.4) return;
          const edge = (z: number, color: string, much: number): void =>
            lines.line([...a, z], [...b, z], color, numberOf(i), z0, much);
          const isTop = z1 > height - 1e-3;
          edge(z1 + 0.004, isTop ? top : soft, isTop ? atTop : atCorner);
          edge(z0 + 0.012, soft, z0 < 1e-3 ? atFloor : atCorner);
        });
      }
    });
    for (const { at, wall, height } of uprights(this.geometry)) {
      lines.line([...at, 0], [...at, height], soft, numberOf(wall), 0, atCorner);
    }
    for (const { outline, opening, wall } of openings) {
      const i = walls.findIndex((w) => w.wall.id === wall.wall.id);
      const z1 = Math.min(walls[i]!.height, opening.sill + opening.height);
      for (const p of outline) {
        const [from, to]: [Vertex, Vertex] = [
          [...p, opening.sill],
          [...p, z1],
        ];
        lines.line(from, to, soft, numberOf(i), opening.sill, atCorner);
      }
    }
    grounds.forEach(({ ground }, i) => {
      lines.loop(ground.points, groundHeight(ground, i) + 0.004, thin);
    });
    for (const f of floor.furniture) {
      if (f.model) continue;
      // Lines do not lean.
      if (f.tilt) continue;
      const wall = this.fenceNumber(f);
      for (const part of stayingParts(f)) {
        lines.part([f.x, f.y], f.rotation, raised(part, f.z), thin, wall);
      }
    }
    if (lines.isEmpty) return;
    const material = lineMaterial(this.uniforms, this.paint);
    this.others.push(material);
    const mesh = new LineSegments(lines.build(), material);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 4;
    this.group.add(mesh);
  }

  private addSlab(solids: MeshBuilder): void {
    const { rooms, walls, openings } = this.geometry;
    const { slab, threshold } = this.paint.parts;
    const colors = { top: slab, side: () => slab };
    const { holes } = this;
    for (const { room } of rooms) {
      solids.prism(room.points, -SLAB, -0.012, { ...colors, top: null }, { lit: 0 });
      for (const part of cutOut(room.points, holes)) solids.area(part, -0.012, slab, { lit: 0 });
    }
    const inside = rooms.map((r) => r.room.points);
    for (const hole of holes) {
      const inwards = signedArea(hole) >= 0 ? -1 : 1;
      for (const [p, q] of edges(hole)) {
        const [x, y] = unit(sub(q, p));
        for (const [a, b] of edgeInside(p, q, inside)) {
          solids.quad(
            [...a, -SLAB],
            [...b, -SLAB],
            [...b, 0],
            [...a, 0],
            [y * inwards, -x * inwards, 0],
            slab,
            { lit: 0.3 },
          );
        }
      }
    }
    for (const w of walls) solids.prism(w.outline, -SLAB, 0, colors, { lit: 0 });
    for (const g of openings) {
      if (g.opening.sill < 0.02) solids.area(g.outline, 0.004, threshold, { lit: 0.8 });
    }
  }

  private get holes(): (readonly Point[])[] {
    return this.geometry.floor.holes.map((h) => h.points);
  }

  /** The number of a fence in the list of heights, or -1 for everything that is never cut. */
  private fenceNumber(f: Furniture): number {
    const i = this.fences.findIndex(({ piece }) => piece === f);
    const wall = this.geometry.walls.length + this.corners.length + i;
    return i >= 0 && wall < MAX_WALLS ? wall : -1;
  }

  private addFurniture(solids: MeshBuilder, glass: MeshBuilder, sheer: MeshBuilder): void {
    const fences = new MeshBuilder();
    for (const f of this.geometry.floor.furniture) {
      if (f.model) continue;
      const wall = this.fenceNumber(f);
      const solid = wall >= 0 ? fences : solids;
      const lean = leanOf(f);
      for (const part of stayingParts(f)) {
        const target = part.tone === "glass" ? glass : part.clear ? sheer : solid;
        const color = this.colorOf(part, f);
        const draw = (): void =>
          target.part([f.x, f.y], f.rotation, raised(part, f.z), color, { wall });
        if (lean) target.moved(lean, draw);
        else draw();
      }
    }
    if (!fences.isEmpty) this.addWallMesh(fences, null);
  }

  /** Small cameras, turned to where they look. */
  private addCameras(solids: MeshBuilder): void {
    for (const { device, from, camera } of sightsOf(this.geometry, null)) {
      for (const part of CAMERA_PARTS) {
        const color = this.paint.piece(part.tone, null, null);
        solids.part(from, camera.direction, raised(part, device.z), color);
      }
    }
  }

  /** What stands free outside has a post, so that one sees where. */
  private addPosts(solids: MeshBuilder): void {
    const metal = this.paint.piece("metal", null, null);
    for (const { x, y, z } of standingOutside(this.geometry)) {
      for (const part of [
        round(0, 0, 0, 0.16, 0.16, 0.03),
        round(0, 0, 0, 0.045, 0.045, z - 0.1),
      ]) {
        solids.part([x, y], 0, part, metal);
      }
    }
  }

  private colorOf(part: Part, f: Furniture): string {
    return part.tone === "glass" ? this.paint.parts.glass : pieceColor(this.paint, part, f);
  }

  /** The floors of the rooms, with their pattern and soft shadows. */
  private addGround(): void {
    const byFinish = new Map<string, { finish: Finish; rooms: RoomGeometry[] }>();
    this.geometry.rooms.forEach((room, i) => {
      const { floor_material, floor_color, floor_turn } = room.room;
      const finish = this.paint.floor(floor_material, floor_color, i, floor_turn);
      const group = byFinish.get(finish.key) ?? { finish, rooms: [] };
      group.rooms.push(room);
      byFinish.set(finish.key, group);
    });
    for (const { finish, rooms } of byFinish.values()) {
      const material = groundMaterial(this.uniforms, this.paint, this.textureOf(finish));
      this.others.push(material);
      const outlines = rooms.flatMap((r) => cutOut(r.inner, this.holes));
      const mesh = this.add(flat(outlines, 0, tiled(finish)), material, true);
      mesh.castShadow = false;
    }

    this.addShade(
      this.geometry.rooms.flatMap((r) => cutOut(r.inner, this.holes)),
      0.006,
    );
  }

  /** Lawn, terrace and paths. They lie a little lower than the floor of the house. */
  private addSurroundings(): void {
    const { grounds } = this.geometry;
    if (grounds.length === 0) return;
    const sides = new MeshBuilder();
    grounds.forEach(({ ground }, i) => {
      const finish = this.paint.ground(ground.material, ground.color, i, ground.turn);
      const z = groundHeight(ground, i);
      const material = groundMaterial(this.uniforms, this.paint, this.textureOf(finish), true);
      this.others.push(material);
      const mesh = this.add(flat([ground.points], z, tiled(finish)), material, true);
      mesh.castShadow = false;
      const color = darken(finish.base, 0.3);
      const outline = { top: null, side: () => color };
      sides.prism(ground.points, -EARTH, z, outline, { lit: 0.6 });
    });
    this.add(sides.build(), this.solid, true);
    grounds.forEach(({ ground }, i) => {
      this.addShade([ground.points], groundHeight(ground, i) + 0.004);
    });
  }

  private shade: { texture: Texture; material: MeshBasicMaterial } | null = null;

  /** Soft shadows of walls and furniture on a floor. */
  private addShade(outlines: readonly (readonly Point[])[], z: number): void {
    const { minX, minY, maxX, maxY } = this.bounds;
    if (!this.shade) {
      const texture = shadeTexture(this.geometry, this.bounds);
      const material = new MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
      });
      this.shade = { texture, material };
      this.others.push(texture, material);
    }
    const uv = ([x, y]: Point): Point => [(x - minX) / (maxX - minX), (y - minY) / (maxY - minY)];
    this.add(flat(outlines, z, uv), this.shade.material);
  }

  // -------------------------------------------------------------------------------------
  // What follows the states

  /** Who stands in the house looks through the windows. For everybody else, they shine at night. */
  setInside(isInside: boolean): void {
    this.isInside = isInside;
    this.showWindows();
  }

  private showWindows(): void {
    this.lit.visible = !this.isInside && this.litMaterial.opacity > 0;
  }

  /** How strong lamps are, how strong the sun is, and how much of the day is left. All 0 to 1. */
  setLight(lamps: number, sun: number, day: number): void {
    this.litMaterial.opacity = Math.max(0, 1 - day * 1.25);
    this.showWindows();
    const { lampPower, lampMix, dusk } = this.uniforms;
    const { shade, light, lamps: own } = this.paint;
    lampPower.value = lamps * own;
    lampMix.value.z = shade ? shade.shadow * sun : 0;
    // Themes that are always dark do not wait for the night.
    const late = shade?.dusk ? (light === "real" ? 1 - day : 1) : 0;
    const [r, g, b] = shade?.dusk ?? [1, 1, 1];
    dusk.value.set(1 + (r - 1) * late, 1 + (g - 1) * late, 1 + (b - 1) * late);
  }

  /** Returns what changed: nothing, only the light, or also things that throw shadows. */
  setStates(states: States | null): { lamps: boolean; doors: boolean } {
    const lamps = states ? lampsOf(this.geometry, states) : [];
    const glows = glowsOf(this.geometry.floor, states);
    const glowing = glows.map((g) => `${g.piece.id}:${g.color.join()}`).join("|");
    const lit = this.lampMap.paint(lamps) || glowing !== this.glowing;
    this.glowing = glowing;
    const changed = this.setSights(sightsOf(this.geometry, states)) || lit;
    if (lit || !this.statesKnown) this.setLitRooms(lamps);
    if (changed || !this.statesKnown) {
      this.buildBulbs(new Map(lamps.map((l) => [l.device.id, toHex(l.color)])), glows);
    }
    let doors = !this.statesKnown;
    for (const m of this.moving) {
      const state = openingState(m.g.opening, states);
      const { open, wings, shade, problem } = m.state;
      if (
        this.statesKnown &&
        open === state.open &&
        wings.join() === state.wings.join() &&
        shade === state.shade &&
        problem === state.problem
      ) {
        continue;
      }
      m.state = state;
      // Without a sensor: inner doors stand open as on a paper plan, the front door is closed.
      const usual = m.g.opening.type === "door" && m.g.inside ? 1 : 0;
      const now = wingsOpen(state);
      m.openTo = m.wings.map(({ kind }, i) => (kind === "fixed" ? 0 : (now[i] ?? usual)));
      m.shadeTo = state.shade ?? 1;
      if (!this.statesKnown) {
        m.open = m.openTo;
        m.shade = m.shadeTo;
      }
      doors = true;
    }
    for (const p of this.pieces) {
      const { open, problem } = pieceDoorState(p.at, states);
      if (this.statesKnown && open === p.openTo && (problem !== null) === p.problem) continue;
      p.openTo = open;
      p.problem = problem !== null;
      if (!this.statesKnown) p.open = open;
      doors = true;
    }
    this.statesKnown = true;
    if (doors) this.buildDoors();
    else if (lit) this.buildLit();
    return { lamps: changed, doors };
  }

  /** Returns whether something changed. */
  private setSights(sights: readonly Sight[]): boolean {
    const seen = sights.map((s) => `${s.device.id}${s.motion}${s.blind}${s.area.length}`).join();
    if (seen === this.seen) return false;
    this.seen = seen;
    this.sights.geometry.dispose();
    this.sights.geometry = sightFans(sights);
    return true;
  }

  /** Not on a card that hides its devices. */
  showSights(visible: boolean): void {
    this.sights.visible = visible;
  }

  private buildBulbs(colors: ReadonlyMap<string, string>, glows: readonly PieceGlow[]): void {
    const bulbs = new MeshBuilder();
    const { floor } = this.geometry;
    const inPieces = new Set(
      pieceButtons(floor).flatMap((b) => (b.hasIcon ? [] : [b.device.entity_id])),
    );
    for (const { piece, parts, color } of glows) {
      const bright = toHex(mixRgb(color, [255, 255, 255], 0.35));
      for (const part of parts) {
        // A little larger than the lamp that is off, which is always there.
        const [w, d] = [part.w * 1.04, part.d * 1.04];
        const larger = { ...part, w, d, z: part.z - 0.004, h: part.h + 0.008 };
        bulbs.part([piece.x, piece.y], piece.rotation, raised(larger, piece.z), bright);
      }
    }
    for (const d of this.geometry.floor.devices) {
      if (domainOf(d.entity_id) !== "light" || inPieces.has(d.entity_id)) continue;
      const color = colors.get(d.id) ?? this.paint.parts.lampOff;
      bulbs.part([d.x, d.y], 0, { ...BULB, z: d.z - 0.07 }, color);
    }
    replace(this.bulbs, bulbs);
  }

  /** The light of all lamps in a room together. */
  private setLitRooms(lamps: readonly Lamp[]): void {
    const rooms = new Map<RoomGeometry, Rgb>();
    for (const { device, color, brightness } of lamps) {
      const room = roomAt(this.geometry, [device.x, device.y]);
      if (!room) continue;
      const before = rooms.get(room) ?? [0, 0, 0];
      const strength = 0.35 + 0.5 * brightness;
      rooms.set(
        room,
        color.map((v, i) => Math.min(255, before[i]! + v * strength)) as unknown as Rgb,
      );
    }
    this.litRooms = rooms;
  }

  private buildLit(): void {
    const lit = new MeshBuilder();
    for (const { g, wall, inside, shade } of this.moving) {
      const { type, sill, height } = g.opening;
      if (inside || (type !== "window" && type !== "sliding_door")) continue;
      const { normal, wall: line } = g.wall;
      const room = [1, -1]
        .map((side) =>
          roomAt(this.geometry, add(g.center, scale(normal, side * (line.thickness / 2 + 0.05)))),
        )
        .find((r) => r !== null);
      const color = room && this.litRooms.get(room);
      if (!color) continue;
      const top = sill + height - 0.05;
      const bottom = top - (height - 0.1) * shade;
      // One sheet, not a box: its light is added for every side that one sees.
      const at = (offset: number, z: number): Vertex => [
        ...along(line.a, g.wall.direction, offset),
        z,
      ];
      const [from, to] = [g.from + 0.05, g.to - 0.05];
      lit.quad(
        at(from, bottom),
        at(to, bottom),
        at(to, top),
        at(from, top),
        [...normal, 0],
        toHex(color),
        { wall, lit: 0, shine: 1 },
      );
    }
    replace(this.lit, lit);
  }

  private band: Mesh | null = null;

  /** From outside, the walls go on over the edge of the floor. */
  setFromOutside(isOutside: boolean): void {
    if (isOutside && !this.band) {
      const { floor, walls } = this.geometry;
      const color = this.paint.wall(floor.outside_material, floor.outside_color).base;
      const band = new MeshBuilder();
      for (const { outline } of walls) {
        // A little larger than the edge, which would flicker otherwise.
        const [x, y] = middleOf(outline);
        const larger = outline.map((p): Point => {
          const away = sub(p, [x, y]);
          return add(p, scale(away, 0.02 / Math.max(0.01, Math.hypot(...away))));
        });
        band.prism(larger, -SLAB, 0, { top: null, side: () => color }, { lit: 0 });
      }
      this.band = this.add(band.build(), this.solid, true);
    }
    if (this.band) this.band.visible = isOutside;
  }

  private ceiling: { holes: readonly Hole[]; mesh: Mesh } | null = null;

  /** What one sees above when one stands in a room. Null: one looks into the rooms from above. */
  setCeiling(holes: readonly Hole[] | null): void {
    if (this.ceiling && this.ceiling.holes !== holes) {
      this.ceiling.mesh.geometry.dispose();
      this.ceiling.mesh.removeFromParent();
      this.ceiling = null;
    }
    if (!holes || this.ceiling) return;
    const { floor, rooms } = this.geometry;
    const color = this.ceilingColor;
    const builder = new MeshBuilder();
    const cuts = holes.map((h) => h.points);
    for (const { inner } of rooms) {
      for (const part of cutOut(inner, cuts)) {
        for (const [a, b, c] of triangulate(part)) {
          const at = (p: Point): Vertex => [p[0], p[1], floor.height];
          builder.quad(at(a), at(b), at(c), at(c), [0, 0, -1], color, { lit: 0.8 });
        }
      }
    }
    // The sun still shines into the rooms, as it does when one looks from above.
    const mesh = this.add(builder.build(), this.solid);
    mesh.castShadow = false;
    this.ceiling = { holes, mesh };
  }

  /** A little darker than a white wall, or one would not see where it ends. */
  private get ceilingColor(): string {
    return darken(this.paint.wall("paint", null).base, 0.07);
  }

  /** The roof above this floor, or none. `fromBelow`: somebody stands in the attic. */
  setRoof(faces: readonly RoofFace[] | null, color: string | null, fromBelow = false): void {
    if (this.roof?.faces === faces && this.roof?.fromBelow === fromBelow) return;
    this.roof?.mesh.geometry.dispose();
    this.roof?.mesh.removeFromParent();
    this.roof = null;
    if (!faces || faces.length === 0) return;
    const { floor } = this.geometry;
    const { paint } = this;
    const tiles = paint.piece("main", color ?? ROOF_COLOR, null);
    const wall = paint.wall(floor.outside_material, floor.outside_color).base;
    const roof = new MeshBuilder();
    for (const { points, normal, tone, row } of faces) {
      const [a, b, c, d = c] = points as [Vertex, Vertex, Vertex, Vertex?];
      if (fromBelow && normal[2] < -0.05) {
        roof.quad(a, b, c, d, normal as Vertex, this.ceilingColor, { lit: 0.8 });
        continue;
      }
      const shade =
        tone === "wall"
          ? wall
          : tone === "edge"
            ? darken(tiles, 0.28)
            : row % 2
              ? darken(tiles, 0.07)
              : tiles;
      roof.quad(a, b, c, d, normal as Vertex, shade, { lit: 0 });
    }
    const material = (this.tiles ??= roofMaterial(this.uniforms, paint));
    const mesh = this.add(roof.build(), material, true);
    this.roof = { faces, mesh, fromBelow };
  }
  private tiles: Material | null = null;

  setSnow(much: number): void {
    this.uniforms.snow.value = much;
  }

  private buildDoors(): void {
    const solid = new MeshBuilder();
    const glass = new MeshBuilder();
    for (const m of this.moving) addMoving(solid, glass, m, this.paint.parts);
    const cloths = new MeshBuilder();
    const gates = new MeshBuilder();
    for (const p of this.pieces) {
      const wall = this.fenceNumber(p.at.piece);
      this.addPieceDoor(wall >= 0 ? gates : solid, glass, cloths, p, { wall });
    }
    replace(this.doors, solid);
    replace(this.panes, glass);
    replace(this.cloths, cloths);
    this.buildLit();
    for (const mesh of this.gates) replace(mesh, gates);
  }

  private addPieceDoor(
    solid: MeshBuilder,
    glass: MeshBuilder,
    cloths: MeshBuilder,
    moving: MovingPiece,
    surface: Surface,
  ): void {
    const { at, open, openTo, problem } = moving;
    const { piece, door } = at;
    const { parts } = this.paint;
    const middle: Point = [piece.x, piece.y];
    const own = door.parts[0]!;
    if (open > 0.01) {
      for (const part of behindDoor(door, piece.d, open)) {
        const color = this.colorOf(part, piece);
        solid.part(middle, piece.rotation, raised(part, piece.z), color, surface);
      }
    }
    // From the plan to the piece, along with its door, and back.
    const motion = doorMotion(door, piece.d, open);
    const lean = leanOf(piece) ?? ((p: Vertex) => p);
    const move = ([x, y, z]: Vertex): Vertex => {
      const [px, py] = rotate([x - piece.x, y - piece.y], -piece.rotation);
      const [mx, my, mz] = motion([px, py, z - piece.z]);
      const [qx, qy] = rotate([mx, my], piece.rotation);
      return lean([piece.x + qx, piece.y + qy, mz + piece.z]);
    };
    // That an awning is out is nothing special.
    const isOpen = openTo > 0.02 && !isCloth(door.kind);
    const signal = problem ? parts.problem : isOpen ? parts.open : null;
    for (const part of door.parts) {
      const marked = signal !== null && part.tone === own.tone;
      const target = part.clear ? cloths : part.tone === "glass" && !marked ? glass : solid;
      const color = marked ? signal : this.colorOf(part, piece);
      const hung = raised(part, piece.z);
      target.moved(move, () => target.part(middle, piece.rotation, hung, color, surface));
    }
  }

  /** The colours of a heat map by the id of the room, or null for the floors as they are. */
  setTints(colorOf: ((roomId: string) => string) | null): void {
    this.tinted.visible = colorOf !== null;
    if (!colorOf) return;
    const rooms = this.geometry.rooms.map(({ room, inner }) => ({
      parts: cutOut(inner, this.holes),
      color: new Color(colorOf(room.id)),
    }));
    this.tinted.geometry.dispose();
    const geometry = flat(
      rooms.flatMap((r) => r.parts),
      0.008,
      () => [0, 0],
    );
    const colors = rooms.flatMap(({ parts, color }) =>
      parts.flatMap((part) =>
        triangulate(part).flatMap(() => [1, 2, 3].flatMap(() => [color.r, color.g, color.b])),
      ),
    );
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(colors), 3));
    this.tinted.geometry = geometry;
  }

  setSelected(roomId: string | null, color: string): void {
    const room = this.geometry.rooms.find((r) => r.room.id === roomId);
    const index = this.geometry.grounds.findIndex((g) => g.ground.id === roomId);
    const ground = this.geometry.grounds[index]?.ground;
    const outline = room?.inner ?? ground?.points;
    this.selected.visible = outline !== undefined;
    if (!outline) return;
    const z = ground && !room ? groundHeight(ground, index) : 0;
    this.selected.geometry.dispose();
    const parts = room ? cutOut(outline, this.holes) : [outline];
    this.selected.geometry = flat(parts, z + 0.012, () => [0, 0]);
    this.selection.color = new Color(color);
    this.selection.opacity = this.paint.shade ? 0.07 : 0.15;
  }

  /** Walls get these heights, or turn into glass. With `now`, at once. */
  setLooks(looks: readonly WallLook[], now: boolean): void {
    this.wanted = looks;
    const { length } = this.geometry.walls;
    this.looksTo = [
      ...looks.slice(0, length),
      ...this.corners.map(({ walls }) => ({
        height: Math.max(...walls.map((i) => looks[i]!.height)),
        clear: walls.every((i) => looks[i]!.clear),
      })),
      ...looks.slice(length),
    ];
    if (now) this.moveWalls(Infinity);
  }

  /** Of the walls and then of the fences, as they were set. */
  get wantedLooks(): readonly WallLook[] {
    return this.wanted;
  }

  private moveWalls(seconds: number): boolean {
    let moving = false;
    let changed = false;
    let anyClear = false;
    const part = seconds / WALL_TIME;
    const go = (at: number, to: number, step: number): void => {
      const from = this.looks[at]!;
      if (Math.abs(from - to) < 1e-4) return;
      const next = Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step;
      this.looks[at] = next;
      changed = true;
      moving ||= next !== to;
    };
    this.looksTo.slice(0, MAX_WALLS).forEach(({ height, clear }, i) => {
      go(i * 2, height, part * this.geometry.floor.height);
      go(i * 2 + 1, clear ? 1 : 0, part);
      anyClear ||= this.looks[i * 2 + 1]! > 0;
    });
    for (const mesh of this.clearWalls) mesh.visible = anyClear;
    if (changed) this.uniforms.cuts.value.needsUpdate = true;
    return moving;
  }

  /** Moves walls and doors a little further. Returns whether there is more to do. */
  step(seconds: number): { moving: boolean; doors: boolean } {
    const walls = this.moveWalls(seconds);
    let doors = false;
    let more = false;
    const go = (from: number, to: number): number => {
      if (from === to) return to;
      doors = true;
      const next =
        Math.abs(to - from) <= seconds / DOOR_TIME
          ? to
          : from + (Math.sign(to - from) * seconds) / DOOR_TIME;
      more ||= next !== to;
      return next;
    };
    for (const m of this.moving) {
      m.open = m.open.map((open, i) => go(open, m.openTo[i]!));
      m.shade = go(m.shade, m.shadeTo);
    }
    for (const p of this.pieces) p.open = go(p.open, p.openTo);
    if (doors) this.buildDoors();
    return { moving: walls || more, doors };
  }

  dispose(): void {
    this.group.traverse((child) => {
      if (child instanceof Mesh || child instanceof LineSegments) {
        (child.geometry as BufferGeometry).dispose();
      }
    });
    const { solid, glass, sheer, bright, selection, sightMaterial, tintMaterial } = this;
    const materials = [solid, glass, sheer, bright, selection, sightMaterial, tintMaterial];
    for (const thing of [...materials, ...this.others]) {
      thing.dispose();
    }
    for (const { materials: own } of this.own.values()) for (const one of own) one.dispose();
    this.tiles?.dispose();
    this.lampMap.dispose();
    this.uniforms.cuts.value.dispose();
    this.group.removeFromParent();
  }
}

// ---------------------------------------------------------------------------------------
// Pieces

function findCorners({ walls, joints }: FloorGeometry): Corner[] {
  const corners = new Map<string, Corner>();
  walls.forEach(({ wall, corners: c }, i) => {
    for (const [point, right, left] of [
      [wall.a, c.aRight, c.aLeft],
      [wall.b, c.bRight, c.bLeft],
    ] as const) {
      const key = pointKey(point);
      const corner = corners.get(key) ?? { walls: [], shapes: [] };
      corner.walls.push(i);
      if (area([point, right, left]) > 1e-5) corner.shapes.push([point, right, left]);
      corners.set(key, corner);
    }
  });
  for (const joint of joints) corners.get(pointKey(joint[0]!))?.shapes.push(joint);
  return [...corners.values()].filter((c) => c.shapes.length > 0);
}

/** Where walls end or turn: the lines from the floor to the top. */
function uprights({
  walls,
}: FloorGeometry): Iterable<{ at: Point; wall: number; height: number; ways: Point[] }> {
  const found = new Map<string, { at: Point; wall: number; height: number; ways: Point[] }>();
  walls.forEach(({ corners, direction, height }, i) => {
    for (const at of [corners.aRight, corners.aLeft, corners.bRight, corners.bLeft]) {
      const key = pointKey(at);
      const known = found.get(key);
      if (!known) found.set(key, { at, wall: i, height, ways: [direction] });
      else {
        known.ways.push(direction);
        if (height > known.height) Object.assign(known, { wall: i, height });
      }
    }
  });
  // Where a wall only goes on, there is no edge.
  return [...found.values()].filter(({ ways }) => {
    const [first, ...others] = ways as [Point, ...Point[]];
    const goesOn = (d: Point): boolean => Math.abs(first[0] * d[1] - first[1] * d[0]) < 0.02;
    return others.length === 0 || !others.every(goesOn);
  });
}

/** Relative to the place of the camera. It looks to +y, like the front of furniture. */
const CAMERA_PARTS: readonly Part[] = [
  box(0, 0.06, -0.05, 0.1, 0.2, 0.1, "white", 0.02),
  box(0, 0.165, -0.035, 0.07, 0.02, 0.07, "dark", 0.02),
  box(0, -0.06, -0.02, 0.04, 0.06, 0.04, "metal", 0),
];

const SEES = new Color("#1f9fd6");
const MOVES = new Color("#e53935");
const BLIND = new Color("#8a919c");

/** Fans on the floor that fade with the distance. */
function sightFans(sights: readonly Sight[]): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  for (const { from, area, camera, motion, blind } of sights) {
    const { r, g, b } = motion ? MOVES : blind ? BLIND : SEES;
    const strong = motion ? 0.62 : blind ? 0.1 : 0.32;
    const corner = (p: Point): void => {
      const far = Math.min(1, distance(p, from) / camera.range);
      positions.push(p[0], 0.03, p[1]);
      colors.push(r, g, b, strong * (1 - far * 0.8));
    };
    for (let i = 1; i + 1 < area.length; i++) [from, area[i]!, area[i + 1]!].forEach(corner);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("color", new BufferAttribute(new Float32Array(colors), 4));
  return geometry;
}

/** Models start at 0. This is where they hang. */
/** A robot or a vehicle that is drawn on its own. */
interface Traveller {
  readonly piece: Furniture;
  readonly objects: readonly (Mesh | LineSegments)[];
  /** Places and directions of all corners, as if its middle was at 0. */
  readonly drawn: readonly (readonly ArrayLike<number>[])[];
  pose: Pose | null;
}

const samePose = (a: Pose | null, b: Pose | null): boolean =>
  a === b ||
  (a !== null && b !== null && a.at[0] === b.at[0] && a.at[1] === b.at[1] && a.angle === b.angle);

/**
 * The light of lamps depends on where corners are on the floor, so the corners themselves move.
 * There are only some hundred of them.
 */
function putAt(traveller: Traveller, pose: Pose | null): void {
  traveller.pose = pose;
  const { objects, drawn } = traveller;
  for (const object of objects) object.visible = pose !== null;
  if (!pose) return;
  const angle = (pose.angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  objects.forEach(({ geometry }, i) => {
    ["position", "normal"].forEach((name, k) => {
      const from = drawn[i]![k]!;
      const attribute = geometry.getAttribute(name) as BufferAttribute;
      const [x0, y0] = k === 0 ? pose.at : [0, 0];
      for (let j = 0; j < from.length; j += 3) {
        attribute.array[j] = x0 + from[j]! * cos - from[j + 2]! * sin;
        attribute.array[j + 2] = y0 + from[j]! * sin + from[j + 2]! * cos;
      }
      attribute.needsUpdate = true;
    });
  });
}

const raised = (part: Part, z: number): Part => (z ? { ...part, z: part.z + z } : part);

/** What one sees where the door was: the inside, or the box of a drawer. */
function behindDoor(door: PieceDoor, depth: number, open: number): Part[] {
  const { kind, inside, parts } = door;
  if (inside === null) return [];
  const own = parts[0]!;
  const plain = { ...own, tone: inside, r: Math.min(own.r, 0.02), door: null };
  if (kind === "lid") return [{ ...plain, w: own.w * 0.9, d: own.d * 0.9, h: 0.006 }];
  const hole = {
    ...plain,
    w: own.w * 0.96,
    d: own.d - 0.003,
    z: own.z + own.h * 0.02,
    h: own.h * 0.96,
  };
  if (kind !== "drawer") return [hole];
  const way = drawerWay(depth) * open;
  const box = { ...plain, tone: "wood" as const, w: own.w * 0.92, d: way, y: own.y + way / 2 };
  return [hole, { ...box, z: own.z + own.h * 0.1, h: own.h * 0.62 }];
}

/** Draws it after the floor above, and only where that one has a hole. */
function hideBehindHole(child: Object3D): void {
  if (!(child instanceof Mesh || child instanceof LineSegments)) return;
  child.renderOrder += MASK_ORDER + 1;
  const material = child.material as Material;
  material.stencilWrite = true;
  material.stencilRef = HOLE;
  material.stencilFunc = EqualStencilFunc;
}

function replace(mesh: Mesh, builder: MeshBuilder): void {
  mesh.geometry.dispose();
  mesh.geometry = builder.isEmpty ? new BufferGeometry() : builder.build();
  mesh.visible = !builder.isEmpty;
}

/** How deep the ground around the house goes. Without it, it would look like paper. */
export const EARTH = 0.2;

/** Above each other, so that a path does not flicker on the lawn. */
const groundHeight = (ground: Ground, index: number): number =>
  -0.035 + ground.height + index * 0.0015;

/** Where a point is on the picture of a finish. */
const tiled = ({ pattern }: Finish): ((p: Point) => Point) => {
  const { w, h, turn } = pattern ?? { w: 1, h: 1, turn: 0 };
  return (p) => {
    const [x, y] = turn ? rotate(p, -turn) : p;
    return [x / w, y / h];
  };
};

/** Floors as one mesh that looks up. */
export function flat(
  outlines: readonly (readonly Point[])[],
  z: number,
  uv: (p: Point) => Point,
): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  for (const outline of outlines) {
    for (const [a, b, c] of triangulate(outline)) {
      const turned = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
      for (const p of turned ? [a, c, b] : [a, b, c]) {
        positions.push(p[0], z, p[1]);
        uvs.push(...uv(p));
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  const normals = new Float32Array(positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  return geometry;
}

/**
 * Each side of a wall has the finish of its room, or the one of the outside. A wall with a
 * finish of its own has it on both sides. Null for its ends.
 */
function sideFinishes(
  { wall, normal }: WallGeometry,
  rooms: readonly RoomGeometry[],
  floor: Floor,
  paint: Paint,
): (a: Point, b: Point) => { finish: Finish; normal: Point } | null {
  const center = middle(wall.a, wall.b);
  const on = (side: number): { finish: Finish; normal: Point } => {
    const at = add(center, scale(normal, side * (wall.thickness / 2 + 0.06)));
    const room = rooms.find((r) => pointInPolygon(at, r.room.points))?.room;
    const [material, color, turn] = room
      ? [room.wall_material, room.wall_color, room.wall_turn]
      : [floor.outside_material, floor.outside_color, floor.outside_turn];
    return {
      finish: wall.material
        ? paint.wall(wall.material, wall.color, wall.turn)
        : paint.wall(material, wall.color ?? color, turn),
      normal: scale(normal, side),
    };
  };
  const right = on(1);
  const left = on(-1);
  return (a, b) => {
    const d = sub(middle(a, b), wall.a);
    const side = d[0] * normal[0] + d[1] * normal[1];
    if (side > wall.thickness * 0.4) return right;
    if (side < -wall.thickness * 0.4) return left;
    return null;
  };
}

/** A strip along the wall, `side` metres next to its middle. */
function wallStrip(
  target: MeshBuilder,
  g: OpeningGeometry,
  [from, to]: readonly [number, number],
  [side, thick]: readonly [number, number],
  [z0, z1]: readonly [number, number],
  color: string,
  surface: Surface,
): void {
  const { wall, direction, normal } = g.wall;
  const at = (offset: number): Point => along(along(wall.a, direction, offset), normal, side);
  target.strip(at(from), at(to), thick, z0, z1, color, surface);
}

function addFrame(solids: MeshBuilder, g: OpeningGeometry, wall: number, colors: PartColors): void {
  const { type, sill, height } = g.opening;
  if (type === "opening") return;
  const surface: Surface = { wall, lit: 0.9 };
  const depth = Math.min(g.wall.wall.thickness + 0.03, type === "window" ? 0.09 : 0.4);
  const bar = type === "window" ? 0.055 : 0.045;
  const top = sill + height;
  const across = [0, depth] as const;
  const put = (span: readonly [number, number], z: readonly [number, number]): void =>
    wallStrip(solids, g, span, across, z, colors.frame, surface);
  put([g.from, g.from + bar], [sill, top]);
  put([g.to - bar, g.to], [sill, top]);
  put([g.from + bar, g.to - bar], [top - bar, top]);
  if (type === "window") put([g.from + bar, g.to - bar], [sill, sill + bar]);
  // Two leaves of a door meet without a post. Next to a part that is fixed, there is one.
  const wings = wingShapes(g);
  wings.slice(1).forEach(({ kind, from }, i) => {
    if (type !== "window" && kind !== "fixed" && wings[i]!.kind !== "fixed") return;
    put([from - bar / 2, from + bar / 2], [sill, top - bar]);
  });
}

/** How far a window that is tilted leans into the room, in radians. */
const TILT = 0.2;

/** Glass with a frame around it, in the wall or turned around its hinge. */
function addSash(
  solid: MeshBuilder,
  glass: MeshBuilder,
  [a, b]: readonly [Point, Point],
  [bottom, top]: readonly [number, number],
  colors: { readonly frame: string; readonly glass: string },
  surface: Surface,
): void {
  const along = scale(sub(b, a), Math.min(0.5, 0.05 / Math.max(distance(a, b), 0.05)));
  glass.strip(a, b, 0.02, bottom, top, colors.glass, surface);
  solid.strip(a, b, 0.05, bottom, bottom + 0.05, colors.frame, surface);
  solid.strip(a, b, 0.05, top - 0.05, top, colors.frame, surface);
  solid.strip(a, add(a, along), 0.05, bottom, top, colors.frame, surface);
  solid.strip(sub(b, along), b, 0.05, bottom, top, colors.frame, surface);
}

/** One of several wings side by side, each with its own colour when it is open. */
function addWing(
  solid: MeshBuilder,
  glass: MeshBuilder,
  m: Moving,
  index: number,
  colors: PartColors,
): void {
  const { g, wall, state } = m;
  const wing = m.wings[index]!;
  const { type, sill, height } = g.opening;
  const isDoor = type === "door";
  const surface: Surface = { wall, lit: 0.9 };
  const known = wingsOpen(state)[index] ?? null;
  const open = m.open[index]!;
  const frame = state.problem
    ? colors.problem
    : known !== null && known > 0.02
      ? colors.open
      : colors.frame;
  const [bottom, top] = [isDoor ? 0.012 : sill + 0.055, sill + height - 0.045];
  if (isDoor && wing.kind !== "fixed") {
    const own = m.inside ? colors.innerDoor : colors.outerDoor;
    const end = doorLeafEnd(wing, known === null ? open : open * 0.85);
    solid.strip(wing.hinge, end, 0.045, bottom, top, frame === colors.frame ? own : frame, surface);
    return;
  }
  const sash = (end: Point): void =>
    addSash(
      solid,
      glass,
      [wing.hinge, end],
      [bottom, top],
      { frame, glass: colors.glass },
      surface,
    );
  if (wing.kind !== "tilt") {
    sash(doorLeafEnd(wing, open * 0.4));
    return;
  }
  const [out, up] = [Math.sin(open * TILT), Math.cos(open * TILT)];
  const lean = ([x, y, z]: Vertex): Vertex => {
    const high = z - bottom;
    return [x + wing.swing[0] * high * out, y + wing.swing[1] * high * out, bottom + high * up];
  };
  solid.moved(lean, () => glass.moved(lean, () => sash(wing.latch)));
}

/** Doors, sashes and blinds at the place where they are right now. */
function addMoving(solid: MeshBuilder, glass: MeshBuilder, m: Moving, colors: PartColors): void {
  const { g, wall, state, shade } = m;
  const open = m.open[0]!;
  const { type, sill, height } = g.opening;
  const hasWings = m.wings.length > 1;
  const surface: Surface = { wall, lit: 0.9 };
  const top = sill + height - 0.045;
  const { thickness } = g.wall.wall;
  const isOpen = state.open !== null && state.open > 0.02;
  const paint = (color: string): string =>
    state.problem ? colors.problem : isOpen ? colors.open : color;
  const width = g.to - g.from;

  if (hasWings) m.wings.forEach((_, i) => addWing(solid, glass, m, i, colors));
  switch (hasWings ? "opening" : type) {
    case "door": {
      const end = doorLeafEnd(g, state.open === null ? open : open * 0.85);
      const color = paint(m.inside ? colors.innerDoor : colors.outerDoor);
      solid.strip(g.hinge, end, 0.045, 0.012, top, color, surface);
      break;
    }
    case "window": {
      const bottom = sill + 0.055;
      if (open > 0.01) {
        // The sash turns into the room, with a frame that shows its colour.
        const end = doorLeafEnd(g, open * 0.4);
        glass.strip(g.hinge, end, 0.02, bottom, top, colors.glass, surface);
        for (const [z0, z1] of [
          [bottom, bottom + 0.05],
          [top - 0.05, top],
        ] as const) {
          solid.strip(g.hinge, end, 0.05, z0, z1, paint(colors.frame), surface);
        }
        const direction = sub(end, g.hinge);
        const edge = add(g.hinge, scale(direction, 1 - 0.05 / width));
        solid.strip(edge, end, 0.05, bottom, top, paint(colors.frame), surface);
      } else {
        const color = state.problem ? colors.problem : colors.glass;
        wallStrip(glass, g, [g.from, g.to], [0, 0.02], [bottom, top], color, surface);
      }
      break;
    }
    case "sliding_door": {
      const half = width / 2 + 0.04;
      const shift = (half - 0.08) * open;
      const slides = g.opening.hinge === "left" ? -1 : 1;
      const fixed = slides < 0 ? g.from : g.to - half;
      const start = (slides < 0 ? (g.from + g.to) / 2 - 0.04 : g.from) + shift * slides;
      for (const [from, side, color] of [
        [fixed, -0.035, colors.frame],
        [start, 0.035, paint(colors.frame)],
      ] as const) {
        wallStrip(glass, g, [from, from + half], [side, 0.02], [0.05, top], colors.glass, surface);
        for (const [span, z] of [
          [
            [from, from + 0.05],
            [0.01, top],
          ],
          [
            [from + half - 0.05, from + half],
            [0.01, top],
          ],
          [
            [from, from + half],
            [0.01, 0.07],
          ],
          [
            [from, from + half],
            [top - 0.06, top],
          ],
        ] as const) {
          wallStrip(solid, g, span, [side, 0.05], z, color, surface);
        }
      }
      break;
    }
    case "garage_door": {
      const from = sill + height * open * 0.94;
      const color = paint(colors.garage);
      wallStrip(solid, g, [g.from, g.to], [0, 0.06], [from + 0.01, top], color, surface);
      break;
    }
    case "opening":
      break;
  }

  if (state.shade !== null) {
    // The blind hangs outside of the glass and comes down from the top.
    const side = Math.min(thickness * 0.32, 0.12) * (g.opening.swing === "in" ? -1 : 1);
    const bottom = top - (height - 0.06) * (1 - shade);
    wallStrip(
      solid,
      g,
      [g.from, g.to],
      [side, 0.1],
      [top - 0.1, top + 0.03],
      colors.frame,
      surface,
    );
    if (1 - shade > 0.01) {
      wallStrip(solid, g, [g.from, g.to], [side, 0.03], [bottom, top], colors.blind, surface);
    }
  }
}
