/** Texts of the list of presets. In an own file, because it is only loaded when somebody opens it. */
import en from "./presets.en.json" with { type: "json" };
import { fill } from "./index.ts";

export type PresetsTextKey = keyof typeof en;

const texts: Record<string, string> = en;

/** Works like `t`, for the texts of the presets. */
export const t = (key: PresetsTextKey, values?: Record<string, string | number>): string =>
  fill(texts[key] ?? key, values);
