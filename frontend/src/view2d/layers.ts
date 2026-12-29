/** Draws a floor as SVG. One unit is one metre; the group around it does the scaling. */
import { nothing, svg, type SVGTemplateResult, type TemplateResult } from "lit";
import { mdiLock, mdiLockOpenVariant } from "@mdi/js";
import { FLOOR_COLORS, darken, toHex, toneColor } from "../core/colors.ts";
import { openingState, type OpeningState, type States } from "../core/device-state.ts";
import { doorLeafEnd, type FloorGeometry, type OpeningGeometry } from "../core/floor-geometry.ts";
import { furnitureParts, type Part } from "../core/furniture.ts";
import { add, along, cross, distance, scale, sub, unit } from "../core/geometry/vec.ts";
import type { Lamp } from "../core/lamps.ts";
import { FLOOR_MATERIALS, type FloorMaterial, type Furniture, type Point } from "../core/types.ts";
import type { QuarterTurn } from "../core/view.ts";

const n = (v: number): string => String(Math.round(v * 1000) / 1000);
const xy = (p: Point): string => `${n(p[0])} ${n(p[1])}`;
export const pathOf = (points: readonly Point[]): string =>
  points.length ? `M${points.map(xy).join("L")}Z` : "";
const line = (a: Point, b: Point): string => `M${xy(a)}L${xy(b)}`;

// ---------------------------------------------------------------------------------------
// Floors

/** Size of the repeated tile, and the joints in it. */
const PATTERNS: Partial<Record<FloorMaterial, { w: number; h: number; d: string }>> = {
  wood: { w: 1.8, h: 0.54, d: "M0 0H1.8M0 .18H1.8M0 .36H1.8M.5 0V.18M1.4 .18V.36M.95 .36V.54" },
  dark_wood: {
    w: 1.8,
    h: 0.54,
    d: "M0 0H1.8M0 .18H1.8M0 .36H1.8M.5 0V.18M1.4 .18V.36M.95 .36V.54",
  },
  tile: { w: 0.4, h: 0.4, d: "M0 0H.4M0 0V.4" },
  stone: { w: 1.2, h: 0.8, d: "M0 0H1.2M0 .4H1.2M.4 0V.4M1 .4V.8" },
  carpet: { w: 0.16, h: 0.16, d: "M.02 .04h.03M.1 .12h.03" },
  concrete: { w: 2.4, h: 2.4, d: "M0 0H2.4M0 0V2.4" },
  grass: { w: 0.5, h: 0.5, d: "M.1 .15l.03 -.08M.14 .15l.05 -.05M.35 .4l.03 -.08M.39 .4l.05 -.05" },
};

export function renderPatterns(dark: boolean): SVGTemplateResult {
  return svg`${FLOOR_MATERIALS.map((material) => {
    const pattern = PATTERNS[material];
    if (!pattern) return nothing;
    const { base, line: joint } = FLOOR_COLORS[material][dark ? "dark" : "light"];
    return svg`<pattern id="floor-${material}" patternUnits="userSpaceOnUse"
      width=${pattern.w} height=${pattern.h}>
      <rect width=${pattern.w} height=${pattern.h} fill=${base} />
      <path class="joint" d=${pattern.d} stroke=${joint} />
    </pattern>`;
  })}`;
}

export const floorFill = (material: FloorMaterial, dark: boolean): string =>
  PATTERNS[material]
    ? `url(#floor-${material})`
    : FLOOR_COLORS[material][dark ? "dark" : "light"].base;

export function renderRooms(
  geometry: FloorGeometry,
  dark: boolean,
  selected: string | null,
): SVGTemplateResult {
  return svg`<g class="rooms">
    ${geometry.rooms.map(
      ({ room }) => svg`<path d=${pathOf(room.points)}
        fill=${floorFill(room.floor_material, dark)} />`,
    )}
    ${geometry.rooms.map(({ room, inner }) =>
      room.id === selected ? svg`<path class="selected-room" d=${pathOf(inner)} />` : nothing,
    )}
  </g>`;
}

// ---------------------------------------------------------------------------------------
// Walls

export function renderWalls(geometry: FloorGeometry): SVGTemplateResult {
  // One path for all walls: no hairlines between pieces, and little work for the browser.
  const pieces = geometry.walls.flatMap((w) =>
    w.pieces.flatMap((p) => (p.z0 === 0 && p.z1 >= w.height - 1e-6 ? [pathOf(p.outline)] : [])),
  );
  return svg`<path class="walls" d=${[...pieces, ...geometry.joints.map(pathOf)].join("")} />`;
}

// ---------------------------------------------------------------------------------------
// Furniture

