/** Furniture that is a button looks like all other furniture. A mark shows where one can tap. */
import { deviceState, type States } from "./device-state.ts";
import { furnitureParts } from "./furniture.ts";
import type { Part } from "./furniture/parts.ts";
import { rotate } from "./geometry/vec.ts";
import { pieceButtons } from "./piece-buttons.ts";
import type { Device, Floor, Furniture, PieceMark, Plan, Point } from "./types.ts";

export interface MarkedPiece {
  readonly id: string;
  readonly piece: Furniture;
  readonly device: Device;
  readonly look: Exclude<PieceMark, "none">;
  /** `null`: one colour while it is on, and another one while it is off. */
  readonly color: string | null;
  readonly isOn: boolean;
}

export function pieceMarks(
  plan: Pick<Plan, "piece_mark" | "piece_mark_color">,
  floor: Floor,
  states: States | null,
): MarkedPiece[] {
  return pieceButtons(floor).flatMap(({ piece, device, hasIcon }): MarkedPiece[] => {
    // One sees an icon anyway, and what does nothing is no button.
    const isPlain = hasIcon || device.tap_action?.action === "none";
    const look = piece.mark ?? (isPlain ? "none" : plan.piece_mark);
    if (look === "none") return [];
    const color = piece.mark_color ?? plan.piece_mark_color;
    const isOn = states !== null && deviceState(device, states).active;
    return [{ id: device.id, piece, device, look, color, isOn }];
  });
}

type Spot = readonly [x: number, y: number, z: number];
const ROUND = 12;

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
