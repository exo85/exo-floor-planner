/** The electrical installation on a plan. */
import { mdiFlashOutline } from "@mdi/js";
import type { Plan } from "../core/types.ts";
import { t } from "../i18n/index.ts";
import { LayerView, type LayerDesk, type LayerEvents } from "./layer-view.ts";

export class WiringView extends LayerView {
  protected readonly icon = mdiFlashOutline;

  protected get label(): string {
    return t("wiring.open");
  }

  protected async loadDesk(events: LayerEvents): Promise<LayerDesk> {
    const { WiringDesk } = await import("../wiring/index.ts");
    return new WiringDesk(events);
  }

  /** Without a breaker or a socket there is nothing to open. */
  protected isUseful(plan: Plan): boolean {
    return plan.circuits.length > 0 || plan.floors.some((f) => f.wiring.length > 0);
  }
}