function renderPart(part: Part, color: string | null, dark: boolean): SVGTemplateResult {
  const tone = toneColor(part.tone, color);
  const fill = dark ? darken(tone, 0.38) : tone;
  const opacity = part.tone === "glass" ? 0.45 : 1;
  const edge = darken(fill, dark ? 0.35 : 0.22);
  return part.shape === "cylinder"
    ? svg`<ellipse cx=${n(part.x)} cy=${n(part.y)} rx=${n(part.w / 2)} ry=${n(part.d / 2)}
        fill=${fill} fill-opacity=${opacity} stroke=${edge} />`
    : svg`<rect x=${n(part.x - part.w / 2)} y=${n(part.y - part.d / 2)}
        width=${n(part.w)} height=${n(part.d)} rx=${n(part.r)}
        fill=${fill} fill-opacity=${opacity} stroke=${edge} />`;
}

export function renderPiece(f: Furniture, dark: boolean): SVGTemplateResult {
  const parts = furnitureParts(f).sort((a, b) => a.z + a.h - (b.z + b.h));
  return svg`<g transform="translate(${n(f.x)} ${n(f.y)}) rotate(${n(f.rotation)})">
    ${parts.map((p) => renderPart(p, f.color, dark))}
    ${f.type === "stairs" ? renderStairArrow(f) : nothing}
  </g>`;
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
  dark: boolean,
  hide?: (f: Furniture) => boolean,
): SVGTemplateResult {
  const pieces = [...geometry.floor.furniture].sort((a, b) => Math.sign(a.h - b.h));
  return svg`<g class="furniture">
    ${pieces.map((f) => (hide?.(f) ? nothing : renderPiece(f, dark)))}
  </g>`;
}

// ---------------------------------------------------------------------------------------
// Light

/** Soft towards the edge, like a real lamp on a floor. */
const FALLOFF: readonly (readonly [offset: number, strength: number])[] = [
  [0, 1],
  [0.18, 0.84],
  [0.4, 0.5],
  [0.65, 0.2],
  [0.85, 0.05],
  [1, 0],
];

export function renderGlows(lamps: readonly Lamp[], dark: boolean): SVGTemplateResult {
  return svg`<g class=${dark ? "glows dark" : "glows"}>
    ${lamps.map(({ device, glow, brightness, radius, area }) => {
      const strength = (dark ? 0.2 : 0.3) + (dark ? 0.5 : 0.55) * brightness;
      const shown = toHex(glow);
      return svg`
        <radialGradient id="lamp-${device.id}" gradientUnits="userSpaceOnUse"
          cx=${n(device.x)} cy=${n(device.y)} r=${radius}>
          ${FALLOFF.map(
            ([offset, k]) =>
              svg`<stop offset=${offset} stop-color=${shown} stop-opacity=${n(k * strength)} />`,
          )}
        </radialGradient>
        <path d=${pathOf(area)} fill="url(#lamp-${device.id})" />`;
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
  return svg`<g class="openings">
    ${geometry.openings.map((g) => renderOpening(g, openingState(g.opening, states), rotation))}
  </g>`;
}

function renderOpening(
  g: OpeningGeometry,
  state: OpeningState,
  rotation: QuarterTurn,
): SVGTemplateResult {
  const open = state.open !== null && state.open > 0.02;
  const classes = ["opening", g.opening.type, open ? "open" : "", state.problem ? "problem" : ""];
  return svg`<g class=${classes.filter(Boolean).join(" ")}>
    ${symbol(g, state)}
    ${state.shade === null ? nothing : renderBlind(g, state.shade)}
    ${state.problem ? svg`<path class="problem-outline" d=${pathOf(g.outline)} />` : nothing}
    ${state.locked === null ? nothing : renderLock(g, state.locked, rotation)}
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

function renderWindow(g: OpeningGeometry, open: number | null): SVGTemplateResult {
  const { thickness } = g.wall.wall;
  const sash = open ? doorLeafEnd(g, open * 0.4) : null;
  return svg`
    <path class="frame" d=${strip(g, g.from, g.to, 0, thickness)} />
    <path class="pane" d=${strip(g, g.from, g.to, 0, Math.max(0.05, thickness * 0.28))} />
    ${sash ? svg`<path class="leaf" d=${line(g.hinge, sash)} />` : nothing}`;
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

function renderLock(g: OpeningGeometry, locked: boolean, rotation: QuarterTurn): SVGTemplateResult {
  // On the wall, next to the side of the door that opens.
  const [x, y] = add(g.latch, scale(unit(sub(g.latch, g.hinge)), 0.22));
  return svg`<g class=${locked ? "lock" : "lock unlocked"}
    transform="translate(${n(x)} ${n(y)}) rotate(${-rotation}) scale(0.0115)">
    <circle r="15" />
    <path transform="translate(-12 -12)" d=${locked ? mdiLock : mdiLockOpenVariant} />
  </g>`;
}

export type Layer = SVGTemplateResult | TemplateResult | typeof nothing;
