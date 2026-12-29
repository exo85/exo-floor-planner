/** Texts of the alarm window. In an own file, because it is only loaded when somebody opens it. */
import en from "./alarm.en.json" with { type: "json" };
import { fill } from "./index.ts";

export type AlarmTextKey = keyof typeof en;

const texts: Record<string, string> = en;

/** Works like `t`, for the texts of the alarm window. */
export const t = (key: AlarmTextKey, values?: Record<string, string | number>): string =>
  fill(texts[key] ?? key, values);
