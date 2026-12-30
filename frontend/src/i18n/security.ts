/** Texts of the security view. In an own file, because it is only loaded when needed. */
import en from "./security.en.json" with { type: "json" };
import { fill } from "./index.ts";

export type SecurityTextKey = keyof typeof en;

const texts: Record<string, string> = en;

/** Works like `t`, for the texts of the security view. */
export const t = (key: SecurityTextKey, values?: Record<string, string | number>): string =>
  fill(texts[key] ?? key, values);
