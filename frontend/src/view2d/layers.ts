/** Draws a floor as SVG. One unit is one metre; the group around it does the scaling. */
import { ATTIC_LADDER } from "../core/furniture/hatch.ts";
import { isCloth } from "../core/furniture/rolled.ts";
import { nothing, svg, type SVGTemplateResult, type TemplateResult } from "lit";
import { mdiLock, mdiLockOpenVariant } from "@mdi/js";
import { darken, lighten, luminance, mixRgb, parseHex, toHex } from "../core/colors.ts";
import {
  openingState,
  wingsOpen,
  pieceDoorState,
  type OpeningState,
  type States,
} from "../core/device-state.ts";
import {
  doorLeafEnd,
  lockPlace,
  type FloorGeometry,
  type OpeningGeometry,
} from "../core/floor-geometry.ts";
import { roomKey } from "../core/energy.ts";
import { isGate, isRun } from "../core/fences.ts";
import { furnitureParts, type Part, type Tone } from "../core/furniture.ts";
import { robotMiddle, robotParts, travelKind } from "../core/travel.ts";
import { sharedArea } from "../core/geometry/cut.ts";
import { rectangle, signedArea } from "../core/geometry/polygon.ts";
import { wallSlice } from "../core/geometry/walls.ts";
import { wingShapes, type WingShape } from "../core/wings.ts";
import { add, along, cross, distance, scale, sub } from "../core/geometry/vec.ts";
import { fades, type Lamp } from "../core/lamps.ts";
import type { PieceGlow } from "../core/piece-buttons.ts";
import { doorOutline, doorsOf, sensorDoors, stillParts } from "../core/piece-doors.ts";
import type { Sight } from "../core/sights.ts";
import type { Daylight } from "../core/sun.ts";
import { cellColor, wrapped, type Finish } from "../core/surfaces.ts";
import { pieceColor, type Paint } from "../core/themes.ts";
import type { Furniture, Point, WallMaterial, WingKind } from "../core/types.ts";
import type { QuarterTurn } from "../core/view.ts";
import type { RoomTints } from "../view/plan-view.ts";

const n = (v: number): string => String(Math.round(v * 1000) / 1000);
const xy = (p: Point): string => `${n(p[0])} ${n(p[1])}`;
export const pathOf = (points: readonly Point[]): string =>
  points.length ? `M${points.map(xy).join("L")}Z` : "";
const line = (a: Point, b: Point): string => `M${xy(a)}L${xy(b)}`;

// ---------------------------------------------------------------------------------------
// Floors

const groundFinishes = (geometry: FloorGeometry, paint: Paint): Finish[] =>
  geometry.grounds.map(({ ground }, i) =>
    paint.ground(ground.material, ground.color, i, ground.turn),
  );

/** The finish of a room as it is on the screen. */
const finishOf = (geometry: FloorGeometry, paint: Paint): Finish[] =>
  geometry.rooms.map(({ room }, i) =>
    paint.floor(room.floor_material, room.floor_color, i, room.floor_turn),
  );

/** All cells of one colour in one path, so that a pattern is only a few elements. */
export function renderPattern(finish: Finish, paint: Paint): SVGTemplateResult {
  const { pattern, line: joint, base } = finish;
  if (!pattern) return svg``;
  const { w, h, turn, spread } = pattern;
  const shades = new Map<string, string>();
  for (const cell of wrapped(pattern)) {
    // Paper is calmer than a real floor.
    const color = paint.paperFloor(
      cellColor(finish, { ...cell, tone: Math.round(cell.tone * 2) / 3 }),
    );
    shades.set(color, (shades.get(color) ?? "") + pathOf(cell.points));
  }
  const marks = pattern.specks.filter((_, i) => i % 5 === 0);
  const dots = [-1, 1].map((sign) =>
    marks
      .filter((m) => Math.sign(m.tone) === sign)
      .map(({ at: [x, y], size }) => `M${n(x)} ${n(y)}h${n(size)}v${n(size)}h${n(-size)}Z`)
      .join(""),
  );
  return svg`<pattern id="floor-${finish.key}" patternUnits="userSpaceOnUse"
    width=${n(w)} height=${n(h)} patternTransform=${turn ? `rotate(${turn})` : nothing}>
    <rect class="cell" width=${n(w)} height=${n(h)} fill=${paint.paperFloor(base)} />
    ${[...shades].map(([color, d]) =>
      pattern.joint
        ? svg`<path class="cell joint" d=${d} fill=${color} stroke=${paint.paperFloor(joint)}
            stroke-width=${n(Math.max(0.01, pattern.joint * 1.3))} />`
        : svg`<path class="cell" d=${d} fill=${color} />`,
    )}
    ${dots.map((d, i) =>
      d
        ? svg`<path class="cell" d=${d}
            fill=${paint.paperFloor((i ? lighten : darken)(base, spread * 0.8))} />`
        : nothing,
    )}
  </pattern>`;
}

