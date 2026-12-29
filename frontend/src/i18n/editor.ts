/** Texts of the editor. In an own file, so that dashboards do not load them. */
import en from "./editor.en.json" with { type: "json" };
import { fill } from "./index.ts";

export type EditorTextKey = keyof typeof en;

const texts: Record<string, string> = en;

/** Works like `t`, for the texts of the editor. */
export const t = (key: EditorTextKey, values?: Record<string, string | number>): string =>
  fill(texts[key] ?? key, values);
