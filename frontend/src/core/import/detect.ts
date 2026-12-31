/** From the lines of a drawing to a floor with walls, openings and rooms. */
import { EMPTY_BACKGROUND, type Floor, type Opening, type Point, type Wall } from "../types.ts";
import { edges, type Bounds } from "../geometry/polygon.ts";
import { distance, middle, rotate, roundMm, roundPoint } from "../geometry/vec.ts";
import { OPENING_DEFAULTS, emptyFloor } from "../ops.ts";
import { normalizeFloor } from "../topology.ts";
import {
  addLoneOpenings,
  buildChains,
  closeEnds,
  joinEnds,
  roundThickness,
  withoutStubs,
  type Chain,
  type OpenGap,
  type OpenParts,
} from "./chains.ts";
import type { Drawing, Role, Shape } from "./drawing.ts";
import { findFurniture, type FurnitureInput, type Part } from "./furniture/index.ts";
import { isRoomName, matchArea, namesInside, type PlacedText } from "./names.ts";
import type { Gap, Hint } from "./openings.ts";
import { findFaces } from "../rooms.ts";
import {
  Bodies,
  MAX_THICKNESS,
  findStrips,
  fromFrame,
  groupLines,
  mainDirection,
  toFrame,
  type DirectionGroup,
  type Frame,
  type Line,
  type Strip,
} from "./strips.ts";

/** What the import knows about a floor, for the review. In metres, like the floor. */
export interface FloorNotes {
  /** Names that are written in the drawing. */
  readonly texts: readonly PlacedText[];
  readonly gaps: readonly OpenGap[];
  /** Openings that were only a guess. */
  readonly unsure: readonly string[];
  /** Furniture that was only a guess, and what it was taken for. */
  readonly guesses: readonly { readonly id: string; readonly type: string }[];
  /** What was found but left out, with how many. */
  readonly skipped: { readonly small: number; readonly pillars: number };
}

export interface DetectOptions {
  /** Role of every layer, as the user set them. */
  readonly roles: readonly Role[];
  readonly metresPerUnit: number;
  /** Only this part of the sheet, in units of the drawing. */
  readonly crop?: Bounds | undefined;
  /** How walls are drawn. `auto` finds out. */
  readonly walls?: "auto" | "double" | "single";
  /** Also look for furniture. That takes longer, and is of no use while walls are still unknown. */
  readonly furniture?: boolean;
  readonly areas?: readonly { readonly area_id: string; readonly name: string }[];
}

export interface Detected {
  readonly floor: Floor;
  readonly notes: FloorNotes;
  /** Where the corner of the crop, in units of the drawing, is on the floor. */
  readonly origin: Point;
  /** The drawing was turned by this many degrees to make the walls straight. */
  readonly turned: number;
  readonly mode: "double" | "single";
}

const SINGLE_THICKNESS = 0.12;

const inside = (box: Bounds, [x, y]: Point): boolean =>
  x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;

/** An arc that belongs to a door, not a round table or a curved wall. */
const isSwing = (shape: Pick<Shape, "arc">, scale: number): boolean =>
  shape.arc !== null &&
  shape.arc.sweep > 25 &&
  shape.arc.sweep < 185 &&
  shape.arc.radius * scale > 0.25 &&
  shape.arc.radius * scale < 2.2;

