/**
 * Which buttons and values one sees on the plan: those of the devices, and those that belong to
 * a piece of furniture, for example what plays on a television, or what a washing machine needs.
 */
import { domainOf } from "./device-state.ts";
import { plannedKind } from "./planned.ts";
import { USUAL_BUTTON, type Device, type Floor, type Furniture } from "./types.ts";

export interface ShownDevice extends Device {
  /** It tells something about a piece, without an icon: its state, or only the other values. */
  readonly plate?: "state" | "values";
}

const PIECE = "piece:";

/** The piece of furniture that a button of `linkedDevices` belongs to. */
export const pieceOfLinked = (deviceId: string): string | null =>
  deviceId.startsWith(PIECE) ? deviceId.slice(PIECE.length) : null;

/** The furniture is its place on the plan. */
const onPiece = (f: Furniture, entity_id: string): Device => ({
  ...USUAL_BUTTON,
  id: `${PIECE}${f.id}`,
  entity_id,
  x: f.x,
  y: f.y,
  z: f.z + f.h,
  // A tap here never switches something by accident. The piece itself is the button for that.
  tap_action: { action: "more-info" },
  values: f.values,
  show_period: f.show_period,
  style: f.style,
  // The line is around the piece itself.
  looks: f.looks.map((look) => ({ ...look, outline: "same" })),
  ...f.plate_colors,
});

const shown = new WeakMap<Floor, { linked: readonly ShownDevice[]; all: readonly ShownDevice[] }>();

function find(floor: Floor): { linked: readonly ShownDevice[]; all: readonly ShownDevice[] } {
  let found = shown.get(floor);
  if (!found) {
    const real = floor.devices.filter((d) => !plannedKind(d.entity_id));
    const placed = new Set(real.map((d) => d.entity_id));
    const linked = floor.furniture.flatMap((f): ShownDevice[] => {
      const { entity } = f;
      if (!entity || plannedKind(entity)) return [];
      if (domainOf(entity) === "media_player") {
        if (placed.has(entity)) return [];
        placed.add(entity);
        return [{ ...onPiece(f, entity), tap_action: null }];
      }
      if (f.show_state) return [{ ...onPiece(f, entity), display: "label", plate: "state" }];
      return f.values.length > 0 ? [{ ...onPiece(f, entity), plate: "values" }] : [];
    });
    found = {
      linked,
      all:
        linked.length || real.length < floor.devices.length ? [...real, ...linked] : floor.devices,
    };
    shown.set(floor, found);
  }
  return found;
}

/** What the furniture has: its player, or what it tells about its device. */
export const linkedDevices = (floor: Floor): readonly ShownDevice[] => find(floor).linked;

/** All devices with a button on the plan, without the planned ones. */
export const shownDevices = (floor: Floor): readonly ShownDevice[] => find(floor).all;
