/**
 * What the energy looks like on one floor: where everything is, and what flows between.
 * All cables meet at the fuse box. Without one on the plan, they meet at an outer wall.
 */
import { cablesOf } from "./cables.ts";
import {
  FLOWS_FROM,
  SOURCE_KINDS,
  roomKey,
  type DeviceNow,
  type EnergyNow,
  type Mix,
  type SourceKind,
  type SourceNow,
} from "./energy.ts";
import { floorGeometry, placeAt } from "./floor-geometry.ts";
import type { Bounds } from "./geometry/polygon.ts";
import { closestOnSegment, distance } from "./geometry/vec.ts";
import type { Spot } from "./locate.ts";
import type { Floor, Furniture, Plan, Point } from "./types.ts";

/** Where a source or a device is. */
export interface EnergySpot extends Spot {
  /** Only its room is known. */
  readonly placeId: string | null;
}

/** `[x, y, z]` */
export type SpacePoint = readonly [number, number, number];

/** A number on the plan. */
export interface EnergyTag {
  readonly id: string;
  /** `home` is where all cables meet. On other floors, `riser` is where they come up. */
  readonly kind: SourceKind | "home" | "riser" | "device";
  readonly at: Point;
  readonly z: number;
  /** Null when nobody knows. Below 0, energy goes into a battery or back to the grid. */
  readonly watts: number | null;
  /** The sources or devices in it. */
  readonly ids: readonly string[];
}

export interface EnergyFlow {
  readonly id: string;
  /** In the direction of the energy. */
  readonly way: readonly SpacePoint[];
  readonly watts: number;
  /** Where this energy comes from. */
  readonly mix: Mix;
}

export interface EnergyPipe {
  readonly a: SpacePoint;
  readonly b: SpacePoint;
  readonly watts: number;
}

export interface EnergyMap {
  readonly floorId: string;
  readonly tags: readonly EnergyTag[];
  readonly flows: readonly EnergyFlow[];
  readonly pipes: readonly EnergyPipe[];
}

/** Sources that are not on the plan stand in a row outside, this far from the house. */
const OUTSIDE = 0.8;
const NEXT = 1.9;
/** Cables lie at the foot of the walls. */
const GROUND = 0.03;

const isFlowing = (watts: number | null): watts is number =>
  watts !== null && Math.abs(watts) >= FLOWS_FROM;

/** The lowest floor that is not a basement. */
const mainFloor = (plan: Plan): Floor =>
  plan.floors.find((f) => f.elevation > -1 && f.walls.length > 0) ?? plan.floors[0]!;

/** A piece of furniture, and the floor where it is. */
export interface PlacedPiece {
  readonly floor: Floor;
  readonly piece: Furniture;
}

export const piecesOf = (plan: Plan, type: string): PlacedPiece[] =>
  plan.floors.flatMap((floor) =>
    floor.furniture.filter((f) => f.type === type).map((piece) => ({ floor, piece })),
  );

/** The fuse box that somebody has chosen, or the first one. */
export function mainBoxOf(plan: Plan): PlacedPiece | null {
  const boxes = piecesOf(plan, "fuse_box");
  return boxes.find((b) => b.piece.id === plan.main_box) ?? boxes[0] ?? null;
}

/** Where all cables meet. */
export function hubOf(plan: Plan): Spot {
  const main = mainBoxOf(plan);
  if (main) {
    const { x, y, z, h } = main.piece;
    return { floorId: main.floor.id, at: [x, y], z: z + h };
  }
  const floor = mainFloor(plan);
  const { house } = floorGeometry(floor);
  const side: Point = house ? [house.minX, (house.minY + house.maxY) / 2] : [0, 0];
  let at = side;
  let gap = Infinity;
  for (const { a, b } of floor.walls) {
    const p = closestOnSegment(side, a, b);
    if (distance(p, side) < gap) [at, gap] = [p, distance(p, side)];
  }
  return { floorId: floor.id, at, z: 1.4 };
}

/** Places outside, on the side of the house that is nearest to the fuse box. */
function rowOutside(house: Bounds, [x, y]: Point, count: number): Point[] {
  const sides = [
    { gap: x - house.minX, fixed: house.minX - OUTSIDE, upright: true },
    { gap: house.maxX - x, fixed: house.maxX + OUTSIDE, upright: true },
    { gap: y - house.minY, fixed: house.minY - OUTSIDE, upright: false },
    { gap: house.maxY - y, fixed: house.maxY + OUTSIDE, upright: false },
  ];
  const side = sides.reduce((a, b) => (b.gap < a.gap - 1e-6 ? b : a));
  const [min, max, middle] = side.upright
    ? [house.minY, house.maxY, y]
    : [house.minX, house.maxX, x];
  const long = (count - 1) * NEXT;
  const from = Math.max(min, Math.min(max - long, middle - long / 2));
  return Array.from({ length: count }, (_, i): Point => {
    const along = from + i * NEXT;
    return side.upright ? [side.fixed, along] : [along, side.fixed];
  });
}

const sum = (values: readonly (number | null)[]): number | null =>
  values.includes(null) ? null : values.reduce<number>((a, b) => a + b!, 0);

/** Devices at the same place share one number. */
function groupDevices(
  devices: readonly DeviceNow[],
  spots: ReadonlyMap<string, EnergySpot>,
  floorId: string,
): EnergyTag[] {
  const groups = new Map<string, { spot: EnergySpot; ids: string[]; watts: number }>();
  for (const { device, own } of devices) {
    const spot = spots.get(device.id);
    if (!spot || spot.floorId !== floorId || own === null) continue;
    const key = spot.placeId ?? spot.at.map((v) => v.toFixed(1)).join();
    const group = groups.get(key);
    if (group) {
      group.ids.push(device.id);
      group.watts += own;
    } else groups.set(key, { spot, ids: [device.id], watts: own });
  }
  return [...groups.values()].flatMap(({ spot, ids, watts }): EnergyTag[] =>
    isFlowing(watts) ? [{ id: ids[0]!, kind: "device", at: spot.at, z: spot.z, watts, ids }] : [],
  );
}

