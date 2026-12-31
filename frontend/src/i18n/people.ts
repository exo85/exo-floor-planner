/** Texts of the people in rooms. In an own file, because it is only loaded when somebody opens them. */
import en from "./people.en.json" with { type: "json" };
import { fill } from "./index.ts";
import { textOf } from "./language.ts";

export type PeopleTextKey = keyof typeof en;

/** Works like `t`, for the texts of the people in rooms. */
export const t = (key: PeopleTextKey, values?: Record<string, string | number>): string =>
  fill(textOf("people", key, en), values);
