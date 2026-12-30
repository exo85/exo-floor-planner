/**
 * The electrical installation: sockets, switches and lamps, the breaker that each of them
 * hangs on, and where their cables could run. All cables follow the walls. Where the real
 * ones are, nobody knows without a detector, so this only shows what belongs together.
 */
import { cablesOf } from "./cables.ts";
import { EIGHT_COLORS } from "./colors.ts";
import { hubOf, type SpacePoint } from "./energy-map.ts";
import { floorGeometry, placeAt } from "./floor-geometry.ts";
import { closestOnSegment, distance, roundPoint, samePoint } from "./geometry/vec.ts";
import { idMaker } from "./ids.ts";
import type { Spot } from "./locate.ts";
import { pasteItems, updateFloor, type Clipboard } from "./ops.ts";
import { snapFurnitureToWall } from "./snap.ts";
import type { Circuit, Floor, Plan, Point, WiringKind, WiringPoint } from "./types.ts";

/** They hang on the network cabinet or the router, not on a breaker. */
export const isData = (kind: WiringKind | "device"): boolean =>
  kind === "network" || kind === "antenna";

const ON_WALL: ReadonlySet<WiringKind> = new Set([
  "socket",
  "switch",
  "appliance",
  "network",
  "antenna",
]);
/** Usual heights above the floor. What is missing here is at the ceiling. */
const HEIGHTS: Readonly<Partial<Record<WiringKind, number>>> = {
  socket: 0.3,
  switch: 1.05,
  appliance: 0.3,
  network: 0.3,
  antenna: 0.3,
};
const DATA_HUBS = ["network_rack", "router"];

/** One thing on the plan that belongs to the installation. */
export interface WiringItem {
  /** Unique in the whole plan. */
  readonly id: string;
  /** How breakers and switches call it: the id of a point, or an entity id. */
  readonly ref: string;
  readonly floorId: string;
  readonly at: Point;
  readonly z: number;
  /** `device` is a device of Home Assistant. */
  readonly kind: WiringKind | "device";
  readonly count: number;
  readonly label: string | null;
  readonly circuitId: string | null;
  readonly controls: readonly string[];
}

/** A part of the way that some breakers share, for one of them. */
export interface WiringCable {
  /** Null for the network. */
  readonly circuitId: string | null;
  readonly a: SpacePoint;
  readonly b: SpacePoint;
  /** Cables in the same wall lie side by side. */
  readonly lane: number;
  readonly lanes: number;
}

export interface WiringMap {
  readonly floorId: string;
  readonly items: readonly WiringItem[];
  readonly power: readonly WiringCable[];
  readonly data: readonly WiringCable[];
  /** From a switch to what it turns on, on this floor. */
  readonly links: readonly { readonly from: WiringItem; readonly to: WiringItem }[];
  /** Where the cables come together, or null when nothing on this floor has one. */
  readonly box: { readonly at: Point; readonly z: number; readonly here: boolean } | null;
  readonly dataBox: { readonly at: Point; readonly z: number; readonly here: boolean } | null;
}

const GROUND = 0.03;

export const hasWiring = (plan: Plan): boolean =>
  plan.circuits.length > 0 || plan.floors.some((f) => f.wiring.length > 0);

/** What a breaker is drawn with. */
export function circuitColor(plan: Plan, id: string | null): string | null {
  const i = plan.circuits.findIndex((c) => c.id === id);
  const circuit = plan.circuits[i];
  return circuit ? (circuit.color ?? EIGHT_COLORS[i % EIGHT_COLORS.length]!) : null;
}

/** All points, and the devices that a breaker or a switch knows. */
export function wiringItems(plan: Plan): WiringItem[] {
  const breakerOf = new Map(plan.circuits.flatMap((c) => c.entities.map((e) => [e, c.id])));
  const controlled = new Set(plan.floors.flatMap((f) => f.wiring.flatMap((w) => w.controls)));
  return plan.floors.flatMap((floor) => [
    ...floor.wiring.map((w): WiringItem => ({
      id: w.id,
      ref: w.id,
      floorId: floor.id,
      at: [w.x, w.y],
      z: w.z,
      kind: w.kind,
      count: w.count,
      label: w.label,
      circuitId: w.circuit_id,
      controls: w.kind === "switch" ? w.controls : [],
    })),
    ...floor.devices
      .filter((d) => breakerOf.has(d.entity_id) || controlled.has(d.entity_id))
      .map((d): WiringItem => ({
        id: `${floor.id}:${d.id}`,
        ref: d.entity_id,
        floorId: floor.id,
        at: [d.x, d.y],
        z: d.z,
        kind: "device",
        count: 1,
        label: d.label,
        circuitId: breakerOf.get(d.entity_id) ?? null,
        controls: [],
      })),
  ]);
}

