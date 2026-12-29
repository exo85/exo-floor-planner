/** Draws cables and what runs in them on a canvas over the plan. One layer for everything. */
import type { EnergyFlow, EnergyMap, EnergyPipe, SpacePoint } from "../core/energy-map.ts";
import type { SourceKind } from "../core/energy.ts";
import type { Point } from "../core/types.ts";
import { lengthsOf, type Stream } from "./stream.ts";

export type ScreenOf = (p: Point, z: number) => Point | null;

export interface FlowColors extends Readonly<Record<SourceKind, string>> {
  /** The inside of a cable, and the line around it. */
  readonly inside: string;
  readonly edge: string;
  /** For energy when nobody knows where it is from. */
  readonly plain: string;
}

/** Pixels at a normal zoom. */
export const pipeWidth = (watts: number): number =>
  Math.min(14, 3.6 + 2 * Math.log2(1 + watts / 180));

interface Lines {
  readonly pipes: readonly { readonly a: Point; readonly b: Point; readonly width: number }[];
  readonly ways: ReadonlyMap<string, { points: readonly (Point | null)[]; far: number[] }>;
  readonly scale: number;
}

export class FlowPainter {
  private lines: Lines = { pipes: [], ways: new Map(), scale: 1 };

  /** Where everything is on the screen. Runs again for every move of the plan. */
  place(map: EnergyMap, screenOf: ScreenOf, pixelsPerMetre: number): void {
    const scale = Math.min(1.25, Math.max(0.6, pixelsPerMetre / 44));
    const on = ([x, y, z]: SpacePoint): Point | null => screenOf([x, y], z);
    this.lines = {
      scale,
      pipes: map.pipes.flatMap(({ a, b, watts }: EnergyPipe) => {
        const p = on(a);
        const q = on(b);
        return p && q ? [{ a: p, b: q, width: pipeWidth(watts) * scale }] : [];
      }),
      ways: new Map(
        map.flows.map(({ id, way }: EnergyFlow) => [
          id,
          { points: way.map(on), far: lengthsOf(way) },
        ]),
      ),
    };
  }

  draw(ctx: CanvasRenderingContext2D, stream: Stream, colors: FlowColors, still: boolean): void {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // All edges first, so that cables which meet become one.
    for (const [color, more] of [
      [colors.edge, 2.5],
      [colors.inside, 0],
    ] as const) {
      ctx.strokeStyle = color;
      for (const { a, b, width } of this.lines.pipes) {
        ctx.lineWidth = width + more;
        ctx.beginPath();
        ctx.moveTo(...a);
        ctx.lineTo(...b);
        ctx.stroke();
      }
    }
    if (still) this.drawArrows(ctx, stream, colors);
    else this.drawBits(ctx, stream, colors);
  }

  /** The point on a way, and its direction. */
  private pointAt(id: string, at: number): { p: Point; angle: number } | null {
    const way = this.lines.ways.get(id);
    if (!way) return null;
    const { points, far } = way;
    let i = 1;
    while (i < far.length - 1 && far[i]! < at) i++;
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) return null;
    const part = far[i]! - far[i - 1]!;
    const t = part > 0 ? Math.min(1, Math.max(0, (at - far[i - 1]!) / part)) : 0;
    return {
      p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
      angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
    };
  }

  private drawBits(ctx: CanvasRenderingContext2D, stream: Stream, colors: FlowColors): void {
    const { scale } = this.lines;
    for (const { flow, bits } of stream.all()) {
      const size = Math.max(2.4, pipeWidth(flow.watts) * 0.55) * scale;
      ctx.lineWidth = size;
      for (const { kind, at } of bits) {
        const spot = this.pointAt(flow.id, at);
        if (!spot) continue;
        const { p, angle } = spot;
        const long = size * 0.3;
        ctx.strokeStyle = kind ? colors[kind] : colors.plain;
        ctx.beginPath();
        ctx.moveTo(p[0] - Math.cos(angle) * long, p[1] - Math.sin(angle) * long);
        ctx.lineTo(p[0] + Math.cos(angle) * long, p[1] + Math.sin(angle) * long);
        ctx.stroke();
      }
    }
  }

  /** For people who want nothing to move: arrows show the direction. */
  private drawArrows(ctx: CanvasRenderingContext2D, stream: Stream, colors: FlowColors): void {
    const { scale } = this.lines;
    for (const { flow } of stream.all()) {
      const far = this.lines.ways.get(flow.id)?.far.slice(-1)[0] ?? 0;
      const size = Math.max(3, pipeWidth(flow.watts) * 0.42) * scale;
      const main = flow.mix.reduce<{ kind: SourceKind; part: number } | null>(
        (a, b) => (a && a.part >= b.part ? a : b),
        null,
      );
      ctx.lineWidth = Math.max(1.5, size * 0.55);
      ctx.strokeStyle = main ? colors[main.kind] : colors.plain;
      for (let at = 0.45; at < far; at += 0.8) {
        const spot = this.pointAt(flow.id, at);
        if (!spot) continue;
        ctx.save();
        ctx.translate(...spot.p);
        ctx.rotate(spot.angle);
        ctx.beginPath();
        ctx.moveTo(-size * 0.5, -size * 0.7);
        ctx.lineTo(size * 0.3, 0);
        ctx.lineTo(-size * 0.5, size * 0.7);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}
