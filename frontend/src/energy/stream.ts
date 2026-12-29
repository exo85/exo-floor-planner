/**
 * Small bits of energy that run through the cables. More power means more bits, not faster
 * ones, so what flows through one cable together does not get mixed up.
 */
import type { EnergyFlow, SpacePoint } from "../core/energy-map.ts";
import type { SourceKind } from "../core/energy.ts";

/** Metres per second. */
const SPEED = 1.15;
/** Bits on the same cable stay at least this far apart, in metres. */
const GAP = 0.34;
/** Bits per second. A small device still shows that it lives. */
export const bitsFor = (watts: number): number =>
  Math.min(SPEED / GAP, 0.3 + 1.25 * (watts / 1000) ** 0.65);

export interface Bit {
  readonly kind: SourceKind | null;
  /** Metres from the start of its way. */
  at: number;
}

interface Lane {
  flow: EnergyFlow;
  /** What starts together has the same. */
  readonly door: string;
  readonly bits: Bit[];
  length: number;
  /** Grows with time. At 1, the next bit starts. */
  ready: number;
  /** How much each source is behind its share. */
  readonly owed: Map<SourceKind, number>;
}

export const lengthsOf = (way: readonly SpacePoint[]): number[] => {
  let far = 0;
  return way.map(([x, y, z], i) => {
    const before = way[i - 1];
    if (before) far += Math.hypot(x - before[0], y - before[1], z - before[2]);
    return far;
  });
};

/** Where a way is after this many metres. Ways that are still together there share a cable. */
const TOGETHER = 2.6;

function doorOf(way: readonly SpacePoint[]): string {
  const far = lengthsOf(way);
  const i = far.findIndex((d) => d >= TOGETHER);
  if (i < 1) return way.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join();
  const [a, b] = [way[i - 1]!, way[i]!];
  const t = (TOGETHER - far[i - 1]!) / (far[i]! - far[i - 1]!);
  return `${(a[0] + (b[0] - a[0]) * t).toFixed(1)},${(a[1] + (b[1] - a[1]) * t).toFixed(1)}`;
}

export class Stream {
  private lanes = new Map<string, Lane>();
  /** When something started at the same place the last time, in seconds. */
  private readonly started = new Map<string, number>();
  private time = 0;

  /** New numbers only change what starts from now on. What runs keeps running. */
  set(flows: readonly EnergyFlow[]): void {
    const lanes = new Map<string, Lane>();
    let isNew = false;
    for (const flow of flows) {
      const old = this.lanes.get(flow.id);
      if (old && sameWay(old.flow.way, flow.way)) {
        old.flow = flow;
        lanes.set(flow.id, old);
        continue;
      }
      isNew = true;
      lanes.set(flow.id, {
        flow,
        door: doorOf(flow.way),
        bits: [],
        length: lengthsOf(flow.way).slice(-1)[0] ?? 0,
        ready: fraction(flow.id),
        owed: new Map(),
      });
    }
    this.lanes = lanes;
    // Full from the first moment, instead of waiting until the first bit arrives.
    if (isNew) {
      const longest = Math.max(0, ...[...lanes.values()].map((l) => l.length));
      const fresh = [...lanes.values()].filter((l) => l.bits.length === 0);
      for (let t = 0; t < longest / SPEED + 1; t += 0.05) this.run(fresh, 0.05);
    }
  }

  get isEmpty(): boolean {
    return this.lanes.size === 0;
  }

  /** What runs on each way. */
  *all(): Generator<{ readonly flow: EnergyFlow; readonly bits: readonly Bit[] }> {
    yield* this.lanes.values();
  }

  step(seconds: number): void {
    this.run([...this.lanes.values()], seconds);
  }

  private run(lanes: readonly Lane[], seconds: number): void {
    this.time += seconds;
    // When more wants to start at one place than fits, everything gets its fair part.
    const wanted = new Map<string, number>();
    for (const { door, flow } of lanes) {
      wanted.set(door, (wanted.get(door) ?? 0) + bitsFor(flow.watts));
    }
    const space = (0.94 * SPEED) / GAP;
    for (const lane of [...lanes].sort((a, b) => b.ready - a.ready)) {
      for (const bit of lane.bits) bit.at += SPEED * seconds;
      while (lane.bits[0] && lane.bits[0].at > lane.length) lane.bits.shift();
      const { door } = lane;
      const part = Math.min(1, space / wanted.get(door)!);
      lane.ready = Math.min(2, lane.ready + bitsFor(lane.flow.watts) * part * seconds);
      if (lane.ready < 1) continue;
      if (this.time - (this.started.get(door) ?? -Infinity) < GAP / SPEED) continue;
      this.started.set(door, this.time);
      lane.ready -= 1;
      lane.bits.push({ kind: nextKind(lane), at: 0 });
    }
  }
}

/** The source that is behind the most, so the colours have exactly the right shares. */
function nextKind({ flow, owed }: Lane): SourceKind | null {
  let best: SourceKind | null = null;
  for (const { kind, part } of flow.mix) {
    owed.set(kind, (owed.get(kind) ?? 0) + part);
    if (best === null || owed.get(kind)! > owed.get(best)!) best = kind;
  }
  if (best) owed.set(best, owed.get(best)! - 1);
  return best;
}

const sameWay = (a: readonly SpacePoint[], b: readonly SpacePoint[]): boolean =>
  a.length === b.length && a.every((p, i) => p.every((v, k) => Math.abs(v - b[i]![k]!) < 0.01));

/** Not all of them start at the same moment. The same number for the same text. */
function fraction(text: string): number {
  let hash = 7;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) % 997;
  return hash / 997;
}
