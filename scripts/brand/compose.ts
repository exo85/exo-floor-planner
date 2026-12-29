/** Puts the house, the words and a blueprint together. Everything is SVG. */
import { LOGO } from "./logo.ts";
import type { Picture } from "./render.ts";
import { claim, floor, name, planner, type Word } from "./words.ts";

const LINE = "#bfe6ee";
const LAMP = "#ffb55a";

function word(
  { d, left, right }: Word,
  x: number,
  y: number,
  size: number,
  look: string,
  middle = false,
): string {
  const scale = size / 100;
  const start = x - (middle ? (left + right) / 2 : left) * scale;
  return `<path transform="translate(${start} ${y}) scale(${scale})" d="${d}" ${look}/>`;
}

const grid = (id: string, step: number, opacity: number): string =>
  `<pattern id="${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse">
    <path d="M${step} 0H0V${step}" fill="none" stroke="${LINE}" stroke-opacity="${opacity}" stroke-width="${step / 32}"/>
  </pattern>`;

const light = (id: string, opacity: number): string =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${LAMP}" stop-opacity="${opacity}"/>
    <stop offset="1" stop-color="${LAMP}" stop-opacity="0"/></radialGradient>`;

const shadow = (id: string, down: number): string =>
  `<filter id="${id}" x="-20%" y="-40%" width="140%" height="200%">
    <feDropShadow dx="0" dy="${down * 0.7}" stdDeviation="${down * 0.8}" flood-color="#03090e" flood-opacity=".72"/></filter>`;

/** The line with which architects write a length. */
function dimension(x1: number, x2: number, y: number, width: number): string {
  const t = 4 * width;
  return `<path d="M${x1} ${y}H${x2}M${x1 - t} ${y + t}l${2 * t} ${-2 * t}M${x2 - t} ${y + t}l${2 * t} ${-2 * t}"
    fill="none" stroke="${LINE}" stroke-opacity=".5" stroke-width="${width}" stroke-linecap="round"/>`;
}

/** The square icon, 256 by 256. */
export function icon(house: Picture): string {
  const height = 236 * house.ratio;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><defs>
    <linearGradient id="back" x2=".6" y2="1"><stop stop-color="#2a6a76"/><stop offset="1" stop-color="#0f2836"/></linearGradient>
    <clipPath id="tile"><rect width="256" height="256" rx="56"/></clipPath>
    ${grid("grid", 16, 0.16)}${light("light", 0.42)}${shadow("shadow", 7)}</defs>
    <g clip-path="url(#tile)"><rect width="256" height="256" fill="url(#back)"/><rect width="256" height="256" fill="url(#grid)"/>
      <ellipse cx="128" cy="139" rx="150" ry="92" fill="url(#light)"/>
      ${dimension(14, 242, 60, 1.8)}
      <path d="M14 66V104M242 66V104" stroke="${LINE}" stroke-opacity=".28" stroke-width="1.4" stroke-dasharray="4 4"/>
      <image href="${house.url}" x="10" y="${137 - height / 2}" width="236" height="${height}" filter="url(#shadow)"/>
    </g></svg>`;
}

/** The wide picture for the README and for links to the project, 1280 by 640. */
export function banner(house: Picture): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 640"><defs>
    <linearGradient id="back" x2=".7" y2="1"><stop stop-color="#235c68"/><stop offset="1" stop-color="#0c212d"/></linearGradient>
    ${grid("fine", 32, 0.13)}${grid("wide", 160, 0.06)}${light("light", 0.34)}${shadow("shadow", 21)}</defs>
    <rect width="1280" height="640" fill="url(#back)"/>
    <rect width="1280" height="640" fill="url(#fine)"/><rect width="1280" height="640" fill="url(#wide)"/>
    <ellipse cx="640" cy="262" rx="640" ry="300" fill="url(#light)"/>
    ${dimension(210, 1070, 44, 2.4)}
    <image href="${house.url}" x="190" y="74" width="900" height="${900 * house.ratio}" filter="url(#shadow)"/>
    ${word(name, 640, 562, 92, 'fill="#fff"', true)}
    ${word(claim, 640, 606, 27, 'fill="#cfe6ea"', true)}</svg>`;
}

/** The logo with the name next to it, in one colour. */
export const LOGO_SIZE = {
  width: Math.ceil(752 + (planner.right - planner.left) * 1.65),
  height: LOGO.height,
};
export function logo(color: string): string {
  const { width, height } = LOGO_SIZE;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><title>exo Floor Planner</title>
  <g fill="${color}">
    <path d="${LOGO.e}"/>
    <path d="${LOGO.x}"/>
    <path d="${LOGO.o}"/>
    ${word(floor, 752, 116, 165, "")}
    ${word(planner, 752, height, 165, "")}
  </g>
</svg>
`;
}