/** @param below what one sees through holes */
export function renderPatterns(
  geometry: FloorGeometry,
  paint: Paint,
  below: FloorGeometry | null = null,
): SVGTemplateResult {
  const all = [
    ...groundFinishes(geometry, paint),
    ...finishOf(geometry, paint),
    ...(below ? finishOf(below, paint) : []),
  ];
  const finishes = new Map(all.map((f) => [f.key, f]));
  return svg`${[...finishes.values()].map((f) => (f.pattern ? renderPattern(f, paint) : nothing))}`;
}

const fillOf = (finish: Finish, paint: Paint): string =>
  finish.pattern ? `url(#floor-${finish.key})` : paint.paperFloor(finish.base);

/** Lawn, terrace and paths. */
export function renderGrounds(
  geometry: FloorGeometry,
  paint: Paint,
  selected: string | null,
): SVGTemplateResult {
  const finishes = groundFinishes(geometry, paint);
  return svg`<g class="grounds">
    ${geometry.grounds.map(({ ground }, i) => {
      const finish = finishes[i]!;
      return svg`<path d=${pathOf(ground.points)} fill=${fillOf(finish, paint)}
        stroke=${paint.ink?.pieces ?? paint.paperFloor(darken(finish.base, 0.22))} />`;
    })}
    ${geometry.grounds.map(({ ground }) =>
      ground.id === selected
        ? svg`<path class="selected-room" d=${pathOf(ground.points)} />`
        : nothing,
    )}
  </g>`;
}

/** Outside only, where there is something that a shadow can fall on. */
export function renderShadows(
  geometry: FloorGeometry,
  shapes: readonly (readonly Point[])[],
  { sun }: Daylight,
): SVGTemplateResult | typeof nothing {
  const { grounds } = geometry;
  if (shapes.length === 0 || grounds.length === 0) return nothing;
  return svg`<g class="shadows" opacity=${n(0.26 * sun)}>
    <clipPath id="outside"><path d=${grounds.map((g) => pathOf(g.ground.points)).join("")} /></clipPath>
    <path clip-path="url(#outside)" d=${shapes.map(clockwise).join("")} />
  </g>`;
}

/** Shapes that lie on top of each other must not cut holes into each other. */
const clockwise = (points: readonly Point[]): string =>
  pathOf(signedArea(points) < 0 ? [...points].reverse() : points);

export const renderSnow = ({ grounds }: FloorGeometry): SVGTemplateResult =>
  svg`<path class="snow" d=${grounds.map((g) => clockwise(g.ground.points)).join("")} />`;

export const renderSunshine = (
  patches: readonly (readonly Point[])[],
  { sun, color }: Daylight,
): SVGTemplateResult | typeof nothing =>
  patches.length > 0
    ? svg`<path class="sunshine" d=${patches.map(clockwise).join("")} opacity=${n(0.42 * sun)}
        fill=${toHex(mixRgb(color, [255, 226, 130], 0.45))} />`
    : nothing;

