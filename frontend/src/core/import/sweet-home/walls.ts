/** Walls of a home, and the doors and windows in them. */
import {
  rotate,
  distance,
  dot,
  project,
  roundMm,
  roundPoint,
  sub,
  unit,
  intersectLines,
  closestOnSegment,
} from "../../geometry/vec.ts";
import type { Opening, OpeningType, Point, Wall, Wing } from "../../types.ts";
import { MOST_WINGS } from "../../types.ts";
import { doorTypeByName } from "../openings.ts";
import { clamp, colorOf, metres, nameOf, numberOf, degrees } from "./values.ts";
import type { XmlElement } from "./xml.ts";

/** One straight piece of a round wall turns by so much. */
const ARC_STEP = Math.PI / 12;

/** The corners of a wall. A round one goes against the clock when `extent` is positive. */
function along(a: Point, b: Point, extent: number): Point[] {
  const turn = extent % (2 * Math.PI);
  if (Math.abs(turn) < 0.05 || distance(a, b) < 0.01) return [a, b];
  const [dx, dy] = sub(b, a);
  const far = 0.5 / Math.tan(turn / 2);
  const center: Point = [(a[0] + b[0]) / 2 + dy * far, (a[1] + b[1]) / 2 - dx * far];
  const count = Math.max(2, Math.ceil(Math.abs(turn) / ARC_STEP));
  const points = Array.from({ length: count + 1 }, (_, i) =>
    roundPoint(rotate(a, (((-turn * i) / count) * 180) / Math.PI, center)),
  );
  return [a, ...points.slice(1, -1), b];
}

export function readWalls(elements: readonly XmlElement[], floorHeight: number): Wall[] {
  const walls: Wall[] = [];
  for (const e of elements) {
    const [x1, y1, x2, y2] = ["xStart", "yStart", "xEnd", "yEnd"].map((n) => metres(e, n));
    if (x1 == null || y1 == null || x2 == null || y2 == null) continue;
    const height = metres(e, "height");
    const [left, right] = [colorOf(e, "leftSideColor"), colorOf(e, "rightSideColor")];
    const points = along([x1, y1], [x2, y2], numberOf(e, "arcExtent", 0));
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i]!, points[i + 1]!];
      if (distance(a, b) < 0.01) continue;
      walls.push({
        id: `w${walls.length + 1}`,
        a,
        b,
        thickness: clamp(metres(e, "thickness") ?? 0.1, 0.01, 5),
        height:
          height === null || height < 0.01 || Math.abs(height - floorHeight) < 0.01
            ? null
            : Math.min(100, height),
        color: left === right ? left : null,
        material: null,
        turn: 0,
      });
    }
  }
  return closeCorners(walls);
}

/**
 * There, a wall may end at the side of another one. Here, walls meet in their middle. So ends
 * go on to the next wall when it is no further away than its side.
 */
function closeCorners(walls: readonly Wall[]): Wall[] {
  const result = [...walls];
  const isJoined = (p: Point, own: number): boolean =>
    result.some((w, i) => i !== own && distance(p, closestOnSegment(p, w.a, w.b)) < 0.003);
  const reach = (p: Point, from: Point, own: number): Point => {
    if (isJoined(p, own)) return p;
    let best = p;
    let nearest = Infinity;
    result.forEach((w, i) => {
      if (i === own) return;
      const near = closestOnSegment(p, w.a, w.b);
      const away = distance(p, near);
      if (away > w.thickness / 2 + 0.03 || away >= nearest) return;
      nearest = away;
      // Straight on, so that the wall does not lean.
      const hit = intersectLines(p, unit(sub(p, from)), w.a, unit(sub(w.b, w.a)));
      const isNear = hit !== null && distance(hit, p) < w.thickness + 0.1;
      const end = [w.a, w.b].find((q) => distance(q, isNear ? hit : near) < w.thickness / 2 + 0.03);
      best = end ?? (isNear ? hit : near);
    });
    return roundPoint(best);
  };
  for (let i = 0; i < result.length; i++) {
    const w = result[i]!;
    const a = reach(w.a, w.b, i);
    result[i] = { ...w, a };
    const b = reach(w.b, a, i);
    // Very short walls would disappear.
    result[i] = distance(a, b) < 0.01 ? w : { ...w, a, b };
  }
  return result;
}

