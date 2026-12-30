/** Lamps that are on, with the area they light up. For both views. */
import { mixRgb } from "./colors.ts";
import { domainOf, lightPasses, lightState, type Rgb, type States } from "./device-state.ts";
import type { EntityState } from "./entity-state.ts";
import { lightBlockers, roomAt, type FloorGeometry } from "./floor-geometry.ts";
import { SMALL_LIGHTS } from "./furniture/lamps.ts";
import { lightPolygon, type Segment } from "./geometry/light.ts";
import { distance } from "./geometry/vec.ts";
import type { ItemRef } from "./ops.ts";
import { givesLight, pieceButtons } from "./piece-buttons.ts";
import type { Device, Floor, Point } from "./types.ts";

export interface Lamp {
  readonly device: Device;
  readonly color: Rgb;
  /** The colour of the light on the floor. White lamps are white to the eye, with a tint. */
  readonly glow: Rgb;
  /** 0 to 1 */
  readonly brightness: number;
  /** How strong somebody wants its light on the plan. 1 is the usual. */
  readonly power: number;
  /** Metres. */
  readonly radius: number;
  /** Where the light reaches: stops at walls and closed doors. */
  readonly area: readonly Point[];
}

const MIN_RADIUS = 2.2;
const MAX_RADIUS = 5;
/** In a hall, or when somebody wants a lot of light. */
const LIMIT = 14;
/** From this height on, a lamp is there for the whole room. */
const HIGH = 1.55;

/**
 * Light gets weaker with the distance. On a flat plan it is a little narrower than in 3D, where
 * walls catch it as well.
 */
const FADES = {
  flat: [
    [0, 1],
    [0.18, 0.84],
    [0.4, 0.5],
    [0.65, 0.2],
    [0.85, 0.05],
    [1, 0],
  ],
  solid: [
    [0, 1],
    [0.2, 0.86],
    [0.45, 0.5],
    [0.7, 0.2],
    [0.88, 0.05],
    [1, 0],
  ],
} as const;

/**
 * How bright it is from the lamp to the edge of its light, from 0 to 1. More power brings light to
 * dark corners, but close to the lamp it is never more than full light.
 */
export const fades = (
  { brightness, power }: Pick<Lamp, "brightness" | "power">,
  kind: keyof typeof FADES,
): (readonly [offset: number, strength: number])[] =>
  FADES[kind].map(([offset, k]) => {
    const v = k * (0.35 + 0.65 * brightness);
    return [offset, power > 1 ? 1 - (1 - v) ** power : v * power];
  });

interface Cache {
  /** Which openings let light through, for the stored walls and areas. */
  open: string;
  walls: Segment[];
  areas: Map<string, readonly Point[]>;
}
const cache = new WeakMap<FloorGeometry, Cache>();

interface Source {
  readonly device: Device;
  /** The lamp it comes from, when it is no icon. */
  readonly piece: string | null;
}
const lights = new WeakMap<Floor, readonly Source[]>();

/** Everything that can shine. Without an icon, the light comes from the lamp itself. */
function lightsOf(floor: Floor): readonly Source[] {
  let found = lights.get(floor);
  if (!found) {
    const lamps = pieceButtons(floor).filter((b) => givesLight(b) && !b.hasIcon);
    const inPieces = new Set(lamps.map((b) => b.device.entity_id));
    found = [
      ...floor.devices
        .filter((d) => domainOf(d.entity_id) === "light" && !inPieces.has(d.entity_id))
        .map((device) => ({ device, piece: null })),
      ...lamps.map(({ device, piece }) => ({ device, piece: piece.type })),
    ];
    lights.set(floor, found);
  }
  return found;
}

/** How far a lamp shines at full brightness: as far as the room goes, but at least as usual. */
function reachOf(geometry: FloorGeometry, { device: { x, y, z }, piece }: Source): number {
  // An icon stands for all the light of a room. A small lamp on a table does not.
  if (piece && piece in SMALL_LIGHTS) return SMALL_LIGHTS[piece]!;
  if (piece && z < HIGH) return MAX_RADIUS;
  const room = roomAt(geometry, [x, y])?.room;
  if (!room) return MAX_RADIUS;
  const corner = Math.max(...room.points.map((p) => distance(p, [x, y])));
  // The last part of it is nearly dark.
  return Math.min(LIMIT, Math.max(MAX_RADIUS, corner * 1.3));
}

export function lampsOf(geometry: FloorGeometry, states: States): Lamp[] {
  const lit = lightsOf(geometry.floor).filter((l) => states[l.device.entity_id]?.state === "on");
  if (lit.length === 0) return [];

  const passing = new Set(
    // Outside there is no floor to shine on.
    geometry.openings.flatMap(({ opening, toGround }) =>
      toGround && lightPasses(opening, states) ? [opening.id] : [],
    ),
  );
  const open = [...passing].join();
  let known = cache.get(geometry);
  if (known?.open !== open) {
    known = {
      open,
      walls: lightBlockers(geometry, (o) => passing.has(o.id)),
      areas: new Map(),
    };
    cache.set(geometry, known);
  }

  return lit.map((source) => {
    const { device } = source;
    const { color, brightness } = lightState(states[device.entity_id]);
    const power = (device.light ?? 100) / 100;
    const most = reachOf(geometry, source);
    const least = Math.min(MIN_RADIUS, most * 0.6);
    const reach = least + (most - least) * Math.sqrt(brightness);
    // Steps, so that dimming does not calculate a new area for every percent.
    const radius = Math.min(LIMIT, Math.max(1, Math.round(reach * power ** 0.4 * 4) / 4));
    const key = `${device.id}|${radius}`;
    let area = known.areas.get(key);
    if (!area) {
      area = lightPolygon([device.x, device.y], radius, known.walls);
      known.areas.set(key, area);
    }
    return { device, color, glow: glowColor(color), brightness, power, radius, area };
  });
}

/**
 * Eyes get used to warm white light, so 2700 K must not look like orange paint. The more
 * a colour looks like a white lamp, the more white goes in. Real colours stay strong.
 */
function glowColor(color: Rgb): Rgb {
  const [r, g, b] = color;
  const warm = r >= g && g >= b;
  const cool = b >= g && g >= r;
  const vivid = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  const isWhite = (warm && g / r > 0.55) || (cool && r / b > 0.7);
  return mixRgb(color, [255, 255, 255], isWhite ? 0.45 : 0.15 * (1 - vivid));
}

/**
 * What the editor shows while a light is selected: only this one, at full brightness, to choose
 * how strong it is. `null` when it is no light.
 */
export function trialOf(floor: Floor, { kind, id }: ItemRef, states: States | null): States | null {
  let entity: string | null = null;
  if (kind === "device") {
    const found = floor.devices.find((d) => d.id === id)?.entity_id;
    if (found && domainOf(found) === "light") entity = found;
  } else if (kind === "furniture") {
    const found = pieceButtons(floor).find((b) => b.piece.id === id);
    if (found && givesLight(found)) entity = found.device.entity_id;
  }
  if (!entity) return null;
  const now = states?.[entity];
  const attributes = now?.state === "on" ? { ...now.attributes, brightness: 255 } : {};
  return { [entity]: { ...now, entity_id: entity, state: "on", attributes } as EntityState };
}
