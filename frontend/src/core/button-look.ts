/** What somebody has chosen about the button of a device: words, size, icon and background. */
import { luminance, mixRgb, parseHex } from "./colors.ts";
import type { DeviceState } from "./device-state.ts";
import { PLAIN_BUTTON, type Device } from "./types.ts";

export interface ButtonLook {
  /** Own words, one line below the other. */
  readonly lines: readonly string[];
  readonly stacked: boolean;
  /** Of the text. 1 is the usual one. */
  readonly size: number;
  readonly icon: string | null;
  /** The chosen background for CSS: one colour, or from one to another. */
  readonly fill: string | null;
  /** The colour of what stands on it. */
  readonly ink: string | null;
  /** Of the background. */
  readonly opacity: number;
}

/** White or nearly black, whatever one can read on both colours. */
function inkOn(from: string, to: string): string {
  return luminance(mixRgb(parseHex(from), parseHex(to), 0.5)) > 0.55 ? "#1d1d1d" : "#ffffff";
}

function linesOf(text: string | null): string[] {
  const lines = (text ?? "").split("\n").map((line) => line.trim());
  while (lines.length > 0 && !lines[0]) lines.shift();
  while (lines.length > 0 && !lines[lines.length - 1]) lines.pop();
  return lines;
}

export function buttonLook(
  device: Device,
  { tint, isOn, isQuiet }: Pick<DeviceState, "tint" | "isOn" | "isQuiet">,
): ButtonLook {
  const style = device.style ?? PLAIN_BUTTON;
  const to = isOn ? style.fill_on : style.fill_off;
  return {
    lines: linesOf(style.text),
    stacked: style.stacked,
    size: style.size / 100,
    icon: style.icon,
    fill: tint && to ? `linear-gradient(${style.turn}deg, ${tint}, ${to})` : tint,
    ink: tint ? inkOn(tint, to ?? tint) : null,
    // Nobody may overlook a problem or an alert.
    opacity: isQuiet ? style.opacity / 100 : 1,
  };
}
