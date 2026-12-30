/**
 * Lengths as people write them. A plan always has metres. In feet, one reads and types
 * something like 5' 3".
 */
export const LENGTH_SYSTEMS = ["auto", "metric", "imperial"] as const;
/** `auto`: as in the settings of Home Assistant. */
export type LengthSystem = (typeof LENGTH_SYSTEMS)[number];

export type LengthUnit = "m" | "ft";

export const FOOT = 0.3048;
export const INCH = 0.0254;

/** `home` is the unit for distances that Home Assistant has, such as `km` or `mi`. */
export function lengthUnit(system: LengthSystem, home: string | undefined): LengthUnit {
  if (system !== "auto") return system === "imperial" ? "ft" : "m";
  return home === "mi" || home === "ft" ? "ft" : "m";
}

const short = (value: number, digits: number): string => String(Number(value.toFixed(digits)));

export function lengthText(metres: number, unit: LengthUnit): string {
  if (unit === "m") return `${short(metres, 2)} m`;
  // First the rounding, so that there are never 12 inches.
  const tenths = Math.round((Math.abs(metres) / INCH) * 10);
  const sign = metres < 0 && tenths > 0 ? "-" : "";
  const feet = Math.floor(tenths / 120);
  const inches = `${short((tenths % 120) / 10, 1)}"`;
  return `${sign}${feet > 0 ? `${feet}' ` : ""}${inches}`;
}

/** Of something that has a width, a depth and so on. */
export const sizeText = (sizes: readonly number[], unit: LengthUnit): string =>
  unit === "m"
    ? `${sizes.map((v) => short(v, 2)).join(" × ")} m`
    : sizes.map((v) => lengthText(v, unit)).join(" × ");

export const areaText = (squareMetres: number, unit: LengthUnit): string =>
  unit === "m"
    ? `${squareMetres.toFixed(1)} m²`
    : `${Math.round(squareMetres / (FOOT * FOOT))} ft²`;

/** The steps that things can snap to. */
export const gridSteps = (unit: LengthUnit): { value: number; label: string }[] =>
  unit === "m"
    ? [0.01, 0.05, 0.1, 0.25, 0.5].map((value) => ({
        value,
        label: `${Math.round(value * 100)} cm`,
      }))
    : [0.5, 1, 2, 3, 6, 12].map((inches) => {
        const value = Number((inches * INCH).toFixed(4));
        return { value, label: lengthText(value, unit) };
      });

const METRES = { m: 1, cm: 0.01, ft: FOOT, in: INCH } as const;
type AnyUnit = keyof typeof METRES;

/** "3", "3.5", "1/2" or "3 1/2". */
function parseAmount(text: string): number | null {
  const [, whole, over, under] = /^(\d*\.?\d+|\d+\.)?(?:(?:^|\s+)(\d+)\/(\d+))?$/.exec(text) ?? [];
  if (whole === undefined && over === undefined) return null;
  const part = over === undefined ? 0 : Number(over) / Number(under);
  const value = Number(whole ?? 0) + part;
  return Number.isFinite(value) ? value : null;
}

/**
 * What somebody typed, in metres. `usual` is the unit of a number without one. After feet,
 * a number without a unit is in inches.
 */
export function parseLength(text: string, usual: AnyUnit): number | null {
  const clean = text
    .trim()
    .toLowerCase()
    .replace(/,/g, ".")
    .replace(/''|[“”″]/g, '"')
    .replace(/[‘’′]/g, "'")
    .replace(/feet|foot/g, "ft")
    .replace(/inches|inch/g, "in");
  const minus = clean.startsWith("-");
  const rest = minus ? clean.slice(1).trim() : clean;
  if (!rest || /^[-+]/.test(rest)) return null;

  const feet = /^([\d./\s]+?)\s*(?:'|ft)\s*(.*)$/.exec(rest);
  let metres: number | null;
  if (feet) {
    const whole = parseAmount(feet[1]!);
    const inches = feet[2] ? parseAmount(feet[2].replace(/\s*(?:"|in)$/, "")) : 0;
    metres = whole === null || inches === null ? null : whole * FOOT + inches * INCH;
  } else {
    const [, amount, unit] = /^([\d./\s]+?)\s*("|in|cm|m)?$/.exec(rest) ?? [];
    if (amount === undefined) return null;
    const own = unit === '"' ? "in" : ((unit as AnyUnit | undefined) ?? usual);
    // "5 3" is short for 5 feet and 3 inches.
    const pair = own === "ft" ? /^(\d+)\s+(\d*\.?\d+(?:\s+\d+\/\d+)?)$/.exec(amount) : null;
    const [a, b] = pair ? [parseAmount(pair[1]!), parseAmount(pair[2]!)] : [parseAmount(amount), 0];
    metres = a === null || b === null ? null : a * METRES[own] + b * INCH;
  }
  if (metres === null) return null;
  return minus ? -metres : metres;
}