function groupSources(
  sources: readonly SourceNow[],
  spots: ReadonlyMap<string, EnergySpot>,
  floor: Floor,
  hub: Spot,
): EnergyTag[] {
  const onFloor = (s: SourceNow): EnergySpot | null => {
    const spot = spots.get(s.source.id);
    return spot?.floorId === floor.id ? spot : null;
  };
  const placed = sources.flatMap((s): EnergyTag[] => {
    const spot = onFloor(s);
    const { id, kind } = s.source;
    return spot ? [{ id, kind, at: spot.at, z: spot.z, watts: s.watts, ids: [id] }] : [];
  });
  if (hub.floorId !== floor.id) return placed;
  // Next to the fuse box one sees all of them, also what is on another floor.
  const others = SOURCE_KINDS.flatMap((kind) => {
    const list = sources.filter((s) => s.source.kind === kind && !onFloor(s));
    return list.length > 0 ? [{ kind, list }] : [];
  });
  const { house } = floorGeometry(floor);
  const row = house ? rowOutside(house, hub.at, others.length) : [];
  return [
    ...placed,
    ...others.flatMap(({ kind, list }, i): EnergyTag[] => {
      const at = row[i];
      const watts = sum(list.map((s) => s.watts));
      const ids = list.map((s) => s.source.id);
      return at ? [{ id: `outside-${kind}`, kind, at, z: 0.6, watts, ids }] : [];
    }),
  ];
}

export function energyMap(
  plan: Plan,
  floor: Floor,
  now: EnergyNow,
  spots: ReadonlyMap<string, EnergySpot>,
): EnergyMap {
  const hub = hubOf(plan);
  const sources = groupSources(now.sources, spots, floor, hub);
  const devices = groupDevices(now.devices, spots, floor.id);
  const isMain = hub.floorId === floor.id;
  const start: EnergyTag = isMain
    ? { id: "home", kind: "home", at: hub.at, z: hub.z, watts: now.used, ids: [] }
    : {
        id: "riser",
        kind: "riser",
        at: hub.at,
        z: 0.6,
        watts: devices.reduce((all, d) => all + d.watts!, 0),
        ids: devices.flatMap((d) => d.ids),
      };
  const places = [...sources, ...devices];
  if (!isMain && places.length === 0) {
    return { floorId: floor.id, tags: [], flows: [], pipes: [] };
  }
  const flowing = places.filter((p) => isFlowing(p.watts));
  const { ways, pieces } = cablesOf(floor.walls, hub.at, flowing);
  const byId = new Map(flowing.map((p) => [p.id, p]));

  const flows = flowing.map((place): EnergyFlow => {
    const way: SpacePoint[] = [
      [start.at[0], start.at[1], start.z],
      ...ways.get(place.id)!.map(([x, y]): SpacePoint => [x, y, GROUND]),
      [place.at[0], place.at[1], place.z],
    ];
    const comesIn = place.kind !== "device" && place.watts! > 0;
    return {
      id: place.id,
      way: comesIn ? way.reverse() : way,
      watts: Math.abs(place.watts!),
      mix: comesIn ? [{ kind: place.kind as SourceKind, part: 1 }] : now.mix,
    };
  });
  const pipes = [
    ...pieces.map(({ a, b, ids }): EnergyPipe => ({
      a: [...a, GROUND],
      b: [...b, GROUND],
      // Thick where much goes through, no matter in which direction.
      watts: ids.reduce((all, id) => all + Math.abs(byId.get(id)!.watts!), 0),
    })),
    ...flowing.map(({ at, z, watts }): EnergyPipe => ({
      a: [...at, GROUND],
      b: [...at, z],
      watts: Math.abs(watts!),
    })),
    ...(flowing.length > 0
      ? [
          {
            a: [...start.at, GROUND] as SpacePoint,
            b: [...start.at, start.z] as SpacePoint,
            watts: devices.reduce((all, d) => all + d.watts!, 0),
          },
        ]
      : []),
  ];
  return { floorId: floor.id, tags: [...sources, start, ...devices], flows, pipes };
}

/** What each room and each floor uses, as far as its devices tell it. */
export function energyByPlace(
  plan: Plan,
  values: readonly { readonly id: string; readonly own: number | null }[],
  spots: ReadonlyMap<string, EnergySpot>,
): {
  /** By `roomKey`. */
  readonly rooms: ReadonlyMap<string, number>;
  readonly floors: ReadonlyMap<string, number>;
} {
  const rooms = new Map<string, number>();
  const floors = new Map<string, number>();
  const add = (map: Map<string, number>, key: string, value: number): void => {
    map.set(key, (map.get(key) ?? 0) + value);
  };
  for (const { id, own } of values) {
    const spot = spots.get(id);
    if (!spot || own === null) continue;
    add(floors, spot.floorId, own);
    const room = placeIdOf(plan, spot);
    if (room) add(rooms, roomKey(spot.floorId, room), own);
  }
  return { rooms, floors };
}

/** The room or the ground at a spot. */
export function placeIdOf(plan: Plan, spot: EnergySpot): string | null {
  if (spot.placeId) return spot.placeId;
  const floor = plan.floors.find((f) => f.id === spot.floorId);
  return (floor && placeAt(floorGeometry(floor), spot.at)?.id) ?? null;
}