export function detectFloor(drawing: Drawing, options: DetectOptions): Detected {
  const { roles, metresPerUnit: scale } = options;
  const crop = options.crop ?? drawing.bounds;
  const origin: Point = [crop.minX, crop.minY];
  const toMetres = ([x, y]: Point): Point => [(x - origin[0]) * scale, (y - origin[1]) * scale];

  const wallShapes: Shape[] = [];
  const hintShapes: { shape: Shape; role: Role; name: string }[] = [];
  for (const shape of drawing.shapes) {
    const role = roles[shape.layer] ?? "ignore";
    if (role === "ignore" || role === "names" || role === "furniture") continue;
    // A shape belongs to the part when most of it is there.
    const hits = shape.points.filter((p) => inside(crop, p)).length;
    if (hits < shape.points.length * 0.5) continue;
    if (role === "walls" && !isSwing(shape, scale)) wallShapes.push(shape);
    else hintShapes.push({ shape, role, name: drawing.layers[shape.layer]!.name });
  }

  const raw = wallShapes.map((s) => ({
    points: s.points.map(toMetres),
    closed: s.closed,
    filled: s.filled,
  }));
  const loose = raw.flatMap(({ points, closed }): Line[] =>
    [...edges(points)].slice(0, closed ? undefined : -1).map(([a, b]) => [a, b]),
  );
  const turned = mainDirection(loose);
  const straight = (p: Point): Point => (turned === 0 ? p : rotate(p, -turned));
  const lines = loose.map(([a, b]): Line => [straight(a), straight(b)]);
  const hints = hintShapes.map(({ shape, role, name }): Hint => {
    const points = shape.points.map((p) => straight(toMetres(p)));
    return {
      role,
      name,
      points,
      closed: shape.closed,
      arc: shape.arc && {
        ...shape.arc,
        center: straight(toMetres(shape.arc.center)),
        radius: shape.arc.radius * scale,
      },
    };
  });

  // Outlines tell for sure where the inside of a wall is.
  const outlines = raw.filter((r) => r.closed && r.points.length > 2);
  const closedLength = outlines.reduce((sum, r) => sum + length(r.points), 0);
  const allLength = loose.reduce((sum, [a, b]) => sum + distance(a, b), 0);
  const bodies =
    closedLength > allLength * 0.7
      ? new Bodies(outlines.map((r) => ({ ...r, points: r.points.map(straight) })))
      : null;

  // Windows are often on the same layer as the walls: single lines between closed areas.
  if (bodies) {
    for (const { points, closed } of raw) {
      if (closed || points.length > 12) continue;
      hints.push({ role: "other", name: "", points: points.map(straight), closed, arc: null });
    }
  }

  let mode: "double" | "single" = options.walls === "single" ? "single" : "double";
  let found = mode === "double" ? doubleWalls(lines, hints, bodies) : singleWalls(lines, hints);
  if ((options.walls ?? "auto") === "auto") {
    const paired = found.chains.reduce((sum, c) => sum + c.solid, 0);
    // Two lines per wall: most of the length should have found a partner.
    if (paired * 2 < allLength * 0.35) {
      const single = singleWalls(lines, hints);
      if (single.chains.reduce((sum, c) => sum + c.solid, 0) > paired) {
        mode = "single";
        found = single;
      }
    }
  }

  const { chains, pillars } = withoutStubs(found.chains);
  const gaps = withoutTwins([
    ...found.gaps,
    ...closeEnds(chains, hints, found.openParts, found.used),
  ]);
  addLoneOpenings(chains, hints, [...found.openParts.keys()], found.used);
  joinEnds(chains);
  const written = drawing.texts
    .filter((t) => (roles[t.layer] ?? "ignore") !== "ignore" && inside(crop, t.at))
    .map((t) => ({
      role: roles[t.layer]!,
      text: t.text,
      at: straight(toMetres(t.at)),
      height: t.height * scale,
    }));
  const texts = written.filter((t) => t.role !== "furniture");
  const { floor, notes } = toFloor(chains, gaps, texts, options.areas ?? [], pillars);
  const { furniture, unsure } = options.furniture
    ? findFurniture({
        ...furnitureShapes(drawing, options, crop, (p) => straight(toMetres(p)), turned),
        texts: written,
        floor,
      })
    : { furniture: [], unsure: [] };
  return {
    floor: { ...floor, furniture },
    notes: {
      ...notes,
      guesses: furniture.flatMap(({ id, type }) => (unsure.includes(id) ? [{ id, type }] : [])),
    },
    origin,
    turned,
    mode,
  };
}

