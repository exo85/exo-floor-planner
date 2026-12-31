/** Texts of the electrical installation. In an own file, because it is only loaded when needed. */
import en from "./wiring.en.json" with { type: "json" };
import { fill } from "./index.ts";
import { textOf } from "./language.ts";

export type WiringTextKey = keyof typeof en;

/** Works like `t`, for the texts of the electrical installation. */
export const t = (key: WiringTextKey, values?: Record<string, string | number>): string =>
  fill(textOf("wiring", key, en), values);