/** From each switch to what it turns on, if both are among these. */
export const linksOf = (items: readonly WiringItem[]): WiringMap["links"] =>
  items.flatMap((from) =>
    from.controls.flatMap((ref) =>
      items.filter((to) => to.ref === ref).map((to) => ({ from, to })),
    ),
  );

/** Where the network comes from: a network cabinet, or else the router. */
export function dataHubOf(plan: Plan): Spot | null {
  for (const type of DATA_HUBS) {
    for (const floor of plan.floors) {
      const piece = floor.furniture.find((f) => f.type === type);
      if (piece) return { floorId: floor.id, at: [piece.x, piece.y], z: piece.z + piece.h / 2 };
    }
  }
  return null;
}

/** The point in the nearest wall, where the cable of a place goes in. */
function intoWall(floor: Floor, at: Point): Point {
  let best = at;
  let gap = Infinity;
  for (const { a, b } of floor.walls) {
    const p = closestOnSegment(at, a, b);
    if (distance(p, at) < gap - 1e-6) [best, gap] = [p, distance(p, at)];
  }
  return best;
}

function route(
  floor: Floor,
  hub: Spot,
  places: readonly { readonly item: WiringItem; readonly circuitId: string | null }[],
  order: readonly (string | null)[],
): WiringCable[] {
  if (places.length === 0) return [];
  const entries = places.map(({ item, circuitId }) => ({
    item,
    circuitId,
    at: intoWall(floor, item.at),
  }));
  const { pieces } = cablesOf(
    floor.walls,
    hub.at,
    entries.map(({ item, at }) => ({ id: item.id, at })),
  );
  const breaker = new Map(entries.map(({ item, circuitId }) => [item.id, circuitId]));
  const inOrder = (ids: Iterable<string | null>): (string | null)[] =>
    [...new Set(ids)].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const sideBySide = (
    ids: readonly (string | null)[],
    a: SpacePoint,
    b: SpacePoint,
  ): WiringCable[] => ids.map((circuitId, lane) => ({ circuitId, a, b, lane, lanes: ids.length }));

  return [
    ...pieces.flatMap(({ a, b, ids }) =>
      sideBySide(
        inOrder(ids.map((id) => breaker.get(id)!)),
        [a[0], a[1], GROUND],
        [b[0], b[1], GROUND],
      ),
    ),
    // Up in the wall, and from there to its place: a lamp gets its cable along the ceiling.
    ...entries.flatMap(({ item, circuitId, at }) => [
      ...sideBySide([circuitId], [at[0], at[1], GROUND], [at[0], at[1], item.z]),
      ...(samePoint(at, item.at)
        ? []
        : sideBySide([circuitId], [at[0], at[1], item.z], [item.at[0], item.at[1], item.z])),
    ]),
    ...(hub.floorId === floor.id
      ? sideBySide(
          inOrder(breaker.values()),
          [hub.at[0], hub.at[1], hub.z],
          [hub.at[0], hub.at[1], GROUND],
        )
      : []),
  ];
}

/** What the installation looks like on one floor. `floor` can be only a part of the one in `plan`. */
export function wiringMap(plan: Plan, floor: Floor): WiringMap {
  const known = new Set([
    ...floor.wiring.map((w) => w.id),
    ...floor.devices.map((d) => `${floor.id}:${d.id}`),
  ]);
  const items = wiringItems(plan).filter((i) => i.floorId === floor.id && known.has(i.id));
  const hub = hubOf(plan);
  const dataHub = dataHubOf(plan);
  const fed = items.filter((i) => i.circuitId !== null && !isData(i.kind));
  const lines = items.filter((i) => isData(i.kind));
  const boxOf = (spot: Spot | null, places: readonly WiringItem[]): WiringMap["box"] =>
    spot && places.length > 0
      ? {
          at: spot.at,
          z: spot.floorId === floor.id ? spot.z : GROUND,
          here: spot.floorId === floor.id,
        }
      : null;
  return {
    floorId: floor.id,
    items,
    power: route(
      floor,
      hub,
      fed.map((item) => ({ item, circuitId: item.circuitId })),
      plan.circuits.map((c) => c.id),
    ),
    data: dataHub
      ? route(
          floor,
          dataHub,
          lines.map((item) => ({ item, circuitId: null })),
          [null],
        )
      : [],
    links: linksOf(items),
    box: boxOf(hub, fed),
    dataBox: boxOf(dataHub, lines),
  };
}

// ---------------------------------------------------------------------------------------
// Changes

/** Every id that a new point must not get. A switch can still know one that was deleted. */
export const wiringIds = (plan: Plan): { readonly id: string }[] =>
  plan.floors.flatMap((f) => f.wiring.flatMap((w) => [w.id, ...w.controls].map((id) => ({ id }))));

