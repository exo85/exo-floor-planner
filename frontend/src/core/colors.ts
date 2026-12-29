/** Colours of floors and furniture, for both views and both themes. */
import type { Rgb } from "./device-state.ts";
import type { Tone } from "./furniture.ts";
import type { FloorMaterial } from "./types.ts";

export interface MaterialColors {
  readonly base: string;
  /** Joints between planks or tiles. */
  readonly line: string;
}

export const FLOOR_COLORS: Readonly<
  Record<FloorMaterial, { readonly light: MaterialColors; readonly dark: MaterialColors }>
> = {
  wood: {
    light: { base: "#ead9c0", line: "#dac4a4" },
    dark: { base: "#4a3f34", line: "#3d332a" },
  },
  dark_wood: {
    light: { base: "#cfb196", line: "#bb9a7c" },
    dark: { base: "#3c3029", line: "#2f2520" },
  },
  tile: {
    light: { base: "#e9edf0", line: "#d5dce1" },
    dark: { base: "#3a4147", line: "#2f353a" },
  },
  stone: {
    light: { base: "#e2ded7", line: "#d0cbc2" },
    dark: { base: "#423f3b", line: "#35332f" },
  },
  carpet: {
    light: { base: "#e4e1ea", line: "#d8d4e1" },
    dark: { base: "#3e3b46", line: "#36333d" },
  },
  concrete: {
    light: { base: "#dddfe1", line: "#d0d3d6" },
    dark: { base: "#3b3d40", line: "#343639" },
  },
  grass: {
    light: { base: "#d3e6c4", line: "#c0d8ae" },
    dark: { base: "#35462f", line: "#2c3b27" },
  },
  none: {
    light: { base: "#eff1f3", line: "#eff1f3" },
    dark: { base: "#2f3236", line: "#2f3236" },
  },
};

const TONE_COLORS: Readonly<Record<Tone, string>> = {
  main: "#c3cad3",
  soft: "#d5dae1",
  wood: "#d8bd98",
  dark: "#4d535c",
  metal: "#aab3bc",
  white: "#f7f8f9",
  glass: "#bcd9e8",
  water: "#bfe1ee",
  green: "#7fae74",
  screen: "#2c3138",
};

export function parseHex(color: string): Rgb {
  const v = Number.parseInt(color.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export const toHex = (rgb: Rgb): string =>
  `#${rgb
    .map((c) =>
      Math.min(255, Math.max(0, Math.round(c)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** `t` 0 gives `a`, 1 gives `b`. */
export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

export const lighten = (color: string, t: number): string =>
  toHex(mixRgb(parseHex(color), WHITE, t));
export const darken = (color: string, t: number): string =>
  toHex(mixRgb(parseHex(color), BLACK, t));

/** The colour of a furniture part. The colour of the piece replaces `main` and `soft`. */
export function toneColor(tone: Tone, color: string | null): string {
  if (color && tone === "main") return color;
  if (color && tone === "soft") return lighten(color, 0.18);
  return TONE_COLORS[tone];
}

/** Brightness as the eye sees it, 0 to 1. */
export const luminance = ([r, g, b]: Rgb): number => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
