/** What the counters on a plan have counted today, this week, this month and so on. */
import type { ReactiveController, ReactiveControllerHost } from "lit";
import { isCounter, periodStart } from "../core/periods.ts";
import type { CountPeriod, Device } from "../core/types.ts";
import { COUNT_AGAIN_MS } from "./counted.ts";
import type { HomeAssistant } from "./hass.ts";

type Counting = Pick<Device, "entity_id" | "period">;

export interface Counted {
  readonly period: CountPeriod;
  /** In the unit of the sensor. Null when Home Assistant has no statistics of it. */
  readonly value: number | null;
}

/** Home Assistant needs this long until it knows something about a period that just began. */
const JUST_BEGUN_MS = 3 * COUNT_AGAIN_MS;
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** The first day of a week, as somebody has set it in Home Assistant: 0 is Sunday. */
export function firstWeekday(hass: HomeAssistant): number {
  const { first_weekday = "language", language = hass.language ?? "en" } = hass.locale ?? {};
  const chosen = DAYS.indexOf(first_weekday);
  if (chosen >= 0) return chosen;
  try {
    // Not in the types yet, and not in every browser.
    const locale = new Intl.Locale(language) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    return ((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 1) % 7;
  } catch {
    return 1;
  }
}

export class CountedValues implements ReactiveController {
  private readonly host: ReactiveControllerHost;
  /** By counter and first moment. `undefined` while nobody has answered. */
  private readonly values = new Map<string, number | null | undefined>();
  private hass: HomeAssistant | undefined;
  private devices: readonly Counting[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(host: ReactiveControllerHost) {
    this.host = host;
    host.addController(this);
  }

  hostConnected(): void {
    if (this.hass) this.follow(this.hass, this.devices);
  }

  hostDisconnected(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.values.clear();
  }

  /** Asks for what is new. Call it as often as you like. */
  follow(hass: HomeAssistant, devices: readonly Counting[]): void {
    this.hass = hass;
    this.devices = devices;
    const wanted = new Map<string, readonly [id: string, start: Date]>();
    for (const device of devices) {
      const start = this.startOf(device, hass);
      if (start) wanted.set(keyOf(device.entity_id, start), [device.entity_id, start]);
    }
    for (const key of this.values.keys()) if (!wanted.has(key)) this.values.delete(key);
    for (const [key, [id, start]] of wanted) {
      if (this.values.has(key)) continue;
      this.values.set(key, undefined);
      void this.ask(hass, key, id, start);
    }
    if (wanted.size === 0) {
      clearTimeout(this.timer);
      this.timer = undefined;
    } else {
      this.timer ??= setTimeout(this.again, untilNext());
    }
  }

  /** `undefined`: it shows what the sensor itself says. Null: nobody has answered yet. */
  of(device: Counting, hass: HomeAssistant): Counted | null | undefined {
    const start = this.startOf(device, hass);
    if (!start) return undefined;
    const value = this.values.get(keyOf(device.entity_id, start));
    return value === undefined ? null : { period: device.period!, value };
  }

  private startOf({ entity_id, period }: Counting, hass: HomeAssistant): Date | null {
    if (!period || !isCounter(hass.states[entity_id])) return null;
    return periodStart(period, new Date(), period === "week" ? firstWeekday(hass) : 1);
  }

  private readonly again = (): void => {
    this.timer = undefined;
    const { hass, devices } = this;
    if (!hass) return;
    const known = new Set(this.values.keys());
    // What just began is asked there.
    this.follow(hass, devices);
    const asked = new Set<string>();
    for (const device of devices) {
      const start = this.startOf(device, hass);
      if (!start) continue;
      const key = keyOf(device.entity_id, start);
      if (!known.has(key) || asked.has(key)) continue;
      asked.add(key);
      void this.ask(hass, key, device.entity_id, start);
    }
    this.host.requestUpdate();
  };

  private async ask(hass: HomeAssistant, key: string, id: string, start: Date): Promise<void> {
    try {
      // Without `units`, the answer has the unit of the sensor.
      const { change } = await hass.callWS<{ change?: number | null }>({
        type: "recorder/statistic_during_period",
        fixed_period: { start_time: start.toISOString() },
        statistic_id: id,
        types: ["change"],
      });
      if (!this.values.has(key)) return;
      this.values.set(key, checked(change, hass, id, start));
      this.host.requestUpdate();
    } catch {
      // The last number stays until Home Assistant answers again.
    }
  }
}

/** Every five minutes, and as soon as a new day begins. */
function untilNext(): number {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  return Math.min(COUNT_AGAIN_MS, midnight - now.getTime() + 1000);
}

const keyOf = (id: string, start: Date): string => `${id} ${start.getTime()}`;

function checked(
  change: number | null | undefined,
  hass: HomeAssistant,
  id: string,
  start: Date,
): number | null {
  if (typeof change !== "number") return Date.now() - start.getTime() < JUST_BEGUN_MS ? 0 : null;
  if (hass.states[id]?.attributes["state_class"] === "total") return change;
  // This one never goes down. If it did, something was wrong in this time, and the number too.
  return change > -0.01 ? Math.max(0, change) : null;
}