export function renderRooms(
  geometry: FloorGeometry,
  paint: Paint,
  selected: string | null,
): SVGTemplateResult {
  const finishes = finishOf(geometry, paint);
  const { floor } = geometry;
  const outside = hasFinish(floor.outside_material, floor.outside_color);
  // The colour of a wall is a band at its foot. The inner half is under the wall.
  const band = (d: string, material: WallMaterial, color: string | null): SVGTemplateResult =>
    svg`<path class="finish" d=${d} stroke=${paint.paperPiece(paint.wall(material, color).base)} />`;
  return svg`<g class="rooms">
    ${
      outside
        ? band(
            geometry.walls.map((w) => pathOf(w.outline)).join(""),
            floor.outside_material,
            floor.outside_color,
          )
        : nothing
    }
    ${geometry.rooms.map(
      ({ room }, i) => svg`<path d=${pathOf(room.points)} fill=${fillOf(finishes[i]!, paint)} />`,
    )}
    ${geometry.rooms.map(({ room, inner }) =>
      hasFinish(room.wall_material, room.wall_color)
        ? band(pathOf(inner), room.wall_material, room.wall_color)
        : nothing,
    )}
    ${geometry.walls.map(({ wall, outline }) =>
      wall.color || wall.material
        ? band(pathOf(outline), wall.material ?? "paint", wall.color)
        : nothing,
    )}
    ${geometry.rooms.map(({ room, inner }) =>
      room.id === selected ? svg`<path class="selected-room" d=${pathOf(inner)} />` : nothing,
    )}
  </g>`;
}

/** Hatched, because there is no colour that does not look like a value. */
const HATCH = 0.24;
export const renderHatch = (paint: Paint): SVGTemplateResult =>
  svg`<pattern
    id="no-value"
    width=${HATCH}
    height=${HATCH}
    patternUnits="userSpaceOnUse"
    patternTransform="rotate(45)"
  >
    <rect width=${HATCH} height=${HATCH} fill=${paint.dark ? "#23262b" : "#f4f5f6"} />
    <rect width=${HATCH / 4} height=${HATCH} fill=${paint.dark ? "#3b4048" : "#d3d7dc"} />
  </pattern>`;

/** A heat map: one colour for each room, on top of its floor and below the furniture. */
export const renderTints = (
  { floor, rooms }: FloorGeometry,
  tints: RoomTints,
  selected: string | null,
): SVGTemplateResult =>
  svg`<g class="tints">
    ${rooms.map(({ room }) => {
      const color = tints.get(roomKey(floor.id, room.id)) ?? "url(#no-value)";
      return svg`<path data-tint=${room.id} d=${pathOf(room.points)} fill=${color} />`;
    })}
    ${rooms.map(({ room, inner }) =>
      room.id === selected ? svg`<path class="selected-room" d=${pathOf(inner)} />` : nothing,
    )}
  </g>`;

/** One looks through a hole to the floor below, which is a little darker. */
export function renderHoles(
  { floor }: FloorGeometry,
  below: FloorGeometry | null,
  paint: Paint,
): SVGTemplateResult | typeof nothing {
  const { holes } = floor;
  if (holes.length === 0) return nothing;
  const isBelow = (outline: readonly Point[]): boolean =>
    holes.some((h) => sharedArea(outline, h.points) > 0.001);
  const d = holes.map((h) => pathOf(h.points)).join("");
  const finishes = below ? finishOf(below, paint) : [];
  const seen = below && {
    ...below,
    floor: {
      ...below.floor,
      furniture: below.floor.furniture.filter((f) =>
        isBelow(rectangle([f.x, f.y], f.w, f.d, f.rotation)),
      ),
    },
  };
  return svg`<g class="holes">
    <clipPath id="holes"><path d=${d} /></clipPath>
    <g clip-path="url(#holes)">
      <path class="void" d=${d} />
      ${seen?.rooms.map(({ room }, i) =>
        isBelow(room.points)
          ? svg`<path d=${pathOf(room.points)} fill=${fillOf(finishes[i]!, paint)} />`
          : nothing,
      )}
      ${seen ? svg`${renderFurniture(seen, paint)}${renderWalls(seen, paint)}` : nothing}
      <path class="deep" d=${d} />
    </g>
    <path class="hole-edge" d=${d} />
  </g>`;
}

const hasFinish = (material: WallMaterial, color: string | null): boolean =>
  color !== null || material !== "paint";

// ---------------------------------------------------------------------------------------
// Walls

