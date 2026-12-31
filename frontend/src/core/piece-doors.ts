/**
 * Doors, drawers, flaps and lids of furniture: which ones a piece has, which of them have a
 * sensor, and where they are when they are open. Both views draw them from here.
 */
import { clothMotion, isCloth } from "./furniture/rolled.ts";
import { furnitureParts } from "./furniture.ts";
import { FRONTS, frontDoors } from "./furniture/fronts.ts";
import type { Door, DoorKind, Part, Tone } from "./furniture/parts.ts";
import { hatchMotion } from "./furniture/hatch.ts";
import { hull } from "./geometry/polygon.ts";
import { rotate } from "./geometry/vec.ts";
import { leanOf } from "./leaning.ts";
import type { Floor, Furniture, Point } from "./types.ts";

export type Vertex = readonly [x: number, y: number, z: number];

export interface PieceDoor {
  readonly kind: DoorKind;
  /** What one sees behind it, or null when there is something real behind it. */
  readonly inside: Tone | null;
  /** The door itself first, then what is on it. */
  readonly parts: readonly Part[];
  /** In a kitchen from parts, the unit that it belongs to. */
  readonly unit?: number | undefined;
}

/** All doors of a piece, as one reads: from the top down, and from left to right. */
export function doorsOf(all: readonly Part[]): PieceDoor[] {
  const found = new Map<Door, Part[]>();
  for (const part of all) {
    if (!part.door) continue;
    const parts = found.get(part.door);
    if (parts) parts.push(part);
    else found.set(part.door, [part]);
  }
  // Doors next to each other end at nearly the same height.
  const top = ({ parts: [door] }: PieceDoor): number => Math.round((door!.z + door!.h) / 0.05);
  return [...found]
    .map(([{ kind, inside, unit }, parts]): PieceDoor =>
      unit === undefined ? { kind, inside, parts } : { kind, inside, parts, unit },
    )
    .sort((a, b) => top(b) - top(a) || a.parts[0]!.x - b.parts[0]!.x);
}

/** The front of a piece whose number of doors and drawers one can choose. */
export interface PieceFront {
  readonly doors: number;
  readonly drawers: number;
  readonly canHaveDoors: boolean;
  readonly at: readonly PieceDoor[];
}

const isDrawer = ({ kind }: PieceDoor): boolean => kind === "drawer";

/** Null for a piece that always has the same doors, or none. */
export function frontOf(f: Furniture): PieceFront | null {
  const rule = FRONTS[f.type];
  if (!rule) return null;
  const parts = furnitureParts(f);
  const front = new Set(frontDoors(f.type, parts).flat());
  const at = doorsOf(parts).filter((door) => front.has(door.parts[0]!));
  const drawers = at.filter(isDrawer).length;
  return { doors: at.length - drawers, drawers, canHaveDoors: !rule.onlyDrawers, at };
}

type FrontPatch = Partial<Pick<Furniture, "doors" | "drawers" | "drawers_at">>;

/**
 * What changes with another number of doors or drawers. The third door keeps its sensor when it
 * is still the third door, no matter how many drawers are above it.
 */
export function changeFront(f: Furniture, patch: FrontPatch): Partial<Furniture> {
  const next = { ...f, ...patch };
  const usual = frontOf({ ...f, doors: null, drawers: null, drawers_at: null });
  const isUsual =
    (next.doors ?? usual?.doors) === usual?.doors &&
    (next.drawers ?? usual?.drawers) === usual?.drawers &&
    next.drawers_at === null;
  const front = {
    doors: isUsual ? null : next.doors,
    drawers: isUsual ? null : next.drawers,
    drawers_at: next.drawers_at,
  };
  if (!f.door_entities.some(Boolean)) return front;
  const [before, after] = [doorsOf(furnitureParts(f)), doorsOf(furnitureParts({ ...f, ...front }))];
  const door_entities: (string | null)[] = after.map(() => null);
  for (const drawers of [true, false]) {
    const numbers = (doors: readonly PieceDoor[]): number[] =>
      doors.flatMap((door, i) => (isDrawer(door) === drawers ? [i] : []));
    const from = numbers(before);
    numbers(after).forEach((to, i) => {
      door_entities[to] = f.door_entities[from[i] ?? -1] ?? null;
    });
  }
  while (door_entities.length > 0 && door_entities[door_entities.length - 1] === null) {
    door_entities.pop();
  }
  return { ...front, door_entities };
}

/** How far a drawer comes out. */
export const drawerWay = (depth: number): number => Math.min(0.45, depth * 0.6);

/**
 * Where the points of a closed door are when it is open this far, 0 to 1. Relative to the
 * middle of the piece, whose front is at `+y`. The cloth of an awning is drawn as it is when it
 * is out, and rolled up when it is closed.
 */
export function doorMotion(door: PieceDoor, depth: number, open: number): (p: Vertex) => Vertex {
  const { x: cx, y: cy, turn } = door.parts[0]!;
  const straight = motionOf(door, depth, open);
  if (turn === 0) return straight;
  // Around the corner of a kitchen, a door looks to the side. It moves as if it did not, and is
  // turned after that.
  return ([x, y, z]) => {
    const [px, py] = rotate([x - cx, y - cy], -turn);
    const [mx, my, mz] = straight([cx + px, cy + py, z]);
    const [qx, qy] = rotate([mx - cx, my - cy], turn);
    return [cx + qx, cy + qy, mz];
  };
}

