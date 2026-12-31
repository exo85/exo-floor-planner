/** Texts of "What happened". In an own file, because it is only loaded when somebody opens it. */
import en from "./news.en.json" with { type: "json" };
import { fill } from "./index.ts";
import { textOf } from "./language.ts";

export type NewsTextKey = keyof typeof en;

/** Works like `t`, for the texts of this window. */
export const t = (key: NewsTextKey, values?: Record<string, string | number>): string =>
  fill(textOf("news", key, en), values);