export function renderWalls(geometry: FloorGeometry, paint: Paint): SVGTemplateResult {
  // One path for all walls: no hairlines between pieces, and little work for the browser.
  const pieces = geometry.walls.flatMap((w) =>
    w.pieces.flatMap((p) => (p.z0 === 0 && p.z1 >= w.height - 1e-6 ? [pathOf(p.outline)] : [])),
  );
  const d = [...pieces, ...geometry.joints.map(pathOf)].join("");
  return svg`${
    paint.glow
      ? [
          [18, 0.1],
          [9, 0.2],
          [4, 0.4],
        ].map(
          ([width, opacity]) => svg`<path class="wall-glow" d=${d} stroke=${paint.glow}
            stroke-width=${width} stroke-opacity=${opacity} />`,
        )
      : nothing
  }<path class="walls" d=${d} />`;
}

// ---------------------------------------------------------------------------------------
// Furniture

/** How well one sees the pieces that hang above others. */
const HANGING = 0.4;

function renderPart(part: Part, f: Furniture, paint: Paint, hangs: boolean): SVGTemplateResult {
  const fill = paint.paperPiece(pieceColor(paint, part, f));
  const opacity = part.tone === "glass" ? 0.45 : part.clear && !hangs ? 0.5 : 1;
  const edge = paint.ink?.pieces ?? darken(fill, paint.dark ? 0.35 : 0.22);
  const turn = part.turn ? `rotate(${n(part.turn)} ${n(part.x)} ${n(part.y)})` : nothing;
  if (part.outline) {
    const [x, y] = [part.x, part.y];
    return svg`<path d=${pathOf(part.outline.map((p): Point => [p[0] + x, p[1] + y]))}
      fill=${fill} fill-opacity=${opacity} stroke=${edge} />`;
  }
  // Bowls are wider at the top, and cones at the bottom. From above one sees the wider end.
  const size = part.shape === "cylinder" ? Math.max(1, part.taper) : 1;
  if (part.shape === "box" && part.taper !== 1) {
    // The edges of the roof of a tent.
    const [x, y] = [part.w / 2, part.d / 2];
    const [u, v] = [x * part.taper, y * part.taper];
    const ridges = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i, j]) => `M${n(i! * x)} ${n(j! * y)}L${n(i! * u)} ${n(j! * v)}`);
    const top = part.taper > 0.02 ? `M${n(-u)} ${n(-v)}H${n(u)}V${n(v)}H${n(-u)}Z` : "";
    return svg`<path transform="translate(${n(part.x)} ${n(part.y)}) rotate(${n(part.turn)})"
      d="M${n(-x)} ${n(-y)}H${n(x)}V${n(y)}H${n(-x)}Z${ridges.join("")}${top}"
      fill=${fill} fill-opacity=${opacity} stroke=${edge} />`;
  }
  return part.shape === "box"
    ? svg`<rect x=${n(part.x - part.w / 2)} y=${n(part.y - part.d / 2)}
        width=${n(part.w)} height=${n(part.d)} rx=${n(part.r)} transform=${turn}
        fill=${fill} fill-opacity=${opacity} stroke=${edge} />`
    : svg`<ellipse cx=${n(part.x)} cy=${n(part.y)} transform=${turn}
        rx=${n((part.w / 2) * size)} ry=${n((part.d / 2) * size)}
        fill=${fill} fill-opacity=${opacity} stroke=${edge} />`;
}

const topOf = (p: Part): number => p.z + p.h + p.rise;

/** An awning with a drive is drawn as far out as it is, and an attic hatch when it is open. */
const paperParts = (f: Furniture): readonly Part[] =>
  f.type === ATTIC_LADDER && f.door_entities.some(Boolean)
    ? furnitureParts({ ...f, out: 0, door_entities: [] })
    : stillParts(f, ["roll", "fold"]);

export function renderPiece(
  f: Furniture,
  paint: Paint,
  shown: readonly Part[] = paperParts(f),
): SVGTemplateResult {
  const parts = [...shown].sort((a, b) => topOf(a) - topOf(b));
  // One looks through what hangs on the wall, to see the counter below it.
  const hangs = parts.every((p) => f.z + p.z > 1);
  return svg`<g opacity=${hangs ? HANGING : nothing}
    transform="translate(${n(f.x)} ${n(f.y)}) rotate(${n(f.rotation)})">
    ${isRun(f) && !paint.dark ? renderRunLine(f, parts, paint) : nothing}
    ${parts.map((p) => renderPart(p, f, paint, hangs))}
    ${isRun(f) && paint.dark && f.d < 0.25 ? renderRunLine(f, parts, paint) : nothing}
    ${f.type === "stairs" ? renderStairArrow(f) : nothing}
    ${isGate(f) ? renderGateSwing(parts) : nothing}
  </g>`;
}

