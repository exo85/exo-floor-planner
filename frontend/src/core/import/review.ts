/** What a person should look at after an import, and quick ways to fix it. */
import type { Floor, OpeningType, Point } from "../types.ts";
import {
  closestOnSegment,
  distance,
  distanceToSegment,
  middle,
  sub,
  unit,
  dot,
} from "../geometry/vec.ts";
import { labelPoint } from "../geometry/polygon.ts";
import { addOpening, addWall, updateItem, type ItemRef } from "../ops.ts";
import { roomsFromWalls } from "../rooms.ts";
import { nearestWall } from "../snap.ts";
import { mergeStraightWalls } from "../topology.ts";
import { roundThickness, type OpenGap } from "./chains.ts";
import type { FloorNotes } from "./detect.ts";
import { matchArea, namesInside, type PlacedText } from "./names.ts";

type Areas = readonly { readonly area_id: string; readonly name: string }[];

export interface Check {
  /** Stays the same while the problem is there, so that it can be marked as done. */
  readonly key: string;
  readonly kind: "gap" | "window" | "names" | "unnamed" | "furniture";
  readonly at: Point;
  readonly ref?: ItemRef;
  readonly gap?: OpenGap;
  readonly names?: readonly string[];
  /** What a piece of furniture was taken for. */
  readonly type?: string;
}

/**
 * Points of the notes are measured from the corner of the picture, so they stay right when
 * the floor is moved together with its picture.
 */
const onFloor = (floor: Floor, [x, y]: Point): Point => [
  x + floor.background.x,
  y + floor.background.y,
];

export const textsOnFloor = (floor: Floor, notes: FloorNotes): PlacedText[] =>
  notes.texts.map((t) => ({ ...t, at: onFloor(floor, t.at) }));

/** Everything that is still open. Looks at the floor as it is now, so fixed things are gone. */
export function openChecks(floor: Floor, notes: FloorNotes, done: ReadonlySet<string>): Check[] {
  const checks: Check[] = [];
  notes.gaps.forEach((note, i) => {
    const gap = { ...note, a: onFloor(floor, note.a), b: onFloor(floor, note.b) };
    const at = middle(gap.a, gap.b);
    const closed = floor.walls.some(
      (w) => distanceToSegment(at, w.a, w.b) < Math.max(w.thickness, gap.thickness) / 2 + 0.05,
    );
    if (!closed) checks.push({ key: `gap.${i}`, kind: "gap", at, gap });
  });
  for (const id of notes.unsure) {
    const opening = floor.openings.find((o) => o.id === id);
    const wall = opening && floor.walls.find((w) => w.id === opening.wall_id);
    if (!opening || !wall) continue;
    const d = unit(sub(wall.b, wall.a));
    checks.push({
      key: `opening.${id}.${opening.type}`,
      kind: "window",
      at: [wall.a[0] + d[0] * opening.offset, wall.a[1] + d[1] * opening.offset],
      ref: { kind: "opening", id },
    });
  }
  const texts = textsOnFloor(floor, notes);
  for (const room of floor.rooms) {
    const names = namesInside(room.points, texts);
    const ref: ItemRef = { kind: "room", id: room.id };
    const at = labelPoint(room.points);
    if (names.length > 1) {
      checks.push({ key: `names.${room.id}.${names.join()}`, kind: "names", at, ref, names });
    } else if (!room.name) {
      checks.push({ key: `unnamed.${room.id}`, kind: "unnamed", at, ref });
    }
  }
  for (const { id, type } of notes.guesses) {
    const piece = floor.furniture.find((f) => f.id === id);
    // Somebody has chosen another one already.
    if (piece?.type !== type) continue;
    checks.push({
      key: `furniture.${id}`,
      kind: "furniture",
      at: [piece.x, piece.y],
      ref: { kind: "furniture", id },
      type,
    });
  }
  return checks.filter((c) => !done.has(c.key));
}

/** Gives rooms without a name the one that is written in them. */
export function nameRooms(floor: Floor, notes: FloorNotes, areas: Areas): Floor {
  const texts = textsOnFloor(floor, notes);
  let changed = false;
  const rooms = floor.rooms.map((room) => {
    if (room.name) return room;
    const [name] = namesInside(room.points, texts);
    if (!name) return room;
    changed = true;
    return { ...room, name, area_id: room.area_id ?? matchArea(name, areas) };
  });
  return changed ? { ...floor, rooms } : floor;
}

/** After dividing a room: both parts get the name that is written in them. */
export function renameParts(
  floor: Floor,
  notes: FloorNotes,
  ids: readonly string[],
  areas: Areas,
): Floor {
  const texts = textsOnFloor(floor, notes);
  return {
    ...floor,
    rooms: floor.rooms.map((room) => {
      if (!ids.includes(room.id)) return room;
      const names = namesInside(room.points, texts);
      if (names.length === 0 || names.includes(room.name)) return room;
      return { ...room, name: names[0]!, area_id: matchArea(names[0]!, areas) };
    }),
  };
}

/** Closes a gap with a wall, or with a door, window or passage in a wall. */
export function closeGap(floor: Floor, gap: OpenGap, what: OpeningType | "wall"): Floor {
  const a = anchor(floor, gap.a, gap.b, gap.thickness);
  const b = anchor(floor, gap.b, gap.a, gap.thickness);
  if (distance(a, b) < 0.05) return floor;
  // Rounded like the other walls, so that both sides and the new piece become one wall.
  const thickness = roundThickness(gap.thickness);
  let next = mergeStraightWalls(addWall(floor, a, b, thickness), [a, b]);
  if (what !== "wall") {
    const wall = nearestWall(next, middle(gap.a, gap.b), 0.2);
    const added = wall && addOpening(next, wall.wallId, wall.offset, what);
    if (added) {
      next = updateItem(
        added.floor,
        { kind: "opening", id: added.id },
        { width: Math.round(distance(gap.a, gap.b) * 1000) / 1000 },
      );
    }
  }
  return roomsFromWalls(next).floor;
}

/** Where the wall next to a gap ends in the plan. There, middle lines meet in the corner. */
function anchor(floor: Floor, point: Point, other: Point, thickness: number): Point {
  const outward = unit(sub(point, other));
  const reach = thickness + 0.35;
  let best: { point: Point; cost: number } | null = null;
  const consider = (p: Point, extra: number): void => {
    const off = sub(p, point);
    const past = dot(off, outward);
    const aside = Math.abs(off[0] * outward[1] - off[1] * outward[0]);
    // Backwards would make the gap smaller than it is.
    if (past < -0.03 || past > reach || aside > Math.max(0.08, thickness / 2)) return;
    const cost = past + aside * 3 + extra;
    if (!best || cost < best.cost) best = { point: p, cost };
  };
  for (const w of floor.walls) {
    consider(w.a, 0);
    consider(w.b, 0);
    consider(closestOnSegment(point, w.a, w.b), 0.02);
  }
  return best ? (best as { point: Point }).point : point;
}
