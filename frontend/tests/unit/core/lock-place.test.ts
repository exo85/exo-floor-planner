import { describe, expect, it } from "vitest";
import { floorGeometry, LOCK_SIZE, lockPlace } from "../../../src/core/floor-geometry.ts";
import { distance } from "../../../src/core/geometry/vec.ts";
import type { Opening, Point } from "../../../src/core/types.ts";
import { door, floor, wall } from "./helpers.ts";

const lockOf = (door_: Opening, ...others: Opening[]): Point => {
  const { openings } = floorGeometry(
    floor({ walls: [wall("w", [0, 0], [6, 0], 0.3)], openings: [door_, ...others] }),
  );
  return lockPlace(openings[0]!, openings);
};
const window = (offset: number, width: number): Opening => ({
  ...door("side", "w", offset, width),
  type: "window",
});

describe("the sign for a lock", () => {
  const front = door("front", "w", 2, 1);

  it("is on the wall next to the handle", () => {
    const [x, y] = lockOf(front, window(5, 1));
    expect([x, Math.abs(y)]).toEqual([expect.closeTo(2.5 + LOCK_SIZE + 0.05), 0]);
  });

  it("follows the handle to the other side", () => {
    expect(lockOf({ ...front, hinge: "right" })[0]).toBeCloseTo(1.5 - LOCK_SIZE - 0.05);
  });

  it.each(["in", "out"] as const)(
    "leaves the wall for a narrow window, away from a door that opens %s",
    (swing) => {
      const mine = { ...front, swing };
      const { openings } = floorGeometry(
        floor({ walls: [wall("w", [0, 0], [6, 0], 0.3)], openings: [mine, window(2.7, 0.2)] }),
      );
      const at = lockPlace(openings[0]!, openings);
      expect(Math.abs(at[1])).toBeGreaterThan(0.15 + LOCK_SIZE);
      expect(Math.sign(at[1])).toBe(-Math.sign(openings[0]!.swing[1]));
      // Next to its own door, not next to the window.
      expect(at[0]).toBeLessThan(2.5);
    },
  );

  it("does not share its place with the lock of a second door", () => {
    const right = { ...door("right", "w", 3, 1), hinge: "right" as const };
    const { openings } = floorGeometry(
      floor({ walls: [wall("w", [0, 0], [6, 0], 0.3)], openings: [front, right] }),
    );
    const [a, b] = openings.map((g) => lockPlace(g, openings));
    expect(distance(a!, b!)).toBeGreaterThanOrEqual(2 * LOCK_SIZE - 1e-9);
  });
});