/** A fence is only some centimetres thin. This line has the same width at every zoom. */
function renderRunLine(f: Furniture, parts: readonly Part[], paint: Paint): SVGTemplateResult {
  const tones = new Map<Tone, number>();
  for (const { tone } of parts) tones.set(tone, (tones.get(tone) ?? 0) + 1);
  const [tone] = [...tones].reduce((best, next) => (next[1] > best[1] ? next : best));
  const color = paint.paperPiece(paint.piece(tone, f.color, f.wood_color));
  // In the dark, the line is on top and light enough to stand out from the lawn. A hedge needs none.
  const line = paint.dark
    ? lighten(color, Math.max(0.3, 0.9 - luminance(parseHex(color))))
    : darken(color, 0.25);
  return svg`<path class="run" d="M${n(-f.w / 2)} 0H${n(f.w / 2)}"
    stroke=${paint.ink?.pieces ?? line} />`;
}

/** Where a gate swings, like the doors of the house. */
function renderGateSwing(parts: readonly Part[]): SVGTemplateResult {
  const d = doorsOf(parts).flatMap(({ kind, parts: [leaf] }) => {
    if (!leaf || (kind !== "left" && kind !== "right")) return [];
    const side = kind === "left" ? -1 : 1;
    const [hinge, tip] = [leaf.x + (side * leaf.w) / 2, leaf.x - (side * leaf.w) / 2];
    return `M${n(hinge)} 0V${n(leaf.w)}A${n(leaf.w)} ${n(leaf.w)} 0 0 ${side < 0 ? 0 : 1} ${n(tip)} 0`;
  });
  return d.length > 0 ? svg`<path class="gate-swing" d=${d.join("")} />` : svg``;
}

/** Points up, like on a paper plan. */
function renderStairArrow({ w, d }: Furniture): SVGTemplateResult {
  const top = -d / 2 + 0.2;
  const head = Math.min(0.14, w * 0.2);
  return svg`<path class="stair-arrow"
    d="M0 ${n(d / 2 - 0.2)}V${n(top)}M${n(-head)} ${n(top + head)}L0 ${n(top)}L${n(head)} ${n(top + head)}" />`;
}

/** Rugs lie under everything else, then low pieces, then high ones. */
export function renderFurniture(
  geometry: FloorGeometry,
  paint: Paint,
  /** What is somewhere else: a car that is away, or a robot that drives. */
  hasLeft?: (f: Furniture) => boolean,
): SVGTemplateResult {
  const top = (f: Furniture): number => f.z + f.h;
  const pieces = [...geometry.floor.furniture].sort((a, b) => Math.sign(top(a) - top(b)));
  return svg`<g class="furniture">
    ${pieces.map((f) => {
      if (!hasLeft?.(f)) return renderPiece(f, paint);
      // Where a car usually stands, one still sees that it belongs there.
      return travelKind(f.type) === "vehicle"
        ? svg`<g class="away">${renderPiece(f, paint)}</g>`
        : renderPiece(f, paint, robotParts(f).still);
    })}
  </g>`;
}

/** Robots that are not at their dock. The view puts them where they are. */
export function renderRobots(
  robots: readonly (readonly [key: string, piece: Furniture])[],
  paint: Paint,
): SVGTemplateResult {
  return svg`<g class="furniture">
    ${robots.map(([key, f]) => {
      const [x, y] = robotMiddle(f);
      return svg`<g data-robot=${key}><g transform="translate(${n(-x)} ${n(-y)})">
        ${robotParts(f).robot.map((p) => renderPart(p, f, paint, false))}
      </g></g>`;
    })}
  </g>`;
}

