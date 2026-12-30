/** Lamps that are on, with the area they light up. For both views. */
import { mixRgb } from "./colors.ts";
import { domainOf, lightPasses, lightState, type Rgb, type States } from "./device-state.ts";
import { lightBlockers, type FloorGeometry } from "./floor-geometry.ts";
import { lightPolygon, type Segment } from "./geometry/light.ts";
import { givesLight, pieceButtons } from "./piece-buttons.ts";
import type { Device, Floor, Point } from "./types.ts";

export interface Lamp {
  readonly device: Device;
  readonly color: Rgb;
  /** The colour of the light on the floor. White lamps are white to the eye, with a tint. */
  readonly glow: Rgb;
  /** 0 to 1 */
  readonly brightness: number;
  /** Metres. */
  readonly radius: number;
  /** Where the light reaches: stops at walls and closed doors. */
  readonly area: readonly Point[];
}

const MIN_RADIUS = 2.2;
const MAX_RADIUS = 5;

interface Cache {
  /** Which openings let light through, for the stored walls and areas. */
  open: string;
  walls: Segment[];
  areas: Map<string, readonly Point[]>;
}
const cache = new WeakMap<FloorGeometry, Cache>();

const lights = new WeakMap<Floor, readonly Device[]>();

/** Everything that can shine. Without an icon, the light comes from the lamp itself. */
function lightsOf(floor: Floor): readonly Device[] {
  let found = lights.get(floor);
  if (!found) {
    const lamps = pieceButtons(floor).filter((b) => givesLight(b) && !b.hasIcon);
    const inPieces = new Set(lamps.map((b) => b.device.entity_id));
    found = [
      ...floor.devices.filter(
        (d) => domainOf(d.entity_id) === "light" && !inPieces.has(d.entity_id),
      ),
      ...lamps.map((b) => b.device),
    ];
    lights.set(floor, found);
  }
  return found;
}

export function lampsOf(geometry: FloorGeometry, states: States): Lamp[] {
  const lit = lightsOf(geometry.floor).filter((d) => states[d.entity_id]?.state === "on");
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

  return lit.map((device) => {
    const { color, brightness } = lightState(states[device.entity_id]);
    // Steps, so that dimming does not calculate a new area for every percent.
    const radius =
      Math.round((MIN_RADIUS + (MAX_RADIUS - MIN_RADIUS) * Math.sqrt(brightness)) * 4) / 4;
    const key = `${device.id}|${radius}`;
    let area = known.areas.get(key);
    if (!area) {
      area = lightPolygon([device.x, device.y], radius, known.walls);
      known.areas.set(key, area);
    }
    return { device, color, glow: glowColor(color), brightness, radius, area };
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
