/**
 * Themes: looks for the whole plan. A theme is only colours and light. What things mean stays
 * the same everywhere: open doors are orange, problems red, and lamps have their own colour.
 */
import { darken, lighten, mixRgb, parseHex, toHex, toneColor } from "./colors.ts";
import type { Tone } from "./furniture.ts";
import { floorFinish, recolor, wallFinish, type Finish } from "./surfaces.ts";
import type { FloorMaterial, ThemeId, WallMaterial } from "./types.ts";

/** Colours around the plan. They replace those of Home Assistant. */
export interface StageColors {
  /** CSS for the background. */
  readonly back: string;
  /** Cards and buttons on top of it. */
  readonly surface: string;
  readonly text: string;
  readonly quiet: string;
  readonly border: string;
}

/** `real` follows the sun of Home Assistant. `even` comes from everywhere, without shadows. */
export type LightKind = "real" | "day" | "night" | "even";

interface Theme {
  /** `null`: as in Home Assistant. */
  readonly dark: boolean | null;
  readonly stage: StageColors | null;
  /** Top of the walls, and the walls in 2D. */
  readonly top?: string;
  readonly topDark?: string;
  /** How much the top of the walls shines by itself, 0 to 1. */
  readonly shine?: number;
  /** Light along the bottom of the walls. */
  readonly glow?: string;
  /** Lines around everything. */
  readonly lines?: { readonly walls: string; readonly pieces: string };
  /** The real colours, mixed with this one. */
  readonly tint?: readonly [color: string, amount: number];
  /** Only for 2D, which has no light of its own. */
  readonly paperTint?: readonly [color: string, amount: number];
  /** Instead of the real colours. More than one floor colour: another one for each room. */
  readonly plain?: {
    readonly floors: readonly string[];
    readonly line: string;
    readonly material?: FloorMaterial;
    /** Around the house. */
    readonly ground: string;
    readonly wall: string;
    readonly piece: string;
    readonly soft: string;
    readonly detail: string;
  };
  readonly light: LightKind;
  readonly lamps?: number;
  /** The colour of `accent` goes to the top of the walls, to lines and to the glow. */
  readonly takesAccent?: boolean;
}

const stage = (
  back: string,
  surface: string,
  text: string,
  quiet: string,
  border: string,
): StageColors => ({ back, surface, text, quiet, border });

