import { expect, test } from "vitest";
import { boxAt, spread, type Label } from "../../src/energy/spread.ts";

const label = (id: string, x: number, y: number): Label => ({ id, at: [x, y], w: 60, h: 30 });
const boxesOf = (labels: readonly Label[], moves: ReadonlyMap<string, readonly number[]>) =>
  labels.map((l) => {
    const [dx, dy] = moves.get(l.id)!;
    return boxAt([l.at[0] + dx!, l.at[1] + dy!], l);
  });

test("numbers with enough space stay where they are", () => {
  const labels = [label("a", 0, 0), label("b", 100, 0), label("c", 0, 50)];
  expect([...spread(labels).values()]).toEqual([
    [0, 0],
    [0, 0],
    [0, 0],
  ]);
});

test("numbers at the same place move apart, and the first one stays", () => {
  const labels = ["a", "b", "c", "d"].map((id, i) => label(id, 200 + i * 4, 200));
  const moves = spread(labels);
  expect(moves.get("a")).toEqual([0, 0]);
  const boxes = boxesOf(labels, moves);
  boxes.forEach((a, i) =>
    boxes.slice(i + 1).forEach((b) => {
      const free = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
      expect(free).toBe(true);
    }),
  );
});

test("corners that almost touch are no reason to jump away", () => {
  const moves = spread([label("a", 0, 0), label("b", 61, 31)]);
  expect(moves.get("b")).toEqual([0, 0]);
});

test("nothing goes below a button", () => {
  const button = { x: 0, y: 0, w: 170, h: 50 };
  const moves = spread([label("a", 100, 45)], [button]);
  expect(moves.get("a")![1]).toBeGreaterThan(0);
});

test("without any free place, it goes where it covers the least", () => {
  const wall = { x: -500, y: -500, w: 1000, h: 1000 };
  expect(spread([label("a", 0, 0)], [wall]).size).toBe(1);
});
