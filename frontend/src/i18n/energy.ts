/** Texts about energy. In an own file, because it is only loaded when somebody opens it. */
import en from "./energy.en.json" with { type: "json" };
import { fill } from "./index.ts";
import { textOf } from "./language.ts";

export type EnergyTextKey = keyof typeof en;

/** Works like `t`, for the texts about energy. */
export const t = (key: EnergyTextKey, values?: Record<string, string | number>): string =>
  fill(textOf("energy", key, en), values);
