/** Keeps what was found so far, and puts pieces of the catalogue where the drawing has them. */
import { floorGeometry } from "../../floor-geometry.ts";
import { furnitureType } from "../../furniture.ts";
import { hull, pointInPolygon } from "../../geometry/polygon.ts";
import {
  distance,
  dot,
  intersectSegments,
  normal,
  normalizeDegrees,
  rotate,
  roundMm,
  sub,
} from "../../geometry/vec.ts";
import { findFaces, newRoom } from "../../rooms.ts";
import { USUAL_LOOK, type Floor, type Furniture, type Point } from "../../types.ts";
import type { PlacedText } from "../names.ts";
import { roomUse, type RoomUse } from "./names.ts";
import { findBodies, inBox, type Body, type Box, type Part } from "./shapes.ts";

/** These can also stand outside. */
const OUTSIDE = new Set(["car", "tree", "plant"]);
/** Other things can stand on or below these. */
const FLAT = new Set(["rug", "wall_cabinet", "radiator"]);

export interface FinderInput {
  readonly parts: readonly Part[];
  readonly texts: readonly PlacedText[];
  /** The walls and rooms that were found already. */
  readonly floor: Floor;
}

/** The rotation of a piece whose front looks in this direction. */
export const facing = (front: Point): number =>
  normalizeDegrees((Math.atan2(-front[0], front[1]) * 180) / Math.PI);

export const boxOf = (f: Furniture): Box => {
  const u = rotate([1, 0], f.rotation);
  return {
    center: [f.x, f.y],
    u: f.w >= f.d ? u : normal(u),
    long: Math.max(f.w, f.d),
    short: Math.min(f.w, f.d),
  };
};

export class Finder {
  readonly parts: readonly Part[];
  readonly texts: readonly PlacedText[];
  readonly furniture: Furniture[] = [];
  readonly unsure: string[] = [];
  private readonly floor: Floor;
  private readonly bodies: readonly Body[];
  private readonly used = new Set<Body>();
  /** Around all walls. A room with a gap in its wall is not found, but it is still inside. */
  private readonly outline: readonly Point[];
  private readonly uses = new Map<string, RoomUse>();

  constructor({ floor, parts, texts }: FinderInput) {
    this.floor = floor;
    this.parts = parts;
    this.texts = texts;
    this.bodies = findBodies(
      parts,
      floorGeometry(floor).rooms.map((r) => r.inner),
    );
    this.outline = hull(floor.walls.flatMap((w) => [w.a, w.b]));
    for (const room of floor.rooms) {
      const use = roomUse(room.name);
      if (use) this.uses.set(room.id, use);
    }
  }

  // -------------------------------------------------------------------------------------
  // Shapes that are not used yet, the largest first

  free(test: (body: Body) => boolean): Body[] {
    return this.bodies.filter((b) => !this.used.has(b) && test(b) && this.isInside(b.center));
  }

  /** Only lines that are known to be furniture. */
  clear(test: (body: Body) => boolean): Body[] {
    return this.free((b) => !b.part.vague && test(b));
  }

  isFree(body: Body): boolean {
    return !this.used.has(body);
  }

  use(...bodies: readonly Body[]): void {
    for (const body of bodies) {
      this.used.add(body);
      for (const inner of body.inside) this.used.add(inner);
    }
  }

  useAll(test: (body: Body) => boolean): void {
    for (const body of this.bodies) if (test(body)) this.used.add(body);
  }

  // -------------------------------------------------------------------------------------
  // Rooms

  /** The id of a room, or an empty one between the walls. Null is outside. */
  private roomAt(p: Point): string | null {
    const room = this.floor.rooms.find((r) => pointInPolygon(p, r.points));
    return room?.id ?? (pointInPolygon(p, this.outline) ? "" : null);
  }

  /** Spaces between walls that are too small for a room, for example for a boiler. */
  get niches(): readonly (readonly Point[])[] {
    const rooms = findFaces(this.floor.walls).small.map((points, i) => newRoom(`n${i}`, points));
    return floorGeometry({ ...this.floor, rooms }).rooms.map((r) => r.inner);
  }

  isInside(p: Point): boolean {
    return this.roomAt(p) !== null;
  }

  useOf(p: Point): RoomUse | null {
    return this.uses.get(this.roomAt(p) ?? "") ?? null;
  }

  /** A hob makes a kitchen out of a room, whatever its name says. */
  mark(p: Point, use: RoomUse): void {
    const room = this.roomAt(p);
    if (room) this.uses.set(room, use);
  }

  // -------------------------------------------------------------------------------------
  // Walls