/** Blocks with a telling name stay together. Everything else is just lines. */
function furnitureShapes(
  drawing: Drawing,
  { roles, metresPerUnit }: DetectOptions,
  crop: Bounds,
  place: (p: Point) => Point,
  turned: number,
): Pick<FurnitureInput, "parts" | "symbols"> {
  const parts: Part[] = [];
  const blocks = new Map<number, Part[]>();
  for (const shape of drawing.shapes) {
    const role = roles[shape.layer] ?? "ignore";
    if (role !== "furniture" && role !== "other") continue;
    const hits = shape.points.filter((p) => inside(crop, p)).length;
    if (hits < shape.points.length * 0.5) continue;
    if (role === "other" && isSwing(shape, metresPerUnit)) continue;
    const points = shape.points.map(place);
    const meets = points.length > 3 && distance(points[0]!, points[points.length - 1]!) < 0.004;
    const part: Part = {
      points: meets && !shape.closed ? points.slice(0, -1) : points,
      closed: shape.closed || meets,
      layer: shape.layer,
      vague: role === "other",
    };
    const block = role === "furniture" ? shape.symbol : undefined;
    if (block === undefined) parts.push(part);
    else blocks.set(block, [...(blocks.get(block) ?? []), part]);
  }
  return {
    parts,
    symbols: [...blocks].map(([i, list]) => {
      const { name, angle } = drawing.symbols[i]!;
      return { name, angle: angle - turned, parts: list };
    }),
  };
}

/** The same gap is seen from both of its sides. */
const withoutTwins = (gaps: readonly OpenGap[]): OpenGap[] =>
  gaps.filter(
    (g, i) => !gaps.slice(0, i).some((h) => distance(middle(g.a, g.b), middle(h.a, h.b)) < 0.1),
  );

const length = (points: readonly Point[]): number =>
  [...edges(points)].reduce((sum, [a, b]) => sum + distance(a, b), 0);

interface Found {
  readonly chains: Chain[];
  readonly gaps: OpenGap[];
  /** For looking at gaps again when the walls are known. */
  readonly openParts: ReadonlyMap<Frame, OpenParts>;
  /** Door swings that have their door. */
  readonly used: Set<Hint>;
}

function doubleWalls(lines: readonly Line[], hints: readonly Hint[], bodies: Bodies | null): Found {
  const chains: Chain[] = [];
  const gaps: OpenGap[] = [];
  const openParts = new Map<Frame, OpenParts>();
  const used = new Set<Hint>();
  const groups = groupLines(lines).map((group) => ({ group, strips: findStrips(group, bodies) }));
  for (const { group, strips } of groups) {
    const { frame } = group;
    // Walls in other directions, as boxes in this one.
    const others = groups.flatMap((g) =>
      g.group === group ? [] : g.strips.map((s) => stripBox(s, g.group.frame, frame)),
    );
    const test: OpenParts = (gap) => openPartsOf(gap, group, others, bodies);
    openParts.set(frame, test);
    const result = buildChains(strips, frame, hints, test, used);
    chains.push(...result.chains);
    gaps.push(...result.gaps);
  }
  return { chains, gaps, openParts, used };
}

interface Box {
  readonly from: number;
  readonly to: number;
  readonly low: number;
  readonly high: number;
}

function stripBox(s: Strip, own: Frame, frame: Frame): Box {
  const corners = [
    [s.from, s.low],
    [s.to, s.low],
    [s.to, s.high],
    [s.from, s.high],
  ].map(([u, v]) => toFrame(frame, fromFrame(own, u!, v!)));
  const us = corners.map((p) => p[0]);
  const vs = corners.map((p) => p[1]);
  return {
    from: Math.min(...us),
    to: Math.max(...us),
    low: Math.min(...vs),
    high: Math.max(...vs),
  };
}

/**
 * Where another wall meets this one, a line is interrupted, but there is no opening.
 * Looks at the gap piece by piece, because a door can be right next to such a place.
 */
function openPartsOf(
  gap: Gap,
  { tracks, frame }: DirectionGroup,
  others: readonly Box[],
  bodies: Bodies | null,
): Gap[] {
  const stops = [
    gap.from,
    gap.to,
    ...tracks.flatMap((t) => [t.from, t.to]),
    ...others.flatMap((b) => (b.to - b.from <= MAX_THICKNESS ? [b.from, b.to] : [])),
  ]
    .filter((u) => u >= gap.from && u <= gap.to)
    .sort((p, q) => p - q);
  const middle = (gap.low + gap.high) / 2;
  const isSolid = (from: number, to: number): boolean => {
    if (bodies) return bodies.has(fromFrame(frame, (from + to) / 2, middle));
    // One face of the wall goes on without a break.
    const face = tracks.some(
      (t) =>
        t.from <= from + 0.01 &&
        t.to >= to - 0.01 &&
        (Math.abs(t.v - gap.low) < 0.012 || Math.abs(t.v - gap.high) < 0.012),
    );
    if (face) return true;
    // A crossing wall is there, on one side or on both.
    return (
      to - from <= MAX_THICKNESS &&
      others.some(
        (b) =>
          b.from <= from + 0.015 &&
          b.to >= to - 0.015 &&
          b.to - b.from <= MAX_THICKNESS &&
          b.low < gap.high + 0.02 &&
          b.high > gap.low - 0.02 &&
          // Both sides of a small window look like a short, thick wall. A real one sticks out.
          (b.low < gap.low - 0.05 || b.high > gap.high + 0.05),
      )
    );
  };
  const open: { from: number; to: number }[] = [];
  for (let i = 0; i + 1 < stops.length; i++) {
    const from = stops[i]!;
    const to = stops[i + 1]!;
    if (to - from < 0.002 || isSolid(from, to)) continue;
    const last = open[open.length - 1];
    if (last && from - last.to < 0.02) last.to = to;
    else open.push({ from, to });
  }
  return open.map((part) => ({ ...part, low: gap.low, high: gap.high }));
}

