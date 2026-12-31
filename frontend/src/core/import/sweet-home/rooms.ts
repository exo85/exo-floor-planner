/** The areas of a home: rooms between walls, and what lies outside. */
import { area, edges, labelPoint, pointInPolygon, withoutRepeats } from "../../geometry/polygon.ts";
import { closestOnSegment, distance, roundPoint } from "../../geometry/vec.ts";
import { newRoom, findFaces } from "../../rooms.ts";
import { normalizeFloor } from "../../topology.ts";
import type { Floor, FloorMaterial, Ground, Point, Room, Wall } from "../../types.ts";
import { colorOf, metres, nameOf } from "./values.ts";
import type { XmlElement } from "./xml.ts";

/** From the face of a wall to its middle, and a bit more. */
const REACH = 0.3;

const TEXTURES: readonly (readonly [FloorMaterial, RegExp])[] = [
  ["herringbone", /herringbone|fischgr|chevron/i],
  ["parquet", /parquet|parkett|parkiet/i],
  ["decking", /deck/i],
  ["marble", /marb|marmor|marmur/i],
  ["brick", /brick|ziegel|brique|tegel|ceg[lł]/i],
  ["tile", /til(e|ing)|flies|carrel|azulej|piastrell|p[lł]ytk|kakel|klinker/i],
  ["carpet", /carpet|rug|teppich|moquette|dywan|matta/i],
  ["grass", /grass|lawn|gras|herbe|pelouse|traw|gr[aä]s/i],
  ["gravel", /gravel|kies|gravier|[zż]wir|grus|pebble/i],
  ["sand", /sand|sable|piasek/i],
  ["water", /water|wasser|\beau\b|woda|vatten/i],
  ["paving", /pav(e|ing)|pflaster|kostka/i],
  ["concrete", /concrete|beton|cement/i],
  ["stone", /stone|stein|pierre|kamie|sten/i],
  ["wood", /wood|holz|bois|drewn|tr[aä]\b|plank|floor/i],
];

/** What people call the areas around their house. */
const OUTSIDE: readonly (readonly [FloorMaterial, number, RegExp])[] = [
  ["decking", 0.05, /terra|patio|deck|taras|altan|veranda/i],
  ["tile", 0.02, /balcon|balkon|balkong|loggia/i],
  ["water", 0.02, /pool|pond|teich|basen|staw|damm|water/i],
  [
    "grass",
    0,
    /garden|lawn|yard|garten|rasen|wiese|jardin|ogr[oó]d|trawnik|tr[aä]dg[aå]rd|gr[aä]smatt|tomt/i,
  ],
  ["gravel", 0, /gravel|kies|[zż]wir|grus/i],
];

const materialOf = (e: XmlElement): FloorMaterial | null => {
  const texture = e.children.find(
    (c) => c.name === "texture" && c.attributes["attribute"] !== "ceilingTexture",
  );
  if (!texture) return null;
  const words = `${nameOf(texture)} ${texture.attributes["catalogId"] ?? ""}`;
  return TEXTURES.find(([, pattern]) => pattern.test(words))?.[0] ?? null;
};

interface Area {
  readonly name: string;
  readonly points: readonly Point[];
  readonly material: FloorMaterial | null;
  readonly color: string | null;
}

function readArea(e: XmlElement): Area | null {
  const points: Point[] = [];
  for (const child of e.children) {
    if (child.name !== "point") continue;
    const [x, y] = [metres(child, "x"), metres(child, "y")];
    if (x !== null && y !== null) points.push([x, y]);
  }
  const outline = withoutRepeats(points).slice(0, 1000);
  if (outline.length < 3 || area(outline) < 0.05) return null;
  return {
    name: nameOf(e),
    points: outline,
    material: materialOf(e),
    color: colorOf(e, "floorColor"),
  };
}

/** From the face of the walls to their middle. */
function toWalls(points: readonly Point[], walls: readonly Wall[]): Point[] {
  const corners = walls.flatMap((w) => [w.a, w.b]);
  const nearest = (p: Point, options: readonly Point[]): Point | null => {
    let best: Point | null = null;
    for (const q of options) {
      if (distance(p, q) <= REACH && (!best || distance(p, q) < distance(p, best))) best = q;
    }
    return best;
  };
  return withoutRepeats(
    points.map((p) =>
      roundPoint(
        nearest(p, corners) ??
          nearest(
            p,
            walls.map((w) => closestOnSegment(p, w.a, w.b)),
          ) ??
          p,
      ),
    ),
  );
}

/** How much of an outline is next to walls, from 0 to 1. */
function walled(points: readonly Point[], walls: readonly Wall[]): number {
  let [near, all] = [0, 0];
  for (const [a, b] of edges(points)) {
    const length = distance(a, b);
    const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    all += length;
    if (walls.some((w) => distance(middle, closestOnSegment(middle, w.a, w.b)) <= REACH))
      near += length;
  }
  return all > 0 ? near / all : 0;
}

const toRoom = (id: string, points: readonly Point[], { name, material, color }: Area): Room => ({
  ...newRoom(id, points, name),
  floor_material: material ?? (color ? "none" : "wood"),
  floor_color: color,
});

function toGround(id: string, { name, points, material, color }: Area): Ground {
  const known = OUTSIDE.find(([, , pattern]) => pattern.test(name));
  return {
    id,
    name,
    name_at: null,
    area_id: null,
    points: points.map(roundPoint),
    material: material ?? (color ? "none" : (known?.[0] ?? "paving")),
    color,
    turn: 0,
    height: known?.[1] ?? 0.02,
    seen_by: null,
  };
}

/** The walls have to be there already. */
export function addAreas(floor: Floor, elements: readonly XmlElement[]): Floor {
  const { walls } = floor;
  const faces = findFaces(walls).rooms;
  const waiting = elements.flatMap((e) => readArea(e) ?? []);
  const rooms: Room[] = [];
  const add = (points: readonly Point[], from: Area): void => {
    if (points.length >= 3) rooms.push(toRoom(`r${rooms.length + 1}`, points, from));
  };
  const plain: Area = { name: "", points: [], material: null, color: null };
  for (const face of faces) {
    const size = area(face);
    // A garden goes around the house, so its middle can be in a room.
    const inside = waiting.filter(
      (r) => area(r.points) < size * 1.3 && pointInPolygon(labelPoint(r.points), face),
    );
    for (const r of inside) waiting.splice(waiting.indexOf(r), 1);
    if (inside.length > 1) for (const r of inside) add(toWalls(r.points, walls), r);
    else add(face, inside[0] ?? plain);
  }
  const grounds: Ground[] = [];
  for (const r of waiting) {
    // Rooms whose walls have a gap, and homes that are drawn without walls.
    if (faces.length === 0 || walled(r.points, walls) > 0.6) add(toWalls(r.points, walls), r);
    else grounds.push(toGround(`g${grounds.length + 1}`, r));
  }
  grounds.sort((p, q) => area(q.points) - area(p.points));
  return normalizeFloor({ ...floor, rooms, grounds });
}
