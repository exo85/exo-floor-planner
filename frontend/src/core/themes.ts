/**
 * Themes: looks for the whole plan. A theme is only colours and light. What things mean stays
 * the same everywhere: open doors are orange, problems red, and lamps have their own colour.
 */
import { darken, lighten, luminance, mixRgb, parseHex, toHex, toneColor } from "./colors.ts";
import type { Rgb } from "./device-state.ts";
import type { Part, Tone } from "./furniture.ts";
import { floorFinish, recolor, wallFinish, type Finish } from "./surfaces.ts";
import type { Daytime, FloorMaterial, Furniture, ThemeId, WallMaterial } from "./types.ts";

/** Colours around the plan. They replace those of Home Assistant. */
export interface StageColors {
  /** CSS for the background. */
  readonly back: string;
  /** Cards and buttons on top of it. */
  readonly surface: string;
  readonly text: string;
  readonly quiet: string;
  readonly border: string;
  /** What is chosen, and text on top of this colour. */
  readonly accent: string;
  readonly onAccent: string;
  /** Behind the names of rooms. */
  readonly plate: string;
  readonly onPlate?: string;
  /** Instead of `back` while the sun is down. */
  readonly nightBack?: string;
}

/** `real` follows the sun of Home Assistant. `even` comes from everywhere, without shadows. */
export type LightKind = "real" | "day" | "night" | "even";

/**
 * Light in 3D that is drawn, not calculated: the same from every side, a little darker where a
 * surface looks away or is close to the floor. So a theme looks the same on every device.
 */
export interface Shade {
  /** How much darker surfaces are that look away from the light, 0 to 1. */
  readonly sun: number;
  /** How much darker everything is at the floor. */
  readonly feet: number;
  /** How much one sees which way a side looks. */
  readonly depth: number;
  /** How dark the shadow of the sun is. */
  readonly shadow: number;
  /** What evening does to all colours. `null`: nothing. In themes with real light, only at night. */
  readonly dusk: Rgb | null;
  /** Lamps make surfaces brighter by this much of their colour, and by this much light. */
  readonly lamp: readonly [ofColor: number, light: number];
}

/** Thin lines along all edges. */
export interface EdgeLines {
  /** The upper edge of the walls. */
  readonly walls: string;
  /** Corners, windows and doors. */
  readonly soft: string;
  readonly pieces: string;
  /** How strong they are: along the top, at the corners, at the floor, and on furniture. */
  readonly strength: readonly [top: number, corner: number, floor: number, piece: number];
  /** They shine: their light is added to what is behind them. */
  readonly glow: boolean;
}

interface Theme {
  /** `null`: as in Home Assistant. */
  readonly dark: boolean | null;
  readonly stage: StageColors | null;
  /** The walls in 2D. */
  readonly top?: string;
  /** The top of the walls in 3D. */
  readonly cap?: string;
  /** Light along the walls in 2D. */
  readonly glow?: string;
  /** Lines around everything in 2D. */
  readonly ink?: { readonly walls: string; readonly pieces: string };
  readonly lines?: EdgeLines;
  readonly shade?: Shade;
  /** Fades out around the house, on the ground. */
  readonly grid?: string;
  /** Own colours instead of the real ones: these, changed by this. */
  readonly recolor?: (color: Linear) => Linear;
  /** Trees and flowers keep their colours. */
  readonly keepsGreen?: boolean;
  /** 2D has no light of its own. This is what dusk does to its colours. */
  readonly paper?: Rgb;
  readonly light: LightKind;
  readonly lamps?: number;
  /** The colour of `accent` goes to the lines and to the glow. */
  readonly takesAccent?: boolean;
}

// ---------------------------------------------------------------------------------------
// Recoloured themes
//
// How they are made (the dark base colours, and the formula that turns their brightness into two
// other colours) comes from NeonPlan 3D. See THIRD_PARTY_NOTICES.md.

/** Red, green and blue as amounts of light, 0 to 1. */
type Linear = readonly [number, number, number];

const toLinear = (color: string): Linear =>
  parseHex(color).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as unknown as Linear;

