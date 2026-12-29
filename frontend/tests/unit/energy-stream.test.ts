import { describe, expect, test } from "vitest";
import type { EnergyFlow, SpacePoint } from "../../src/core/energy-map.ts";
import type { Mix } from "../../src/core/energy.ts";
import { Stream, bitsFor, type Bit } from "../../src/energy/stream.ts";

const SUN: Mix = [{ kind: "solar", part: 1 }];
const flow = (id: string, watts: number, length = 10, mix: Mix = SUN): EnergyFlow => ({
  id,
  watts,
  mix,
  way: [
    [0, 0, 0],
    [length, 0, 0],
  ] as SpacePoint[],
});
const bitsOf = (stream: Stream, id: string): readonly Bit[] =>
  [...stream.all()].find((l) => l.flow.id === id)?.bits ?? [];
/** Bits that start in some seconds. */
function started(stream: Stream, id: string, seconds: number): Bit[] {
  const seen = new Set<Bit>(bitsOf(stream, id));
  const fresh: Bit[] = [];
  for (let t = 0; t < seconds; t += 0.04) {
    stream.step(0.04);
    for (const bit of bitsOf(stream, id)) {
      if (!seen.has(bit)) {
        seen.add(bit);
        fresh.push(bit);
      }
    }
  }
  return fresh;
}

describe("bits of energy", () => {
  test("a cable is full from the first moment, and stays full", () => {
    const stream = new Stream();
    stream.set([flow("oven", 2000)]);
    const before = bitsOf(stream, "oven").length;
    expect(before).toBeGreaterThan(15);
    expect(Math.max(...bitsOf(stream, "oven").map((b) => b.at))).toBeGreaterThan(9);
    for (let i = 0; i < 300; i++) stream.step(0.04);
    expect(Math.abs(bitsOf(stream, "oven").length - before)).toBeLessThan(4);
    for (const bit of bitsOf(stream, "oven")) expect(bit.at).toBeLessThan(10.1);
  });

  test("more power is more bits", () => {
    const stream = new Stream();
    stream.set([flow("a", 60), flow("b", 3000)].map((f, i) => shifted(f, i)));
    const few = started(stream, "a", 30).length;
    const stream2 = new Stream();
    stream2.set([flow("b", 3000)]);
    const many = started(stream2, "b", 30).length;
    expect(few).toBeGreaterThanOrEqual(12);
    expect(many).toBeGreaterThan(few * 5);
    expect(Math.abs(many - bitsFor(3000) * 30)).toBeLessThan(12);
  });

  test("what starts at the same place never lies on top of each other", () => {
    const stream = new Stream();
    stream.set([flow("a", 900), flow("b", 900), flow("c", 100)]);
    for (let i = 0; i < 200; i++) stream.step(0.033);
    const all = [...stream.all()].flatMap((l) => l.bits.map((b) => b.at)).sort((a, b) => a - b);
    const gaps = all.slice(1).map((at, i) => at - all[i]!);
    expect(Math.min(...gaps)).toBeGreaterThan(0.12);
  });

  test("the colours have exactly the shares of the sources", () => {
    const stream = new Stream();
    const mix: Mix = [
      { kind: "solar", part: 0.7 },
      { kind: "battery", part: 0.1 },
      { kind: "grid", part: 0.2 },
    ];
    stream.set([flow("home", 2500, 10, mix)]);
    const kinds = started(stream, "home", 60).map((b) => b.kind);
    const share = (kind: string): number => kinds.filter((k) => k === kind).length / kinds.length;
    expect(share("solar")).toBeCloseTo(0.7, 1);
    expect(share("battery")).toBeCloseTo(0.1, 1);
    expect(share("grid")).toBeCloseTo(0.2, 1);
  });

  test("a new number does not disturb what runs already", () => {
    const stream = new Stream();
    stream.set([flow("a", 500), flow("b", 700)]);
    const before = bitsOf(stream, "a").map((b) => b.at);
    stream.set([flow("a", 540), flow("b", 690), flow("new", 100)]);
    expect(bitsOf(stream, "a").map((b) => b.at)).toEqual(before);
    stream.set([flow("a", 540, 12)]);
    expect([...stream.all()].map((l) => l.flow.id)).toEqual(["a"]);
    stream.set([]);
    expect(stream.isEmpty).toBe(true);
  });
});

/** Starts somewhere else, so they do not wait for each other. */
function shifted(f: EnergyFlow, i: number): EnergyFlow {
  return { ...f, way: f.way.map(([x, y, z]): SpacePoint => [x, y + i, z]) };
}
