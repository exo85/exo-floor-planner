/**
 * An invented flat that the sample files show. The tests compare what the import finds with
 * this, so it is the truth.
 */
import { addOpening, addRoom, emptyFloor, updateItem } from "../../frontend/src/core/ops.ts";
import { nearestWall } from "../../frontend/src/core/snap.ts";
import { setThickness } from "../../frontend/src/core/arrange.ts";
import type { Floor, Opening, OpeningType, Point } from "../../frontend/src/core/types.ts";

export const ROOMS: readonly (readonly [string, readonly Point[]])[] = [
  [
    "Living room",
    [
      [0, 0],
      [5.2, 0],
      [5.2, 4.4],
      [0, 4.4],
    ],
  ],
  [
    "Kitchen",
    [
      [5.2, 0],
      [9, 0],
      [9, 3.4],
      [5.2, 3.4],
    ],
  ],
  [
    "Hall",
    [
      [0, 4.4],
      [5.2, 4.4],
      [5.2, 3.4],
      [9, 3.4],
      [9, 5.4],
      [0, 5.4],
    ],
  ],
  [
    "Bedroom",
    [
      [0, 5.4],
      [4.6, 5.4],
      [4.6, 8.6],
      [0, 8.6],
    ],
  ],
  [
    "Bathroom",
    [
      [4.6, 5.4],
      [6.8, 5.4],
      [6.8, 8.6],
      [4.6, 8.6],
    ],
  ],
  [
    "Study",
    [
      [6.8, 5.4],
      [9, 5.4],
      [9, 8.6],
      [6.8, 8.6],
    ],
  ],
];

const OPENINGS: readonly (readonly [OpeningType, Point, Partial<Opening>])[] = [
  ["door", [9, 4.6], { width: 1, swing: "in" }],
  ["door", [2.6, 4.4], { hinge: "right", swing: "in" }],
  ["door", [6.6, 3.4], { width: 0.85, swing: "out" }],
  ["opening", [5.2, 1.8], { width: 1.4 }],
  ["door", [1.2, 5.4], { swing: "in" }],
  ["door", [5.7, 5.4], { width: 0.8, hinge: "right", swing: "out" }],
  ["door", [7.6, 5.4], { width: 0.85, swing: "in" }],
  ["window", [2.4, 0], { width: 2 }],
  ["window", [0, 2.2], { width: 1.2 }],
  ["window", [7.2, 0], { width: 1.5 }],
  ["window", [2, 8.6], { width: 1.8 }],
  ["window", [5.7, 8.6], { width: 0.6 }],
  ["window", [9, 7.2], { width: 1.2 }],
];

/** The flat, optionally without some rooms, for a second floor that looks different. */
export function sampleHome(options: { rooms?: readonly string[] } = {}): Floor {
  let floor = emptyFloor("floor1", "Sample");
  for (const [name, points] of ROOMS) {
    if (options.rooms && !options.rooms.includes(name)) continue;
    ({ floor } = addRoom(floor, points, { name }));
  }
  floor = setThickness(setThickness(floor, "inner", 0.12), "outer", 0.3);
  for (const [type, at, patch] of OPENINGS) {
    const wall = nearestWall(floor, at, 0.05);
    if (!wall) continue;
    const added = addOpening(floor, wall.wallId, wall.offset, type)!;
    floor = updateItem(added.floor, { kind: "opening", id: added.id }, patch);
  }
  return floor;
}
