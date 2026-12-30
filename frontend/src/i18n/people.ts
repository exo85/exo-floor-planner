/** Texts of the people in rooms. In an own file, because it is only loaded when somebody opens them. */
import en from "./people.en.json" with { type: "json" };
import { fill } from "./index.ts";

export type PeopleTextKey = keyof typeof en;

const texts: Record<string, string> = en;

/** Works like `t`, for the texts of the people in rooms. */
export const t = (key: PeopleTextKey, values?: Record<string, string | number>): string =>
  fill(texts[key] ?? key, values);
