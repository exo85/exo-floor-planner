/**
 * Metres, or feet and inches, in everything that one reads and types in the editor. There is
 * only one editor on a page, and every field in it uses the same unit.
 */
import {
  areaText,
  lengthText,
  parseLength,
  sizeText as sizes,
  type LengthUnit,
} from "../core/lengths.ts";

let current: LengthUnit = "m";

export const setLengthUnit = (unit: LengthUnit): void => {
  current = unit;
};
export const currentUnit = (): LengthUnit => current;

export const metres = (value: number): string => lengthText(value, current);
/** While one draws, with as many digits all the time. */
export const measure = (value: number): string =>
  current === "m" ? `${value.toFixed(2)} m` : lengthText(value, current);
export const sizeText = (...values: readonly number[]): string => sizes(values, current);
export const surface = (squareMetres: number): string => areaText(squareMetres, current);
/** What somebody typed for something long, in metres. */
export const readMetres = (text: string): number | null => parseLength(text, current);