/** Every line is the middle of a wall. */
function singleWalls(lines: readonly Line[], hints: readonly Hint[]): Found {
  const chains: Chain[] = [];
  const gaps: OpenGap[] = [];
  const openParts = new Map<Frame, OpenParts>();
  const used = new Set<Hint>();
  const half = SINGLE_THICKNESS / 2;
  for (const { frame, tracks } of groupLines(lines)) {
    openParts.set(frame, (gap) => [gap]);
    const strips = tracks
      .filter((t) => t.to - t.from > 0.05)
      .map((t) => ({ from: t.from, to: t.to, low: t.v - half, high: t.v + half, inner: 0 }));
    const result = buildChains(strips, frame, hints, (gap) => [gap], used);
    chains.push(...result.chains);
    gaps.push(...result.gaps);
  }
  return { chains, gaps, openParts, used };
}

function toFloor(
  chains: readonly Chain[],
  openGaps: readonly OpenGap[],
  texts: readonly PlacedText[],
  areas: readonly { readonly area_id: string; readonly name: string }[],
  pillars: number,
): Pick<Detected, "floor" | "notes"> {
  const walls: Wall[] = [];
  const openings: Opening[] = [];
  const unsure: string[] = [];
  for (const c of chains) {
    if (c.to - c.from < 0.05) continue;
    const id = `w${walls.length + 1}`;
    walls.push({
      id,
      a: roundPoint(fromFrame(c.frame, c.from, c.v)),
      b: roundPoint(fromFrame(c.frame, c.to, c.v)),
      thickness: roundThickness(c.thickness),
      height: null,
      color: null,
      material: null,
      turn: 0,
    });
    for (const o of c.openings) {
      const { type, hinge, swing, sure } = o.finding;
      const opening: Opening = {
        id: `o${openings.length + 1}`,
        wall_id: id,
        offset: roundMm((o.from + o.to) / 2 - c.from),
        type,
        ...OPENING_DEFAULTS[type],
        width: roundMm(o.to - o.from),
        hinge: hinge === "low" ? "left" : "right",
        swing: swing === 1 ? "in" : "out",
        wings: [],
        contact_entity: null,
        cover_entity: null,
        lock_entity: null,
        seen_by: null,
      };
      openings.push(opening);
      if (!sure) unsure.push(opening.id);
    }
  }
  let floor: Floor = normalizeFloor({
    ...emptyFloor("floor1", ""),
    background: EMPTY_BACKGROUND,
    walls,
    openings,
  });

  const { rooms: faces, small } = findFaces(floor.walls);
  const rooms = faces.map((points, i) => {
    const name = namesInside(points, texts)[0] ?? "";
    return {
      id: `r${i + 1}`,
      name,
      name_at: null,
      area_id: name ? matchArea(name, areas) : null,
      points,
      floor_material: "wood" as const,
      floor_color: null,
      floor_turn: 0,
      wall_material: "paint" as const,
      wall_color: null,
      wall_turn: 0,
      sensors: {},
      seen_by: null,
    };
  });
  floor = { ...floor, rooms };
  return {
    floor,
    notes: {
      texts: texts.filter((t) => isRoomName(t.text)),
      gaps: openGaps,
      unsure,
      guesses: [],
      skipped: { small: small.length, pillars },
    },
  };
}