/** Doors, drawers and lids that a sensor reports as open. */
export function renderPieceDoors(
  geometry: FloorGeometry,
  states: States | null,
  paint: Paint,
): SVGTemplateResult {
  return svg`<g class="piece-doors">
    ${sensorDoors(geometry.floor).map((at) => {
      const { piece, door } = at;
      const { open, problem } = pieceDoorState(at, states);
      if (open < 0.02 && !problem) return nothing;
      const [x, y, turn] = [piece.x, piece.y, piece.rotation].map(n);
      const place = `translate(${x} ${y}) rotate(${turn})`;
      if (door.kind === "hatch" && !problem) {
        const [lid, ...ladder] = door.parts;
        const d = pathOf(doorOutline({ ...door, parts: [lid!] }, piece.d, open));
        return svg`<path class="open" transform=${place} d=${d} />
          ${open > 0.5 ? renderPiece(piece, paint, ladder) : nothing}`;
      }
      const d = pathOf(doorOutline(door, piece.d, open));
      if (!isCloth(door.kind) || problem) {
        return svg`<path class=${problem ? "problem" : "open"} transform=${place} d=${d} />`;
      }
      const cloth = paint.paperPiece(pieceColor(paint, door.parts[0]!, piece));
      return svg`<path class="cloth" transform=${place} d=${d}
        style="fill:${cloth};stroke:${darken(cloth, 0.3)}" />`;
    })}
  </g>`;
}

// ---------------------------------------------------------------------------------------
// Light

export function renderGlows(
  lamps: readonly Lamp[],
  { dark, lamps: power }: Paint,
): SVGTemplateResult {
  return svg`<g class=${dark ? "glows dark" : "glows"}>
    ${lamps.map((lamp) => {
      const { device, glow, radius, area } = lamp;
      // One always sees the floor and the furniture below the light, also when it is strong.
      const most = Math.min(0.75, (dark ? 0.66 : 0.6) * power) / Math.max(1, lamp.power) ** 0.2;
      const shown = toHex(glow);
      return svg`
        <radialGradient id="lamp-${device.id}" gradientUnits="userSpaceOnUse"
          cx=${n(device.x)} cy=${n(device.y)} r=${radius}>
          ${fades(lamp, "flat").map(
            ([offset, k]) =>
              svg`<stop offset=${offset} stop-color=${shown} stop-opacity=${n(k * most)} />`,
          )}
        </radialGradient>
        <path d=${pathOf(area)} fill="url(#lamp-${device.id})" />`;
    })}
  </g>`;
}

/** The same on all sides, also around a long strip. */
const haloOf = ({ w, d }: Part): number => Math.min(0.26, Math.max(0.06, Math.min(w, d) * 0.5));

/** Lamps that are on, and a line around other furniture that is switched on. */
export function renderPieceGlows(glows: readonly PieceGlow[]): SVGTemplateResult {
  return svg`<g class="piece-glows">
    ${glows.map(({ piece: f, parts, color, isRim }) => {
      const [halo, fill] = [toHex(color), toHex(mixRgb(color, [255, 255, 255], 0.4))];
      const shape = (p: Part, more: number, style: string): SVGTemplateResult => {
        const [w, d] = [p.w + more, p.d + more];
        const turn = `rotate(${n(p.turn)} ${n(p.x)} ${n(p.y)})`;
        return p.shape === "box"
          ? svg`<rect x=${n(p.x - w / 2)} y=${n(p.y - d / 2)} width=${n(w)} height=${n(d)}
              rx=${n(p.r)} transform=${turn} style=${style} />`
          : svg`<ellipse cx=${n(p.x)} cy=${n(p.y)} rx=${n(w / 2)} ry=${n(d / 2)}
              transform=${turn} style=${style} />`;
      };
      return svg`<g transform="translate(${n(f.x)} ${n(f.y)}) rotate(${n(f.rotation)})">
        ${isRim ? nothing : parts.map((p) => shape(p, haloOf(p), `fill:${halo};fill-opacity:0.35`))}
        ${parts.map((p) => shape(p, 0, `fill:${isRim ? halo : fill};stroke:${halo}`))}
      </g>`;
    })}
  </g>`;
}

