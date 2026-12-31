/** Texts of the window of a player. In an own file, because it is only loaded when needed. */
import en from "./media.en.json" with { type: "json" };
import { fill } from "./index.ts";
import { textOf } from "./language.ts";

export type MediaTextKey = keyof typeof en;

/** Works like `t`, for the texts of a player. */
export const t = (key: MediaTextKey, values?: Record<string, string | number>): string =>
  fill(textOf("media", key, en), values);
