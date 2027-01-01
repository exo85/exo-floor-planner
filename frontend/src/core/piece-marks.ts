/** Furniture that is a button looks like all other furniture. A mark shows where one can tap. */
import { deviceState, type States } from "./device-state.ts";
import { furnitureParts } from "./furniture.ts";
import type { Part } from "./furniture/parts.ts";
import { rotate } from "./geometry/vec.ts";
import { pieceButtons } from "./piece-buttons.ts";
import { lookNow } from "./looks.ts";
import {
  USUAL_BUTTON,
  type Device,
  type Floor,
  type Furniture,
  type PieceMark,
  type Plan,
  type Point,
} from "./types.ts";

export interface MarkedPiece {
  readonly id: string;
  readonly piece: Furniture;
  readonly device: Device;
  readonly look: Exclude<PieceMark, "none">;
  /** `null`: one colour while it is on, and another one while it is off. */
  readonly color: string | null;
  /** How wide the line is, in pixels. */
  readonly size: number;
  readonly isOn: boolean;
}

const usualMark = (plan: MarkPlan, piece: Furniture): PieceMark => piece.mark ?? plan.piece_mark;

type MarkPlan = Pick<Plan, "piece_mark" | "piece_mark_color" | "piece_mark_size">;

export function pieceMarks(plan: MarkPlan, floor: Floor, states: States | null): MarkedPiece[] {
  const buttons = pieceButtons(floor);
  const known = new Set(buttons.map(({ piece }) => piece.id));
  // Others only stand out while a condition of theirs is true.
  const others = floor.furniture.flatMap((piece) =>
    piece.looks.length > 0 && !known.has(piece.id) ? [{ piece, device: placeOf(piece) }] : [],
  );
  const markOf = (piece: Furniture, device: Device, usual: PieceMark): MarkedPiece[] => {
    const rule = states && lookNow(piece.looks, piece.entity, states);
    const wanted = usualMark(plan, piece);
    const look =
      rule?.outline === "off"
        ? "none"
        : rule?.outline === "on"
          ? wanted === "none"
            ? "outline"
            : wanted
          : usual;
    if (look === "none") return [];
    const color =
      rule?.outline === "on" ? rule.outline_color : (piece.mark_color ?? plan.piece_mark_color);
    const size = piece.mark_size ?? plan.piece_mark_size;
    const isOn = states !== null && deviceState(device, states).active;
    return [{ id: device.id, piece, device, look, color, size, isOn }];
  };
  return [
    ...buttons.flatMap(({ piece, device, hasIcon }) => {
      // One sees an icon anyway, and what does nothing is no button.
      const isPlain = hasIcon || device.tap_action?.action === "none";
      return markOf(piece, device, piece.mark ?? (isPlain ? "none" : plan.piece_mark));
    }),
    ...others.flatMap(({ piece, device }) => markOf(piece, device, "none")),
  ];
}

/** Where the dot of a piece is that is no button. */
const placeOf = (piece: Furniture): Device => ({
  ...USUAL_BUTTON,
  id: `look:${piece.id}`,
  entity_id: "",
  x: piece.x,
  y: piece.y,
  z: piece.z + piece.h,
});

type Spot = readonly [x: number, y: number, z: number];
const ROUND = 32;

/** The outermost points of a part, relative to the piece. */
function edgeOf(part: Part): Spot[] {
  const { shape, x, y, z, w, d, h, taper } = part;
  const ring = (size: number, at: number): Spot[] => {
    const corners: readonly Point[] =
      shape === "box"
        ? (part.outline ?? [
            [-w / 2, -d / 2],
            [w / 2, -d / 2],
            [w / 2, d / 2],
            [-w / 2, d / 2],
          ])
        : Array.from({ length: ROUND }, (_, i): Point => {
            const angle = (i * 2 * Math.PI) / ROUND;
            return [(Math.cos(angle) * w) / 2, (Math.sin(angle) * d) / 2];
          });
    return corners.map(([cx, cy]): Spot => {
      const [tx, ty] = rotate([cx * size, cy * size], part.turn);
      return [x + tx, y + ty, z + at];
    });
  };
  if (shape !== "ball") return [...ring(1, 0), ...ring(taper, h + part.rise)];
  const cut = Math.SQRT1_2;
  return [
    [x, y, z],
    ...ring(cut, (h / 2) * (1 - cut)),
    ...ring(1, h / 2),
    ...ring(cut, (h / 2) * (1 + cut)),
    [x, y, z + h],
  ];
}

const known = new WeakMap<Furniture, readonly Spot[]>();

/** Points on the plan. The line around them, as one sees them, is the outline of the piece. */
export function silhouette(f: Furniture): readonly Spot[] {
  let points = known.get(f);
  if (!points) {
    points = furnitureParts(f)
      .flatMap(edgeOf)
      .map(([px, py, pz]): Spot => {
        const [x, y] = rotate([px, py], f.rotation);
        return [f.x + x, f.y + y, f.z + pz];
      });
    known.set(f, points);
  }
  return points;
}