const fromLinear = (light: Linear): string =>
  toHex(
    light.map((v) => {
      const c = Math.min(1, Math.max(0, v));
      return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
    }) as unknown as Rgb,
  );

const amounts = (color: string): Linear => parseHex(color).map((v) => v / 255) as unknown as Linear;

/**
 * The brightness of a colour chooses between `dark` and `light`. `lift` makes everything
 * brighter, `contrast` makes differences larger, and `hue` keeps some of the real colour.
 */
const between = (
  dark: Linear,
  light: Linear,
  { lift = 0, contrast = 1, hue = 0 }: { lift?: number; contrast?: number; hue?: number },
): ((color: Linear) => Linear) => {
  return (c) => {
    const bright = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    const t = Math.min(1, Math.max(0, lift + bright * contrast));
    const most = Math.max(...c, 1e-4);
    return mixRgb(dark, light, t).map(
      (v, i) => v * (1 - hue + (hue * c[i]!) / most),
    ) as unknown as Linear;
  };
};

/** The colours of the neon theme. The other recoloured themes start from them. */
const NIGHT = {
  wall: "#131d31",
  cap: "#14303f",
  slab: "#0a1120",
  threshold: "#1a2742",
  frame: "#26375e",
  innerDoor: "#1f3052",
  outerDoor: "#27406b",
  garage: "#1c2c4d",
  glass: "#2b7c93",
  blind: "#2a3a60",
  lawn: "#0d2620",
  terrace: "#1d1c30",
  path: "#1a2133",
  drive: "#161c2b",
  bed: "#241a1a",
  water: "#0f4d74",
} as const;

const NIGHT_FLOORS: Partial<Record<FloorMaterial, string>> = {
  wood: "#131c32",
  dark_wood: "#0f1626",
  wide_planks: "#151e36",
  herringbone: "#161f38",
  chevron: "#161f38",
  parquet: "#161f38",
  tile: "#0e182f",
  large_tile: "#0f1a32",
  small_tile: "#101b34",
  hexagon: "#101b34",
  checker: "#121c34",
  marble: "#16213c",
  terrazzo: "#141e36",
  stone: "#0f172b",
  slate: "#0d1322",
  brick: "#1d1a30",
  concrete: "#111827",
  carpet: "#10152b",
  grass: NIGHT.lawn,
  decking: "#201d30",
  paving: NIGHT.terrace,
  gravel: NIGHT.path,
  sand: "#26232e",
  water: NIGHT.water,
};

const NIGHT_TONES: Readonly<Record<Tone, string>> = {
  main: "#1e2c4c",
  soft: "#243661",
  wood: "#212f50",
  dark: "#0d1424",
  metal: "#2a3a60",
  white: "#26375e",
  glass: NIGHT.glass,
  water: "#1a78b0",
  green: "#1b4a42",
  screen: "#0b1626",
  shade: "#ffe3b3",
  fire: "#ff9b42",
  brick: "#2c2743",
  sand: "#2c2a3a",
  bloom: "#d85c9c",
  leaf: "#45b063",
  leaf_light: "#86c874",
  leaf_dark: "#2f8a4d",
  red: "#d9534c",
  yellow: "#e8b946",
  violet: "#7d68d8",
};
const GREENS: ReadonlySet<Tone> = new Set<Tone>([
  "leaf",
  "leaf_light",
  "leaf_dark",
  "bloom",
  "red",
  "yellow",
  "violet",
]);

// ---------------------------------------------------------------------------------------
// The themes

/** From the top of the view to the bottom: the sky, the haze above the ground, and the ground. */
const sky = (...colors: readonly [string, string, string, string, string]): string =>
  `linear-gradient(180deg, ${colors.map((c, i) => `${c} ${[0, 29, 44, 62, 100][i]}%`).join(", ")})`;

const DAY_SKY = sky("#4a82d0", "#7aa6e0", "#a3c5ea", "#b9cede", "#c3ced6");
const NIGHT_SKY = sky("#1c2f4a", "#1b2636", "#2c3a4c", "#14161c", "#272630");
const CYAN = "#37e0ff";
const NAVY = { surface: "#0f172a", text: "#e8eefc", quiet: "#8fa3c4", border: "#24345a" };
/** Names lie on dark plates, also in bright themes. */
const PLATE = "rgba(13, 20, 36, 0.78)";