/** What cameras see. It fades with the distance. */
export function renderSights(sights: readonly Sight[]): SVGTemplateResult {
  return svg`<g class="sights">
    ${sights.map(({ device, camera, from, area, motion, blind }) => {
      const id = `sight-${device.id}`;
      return svg`<g class=${motion ? "motion" : blind ? "blind" : "sees"}>
        <radialGradient id=${id} gradientUnits="userSpaceOnUse"
          cx=${n(from[0])} cy=${n(from[1])} r=${n(camera.range)}>
          <stop offset="0" stop-opacity=${motion ? 0.55 : 0.34} />
          <stop offset="1" stop-opacity=${motion ? 0.14 : 0.06} />
        </radialGradient>
        <path d=${pathOf(area)} fill=${`url(#${id})`} />
      </g>`;
    })}
  </g>`;
}

// ---------------------------------------------------------------------------------------
// Doors and windows

export function renderOpenings(
  geometry: FloorGeometry,
  states: States | null,
  rotation: QuarterTurn,
): SVGTemplateResult {
  const { openings } = geometry;
  const all = openings.map((g) => ({ g, state: openingState(g.opening, states) }));
  // Locks come last: a window next to the door must not cover them.
  return svg`<g class="openings">
    ${all.map(({ g, state }) => renderOpening(g, state))}
  </g>
  <g class="locks">
    ${all.map(({ g, state: { locked } }) =>
      locked === null ? nothing : renderLock(lockPlace(g, openings), locked, rotation),
    )}
  </g>`;
}

function renderOpening(g: OpeningGeometry, state: OpeningState): SVGTemplateResult {
  const wings = wingShapes(g);
  if (wings.length > 1) return renderWings(g, wings, state);
  const open = state.open !== null && state.open > 0.02;
  const classes = ["opening", g.opening.type, open ? "open" : "", state.problem ? "problem" : ""];
  return svg`<g class=${classes.filter(Boolean).join(" ")}>
    ${symbol(g, state)}
    ${state.shade === null ? nothing : renderBlind(g, state.shade)}
    ${state.problem ? svg`<path class="problem-outline" d=${pathOf(g.outline)} />` : nothing}
  </g>`;
}

function symbol(g: OpeningGeometry, state: OpeningState): SVGTemplateResult | typeof nothing {
  switch (g.opening.type) {
    case "door":
      return renderDoor(g, state.open);
    case "window":
      return renderWindow(g, state.open);
    case "sliding_door":
      return renderSlidingDoor(g, state.open ?? 0);
    case "garage_door":
      return renderGarageDoor(g, state.open ?? 0);
    case "opening":
      return nothing;
  }
}

/** Every wing for itself, so that one sees which one is open. */
function renderWings(
  g: OpeningGeometry,
  wings: readonly WingShape[],
  state: OpeningState,
): SVGTemplateResult {
  const { type } = g.opening;
  const now = wingsOpen(state);
  const parts = wings.map((wing, i) => {
    const part = { ...g, ...wing, outline: wallSlice(g.wall, wing.from, wing.to) };
    const open = now[i] ?? null;
    const isOpen = open !== null && open > 0.02;
    return svg`<g class="opening ${type}${isOpen ? " open" : ""}">
      ${type === "door" && wing.kind !== "fixed" ? renderDoor(part, open) : renderWindow(part, open, wing.kind)}
    </g>`;
  });
  return svg`<g class="wings ${type}${state.problem ? " problem" : ""}">
    ${parts}
    ${state.shade === null ? nothing : renderBlind(g, state.shade)}
    ${state.problem ? svg`<path class="problem-outline" d=${pathOf(g.outline)} />` : nothing}
  </g>`;
}

/** Without a sensor a door is drawn open, like on a paper plan. */
function renderDoor(g: OpeningGeometry, open: number | null): SVGTemplateResult {
  const width = distance(g.hinge, g.latch);
  const end = doorLeafEnd(g, open === null ? 1 : open * 0.85);
  const wide = doorLeafEnd(g, 1);
  const turn = cross(sub(g.latch, g.hinge), sub(wide, g.hinge)) > 0 ? 1 : 0;
  return svg`
    <path class="threshold" d=${pathOf(g.outline)} />
    <path class="swing" d="M${xy(g.latch)}A${n(width)} ${n(width)} 0 0 ${turn} ${xy(wide)}" />
    <path class="leaf" d=${line(g.hinge, end)} />`;
}

