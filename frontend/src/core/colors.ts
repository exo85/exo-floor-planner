/** Colours of furniture, and what one can do with colours. */
import type { Rgb } from "./device-state.ts";
import type { Tone } from "./furniture.ts";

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
  shade: "#fff0d2",
  fire: "#ff9b42",
  brick: "#b9745a",
  sand: "#e4d2a8",
  bloom: "#e08fb2",
  leaf: "#7fae74",
  leaf_light: "#9cc381",
  leaf_dark: "#5f9165",
  red: "#cf4a48",
  yellow: "#f0c244",
  violet: "#8f74c6",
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

/**
 * The colour of a furniture part. The colour of the piece replaces `main` and `soft`, flowers
 * and leaves, its second colour what is made of wood.
 */
export function toneColor(tone: Tone, color: string | null, wood: string | null): string {
  if (wood && tone === "wood") return wood;
  if (color) {
    if (tone === "main" || tone === "bloom" || tone === "leaf") return color;
    if (tone === "soft" || tone === "leaf_light") return lighten(color, 0.18);
    if (tone === "leaf_dark") return darken(color, 0.16);
  }
  return TONE_COLORS[tone];
}

/** How much light a colour gives, 0 to 1. */
function lightOf(color: string): number {
  const [r, g, b] = parseHex(color).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** From 1 for the same colour to 21 for black on white. */
export function contrast(a: string, b: string): number {
  const [one, two] = [lightOf(a), lightOf(b)];
  return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
}

/** The same colour, but darker or lighter when one could hardly see its lines on this ground. */
export function standOut(color: string, ground: string): string {
  const change = lightOf(ground) > 0.24 ? darken : lighten;
  let seen = color;
  for (let t = 0.05; contrast(seen, ground) < 3 && t < 1; t += 0.05) seen = change(color, t);
  return seen;
}

/** White or nearly black, whatever one can read better on this colour. */
export function readableOn(color: string): string {
  // Close to where white and black have the same contrast. A little later, because white letters
  // look better on a strong blue.
  return lightOf(color) > 0.24 ? "#1a1a1a" : "#ffffff";
}

/** Hue 0 to 360, saturation and lightness 0 to 100. */
export interface Hsl {
  readonly h: number;
  readonly s: number;
  readonly l: number;
}

export function toHsl(color: string): Hsl {
  const [r, g, b] = parseHex(color).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  const l = max - range / 2;
  const s = range === 0 ? 0 : range / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (range > 0) {
    if (max === r) h = ((g - b) / range + 6) % 6;
    else if (max === g) h = (b - r) / range + 2;
    else h = (r - g) / range + 4;
  }
  return { h: h * 60, s: s * 100, l: l * 100 };
}

export function fromHsl({ h, s, l }: Hsl): string {
  const [sat, light] = [s / 100, l / 100];
  const channel = (n: number): number => {
    const k = (n + h / 30) % 12;
    return light - sat * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return toHex([channel(0) * 255, channel(8) * 255, channel(4) * 255]);
}

/** Brightness as the eye sees it, 0 to 1. */
export const luminance = ([r, g, b]: Rgb): number => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

/** Eight colours that also people with colour blindness can tell apart, in this order. */
export const EIGHT_COLORS = [
  "#257de0",
  "#f47230",
  "#00b894",
  "#f2a600",
  "#ee7fac",
  "#008a17",
  "#6a4ce2",
  "#ec4647",
] as const;