/** What was copied can hang on a breaker that somebody has deleted since then. */
export function pasteWired(
  plan: Plan,
  floor: Floor,
  clip: Clipboard,
  at: Point,
): ReturnType<typeof pasteItems> {
  const wiring = clip.wiring.map((w) =>
    plan.circuits.some((c) => c.id === w.circuit_id) ? w : { ...w, circuit_id: null },
  );
  return pasteItems(floor, { ...clip, wiring }, at, wiringIds(plan));
}

/** On the surface of the wall that is near, on this side of it. */
export function placeWiring(floor: Floor, kind: WiringKind, at: Point, reach: number): Point {
  if (!ON_WALL.has(kind) || reach <= 0) return roundPoint(at);
  return snapFurnitureToWall(floor, at, { w: 0, d: 0 }, reach)?.point ?? roundPoint(at);
}

export function addWiring(
  plan: Plan,
  floorId: string,
  kind: WiringKind,
  at: Point,
  circuitId: string | null = null,
): { plan: Plan; id: string } {
  const id = idMaker("e", wiringIds(plan))();
  const next = updateFloor(plan, floorId, (floor) => {
    const point: WiringPoint = {
      id,
      kind,
      x: at[0],
      y: at[1],
      z: HEIGHTS[kind] ?? floor.height,
      count: 1,
      label: null,
      circuit_id: isData(kind) ? null : circuitId,
      controls: [],
    };
    return { ...floor, wiring: [...floor.wiring, point] };
  });
  return { plan: next, id };
}

/** The next number in the way people count: after "F3" comes "F4". */
function nextNumber(circuits: readonly Circuit[]): string {
  const [, before = "F", digits = String(circuits.length)] =
    /^(.*?)(\d+)$/.exec(circuits[circuits.length - 1]?.number ?? "") ?? [];
  return `${before}${Number(digits) + 1}`;
}

export function addCircuit(plan: Plan): { plan: Plan; id: string } {
  const id = idMaker("c", plan.circuits)();
  const circuit: Circuit = {
    id,
    number: nextNumber(plan.circuits),
    name: "",
    color: null,
    amps: null,
    rcd: "",
    entity: null,
    entities: [],
  };
  return { plan: { ...plan, circuits: [...plan.circuits, circuit] }, id };
}

export const updateCircuit = (plan: Plan, id: string, patch: Partial<Circuit>): Plan => ({
  ...plan,
  circuits: plan.circuits.map((c) => (c.id === id ? { ...c, ...patch } : c)),
});

/** What hung on it stays on the plan, without a breaker. */
export const removeCircuit = (plan: Plan, id: string): Plan => ({
  ...plan,
  // The others keep the colours that people know by now.
  circuits: plan.circuits.flatMap((c) =>
    c.id === id ? [] : [{ ...c, color: circuitColor(plan, c.id) }],
  ),
  floors: plan.floors.map((f) =>
    f.wiring.some((w) => w.circuit_id === id)
      ? {
          ...f,
          wiring: f.wiring.map((w) => (w.circuit_id === id ? { ...w, circuit_id: null } : w)),
        }
      : f,
  ),
});

export function circuitOf(plan: Plan, ref: string): string | null {
  if (ref.includes(".")) return plan.circuits.find((c) => c.entities.includes(ref))?.id ?? null;
  return plan.floors.flatMap((f) => f.wiring).find((w) => w.id === ref)?.circuit_id ?? null;
}

/** `ref` is the id of a point, or an entity id. Each hangs on one breaker, or on none. */
export function setCircuit(plan: Plan, ref: string, circuitId: string | null): Plan {
  if (!ref.includes(".")) {
    return {
      ...plan,
      floors: plan.floors.map((f) =>
        f.wiring.some((w) => w.id === ref)
          ? {
              ...f,
              wiring: f.wiring.map((w) => (w.id === ref ? { ...w, circuit_id: circuitId } : w)),
            }
          : f,
      ),
    };
  }
  return {
    ...plan,
    circuits: plan.circuits.map((c) => {
      const others = c.entities.filter((e) => e !== ref);
      if (c.id === circuitId) return { ...c, entities: [...others, ref] };
      return others.length === c.entities.length ? c : { ...c, entities: others };
    }),
  };
}

/** A switch turns this on, or no longer. */
export const toggleControl = (plan: Plan, switchId: string, ref: string): Plan => ({
  ...plan,
  floors: plan.floors.map((f) =>
    f.wiring.some((w) => w.id === switchId)
      ? {
          ...f,
          wiring: f.wiring.map((w) =>
            w.id !== switchId
              ? w
              : {
                  ...w,
                  controls: w.controls.includes(ref)
                    ? w.controls.filter((r) => r !== ref)
                    : [...w.controls, ref],
                },
          ),
        }
      : f,
  ),
});

/** The room or the area outside where something is. Points on a wall belong to their side of it. */
export const placeNameAt = (floor: Floor, at: Point): string =>
  placeAt(floorGeometry(floor), at)?.name ?? "";