const LOOKS: Readonly<Record<ThemeId, Theme>> = {
  home: { dark: null, stage: null, light: "real" },
  neon: {
    dark: true,
    stage: stage(
      "radial-gradient(circle at 50% 40%, #101a30, #05070e 75%)",
      "#111a2e",
      "#e6f6ff",
      "#8fb0c4",
      "#24405c",
    ),
    top: "#19e3ff",
    shine: 1,
    glow: "#19e3ff",
    lines: { walls: "#19e3ff", pieces: "#9a7bff" },
    plain: {
      floors: ["#0d1628"],
      line: "#1a3350",
      ground: "#0a1a1c",
      wall: "#14233f",
      piece: "#1b2145",
      soft: "#252c5a",
      detail: "#2b3a63",
    },
    light: "even",
    lamps: 1.1,
    takesAccent: true,
  },
  synthwave: {
    dark: true,
    stage: stage(
      "linear-gradient(180deg, #160a33 0%, #3d1159 55%, #8a2463 100%)",
      "#2a1250",
      "#ffeaf8",
      "#c9a3d6",
      "#6b2f85",
    ),
    top: "#ff5fb0",
    shine: 0.95,
    glow: "#ff4fa3",
    lines: { walls: "#ff7ac0", pieces: "#39e0ff" },
    plain: {
      floors: ["#241048"],
      line: "#c13c93",
      material: "tile",
      ground: "#1c1140",
      wall: "#371763",
      piece: "#2d1a66",
      soft: "#3b2480",
      detail: "#4a2d92",
    },
    light: "even",
    lamps: 1.1,
    takesAccent: true,
  },
  blueprint: {
    dark: true,
    stage: stage(
      "linear-gradient(135deg, #174a8c, #0f3568)",
      "#123f7a",
      "#f0f7ff",
      "#a9c8ec",
      "#3f73b5",
    ),
    top: "#eaf4ff",
    shine: 0.75,
    lines: { walls: "#eaf4ff", pieces: "#a9cdf7" },
    plain: {
      floors: ["#1a5096"],
      line: "#2f68b2",
      material: "tile",
      ground: "#14427f",
      wall: "#2460aa",
      piece: "#1f59a3",
      soft: "#2a67b5",
      detail: "#3372c2",
    },
    light: "even",
    takesAccent: true,
  },
  model: {
    dark: false,
    stage: stage(
      "linear-gradient(160deg, #f3f2ef, #dcdad5)",
      "#ffffff",
      "#3c3b38",
      "#7b7973",
      "#d0cdc6",
    ),
    top: "#ffffff",
    lines: { walls: "#a19e97", pieces: "#c9c6bf" },
    plain: {
      floors: ["#efede8"],
      line: "#efede8",
      material: "none",
      ground: "#e4e1da",
      wall: "#fbfaf7",
      piece: "#ffffff",
      soft: "#f6f5f2",
      detail: "#ece9e3",
    },
    light: "day",
    lamps: 0.8,
  },
  night: {
    dark: true,
    stage: stage("#10151f", "#1a2130", "#dfe6f3", "#8d9ab0", "#2c374b"),
    top: "#a9b8d6",
    tint: ["#8fa6dc", 0.2],
    paperTint: ["#1d2947", 0.66],
    light: "night",
    lamps: 1.25,
  },
  cozy: {
    dark: false,
    stage: stage(
      "linear-gradient(160deg, #fbf1e1, #efdcc0)",
      "#fffaf1",
      "#4a3626",
      "#8b7159",
      "#e0c9a8",
    ),
    top: "#7c5a41",
    tint: ["#e59a54", 0.17],
    light: "real",
    lamps: 1.25,
  },
  pastel: {
    dark: false,
    stage: stage(
      "linear-gradient(160deg, #fdf6fb, #eef4fd)",
      "#ffffff",
      "#4d4760",
      "#8a839e",
      "#e2dbee",
    ),
    top: "#a99bc4",
    plain: {
      floors: ["#ffd9d2", "#d4ecd3", "#d2e4f8", "#fdeebf", "#e4d8f4", "#c9ede7"],
      line: "#ffffff",
      ground: "#dff0d8",
      wall: "#ffffff",
      piece: "#ffffff",
      soft: "#f7f2fb",
      detail: "#ead9c9",
    },
    light: "day",
  },
  paper: {
    dark: false,
    stage: stage("#f6eedc", "#fdf8ec", "#4b3a2b", "#86725d", "#d9c9ab"),
    top: "#5d4736",
    lines: { walls: "#5d4736", pieces: "#9a8068" },
    plain: {
      floors: ["#fbf5e6"],
      line: "#e3d5b8",
      ground: "#f1e7cc",
      wall: "#fdf9ee",
      piece: "#fdf7e8",
      soft: "#f6ecd6",
      detail: "#ecdcbd",
    },
    light: "day",
    lamps: 0.9,
  },
  winter: {
    dark: false,
    stage: stage(
      "linear-gradient(180deg, #d9e6f3, #f6fafe)",
      "#ffffff",
      "#2d3f55",
      "#6d8199",
      "#c9d8e8",
    ),
    top: "#8ea7c1",
    tint: ["#dcebfa", 0.34],
    light: "real",
    lamps: 1.35,
  },
  ink: {
    dark: false,
    stage: stage("#ffffff", "#ffffff", "#000000", "#333333", "#8c8c8c"),
    top: "#000000",
    lines: { walls: "#000000", pieces: "#000000" },
    plain: {
      floors: ["#ffffff"],
      line: "#c4c4c4",
      ground: "#ffffff",
      wall: "#ffffff",
      piece: "#ffffff",
      soft: "#ffffff",
      detail: "#e6e6e6",
    },
    light: "day",
    lamps: 0.6,
  },
};

export interface PartColors {
  readonly wall: string;
  readonly slab: string;
  readonly threshold: string;
  readonly frame: string;
  readonly innerDoor: string;
  readonly outerDoor: string;
  readonly garage: string;
  readonly glass: string;
  readonly blind: string;
  readonly open: string;
  readonly problem: string;
  readonly lampOff: string;
}

const PARTS: PartColors = {
  wall: "#f1efeb",
  slab: "#b9bfc7",
  threshold: "#cdbb9f",
  frame: "#fbfbfa",
  innerDoor: "#dcc39d",
  outerDoor: "#8a6f58",
  garage: "#dfe3e7",
  glass: "#a9d3e8",
  blind: "#bdb6cd",
  open: "#f2a154",
  problem: "#db4437",
  lampOff: "#8d949c",
};

/** A theme with everything that the views need. The same object for the same settings. */
export interface Paint {
  readonly key: string;
  readonly theme: ThemeId;
  readonly dark: boolean;
  readonly stage: StageColors | null;
  readonly top: string;
  readonly shine: number;
  readonly glow: string | null;
  readonly lines: { readonly walls: string; readonly pieces: string } | null;
  readonly light: LightKind;
  readonly lamps: number;
  readonly parts: PartColors;
  /** 2D has no light of its own, so in the dark its colours are darker. */
  readonly paperFloor: (color: string) => string;
  readonly paperPiece: (color: string) => string;
  /** `index` is the number of the room on its floor. */
  readonly floor: (material: FloorMaterial, color: string | null, index: number) => Finish;
  readonly ground: (material: FloorMaterial, color: string | null, index: number) => Finish;
  readonly wall: (material: WallMaterial, color: string | null) => Finish;
  readonly piece: (tone: Tone, color: string | null, wood: string | null) => string;
}