const night = (back: string, accent = CYAN, colors = NAVY): StageColors => ({
  ...colors,
  back,
  accent,
  onAccent: "#04121f",
  plate: PLATE,
});

const SHINING = [0.95, 0.42, 0.24, 0.42] as const;
const DRAWN = [0.85, 0.6, 0.45, 0.6] as const;

/** Evening light: less of everything, and least of blue. */
const dusk = (by: number): Rgb =>
  ([0.62, 0.52, 0.42] as const).map((v) => (1 + (v - 1) * by) * (1 - 0.75 * by)) as unknown as Rgb;

/** Real colours under a drawn light. */
const NATURAL: Shade = {
  sun: 0.45,
  feet: 0.45,
  depth: 1,
  shadow: 0,
  dusk: null,
  lamp: [0.9, 0.02],
};
const NATURAL_CAP = "#34373d";

const LOOKS: Readonly<Record<ThemeId, Theme>> = {
  home: { dark: null, stage: null, light: "real" },
  neon: {
    dark: true,
    stage: night(sky("#274a72", "#1a304f", "#2b4768", "#0a1222", "#0c1424")),
    top: CYAN,
    cap: NIGHT.cap,
    glow: CYAN,
    ink: { walls: CYAN, pieces: "#4a63c4" },
    lines: { walls: CYAN, soft: "#5b7cff", pieces: "#5b7cff", strength: SHINING, glow: true },
    grid: "#2a4a86",
    recolor: (c) => c,
    keepsGreen: true,
    shade: { sun: 0, feet: 0, depth: 1, shadow: 0, dusk: null, lamp: [2, 0.4] },
    light: "even",
    takesAccent: true,
  },
  blueprint: {
    dark: true,
    stage: night(sky("#17427a", "#153e74", "#1a4680", "#103466", "#0e3060"), "#8fd3ff", {
      surface: "#0f2f5c",
      text: "#f0f7ff",
      quiet: "#a9c8ec",
      border: "#3f73b5",
    }),
    top: "#e4efff",
    ink: { walls: "#e4efff", pieces: "#a9cdf7" },
    lines: {
      walls: "#e4efff",
      soft: "#cfe2ff",
      pieces: "#cfe2ff",
      strength: [0.95, 0.45, 0.3, 0.5],
      glow: true,
    },
    grid: "#3f73b5",
    recolor: between([0.04, 0.13, 0.3], [0.2, 0.42, 0.75], { contrast: 5 }),
    keepsGreen: true,
    shade: { sun: 0.1, feet: 0.1, depth: 0.35, shadow: 0, dusk: null, lamp: [0.9, 0.34] },
    light: "even",
    takesAccent: true,
  },
  day: {
    dark: false,
    stage: {
      ...night(sky("#b4d0ec", "#c7dbef", "#d3e2f0", "#d1dbe8", "#cdd8e6"), "#0a84b0"),
      surface: "#ffffff",
      text: "#1a2747",
      quiet: "#5c6b8c",
      border: "#c3cfe0",
      onAccent: "#ffffff",
    },
    top: "#3b4a72",
    ink: { walls: "#26365f", pieces: "#4b5a80" },
    lines: {
      walls: "#1b2a52",
      soft: "#1b2a52",
      pieces: "#26365f",
      strength: DRAWN,
      glow: false,
    },
    recolor: (c) => {
      const bright = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
      const g = Math.min(0.92, 0.28 + bright * 3.6);
      const most = Math.max(...c, 1e-4);
      return c.map((v) => g * (0.7 + (0.3 * v) / most)) as unknown as Linear;
    },
    keepsGreen: true,
    shade: { sun: 0.15, feet: 0.12, depth: 0.45, shadow: 0.16, dusk: null, lamp: [0.75, 0.3] },
    light: "day",
  },
  focus: {
    dark: true,
    stage: night(sky("#203c59", "#101e2c", "#23384b", "#090b10", "#0b0d13"), CYAN, {
      surface: "#14171e",
      text: "#eceff5",
      quiet: "#969fae",
      border: "#333a47",
    }),
    top: "#9aa5b8",
    ink: { walls: "#9aa5b8", pieces: "#667083" },
    lines: {
      walls: "#c3cbd9",
      soft: "#8b96a8",
      pieces: "#8b96a8",
      strength: SHINING,
      glow: true,
    },
    grid: "#39414f",
    recolor: between(amounts("#07090d"), amounts("#2c313a"), { lift: 0.05, contrast: 2.5 }),
    shade: { sun: 0.2, feet: 0.1, depth: 0.4, shadow: 0, dusk: null, lamp: [1, 0.36] },
    light: "even",
    takesAccent: true,
  },
  synthwave: {
    dark: true,
    stage: night(sky("#2a3a63", "#1b1a3b", "#3c2a5c", "#21062d", "#2a0838"), "#ff5fd8", {
      surface: "#230c3a",
      text: "#ffeafa",
      quiet: "#c9a3d6",
      border: "#5f2b7c",
    }),
    top: "#ff3fd2",
    glow: "#ff3fd2",
    ink: { walls: "#ff3fd2", pieces: "#c24fbf" },
    lines: {
      walls: "#ff7ae0",
      soft: "#ff3fd2",
      pieces: "#ff6ad9",
      strength: [1, 0.5, 0.3, 0.45],
      glow: true,
    },
    grid: "#7a2a86",
    recolor: between(amounts("#12051f"), amounts("#3a1460"), {
      lift: 0.05,
      contrast: 2.5,
      hue: 0.2,
    }),
    shade: { sun: 0.2, feet: 0.1, depth: 0.4, shadow: 0, dusk: null, lamp: [1, 0.36] },
    light: "even",
    takesAccent: true,
  },
  cozy: {
    dark: false,
    stage: {
      back: DAY_SKY,
      nightBack: NIGHT_SKY,
      surface: "#fffaf3",
      text: "#43352a",
      quiet: "#857161",
      border: "#e3d6c6",
      accent: "#b8672e",
      onAccent: "#ffffff",
      plate: PLATE,
    },
    top: "#4a4540",
    cap: NATURAL_CAP,
    lines: {
      walls: "#dfe2e6",
      soft: "#a3a7ad",
      pieces: "#a3a7ad",
      strength: [0.6, 0.35, 0.2, 0.32],
      glow: false,
    },
    shade: { ...NATURAL, shadow: 0.34, dusk: dusk(0.7) },
    light: "real",
    lamps: 1.05,
  },
  evening: {
    dark: true,
    stage: night(sky("#2b4867", "#212e40", "#364a60", "#17181f", "#272630"), "#ffb547", {
      surface: "#1b1c24",
      text: "#f4efe8",
      quiet: "#aca598",
      border: "#3b3a44",
    }),
    top: "#c9bfae",
    cap: NATURAL_CAP,
    lines: {
      walls: "#cfcac2",
      soft: "#a3a7ad",
      pieces: "#a3a7ad",
      strength: [0.6, 0.3, 0.16, 0.26],
      glow: true,
    },
    shade: { ...NATURAL, dusk: dusk(0.75), lamp: [0.95, 0.03] },
    paper: dusk(0.72),
    light: "night",
    lamps: 1.05,
  },
  winter: {
    dark: true,
    stage: night(sky("#25466b", "#192d48", "#2f4b69", "#0f1929", "#1d2a40"), "#8fd3ff", {
      surface: "#142036",
      text: "#eef4fd",
      quiet: "#9db0ca",
      border: "#31466a",
    }),
    top: "#b9c9de",
    cap: NATURAL_CAP,
    lines: {
      walls: "#d5dde8",
      soft: "#a3a7ad",
      pieces: "#a3a7ad",
      strength: [0.6, 0.3, 0.16, 0.26],
      glow: true,
    },
    shade: { ...NATURAL, dusk: dusk(0.8), lamp: [1, 0.03] },
    paper: dusk(0.77),
    light: "night",
    lamps: 1.1,
  },
  night: {
    dark: true,
    stage: night(sky("#101c33", "#17243d", "#22355a", "#0a0f1a", "#10151f"), "#8fb0ff", {
      surface: "#1a2130",
      text: "#dfe6f3",
      quiet: "#8d9ab0",
      border: "#2c374b",
    }),
    top: "#a9b8d6",
    cap: "#4a5a80",
    lines: {
      walls: "#a9b8d6",
      soft: "#7487b0",
      pieces: "#7487b0",
      strength: [0.6, 0.3, 0.16, 0.24],
      glow: true,
    },
    shade: { ...NATURAL, dusk: [0.13, 0.18, 0.34], lamp: [0.95, 0.03] },
    paper: [0.11, 0.15, 0.28],
    light: "night",
    lamps: 1.2,
  },
  model: {
    dark: false,
    stage: {
      back: sky("#bcd6ef", "#d2dbe3", "#dfe4e6", "#d3d0c9", "#d6d2cb"),
      surface: "#ffffff",
      text: "#3c3b38",
      quiet: "#74726b",
      border: "#d0cdc6",
      accent: "#57606c",
      onAccent: "#ffffff",
      plate: PLATE,
    },
    top: "#8f9299",
    ink: { walls: "#8a8f98", pieces: "#a9acb1" },
    lines: {
      walls: "#7d828b",
      soft: "#8a8f98",
      pieces: "#8a8f98",
      strength: [0.9, 0.75, 0.6, 0.7],
      glow: false,
    },
    recolor: between(amounts("#cfcac2"), amounts("#fbfaf7"), {
      lift: 0.35,
      contrast: 3.2,
      hue: 0.08,
    }),
    shade: { sun: 0.3, feet: 0.3, depth: 0.25, shadow: 0.3, dusk: null, lamp: [0.4, 0.2] },
    light: "day",
    lamps: 0.9,
  },
  pastel: {
    dark: false,
    stage: {
      back: sky("#c0d9ef", "#d9e2ed", "#e4ebf3", "#dcdfe8", "#e3e7f1"),
      surface: "#ffffff",
      text: "#3b3f5c",
      quiet: "#7d819b",
      border: "#d9dcec",
      accent: "#6b6fc4",
      onAccent: "#ffffff",
      plate: PLATE,
    },
    top: "#7d82a8",
    ink: { walls: "#3b3f5c", pieces: "#7d82a8" },
    lines: {
      walls: "#3b3f5c",
      soft: "#3b3f5c",
      pieces: "#3b3f5c",
      strength: [0.75, 0.5, 0.4, 0.5],
      glow: false,
    },
    recolor: between(amounts("#b7c4e6"), amounts("#fff4ea"), {
      lift: 0.3,
      contrast: 3,
      hue: 0.55,
    }),
    shade: { sun: 0.25, feet: 0.2, depth: 0.25, shadow: 0.24, dusk: null, lamp: [0.4, 0.2] },
    light: "day",
    lamps: 0.9,
  },
  paper: {
    dark: false,
    stage: {
      back: sky("#bdd3e3", "#d4d7d3", "#e2dfd3", "#d5c8b3", "#d9cbb3"),
      surface: "#fdf8ec",
      text: "#4b3a2b",
      quiet: "#86725d",
      border: "#d9c9ab",
      accent: "#8a5a34",
      onAccent: "#ffffff",
      plate: PLATE,
    },
    top: "#7a634d",
    ink: { walls: "#5a4632", pieces: "#9a8068" },
    lines: {
      walls: "#5a4632",
      soft: "#5a4632",
      pieces: "#5a4632",
      strength: [0.8, 0.55, 0.45, 0.55],
      glow: false,
    },
    recolor: between(amounts("#b0906c"), amounts("#f4ead9"), {
      lift: 0.3,
      contrast: 3,
      hue: 0.15,
    }),
    shade: { sun: 0.3, feet: 0.3, depth: 0.25, shadow: 0.28, dusk: null, lamp: [0.4, 0.2] },
    light: "day",
    lamps: 0.9,
  },
  ink: {
    dark: false,
    stage: {
      back: "#ffffff",
      surface: "#ffffff",
      text: "#000000",
      quiet: "#333333",
      border: "#8c8c8c",
      accent: "#000000",
      onAccent: "#ffffff",
      plate: "rgba(255, 255, 255, 0.86)",
      onPlate: "#000000",
    },
    top: "#000000",
    ink: { walls: "#000000", pieces: "#000000" },
    lines: {
      walls: "#000000",
      soft: "#000000",
      pieces: "#000000",
      strength: [1, 1, 1, 0.85],
      glow: false,
    },
    recolor: () => [1, 1, 1],
    shade: { sun: 0.1, feet: 0, depth: 0, shadow: 0, dusk: null, lamp: [0, 0] },
    light: "even",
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
  /** The walls in 2D. */
  readonly top: string;
  /** The top of the walls in 3D. */
  readonly cap: string;
  /** Light along the walls in 2D. */
  readonly glow: string | null;
  /** Lines around everything in 2D. */
  readonly ink: { readonly walls: string; readonly pieces: string } | null;
  /** Lines around everything in 3D. */
  readonly lines: EdgeLines | null;
  /** `null`: light is calculated. */
  readonly shade: Shade | null;
  readonly grid: string | null;
  /** What happens to walls in front of a room, when nobody chose something else. */
  readonly frontWalls: "cut" | "glass";
  readonly takesAccent: boolean;
  readonly light: LightKind;
  readonly lamps: number;
  readonly parts: PartColors;
  /** 2D has no light of its own, so in the dark its colours are darker. */
  readonly paperFloor: (color: string) => string;
  readonly paperPiece: (color: string) => string;
  /** `index` is the number of the room on its floor. */
  readonly floor: PaintFloor;
  readonly ground: PaintFloor;
  readonly wall: (material: WallMaterial, color: string | null, turn?: number) => Finish;
  /** `own` is the colour of one part, instead of the two of the piece. */
  readonly piece: (
    tone: Tone,
    color: string | null,
    wood: string | null,
    own?: string | null,
  ) => string;
}

type PaintFloor = (
  material: FloorMaterial,
  color: string | null,
  index: number,
  turn?: number,
) => Finish;

/** The colour of a part of a piece of furniture. */
export const pieceColor = (
  paint: Paint,
  { tone, role }: Pick<Part, "tone" | "role">,
  f: Pick<Furniture, "color" | "wood_color" | "part_colors"> & Partial<Pick<Furniture, "model">>,
): string =>
  paint.piece(
    tone,
    f.color ?? f.model?.color ?? null,
    f.wood_color,
    role ? (f.part_colors[role] ?? null) : null,
  );

const same = (color: string): string => color;

/** Text that one can read on this colour. */
const inkOn = (color: string): string => (luminance(parseHex(color)) > 0.5 ? "#04121f" : "#ffffff");

/** Boards and stones of one floor look more like each other. */
const calmer = (finish: Finish): Finish => {
  const { pattern } = finish;
  return pattern ? { ...finish, pattern: { ...pattern, spread: pattern.spread * 0.45 } } : finish;
};

/** A theme as it is by day or at night. Light from everywhere knows neither. */
function lookAt(look: Theme, daytime: Daytime): Theme {
  const { light, stage, shade } = look;
  if (daytime === "auto" || light === "even") return look;
  if (daytime === "night") {
    return {
      ...look,
      light: "night",
      stage: stage && { ...stage, back: stage.nightBack ?? (look.dark ? stage.back : NIGHT_SKY) },
      ...(shade ? { shade: { ...shade, dusk: shade.dusk ?? dusk(0.75) } } : {}),
    };
  }
  const { paper: _, ...bright } = look;
  const back = stage && (light === "night" ? DAY_SKY : stage.back);
  return {
    ...bright,
    light: "day",
    stage: stage && withoutNight({ ...stage, back: back! }),
    ...(shade ? { shade: { ...shade, shadow: shade.shadow || 0.34, dusk: null } } : {}),
  };
}

function withoutNight(stage: StageColors): StageColors {
  const { nightBack: _, ...rest } = stage;
  return rest;
}

function makePaint(
  theme: ThemeId,
  accent: string | null,
  darkHome: boolean,
  daytime: Daytime,
): Paint {
  const look = lookAt(LOOKS[theme], daytime);
  const dark = look.dark ?? darkHome;
  const own = look.takesAccent ? accent : null;
  const follows = look.dark === null && dark;
  const { paper } = look;
  const onPaper = (by: number): ((color: string) => string) =>
    paper
      ? (color) => fromLinear(toLinear(color).map((v, i) => v * paper[i]!) as unknown as Linear)
      : follows
        ? (color) => darken(color, by)
        : same;

  const { recolor: change } = look;
  const plain = change && ((color: string): string => fromLinear(change(toLinear(color))));
  /** A finish in the colours of the theme. Its pattern is only just visible. */
  const drawn = (finish: Finish, base: string): Finish =>
    recolor(
      calmer(finish),
      plain!(base),
      plain!((dark ? lighten : darken)(base, dark ? 0.1 : 0.2)),
      plain!(darken(base, 0.12)),
    );
  const floorOf = (material: FloorMaterial): string => NIGHT_FLOORS[material] ?? "#0e1629";
  const parts = plain
    ? (Object.fromEntries(
        Object.entries(PARTS).map(([name, color]) => [
          name,
          name in NIGHT ? plain(NIGHT[name as keyof typeof NIGHT]) : color,
        ]),
      ) as unknown as PartColors)
    : PARTS;

  return {
    key: `${theme}${own ?? ""}${dark ? "d" : "l"}${daytime}`,
    theme,
    dark,
    stage: look.stage && own ? { ...look.stage, accent: own, onAccent: inkOn(own) } : look.stage,
    top: own ?? look.top ?? "#59626e",
    cap: look.cap ?? (plain ? plain(NIGHT.cap) : (look.top ?? "#59626e")),
    glow: look.glow ? (own ?? look.glow) : null,
    ink: look.ink ? { ...look.ink, walls: own ?? look.ink.walls } : null,
    lines: look.lines ? { ...look.lines, walls: own ?? look.lines.walls } : null,
    shade: look.shade ?? null,
    grid: look.grid ?? null,
    frontWalls: look.shade ? "glass" : "cut",
    takesAccent: look.takesAccent ?? false,
    light: look.light,
    lamps: look.lamps ?? 1,
    parts,
    paperFloor: onPaper(0.68),
    paperPiece: onPaper(0.38),
    floor: (material, color, _, turn) =>
      plain
        ? drawn(floorFinish(material, null, turn), floorOf(material))
        : floorFinish(material, color, turn),
    ground: (material, color, index, turn) =>
      plain
        ? // A little different from each other, so that a path can be seen on the lawn.
          drawn(floorFinish(material, null, turn), lighten(floorOf(material), index % 2 ? 0.03 : 0))
        : floorFinish(material, color, turn),
    wall: (material, color, turn) =>
      plain ? drawn(wallFinish("paint", null), NIGHT.wall) : wallFinish(material, color, turn),
    piece: (tone, color, wood, own) => {
      if (!plain) return own ?? toneColor(tone, color, wood);
      if (tone === "shade" || tone === "fire") return toneColor(tone, color, wood);
      const base = NIGHT_TONES[tone];
      return look.keepsGreen && GREENS.has(tone) ? base : plain(base);
    },
  };
}

const paints = new Map<string, Paint>();

export function paintOf(
  theme: ThemeId,
  accent: string | null,
  darkHome: boolean,
  daytime: Daytime = "auto",
): Paint {
  const time = LOOKS[theme].light === "even" ? "auto" : daytime;
  const key = `${theme}|${accent}|${darkHome}|${time}`;
  let paint = paints.get(key);
  if (!paint) {
    if (paints.size > 40) paints.clear();
    paint = makePaint(theme, accent, darkHome, time);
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
    floor: paint.paperFloor(paint.floor("wood", null, 0).base),
    wall: paint.top,
    piece: paint.ink?.pieces ?? paint.paperPiece(paint.piece("main", "#7f9ab5", null)),
  };
};

/** Which theme is shown now. `sunIsDown` is null when Home Assistant does not know. */
export const themeNow = (
  day: ThemeId,
  night: ThemeId | null,
  sunIsDown: boolean | null,
): ThemeId => (night && sunIsDown ? night : day);
