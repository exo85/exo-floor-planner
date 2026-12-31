/** What is written in a home, in our units: metres and degrees. */
import { roundMm } from "../../geometry/vec.ts";
import type { XmlElement } from "./xml.ts";

export function numberOf(e: XmlElement, name: string, otherwise: number): number {
  const text = e.attributes[name];
  const value = text ? Number(text) : NaN;
  return Number.isFinite(value) ? value : otherwise;
}

/** Null when it is missing, or so far away that something is wrong. */
export function metres(e: XmlElement, name: string): number | null {
  const value = numberOf(e, name, NaN) / 100;
  return Math.abs(value) <= 5000 ? roundMm(value) : null;
}

export const degrees = (e: XmlElement, name: string): number => {
  const value = (numberOf(e, name, 0) * 180) / Math.PI;
  return (Math.round((((value % 360) + 360) % 360) * 10) / 10) % 360;
};

/** "FF336699" becomes "#336699". */
export function colorOf(e: XmlElement, name: string): string | null {
  const text = e.attributes[name];
  return text && /^[0-9a-f]{8}$/i.test(text) ? `#${text.slice(2).toLowerCase()}` : null;
}

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
export const nameOf = (e: XmlElement): string => (e.attributes["name"] ?? "").trim().slice(0, 100);
export const isShown = (e: XmlElement): boolean => e.attributes["visible"] !== "false";
