/** Texts of "Where is…?". In an own file, because it is only loaded when somebody opens it. */
import en from "./find.en.json" with { type: "json" };
import { fill } from "./index.ts";
import { textOf } from "./language.ts";

export type FindTextKey = keyof typeof en;

/** Works like `t`, for the texts of the search. */
export const t = (key: FindTextKey, values?: Record<string, string | number>): string =>
  fill(textOf("find", key, en), values);