const same = (color: string): string => color;

function makePaint(theme: ThemeId, accent: string | null, darkHome: boolean): Paint {
  const look = LOOKS[theme];
  const dark = look.dark ?? darkHome;
  const own = look.takesAccent ? accent : null;
  const { plain, tint } = look;
  const mix = tint
    ? (color: string): string => toHex(mixRgb(parseHex(color), parseHex(tint[0]), tint[1]))
    : same;
  const follows = look.dark === null && dark;
  const { paperTint } = look;
  const paper = (by: number): ((color: string) => string) =>
    paperTint
      ? (color) => toHex(mixRgb(parseHex(color), parseHex(paperTint[0]), paperTint[1]))
      : follows
        ? (color) => darken(color, by)
        : same;

  const recolored = (f: Finish): Finish =>
    tint ? recolor(f, mix(f.base), mix(f.line), mix(f.alt)) : f;
  const detail = (tone: Tone): string | null => {
    if (!plain) return null;
    if (tone === "main" || tone === "bloom") return plain.piece;
    if (tone === "fire" || tone === "shade") return null;
    return tone === "soft" || tone === "white" ? plain.soft : plain.detail;
  };
  const parts = Object.fromEntries(
    Object.entries(PARTS).map(([name, color]) => {
      if (name === "open" || name === "problem" || name === "lampOff") return [name, color];
      if (!plain) return [name, mix(color)];
      if (name === "wall") return [name, plain.wall];
      if (name === "glass") return [name, look.lines?.walls ?? color];
      return [name, name === "slab" ? darken(plain.floors[0]!, 0.12) : plain.detail];
    }),
  ) as unknown as PartColors;

  return {
    key: `${theme}${own ?? ""}${dark ? "d" : "l"}`,
    theme,
    dark,
    stage: look.stage,
    top: own ?? look.top ?? "#59626e",
    shine: look.shine ?? 0,
    glow: look.glow ? (own ?? look.glow) : null,
    lines: look.lines ? { ...look.lines, walls: own ?? look.lines.walls } : null,
    light: look.light,
    lamps: look.lamps ?? 1,
    parts,
    paperFloor: paper(0.68),
    paperPiece: paper(0.38),
    floor: (material, color, index) => {
      if (!plain) return recolored(floorFinish(material, color));
      const base = plain.floors[index % plain.floors.length]!;
      return recolor(
        floorFinish(plain.material ?? material, null),
        base,
        plain.line,
        darken(base, 0.05),
      );
    },
    ground: (material, color, index) => {
      if (!plain) return recolored(floorFinish(material, color));
      // A little different from each other, so that a path can be seen on the lawn.
      const base = index % 2 ? lighten(plain.ground, 0.08) : plain.ground;
      return recolor(floorFinish(material, null), base, darken(base, 0.12), darken(base, 0.06));
    },
    wall: (material, color) => {
      if (!plain) return recolored(wallFinish(material, color));
      return recolor(wallFinish("paint", null), plain.wall, plain.line);
    },
    piece: (tone, color, wood) => {
      const simple = detail(tone);
      return simple ?? mix(toneColor(tone, color, wood));
    },
  };
}

const paints = new Map<string, Paint>();

export function paintOf(theme: ThemeId, accent: string | null, darkHome: boolean): Paint {
  const key = `${theme}|${accent}|${darkHome}`;
  let paint = paints.get(key);
  if (!paint) {
    if (paints.size > 40) paints.clear();
    paint = makePaint(theme, accent, darkHome);
    paints.set(key, paint);
  }
  return paint;
}

/** Colours of a theme for a small sample in the settings. */
export const themeSample = (
  theme: ThemeId,
): { back: string; floor: string; wall: string; piece: string } => {
  const paint = paintOf(theme, null, false);
  return {
    back: paint.stage?.back ?? "#ffffff",
    floor: paint.floor("wood", null, 0).base,
    wall: paint.top,
    piece: paint.lines?.pieces ?? paint.piece("main", "#7f9ab5", null),
  };
};

/** Which theme is shown now. `sunIsDown` is null when Home Assistant does not know. */
export const themeNow = (
  day: ThemeId,
  night: ThemeId | null,
  sunIsDown: boolean | null,
): ThemeId => (night && sunIsDown ? night : day);
