/** What the clock at home says, also for somebody who looks at the plan from another country. */
import type { HomeAssistant } from "./hass.ts";

let clock: { readonly zone: string; readonly format: Intl.DateTimeFormat } | null = null;

/** Minutes since midnight. */
export function minutesAtHome(hass: HomeAssistant | undefined, now = new Date()): number {
  const zone = hass?.config?.time_zone;
  if (zone) {
    try {
      if (clock?.zone !== zone) {
        const format = new Intl.DateTimeFormat("en-GB", {
          timeZone: zone,
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        });
        clock = { zone, format };
      }
      const [hours, minutes] = clock.format.format(now).split(":");
      return Number(hours) * 60 + Number(minutes);
    } catch {
      // An old browser does not know this place. Then its own clock has to do.
    }
  }
  return now.getHours() * 60 + now.getMinutes();
}
