/** Decides whether a screen shows the plan in 2D or in 3D. */

export const VIEW_OPTIONS = ["2d", "3d", "auto"] as const;
export type ViewOption = (typeof VIEW_OPTIONS)[number];
export type ViewKind = "2d" | "3d";

export interface Hardware {
  readonly webgl: boolean;
  /** A processor does the work of the graphics chip. */
  readonly software: boolean;
  readonly cores: number;
  /** Gigabytes, when the browser tells it. */
  readonly memory: number | null;
}

/** Old wall tablets are happier with 2D. */
export const isWeak = ({ webgl, software, cores, memory }: Hardware): boolean =>
  !webgl || software || cores < 4 || (memory !== null && memory < 3);

/**
 * The choice of the person at this screen wins, then the setting of the card. `auto` asks
 * the hardware, which is only looked at when needed.
 */
export function chooseView(
  option: ViewOption,
  saved: ViewKind | null,
  hardware: () => Hardware,
): ViewKind {
  if (saved) return saved;
  if (option !== "auto") return option;
  return isWeak(hardware()) ? "2d" : "3d";
}
