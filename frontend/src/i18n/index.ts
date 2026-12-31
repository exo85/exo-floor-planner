import en from "./en.json" with { type: "json" };
import { textOf } from "./language.ts";

export type TextKey = keyof typeof en;

/** Replaces `{name}` with a value. The result is plain text, never HTML. */
export function fill(text: string, values?: Record<string, string | number>): string {
  if (!values) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

/** Returns the text for a key. */
export const t = (key: TextKey, values?: Record<string, string | number>): string =>
  fill(textOf("base", key, en), values);