/** A strip along the wall: `from` and `to` along it, `side` and `thick` across it. */
function strip(g: OpeningGeometry, from: number, to: number, side: number, thick: number): string {
  const { direction, normal, wall } = g.wall;
  const at = (offset: number, across: number): Point =>
    along(along(wall.a, direction, offset), normal, across);
  return pathOf([
    at(from, side - thick / 2),
    at(to, side - thick / 2),
    at(to, side + thick / 2),
    at(from, side + thick / 2),
  ]);
}

function renderWindow(
  g: OpeningGeometry,
  open: number | null,
  kind: WingKind = g.opening.hinge,
): SVGTemplateResult {
  const { thickness } = g.wall.wall;
  // Seen from above, a tilted window only leans a little into the room.
  const lean = scale(g.swing, 0.2 * (open ?? 0));
  const sash = !open
    ? null
    : kind === "tilt"
      ? line(add(g.hinge, lean), add(g.latch, lean))
      : line(g.hinge, doorLeafEnd(g, open * 0.4));
  return svg`
    <path class="frame" d=${strip(g, g.from, g.to, 0, thickness)} />
    <path class="pane" d=${strip(g, g.from, g.to, 0, Math.max(0.05, thickness * 0.28))} />
    ${sash ? svg`<path class="leaf" d=${sash} />` : nothing}`;
}

function renderSlidingDoor(g: OpeningGeometry, open: number): SVGTemplateResult {
  const { thickness } = g.wall.wall;
  const middle = (g.from + g.to) / 2;
  const half = (g.to - g.from) / 2 + 0.04;
  const panel = Math.max(0.045, thickness * 0.2);
  const shift = (half - 0.08) * open;
  const slides = g.opening.hinge === "left" ? -1 : 1;
  const fixed = slides < 0 ? g.from : g.to - half;
  const moving = (slides < 0 ? middle - 0.04 : g.from) + shift * slides;
  return svg`
    <path class="frame" d=${strip(g, g.from, g.to, 0, thickness)} />
    <path class="pane" d=${strip(g, fixed, fixed + half, -panel * 0.7, panel)} />
    <path class="pane moving" d=${strip(g, moving, moving + half, panel * 0.7, panel)} />`;
}

/** The door rolls up: the part that still closes the hole gets shorter from both sides. */
function renderGarageDoor(g: OpeningGeometry, open: number): SVGTemplateResult {
  const { thickness } = g.wall.wall;
  const inside = scale(g.swing, thickness * 1.2);
  const width = g.to - g.from;
  const shut = (width / 2) * (1 - open);
  return svg`
    <path class="threshold" d=${pathOf(g.outline)} />
    <path class="track" d=${`${line(g.hinge, add(g.hinge, inside))}${line(g.latch, add(g.latch, inside))}`} />
    <path class="panel" d=${`${strip(g, g.from, g.from + shut, 0, thickness * 0.45)}${strip(g, g.to - shut, g.to, 0, thickness * 0.45)}`} />`;
}

/** A blind covers the window as far as it is down. */
function renderBlind(g: OpeningGeometry, shade: number): SVGTemplateResult {
  const { thickness } = g.wall.wall;
  const down = (g.to - g.from) * (1 - shade);
  return svg`<path class="blind-case" d=${strip(g, g.from, g.to, 0, thickness * 0.62)} />
    ${down > 0.01 ? svg`<path class="blind" d=${strip(g, g.from, g.from + down, 0, thickness * 0.62)} />` : nothing}`;
}

function renderLock([x, y]: Point, locked: boolean, rotation: QuarterTurn): SVGTemplateResult {
  return svg`<g class=${locked ? "lock" : "lock unlocked"}
    transform="translate(${n(x)} ${n(y)}) rotate(${-rotation}) scale(0.0115)">
    <circle r="15" />
    <path transform="translate(-12 -12)" d=${locked ? mdiLock : mdiLockOpenVariant} />
  </g>`;
}

export type Layer = SVGTemplateResult | TemplateResult | typeof nothing;