const WINDOW =
  /window|fenster|fen[eê]tre|ventana|finestra|janela|raam|okno|f[oö]nster|vindu|vindue|ikkuna/i;
const TO_THE_FLOOR = /french|balcon|patio|terras|porte/i;
const NO_DOOR = /frame|opening|passage|durchgang|ouverture|öppning/i;

function typeOf(e: XmlElement, sill: number): OpeningType {
  // "eTeks#garageDoor". What is before it is a name of a person.
  const words = `${nameOf(e)} ${(e.attributes["catalogId"] ?? "").replace(/^.*#/, "")}`;
  const special = doorTypeByName(words);
  if (special && !(WINDOW.test(words) && sill > 0.05)) return special;
  if (WINDOW.test(words) && (sill > 0.05 || !TO_THE_FLOOR.test(words))) return "window";
  if (NO_DOOR.test(words)) return "opening";
  return sill > 0.3 ? "window" : "door";
}

interface Leaf {
  readonly hinge: "left" | "right";
  readonly swing: "in" | "out";
  /** Where the middle of the closed leaf is, along the wall. */
  readonly at: number;
  readonly width: number;
}

/** Null when there is no wall for it. */
export function readOpening(e: XmlElement, walls: readonly Wall[], id: string): Opening | null {
  const [x, y, width] = [metres(e, "x"), metres(e, "y"), metres(e, "width")];
  if (x === null || y === null || width === null || width < 0.05) return null;
  const at: Point = [x, y];
  const angle = degrees(e, "angle");
  const direction = rotate([1, 0], angle);
  const depth = metres(e, "depth") ?? 0;
  let wall: Wall | null = null;
  let nearest = Infinity;
  for (const w of walls) {
    const away = distance(at, closestOnSegment(at, w.a, w.b));
    if (away >= nearest || away > (w.thickness + depth) / 2 + 0.05) continue;
    if (Math.abs(dot(unit(sub(w.b, w.a)), direction)) < 0.95) continue;
    wall = w;
    nearest = away;
  }
  if (!wall) return null;
  const u = unit(sub(wall.b, wall.a));
  const flip = e.attributes["modelMirrored"] === "true" ? -1 : 1;
  const leaves = e.children
    .filter((c) => c.name === "sash")
    .map((sash): Leaf => {
      const vector = (name: string): Point => {
        const turn = numberOf(sash, name, 0);
        return rotate([flip * Math.cos(turn), Math.sin(turn)], angle);
      };
      const size = clamp(numberOf(sash, "width", 1), 0.05, 1) * width;
      const hinge = dot(rotate([flip * (numberOf(sash, "xAxis", 0) - 0.5) * width, 0], angle), u);
      const closed = dot(vector("startAngle"), u) >= 0 ? 1 : -1;
      const open = vector("endAngle");
      return {
        hinge: closed > 0 ? "left" : "right",
        swing: open[1] * u[0] - open[0] * u[1] >= 0 ? "in" : "out",
        at: hinge + (closed * size) / 2,
        width: size,
      };
    })
    .sort((p, q) => p.at - q.at);
  const sill = clamp(metres(e, "elevation") ?? 0, 0, 100);
  const type = typeOf(e, sill);
  const turns = type === "door" || type === "window";
  const wings: Wing[] =
    turns && leaves.length > 1 && leaves.length <= MOST_WINGS
      ? leaves.map((leaf) => ({
          kind: leaf.hinge,
          share: clamp(roundMm(leaf.width), 0.05, 20),
          contact_entity: null,
        }))
      : [];
  return {
    id,
    wall_id: wall.id,
    offset: roundMm(project(at, wall.a, wall.b) * distance(wall.a, wall.b)),
    type,
    width: Math.min(100, width),
    height: clamp(metres(e, "height") ?? 2.05, 0.05, 100),
    sill,
    hinge: leaves[0]?.hinge ?? "left",
    swing: leaves[0]?.swing ?? "in",
    wings,
    contact_entity: null,
    cover_entity: null,
    lock_entity: null,
    seen_by: null,
  };
}
