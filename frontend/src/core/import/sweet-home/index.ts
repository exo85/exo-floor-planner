/**
 * Makes a plan from a home of Sweet Home 3D: from the `Home.xml` in its file. It has metres where
 * the home has centimetres, and walls that meet in their middle.
 */
import { roundMm } from "../../geometry/vec.ts";
import { emptyFloor, emptyPlan, updateFloor } from "../../ops.ts";
import { openAbove } from "../../stairwell.ts";
import { fitOpening, normalizeFloor } from "../../topology.ts";
import type { Floor, Ground, Opening, Plan, Room } from "../../types.ts";
import { matchArea } from "../names.ts";
import { placePiece, type PieceNames } from "./pieces.ts";
import { addAreas } from "./rooms.ts";
import { clamp, degrees, isShown, metres, nameOf, numberOf } from "./values.ts";
import { readOpening, readWalls } from "./walls.ts";
import type { XmlElement } from "./xml.ts";

export { readXml } from "./xml.ts";
export type { PieceNames } from "./pieces.ts";

export interface HomeOptions {
  readonly name: string;
  /** For a home without levels. */
  readonly floor: string;
  readonly pieces: PieceNames;
  /** Rooms with the same name belong to them. */
  readonly areas: readonly { readonly area_id: string; readonly name: string }[];
}

export interface FoundHome {
  readonly plan: Plan;
  /** Names of furniture that we do not have, and of doors without a wall. */
  readonly left: readonly string[];
}

interface Level {
  readonly ids: readonly string[];
  readonly name: string;
  readonly elevation: number;
  readonly height: number;
}

/** Several levels at the same height are one floor. */
function readLevels(home: XmlElement): Level[] {
  const levels = home.children
    .filter((e) => e.name === "level")
    .map((e) => ({
      ids: [e.attributes["id"] ?? ""],
      name: nameOf(e),
      elevation: metres(e, "elevation") ?? 0,
      height: metres(e, "height") ?? 2.5,
      index: numberOf(e, "elevationIndex", 0),
    }))
    .sort((p, q) => p.elevation - q.elevation || p.index - q.index);
  const floors: Level[] = [];
  for (const level of levels) {
    const last = floors[floors.length - 1];
    if (last && level.elevation - last.elevation < 0.05) {
      floors[floors.length - 1] = {
        ...last,
        ids: [...last.ids, ...level.ids],
        height: Math.max(last.height, level.height),
      };
    } else floors.push(level);
  }
  return floors;
}

/** What is in groups as well, without what is hidden. */
function* flat(elements: readonly XmlElement[], level?: string): Generator<[XmlElement, string]> {
  for (const e of elements) {
    if (!isShown(e)) continue;
    const own = e.attributes["level"] ?? level ?? "";
    if (e.name === "furnitureGroup") yield* flat(e.children, own);
    else yield [e, own];
  }
}

function readFloor(
  empty: Floor,
  elements: readonly XmlElement[],
  names: PieceNames,
  left: string[],
): Floor {
  const of = (...kinds: string[]): XmlElement[] => elements.filter((e) => kinds.includes(e.name));
  const walls = readWalls(of("wall"), empty.height);
  const openings: Opening[] = [];
  for (const e of of("doorOrWindow")) {
    const opening = readOpening(e, walls, `o${openings.length + 1}`);
    const wall = walls.find((w) => w.id === opening?.wall_id);
    if (opening && wall) openings.push(fitOpening(opening, wall));
    else left.push(nameOf(e));
  }
  let floor = addAreas(normalizeFloor({ ...empty, walls, openings }), of("room"));
  for (const e of of("pieceOfFurniture", "light", "shelfUnit")) {
    const next = placePiece(floor, e, names);
    if (next) floor = next;
    else left.push(nameOf(e));
  }
  return floor;
}

export function readHome(home: XmlElement, { name, floor, pieces, areas }: HomeOptions): FoundHome {
  if (home.name !== "home") throw new Error("There is no home in this file");
  const all = [...flat(home.children)];
  const height = metres(home, "wallHeight") ?? 2.5;
  const levels = readLevels(home);
  const shown = levels.length > 0 ? levels : [{ ids: [""], name: floor, elevation: 0, height }];
  const left: string[] = [];
  const floors: Floor[] = [];
  shown.forEach((level, i) => {
    const elements = all.flatMap(([e, id]) =>
      // What has no level is on the first one.
      level.ids.includes(id) || (i === 0 && id === "") ? [e] : [],
    );
    const empty: Floor = {
      ...emptyFloor(`floor${floors.length + 1}`, level.name || `${floor} ${floors.length + 1}`),
      elevation: clamp(roundMm(level.elevation), -1000, 1000),
      height: clamp(level.height, 0.1, 100),
    };
    const found = readFloor(empty, elements, pieces, left);
    const linked = <T extends Room | Ground>(place: T): T => ({
      ...place,
      area_id: place.name ? matchArea(place.name, areas) : null,
    });
    const next = {
      ...found,
      rooms: found.rooms.map(linked),
      grounds: found.grounds.map(linked),
    };
    if (next.walls.length + next.rooms.length + next.grounds.length + next.furniture.length > 0) {
      floors.push(next);
    }
  });
  if (floors.length === 0) throw new Error("There is nothing in this home");
  const compass = home.children.find((e) => e.name === "compass");
  let plan: Plan = {
    ...emptyPlan(name, floor),
    north: compass ? degrees(compass, "northDirection") : 0,
    floors,
  };
  for (const { id, furniture } of floors) {
    for (const piece of furniture) {
      const open = openAbove(plan, id, piece);
      if (open) plan = updateFloor(plan, open.floor.id, () => open.floor);
    }
  }
  return { plan, left: [...new Set(left)] };
}
