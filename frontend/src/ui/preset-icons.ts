/** Pictures for presets. Only for the list and the editor, so dashboards stay small. */
import {
  mdiBriefcaseOutline,
  mdiFlashOutline,
  mdiHomeOutline,
  mdiMovieOpenOutline,
  mdiPalmTree,
  mdiPartyPopper,
  mdiShieldHomeOutline,
  mdiStarOutline,
  mdiWalk,
  mdiWeatherNight,
  mdiWhiteBalanceSunny,
} from "@mdi/js";
import type { SVGTemplateResult } from "lit";
import type { PresetIcon } from "../core/types.ts";
import { iconPath } from "./icons.ts";

const PATHS: Readonly<Record<PresetIcon, string>> = {
  day: mdiWhiteBalanceSunny,
  night: mdiWeatherNight,
  away: mdiWalk,
  holiday: mdiPalmTree,
  security: mdiShieldHomeOutline,
  energy: mdiFlashOutline,
  home: mdiHomeOutline,
  movie: mdiMovieOpenOutline,
  party: mdiPartyPopper,
  work: mdiBriefcaseOutline,
  star: mdiStarOutline,
};

export const presetIcon = (name: PresetIcon): SVGTemplateResult => iconPath(PATHS[name]);
