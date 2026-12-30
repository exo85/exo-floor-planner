/**
 * Furniture as a button: a tap on a lamp switches its light, without an icon. This works for
 * every piece that is linked to something one can switch.
 */
import { lightState, defaultTap, domainOf, type Rgb, type States } from "./device-state.ts";
import { furnitureParts, furnitureType, type Part, type Tone } from "./furniture.ts";
import { box } from "./furniture/parts.ts";
import { isCloth } from "./furniture/rolled.ts";
import { rotate } from "./geometry/vec.ts";
import {
  USUAL_BUTTON,
  type Device,
  type DeviceAction,
  type Floor,
  type Furniture,
} from "./types.ts";

export interface PieceButton {
  readonly piece: Furniture;
  /** Where its light is, and what a tap does. It is not in the plan. */
  readonly device: Device;
  /** There is an icon for the same thing, so the light comes from there. */
  readonly hasIcon: boolean;
}

/** What of a lamp is bright, when it is no shade. */
const BRIGHT: Readonly<Record<string, Tone>> = {
  candles: "fire",
  salt_lamp: "fire",
  garden_torches: "fire",
  lantern_group: "fire",
  stone_lantern: "yellow",
  spot_light: "yellow",
  ball_lamps: "white",
  grow_light: "violet",
};

export const isLampPiece = (type: string): boolean => {
  const group = furnitureType(type)?.group;
  return group === "lamps" || group === "outdoor_lamps";
};

/** The parts that shine. A cabinet has none, but a mirror can have a lamp. */
export function litParts(f: Furniture): Part[] {
  const tone = BRIGHT[f.type] ?? "shade";
  return furnitureParts(f).filter((p) => p.tone === tone);
}

const known = new WeakMap<Floor, readonly PieceButton[]>();

export function pieceButtons(floor: Floor): readonly PieceButton[] {
  let found = known.get(floor);
  if (!found) {
    const linked = floor.furniture.flatMap((piece): PieceButton[] => {
      const { entity } = piece;
      if (!entity || defaultTap(entity) !== "toggle") return [];
      const own = floor.devices.find((d) => d.entity_id === entity);
      const [x, y, z] = lightAt(piece);
      const device: Device = {
        ...USUAL_BUTTON,
        id: `button:${piece.id}`,
        entity_id: entity,
        x,
        y,
        z,
        display: "hidden",
        label: own?.label ?? null,
        tap_action: piece.tap_action ?? own?.tap_action ?? usualTap(piece, entity),
        hold_action: own?.hold_action ?? null,
        light: piece.light ?? own?.light ?? null,
      };
      return [{ piece, device, hasIcon: own !== undefined && own.display !== "hidden" }];
    });
    // Lamps and other things below an awning come first.
    found = [...linked, ...floor.furniture.flatMap(clothButton)];
    known.set(floor, found);
  }
  return found;
}

/** The cloth of an awning rolls in and out with a tap on it. */
function clothButton(piece: Furniture): PieceButton[] {
  const entity = piece.door_entities[0];
  if (!entity || !furnitureParts(piece).some((p) => p.door && isCloth(p.door.kind))) return [];
  const moves = domainOf(entity) === "cover" || defaultTap(entity) === "toggle";
  const device: Device = {
    ...USUAL_BUTTON,
    id: `awning:${piece.id}`,
    entity_id: entity,
    x: piece.x,
    y: piece.y,
    z: piece.z + piece.h,
    display: "hidden",
    label: null,
    tap_action: { action: moves ? "toggle" : "more-info" },
    hold_action: { action: "more-info" },
    light: null,
  };
  return [{ piece, device, hasIcon: false }];
}

const isAwning = ({ device }: PieceButton): boolean => device.id.startsWith("awning:");

/**
 * A lamp on a plug is switched with a tap. A fridge or a washing machine on one is not: a tap
 * by accident would cut its power.
 */
const usualTap = (piece: Furniture, entity: string): DeviceAction | null =>
  domainOf(entity) === "switch" && !isLampPiece(piece.type) && litParts(piece).length === 0
    ? { action: "more-info" }
    : null;

/** The middle of what shines, or of the whole piece. */
function lightAt(f: Furniture): [x: number, y: number, z: number] {
  const parts = litParts(f);
  if (parts.length === 0) return [f.x, f.y, f.z + f.h];
  const middle = (of: (p: Part) => number): number =>
    parts.reduce((sum, p) => sum + of(p), 0) / parts.length;
  const [x, y] = rotate([middle((p) => p.x), middle((p) => p.y)], f.rotation);
  return [f.x + x, f.y + y, f.z + middle((p) => p.z + p.h / 2)];
}

/** Gives light when it is on: every light, and also a lamp on a smart plug. */
export const givesLight = ({ piece, device }: PieceButton): boolean => {
  const domain = domainOf(device.entity_id);
  return domain === "light" || (domain !== "fan" && isLampPiece(piece.type));
};

export interface PieceGlow {
  readonly piece: Furniture;
  readonly color: Rgb;
  /** What shines, or a line around a piece without a lamp. */
  readonly parts: readonly Part[];
  readonly isRim: boolean;
}

const RIM = 0.045;

/** Like a strip of light where the piece stands or hangs. */
const rimOf = ({ w, d }: Furniture): Part[] => [
  ...[-1, 1].map((i) => box(0, (i * (d + RIM)) / 2, 0, w + 2 * RIM, RIM, 0.03, "shade", 0)),
  ...[-1, 1].map((i) => box((i * (w + RIM)) / 2, 0, 0, RIM, d, 0.03, "shade", 0)),
];

/** The pieces that are on. */
export const glowsOf = (floor: Floor, states: States | null): PieceGlow[] =>
  pieceButtons(floor).flatMap((button): PieceGlow[] => {
    const { piece, device } = button;
    const state = states?.[device.entity_id];
    if (state?.state !== "on" || isAwning(button)) return [];
    const bright = givesLight(button) ? litParts(piece) : [];
    const isRim = bright.length === 0;
    return [{ piece, color: lightState(state).color, parts: isRim ? rimOf(piece) : bright, isRim }];
  });