  /** From a point to the side of the next wall in this direction, in metres. */
  wayToWall(from: Point, direction: Point): number {
    const far: Point = [from[0] + direction[0] * 15, from[1] + direction[1] * 15];
    let best = Infinity;
    for (const { a, b, thickness } of this.floor.walls) {
      const hit = intersectSegments(from, far, a, b);
      if (hit) best = Math.min(best, hit.t * 15 - thickness / 2);
    }
    return best;
  }

  /** Between one of the long sides and the nearest wall. */
  gapBehind(box: Box): number {
    const v = normal(box.u);
    return Math.min(
      this.wayToWall(box.center, v) - box.short / 2,
      this.wayToWall(box.center, [-v[0], -v[1]]) - box.short / 2,
    );
  }

  // -------------------------------------------------------------------------------------
  // Pieces

  add(
    type: string,
    center: Point,
    size: { readonly w: number; readonly d: number },
    rotation: number,
    sure = true,
  ): void {
    const known = furnitureType(type);
    if (!known || (!this.isInside(center) && !OUTSIDE.has(type))) return;
    // The same thing twice, for example in a block and next to it.
    if (this.furniture.some((f) => f.type === type && distance([f.x, f.y], center) < 0.12)) return;
    const id = `f${this.furniture.length + 1}`;
    this.furniture.push({
      id,
      type,
      x: roundMm(center[0]),
      y: roundMm(center[1]),
      w: roundMm(Math.max(0.05, size.w)),
      d: roundMm(Math.max(0.05, size.d)),
      h: known.h,
      z: known.z,
      rotation: normalizeDegrees(Math.round(rotation)),
      color: null,
      wood_color: null,
      ...USUAL_LOOK,
      entity: null,
      door_entities: [],
      light: null,
    });
    if (!sure) this.unsure.push(id);
  }

  /** Puts the back against the wall. `front` is known for some, and then it decides. */
  stand(
    type: string,
    box: Box,
    options: {
      readonly front?: Point;
      readonly sure?: boolean;
      /** How a block was turned. It only decides when nothing else does. */
      readonly angle?: number;
    } = {},
  ): number {
    const known = furnitureType(type)!;
    const usual = Math.log(known.w / known.d);
    const base = (Math.atan2(box.u[1], box.u[0]) * 180) / Math.PI;
    let best = { rotation: 0, w: box.long, d: box.short, cost: Infinity };
    for (let i = 0; i < 4; i++) {
      const rotation = base + i * 90;
      const front = rotate([0, 1], rotation);
      const [w, d] = i % 2 === 0 ? [box.long, box.short] : [box.short, box.long];
      let cost = 0;
      if (options.front) cost -= dot(front, options.front) * 10;
      if (Math.abs(usual) > 0.15) cost += Math.abs(Math.log(w / d) - usual);
      if (known.againstWall) {
        const back = this.wayToWall(box.center, [-front[0], -front[1]]) - d / 2;
        const ahead = this.wayToWall(box.center, front) - d / 2;
        cost += Math.min(1.2, Math.max(0, back)) + (ahead < 0.25 ? 0.6 : 0);
      }
      if (options.angle !== undefined) cost -= dot(front, rotate([0, 1], options.angle)) * 0.15;
      if (cost < best.cost - 1e-6) best = { rotation, w, d, cost };
    }
    this.add(type, box.center, best, best.rotation, options.sure);
    return best.rotation;
  }

  /** Whether something stands here already. */
  covers(box: Box): boolean {
    return this.furniture.some(
      (f) =>
        !FLAT.has(f.type) &&
        (inBox(box.center, boxOf(f)) || inBox([f.x, f.y], box, -Math.min(0.1, box.short / 4))),
    );
  }

  turn(id: string, rotation: number): void {
    const i = this.furniture.findIndex((f) => f.id === id);
    const piece = this.furniture[i];
    if (piece) this.furniture[i] = { ...piece, rotation: normalizeDegrees(Math.round(rotation)) };
  }

  /**
   * A square machine in a corner has two walls. It looks where its neighbours in the same
   * row look.
   */
  lineUp(): void {
    for (const f of this.furniture) {
      if (!furnitureType(f.type)?.againstWall || Math.abs(f.w - f.d) > 0.12) continue;
      const next = this.furniture.find((o) => {
        if (o === f || o.z > 1 || o.d < 0.4 || !furnitureType(o.type)?.againstWall) return false;
        const back = this.wayToWall([f.x, f.y], rotate([0, -1], o.rotation)) - f.d / 2;
        if (back > 0.12) return false;
        const [x, y] = rotate(sub([f.x, f.y], [o.x, o.y]), -o.rotation);
        const beside = Math.abs(x) - (f.w + o.w) / 2;
        return beside > -0.08 && beside < 0.35 && Math.abs(y - (f.d - o.d) / 2) < 0.1;
      });
      if (next && next.rotation !== f.rotation) this.turn(f.id, next.rotation);
    }
  }
}