/** The same for a door that looks to the front. */
function motionOf({ kind, parts }: PieceDoor, depth: number, open: number): (p: Vertex) => Vertex {
  const door = parts[0]!;
  const [back, front] = [door.y - door.d / 2, door.y + door.d / 2];
  const turn = (degrees: number): readonly [number, number] => {
    const angle = (degrees * open * Math.PI) / 180;
    return [Math.cos(angle), Math.sin(angle)];
  };
  switch (kind) {
    case "left":
    case "right": {
      const side = kind === "left" ? -1 : 1;
      const hinge = door.x + (side * door.w) / 2;
      // Two doors that meet in the middle must not go through each other.
      const [c, s] = turn(side * -88);
      return ([x, y, z]) => {
        const [dx, dy] = [x - hinge, y - front];
        return [hinge + dx * c - dy * s, front + dx * s + dy * c, z];
      };
    }
    case "flap": {
      const [c, s] = turn(88);
      return ([x, y, z]) => {
        const [dy, dz] = [y - front, z - door.z];
        return [x, front + dy * c + dz * s, door.z - dy * s + dz * c];
      };
    }
    case "lid":
    case "vent": {
      const [c, s] = turn(kind === "lid" ? 72 : 35);
      return ([x, y, z]) => {
        const [dy, dz] = [y - back, z - door.z];
        return [x, back + dy * c - dz * s, door.z + dy * s + dz * c];
      };
    }
    case "hatch": {
      const move = hatchMotion(parts, open);
      return ([x, y, z]) => [x, ...move(y, z)];
    }
    case "drawer": {
      const way = drawerWay(depth) * open;
      return ([x, y, z]) => [x, y + way, z];
    }
    case "slide_left":
    case "slide_right": {
      const way = (door.w - 0.06) * open * (kind === "slide_left" ? -1 : 1);
      return ([x, y, z]) => [x + way, y, z];
    }
    case "roll":
    case "fold": {
      const move = clothMotion(kind, parts, open);
      return ([x, y, z]) => {
        const [my, mz] = move(y - door.y, z);
        return [x, door.y + my, mz];
      };
    }
  }
}

const cornersOf = ({ x, y, z, w, d, h, turn, rise }: Part): Vertex[] =>
  [-1, 1].flatMap((i) =>
    [-1, 1].flatMap((j) => {
      const [dx, dy] = rotate([(i * w) / 2, (j * d) / 2], turn);
      const low = j < 0 ? z + rise : z;
      return [low, low + h].map((at): Vertex => [x + dx, y + dy, at]);
    }),
  );

/** What a door covers from above when it is open this far. Relative to the piece. */
export function doorOutline(door: PieceDoor, depth: number, open: number): Point[] {
  const corners = door.parts.flatMap(cornersOf);
  const moved = corners.map(doorMotion(door, depth, open));
  // The other end of a drawer is still in the piece.
  const all = door.kind === "drawer" ? [...moved, ...corners] : moved;
  return hull(all.map(([x, y]): Point => [x, y]));
}

/** An awning with cloth on two sides has one motor for both. */
const sensorOf = (f: Furniture, { kind }: PieceDoor, index: number): string | null =>
  f.door_entities[isCloth(kind) ? 0 : index] ?? null;

/**
 * The parts of a piece without those that a sensor or a drive moves, because they are drawn
 * where they are at the moment. With `kinds`, only doors of these kinds are left out.
 */
export function stillParts(f: Furniture, kinds?: readonly DoorKind[]): Part[] {
  const parts = furnitureParts(f);
  if (!f.door_entities.some(Boolean)) return parts;
  const moving = new Set(
    doorsOf(parts).flatMap((door, i) =>
      sensorOf(f, door, i) && (!kinds || kinds.includes(door.kind)) ? door.parts : [],
    ),
  );
  return parts.filter((part) => !moving.has(part));
}

/** A door of a piece of furniture that has a sensor. */
export interface SensorDoor {
  /** Unique on a floor. */
  readonly id: string;
  readonly piece: Furniture;
  /** Its place in `doorsOf`. */
  readonly index: number;
  readonly door: PieceDoor;
  readonly sensor: string;
  /** The middle of the closed door on the plan, and its height above the floor. */
  readonly center: Point;
  readonly z: number;
}

const cache = new WeakMap<Floor, readonly SensorDoor[]>();

/** A piece that was made smaller may have fewer doors than sensors. Those are left out. */
export function sensorDoors(floor: Floor): readonly SensorDoor[] {
  let found = cache.get(floor);
  if (!found) {
    found = floor.furniture.flatMap((piece) => {
      if (!piece.door_entities.some(Boolean)) return [];
      return doorsOf(furnitureParts(piece)).flatMap((door, index): SensorDoor[] => {
        const sensor = sensorOf(piece, door, index);
        if (!sensor) return [];
        const part = door.parts[0]!;
        const [x, y] = rotate([part.x, part.y], piece.rotation);
        const center: Point = [piece.x + x, piece.y + y];
        const lean = leanOf(piece) ?? ((p: Vertex) => p);
        return [
          {
            id: `${piece.id}-${index}`,
            piece,
            index,
            door,
            sensor,
            center,
            z: lean([...center, piece.z + part.z + part.h / 2])[2],
          },
        ];
      });
    });
    cache.set(floor, found);
  }
  return found;
}
