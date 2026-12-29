/** One floor in 3D, built from the same geometry as the 2D plan. */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Material,
  type Texture,
} from "three";
import { toHex, toneColor } from "../core/colors.ts";
import { domainOf, openingState, type OpeningState, type States } from "../core/device-state.ts";
import {
  doorLeafEnd,
  type FloorGeometry,
  type OpeningGeometry,
  type RoomGeometry,
} from "../core/floor-geometry.ts";
import { furnitureParts } from "../core/furniture.ts";
import type { Bounds } from "../core/geometry/polygon.ts";
import { area, boundsOf, pointInPolygon } from "../core/geometry/polygon.ts";
import { add, along, middle, pointKey, scale, sub } from "../core/geometry/vec.ts";
import type { WallGeometry } from "../core/geometry/walls.ts";
import { lampsOf } from "../core/lamps.ts";
import { SLAB } from "../core/ops.ts";
import { findFaces } from "../core/rooms.ts";
import type { FloorMaterial, Point } from "../core/types.ts";
import { TILE_SIZE, shadeTexture } from "./ground.ts";
import { LampMap } from "./lamp-map.ts";
import {
  MAX_WALLS,
  floorUniforms,
  glassMaterial,
  groundMaterial,
  solidMaterial,
  type FloorUniforms,
} from "./materials.ts";
import { MeshBuilder, triangulate, type Surface } from "./mesh-builder.ts";

const COLORS = {
  wall: "#f1efeb",
  wallTop: "#59626e",
  slab: "#b9bfc7",
  threshold: "#cdbb9f",
  frame: "#fbfbfa",
  innerDoor: "#dcc39d",
  outerDoor: "#8a6f58",
  garage: "#dfe3e7",
  glass: "#a9d3e8",
  blind: "#bdb6cd",
  open: "#f2a154",
  problem: "#db4437",
  lampOff: "#8d949c",
} as const;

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

interface Moving {
  readonly g: OpeningGeometry;
  readonly wall: number;
  /** A door between rooms, or to a closet that is too small to be a room. */
  readonly inside: boolean;
  state: OpeningState;
  /** How far it is open now, and how far it should be. The same for the blind. */
  open: number;
  openTo: number;
  shade: number;
  shadeTo: number;
}

export class FloorModel {
  readonly group = new Group();
  readonly geometry: FloorGeometry;
  readonly bounds: Bounds;
  private readonly uniforms: FloorUniforms = floorUniforms();
  private readonly solid = solidMaterial(this.uniforms);
  private readonly glass = glassMaterial(this.uniforms);
  private readonly bright = new MeshBasicMaterial({ vertexColors: true });
  private readonly selection = new MeshBasicMaterial({
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
  });
  private readonly others: (Material | Texture)[] = [];
  private readonly lampMap: LampMap;
  private readonly doors: Mesh;
  private readonly panes: Mesh;
  private readonly bulbs: Mesh;
  private readonly selected: Mesh;
  private readonly moving: readonly Moving[];
  private readonly corners: readonly Corner[];
  /** Of all walls, then of all corners. */
  private readonly heights: Float32Array;
  private wanted: readonly number[] = [];
  private heightsTo: readonly number[] = [];
  private statesKnown = false;

