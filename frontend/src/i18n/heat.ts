/** Texts of the heat maps. In an own file, because it is only loaded when somebody opens one. */
import en from "./heat.en.json" with { type: "json" };
import { fill } from "./index.ts";
import { textOf } from "./language.ts";

export type HeatTextKey = keyof typeof en;

/** Works like `t`, for the texts of the heat maps. */
export const t = (key: HeatTextKey, values?: Record<string, string | number>): string =>
  fill(textOf("heat", key, en), values);
