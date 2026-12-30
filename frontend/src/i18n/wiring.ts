/** Texts of the electrical installation. In an own file, because it is only loaded when needed. */
import en from "./wiring.en.json" with { type: "json" };
import { fill } from "./index.ts";

export type WiringTextKey = keyof typeof en;

const texts: Record<string, string> = en;

/** Works like `t`, for the texts of the electrical installation. */
export const t = (key: WiringTextKey, values?: Record<string, string | number>): string =>
  fill(texts[key] ?? key, values);
