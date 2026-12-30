/** What somebody has chosen about the button of a device: words, size, icon and background. */
import { luminance, mixRgb, parseHex } from "./colors.ts";
import type { DeviceState } from "./device-state.ts";
import {
  MOST_ROWS,
  PLAIN_BUTTON,
  ROW_STATE,
  type ButtonRow,
  type ButtonStyle,
  type Device,
} from "./types.ts";

export interface ButtonLook {
  /** Own words, one line below the other. */
  readonly lines: readonly string[];
  /** Instead of `lines` and what the button says by itself. */
  readonly rows: readonly ButtonRow[] | null;
  /** The large icon of the device. */
  readonly showIcon: boolean;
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
    lines: style.rows ? [] : linesOf(style.text),
    rows: style.rows,
    showIcon: !style.rows || style.show_icon,
    stacked: style.stacked,
    size: style.size / 100,
    icon: style.icon,
    fill: tint && to ? `linear-gradient(${style.turn}deg, ${tint}, ${to})` : tint,
    ink: tint ? inkOn(tint, to ?? tint) : null,
    // Nobody may overlook a problem or an alert.
    opacity: isQuiet ? style.opacity / 100 : 1,
  };
}

export const EMPTY_ROW: ButtonRow = { icon: null, text: "", shows: [], size: 100 };

/** The lines that a button has now, to start from when somebody wants to decide about each one. */
export function rowsToStart(
  style: Pick<ButtonStyle, "text">,
  saysState: boolean,
  values: Device["values"],
): ButtonRow[] {
  const rows: ButtonRow[] = [
    ...linesOf(style.text).map((text) => ({ ...EMPTY_ROW, text })),
    ...(saysState ? [{ ...EMPTY_ROW, shows: [ROW_STATE] }] : []),
    ...values.map(({ entity, name }) => ({ ...EMPTY_ROW, text: name ?? "", shows: [entity] })),
  ];
  return rows.length > 0 ? rows.slice(0, MOST_ROWS) : [{ ...EMPTY_ROW, shows: [ROW_STATE] }];
}

/**
 * The lines when the button has other values than before. What is gone is in no line any more, a
 * new value gets its own line, and one instead of another takes its place.
 */
export function followValues(
  style: ButtonStyle | null,
  before: Device["values"],
  after: Device["values"],
): ButtonStyle | null {
  if (!style?.rows) return style;
  const [old, now] = [before, after].map((values) => values.map((v) => v.entity)) as [
    string[],
    string[],
  ];
  const added = now.filter((id) => !old.includes(id));
  const other = (id: string): string | null =>
    old.length === now.length ? (now[old.indexOf(id)] ?? null) : null;
  const rows = style.rows.flatMap((row): ButtonRow[] => {
    const shows = row.shows.flatMap((id) => {
      if (id === ROW_STATE || now.includes(id)) return [id];
      const next = other(id);
      return next && !row.shows.includes(next) ? [next] : [];
    });
    const isLeft = shows.length > 0 || row.shows.length === 0 || row.icon || row.text;
    return isLeft ? [{ ...row, shows }] : [];
  });
  const used = new Set(rows.flatMap((row) => row.shows));
  const more = added.filter((id) => !used.has(id)).map((id) => ({ ...EMPTY_ROW, shows: [id] }));
  return { ...style, rows: [...rows, ...more].slice(0, MOST_ROWS) };
}
