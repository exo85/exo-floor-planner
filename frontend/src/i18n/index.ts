import en from "./en.json" with { type: "json" };

export type TextKey = keyof typeof en;

const texts: Record<string, string> = en;

/**
 * Returns the text for a key. `{name}` placeholders are replaced with the given values.
 * The result is plain text, never HTML.
 */
export function t(key: TextKey, values?: Record<string, string | number>): string {
  const text = texts[key] ?? key;
  if (!values) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}