  constructor(geometry: FloorGeometry, groundOf: (material: FloorMaterial) => Texture) {
    this.geometry = geometry;
    const box = boundsOf(geometry.walls.flatMap((w) => w.outline)) ??
      geometry.bounds ?? { minX: 0, minY: 0, maxX: 10, maxY: 8 };
    this.bounds = {
      minX: box.minX - MARGIN,
      minY: box.minY - MARGIN,
      maxX: box.maxX + MARGIN,
      maxY: box.maxY + MARGIN,
    };
    this.lampMap = new LampMap(this.bounds, this.uniforms);
    this.heights = this.uniforms.cuts.value.image.data as Float32Array;
    this.corners = findCorners(geometry);
    this.setHeights(
      geometry.walls.map((w) => w.height),
      true,
    );

    const index = new Map(geometry.walls.map((w, i) => [w.wall.id, i]));
    const closets = findFaces(geometry.floor.walls).small;
    const leadsToCloset = ({ center, wall }: OpeningGeometry): boolean =>
      [1, -1].some((side) => {
        const p = add(center, scale(wall.normal, side * (wall.wall.thickness / 2 + 0.05)));
        return closets.some((c) => pointInPolygon(p, c));
      });
    this.moving = geometry.openings.map((g): Moving => ({
      g,
      wall: index.get(g.wall.wall.id)!,
      inside: g.inside || leadsToCloset(g),
      state: openingState(g.opening, null),
      open: 0,
      openTo: 0,
      shade: 1,
      shadeTo: 1,
    }));

    const solids = new MeshBuilder();
    const glass = new MeshBuilder();
    this.addWalls(solids);
    this.addSlab(solids);
    this.addFurniture(solids, glass);
    for (const { g, wall } of this.moving) addFrame(solids, g, wall);
    this.add(solids.build(), this.solid, true);
    this.addGround(groundOf);
    if (!glass.isEmpty) this.add(glass.build(), this.glass);

    this.doors = this.add(new BufferGeometry(), this.solid, true);
    this.panes = this.add(new BufferGeometry(), this.glass);
    this.panes.renderOrder = 2;
    this.bulbs = this.add(new BufferGeometry(), this.bright);
    this.selected = this.add(new BufferGeometry(), this.selection);
    this.selected.visible = false;
    this.selected.renderOrder = 1;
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

  private addWalls(solids: MeshBuilder): void {
    const { walls, rooms } = this.geometry;
    walls.forEach((wall, i) => {
      const colorOf = sideColors(wall, rooms);
      const surface: Surface = { wall: i < MAX_WALLS ? i : -1 };
      for (const piece of wall.pieces) {
        solids.prism(
          piece.outline,
          piece.z0,
          piece.z1,
          { top: COLORS.wallTop, side: colorOf },
          surface,
          { ...surface, lit: 0.1 },
        );
      }
    });
    this.corners.forEach(({ shapes, walls: meeting }, i) => {
      const wall = walls.length + i;
      if (wall >= MAX_WALLS) return;
      const height = Math.max(...meeting.map((w) => walls[w]!.height));
      for (const shape of shapes) {
        const colors = { top: COLORS.wallTop, side: () => COLORS.wall };
        solids.prism(shape, 0, height, colors, { wall, lit: 1 }, { wall, lit: 0.1 });
      }
    });
  }

  private addSlab(solids: MeshBuilder): void {
    const { rooms, walls, openings } = this.geometry;
    const colors = { top: COLORS.slab, side: () => COLORS.slab };
    for (const { room } of rooms) solids.prism(room.points, -SLAB, -0.012, colors, { lit: 0 });
    for (const w of walls) solids.prism(w.outline, -SLAB, 0, colors, { lit: 0 });
    for (const g of openings) {
      if (g.opening.sill < 0.02) solids.area(g.outline, 0.004, COLORS.threshold, { lit: 0.8 });
    }
  }

  private addFurniture(solids: MeshBuilder, glass: MeshBuilder): void {
    for (const f of this.geometry.floor.furniture) {
      for (const part of furnitureParts(f)) {
        const target = part.tone === "glass" ? glass : solids;
        const color = part.tone === "glass" ? COLORS.glass : toneColor(part.tone, f.color);
        target[part.shape](
          [f.x, f.y],
          f.rotation,
          [part.x, part.y],
          [part.w, part.d],
          part.z,
          // Parts that end at the same height would flicker.
          Math.max(part.z + 0.004, part.z + part.h) + 0.005,
          color,
        );
      }
    }
  }

  /** The floors of the rooms, with their pattern and soft shadows. */
  private addGround(groundOf: (material: FloorMaterial) => Texture): void {
    const byMaterial = new Map<FloorMaterial, RoomGeometry[]>();
    for (const room of this.geometry.rooms) {
      const material = room.room.floor_material;
      byMaterial.set(material, [...(byMaterial.get(material) ?? []), room]);
    }
    for (const [name, rooms] of byMaterial) {
      const material = groundMaterial(this.uniforms, groundOf(name));
      this.others.push(material);
      const size = TILE_SIZE[name];
      const mesh = this.add(
        flat(rooms, 0, ([x, y]) => [x / size, y / size]),
        material,
        true,
      );
      mesh.castShadow = false;
    }

    const { minX, minY, maxX, maxY } = this.bounds;
    const shade = shadeTexture(this.geometry, this.bounds);
    const material = new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false });
    this.others.push(shade, material);
    const uv = ([x, y]: Point): Point => [(x - minX) / (maxX - minX), (y - minY) / (maxY - minY)];
    this.add(flat(this.geometry.rooms, 0.006, uv), material);
  }

  // -------------------------------------------------------------------------------------
  // What follows the states

  setLampPower(power: number): void {
    this.uniforms.lampPower.value = power;
  }

  /** Returns what changed: nothing, only the light, or also things that throw shadows. */
  setStates(states: States | null): { lamps: boolean; doors: boolean } {
    const lamps = states ? lampsOf(this.geometry, states) : [];
    const changed = this.lampMap.paint(lamps);
    if (changed || !this.statesKnown) {
      this.buildBulbs(new Map(lamps.map((l) => [l.device.id, toHex(l.color)])));
    }
    let doors = !this.statesKnown;
    for (const m of this.moving) {
      const state = openingState(m.g.opening, states);
      const { open, shade, problem } = m.state;
      if (
        this.statesKnown &&
        open === state.open &&
        shade === state.shade &&
        problem === state.problem
      ) {
        continue;
      }
      m.state = state;
      // Without a sensor: inner doors stand open as on a paper plan, the front door is closed.
      m.openTo = state.open ?? (m.g.opening.type === "door" && m.g.inside ? 1 : 0);
      m.shadeTo = state.shade ?? 1;
      if (!this.statesKnown) {
        m.open = m.openTo;
        m.shade = m.shadeTo;
      }
      doors = true;
    }
    this.statesKnown = true;
    if (doors) this.buildDoors();
    return { lamps: changed, doors };
  }

  private buildBulbs(colors: ReadonlyMap<string, string>): void {
    const bulbs = new MeshBuilder();
    for (const d of this.geometry.floor.devices) {
      if (domainOf(d.entity_id) !== "light") continue;
      const color = colors.get(d.id) ?? COLORS.lampOff;
      bulbs.cylinder([d.x, d.y], 0, [0, 0], [0.16, 0.16], d.z - 0.04, d.z + 0.04, color);
    }
    replace(this.bulbs, bulbs);
  }

  private buildDoors(): void {
    const solid = new MeshBuilder();
    const glass = new MeshBuilder();
    for (const m of this.moving) addMoving(solid, glass, m);
    replace(this.doors, solid);
    replace(this.panes, glass);
  }

  setSelected(roomId: string | null, color: string): void {
    const room = this.geometry.rooms.find((r) => r.room.id === roomId);
    this.selected.visible = room !== undefined;
    if (!room) return;
    this.selected.geometry.dispose();
    this.selected.geometry = flat([room], 0.012, () => [0, 0]);
    this.selection.color = new Color(color);
  }

  /** Walls move to these heights. With `now`, at once. */
  setHeights(heights: readonly number[], now: boolean): void {
    this.wanted = heights;
    this.heightsTo = [
      ...heights,
      ...this.corners.map(({ walls }) => Math.max(...walls.map((i) => heights[i]!))),
    ];
    if (now) this.moveWalls(Infinity);
  }

  /** Of the walls, as they were set. */
  get wantedHeights(): readonly number[] {
    return this.wanted;
  }

  private moveWalls(seconds: number): boolean {
    let moving = false;
    let changed = false;
    const full = this.geometry.floor.height;
    const step = (seconds / WALL_TIME) * full;
    this.heightsTo.slice(0, MAX_WALLS).forEach((to, i) => {
      const from = this.heights[i]!;
      if (Math.abs(from - to) < 1e-4) return;
      const next = Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step;
      this.heights[i] = next;
      changed = true;
      moving ||= next !== to;
    });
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
      m.open = go(m.open, m.openTo);
      m.shade = go(m.shade, m.shadeTo);
    }
    if (doors) this.buildDoors();
    return { moving: walls || more, doors };
  }

  dispose(): void {
    this.group.traverse((child) => {
      if (child instanceof Mesh) (child.geometry as BufferGeometry).dispose();
    });
    for (const thing of [this.solid, this.glass, this.bright, this.selection, ...this.others]) {
      thing.dispose();
    }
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

function replace(mesh: Mesh, builder: MeshBuilder): void {
  mesh.geometry.dispose();
  mesh.geometry = builder.isEmpty ? new BufferGeometry() : builder.build();
  mesh.visible = !builder.isEmpty;
}

/** Floors of rooms as one mesh that looks up. */
function flat(rooms: readonly RoomGeometry[], z: number, uv: (p: Point) => Point): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  for (const { inner } of rooms) {
    for (const [a, b, c] of triangulate(inner)) {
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

/** Each side of a wall has the colour of its room. */
function sideColors(
  { wall, normal }: WallGeometry,
  rooms: readonly RoomGeometry[],
): (a: Point, b: Point) => string {
  const center = middle(wall.a, wall.b);
  const colorOn = (side: number): string => {
    const at = add(center, scale(normal, side * (wall.thickness / 2 + 0.06)));
    const room = rooms.find((r) => pointInPolygon(at, r.room.points));
    return room?.room.wall_color ?? COLORS.wall;
  };
  const right = colorOn(1);
  const left = colorOn(-1);
  return (a, b) => {
    const d = sub(middle(a, b), wall.a);
    const side = d[0] * normal[0] + d[1] * normal[1];
    if (side > wall.thickness * 0.4) return right;
    if (side < -wall.thickness * 0.4) return left;
    return COLORS.wall;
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

function addFrame(solids: MeshBuilder, g: OpeningGeometry, wall: number): void {
  const { type, sill, height } = g.opening;
  if (type === "opening") return;
  const surface: Surface = { wall, lit: 0.9 };
  const depth = Math.min(g.wall.wall.thickness + 0.03, type === "window" ? 0.09 : 0.4);
  const bar = type === "window" ? 0.055 : 0.045;
  const top = sill + height;
  const across = [0, depth] as const;
  const put = (span: readonly [number, number], z: readonly [number, number]): void =>
    wallStrip(solids, g, span, across, z, COLORS.frame, surface);
  put([g.from, g.from + bar], [sill, top]);
  put([g.to - bar, g.to], [sill, top]);
  put([g.from + bar, g.to - bar], [top - bar, top]);
  if (type === "window") put([g.from + bar, g.to - bar], [sill, sill + bar]);
}

/** Doors, sashes and blinds at the place where they are right now. */
function addMoving(solid: MeshBuilder, glass: MeshBuilder, m: Moving): void {
  const { g, wall, state, open, shade } = m;
  const { type, sill, height } = g.opening;
  const surface: Surface = { wall, lit: 0.9 };
  const top = sill + height - 0.045;
  const { thickness } = g.wall.wall;
  const isOpen = state.open !== null && state.open > 0.02;
  const paint = (color: string): string =>
    state.problem ? COLORS.problem : isOpen ? COLORS.open : color;
  const width = g.to - g.from;

  switch (type) {
    case "door": {
      const end = doorLeafEnd(g, state.open === null ? open : open * 0.85);
      const color = paint(m.inside ? COLORS.innerDoor : COLORS.outerDoor);
      solid.strip(g.hinge, end, 0.045, 0.012, top, color, surface);
      break;
    }
    case "window": {
      const bottom = sill + 0.055;
      if (open > 0.01) {
        // The sash turns into the room, with a frame that shows its colour.
        const end = doorLeafEnd(g, open * 0.4);
        glass.strip(g.hinge, end, 0.02, bottom, top, COLORS.glass, surface);
        for (const [z0, z1] of [
          [bottom, bottom + 0.05],
          [top - 0.05, top],
        ] as const) {
          solid.strip(g.hinge, end, 0.05, z0, z1, paint(COLORS.frame), surface);
        }
        const direction = sub(end, g.hinge);
        const edge = add(g.hinge, scale(direction, 1 - 0.05 / width));
        solid.strip(edge, end, 0.05, bottom, top, paint(COLORS.frame), surface);
      } else {
        const color = state.problem ? COLORS.problem : COLORS.glass;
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
        [fixed, -0.035, COLORS.frame],
        [start, 0.035, paint(COLORS.frame)],
      ] as const) {
        wallStrip(glass, g, [from, from + half], [side, 0.02], [0.05, top], COLORS.glass, surface);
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
      const color = paint(COLORS.garage);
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
      COLORS.frame,
      surface,
    );
    if (1 - shade > 0.01) {
      wallStrip(solid, g, [g.from, g.to], [side, 0.03], [bottom, top], COLORS.blind, surface);
    }
  }
}
