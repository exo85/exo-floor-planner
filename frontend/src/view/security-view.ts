/** How safe the home is: what cameras and sensors see, doors and windows, the alarm, and smoke. */
import { mdiShieldSearch } from "@mdi/js";
import { hasSecurity } from "../core/security.ts";
import type { Plan } from "../core/types.ts";
import type { HomeAssistant } from "../data/hass.ts";
import { t } from "../i18n/index.ts";
import { LayerView, type LayerDesk, type LayerEvents } from "./layer-view.ts";

export class SecurityView extends LayerView {
  protected readonly icon = mdiShieldSearch;

  protected get label(): string {
    return t("security.open");
  }

  protected async loadDesk(events: LayerEvents): Promise<LayerDesk> {
    const { SecurityDesk } = await import("../security/index.ts");
    return new SecurityDesk(events);
  }

  protected isUseful(plan: Plan, hass: HomeAssistant): boolean {
    return hasSecurity(plan, hass.states);
  }
}
