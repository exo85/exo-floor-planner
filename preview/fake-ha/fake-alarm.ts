/** An alarm like Alarmo for the demo house, with an invented week. The code is 1234. */
import type { FakeHome } from "./fake-hass.ts";

export const ALARM = "alarm_control_panel.alarmo";
import { pastNews } from "./fake-news.ts";
import { pastPresence } from "./fake-people.ts";

const GARAGE = "alarm_control_panel.garage";
const CODE = "1234";
const DAY = 24 * 60 * 60 * 1000;
/** Shorter than in real life, so that nobody has to wait. */
const LEAVE = 8;
const ENTER = 10;

const SENSORS: Readonly<Record<string, { area: string; motion?: boolean }>> = {
  "binary_sensor.front_door": { area: "house" },
  "binary_sensor.terrace_door": { area: "house" },
  "binary_sensor.kitchen_window": { area: "house" },
  "binary_sensor.bedroom_window": { area: "house" },
  "binary_sensor.bathroom_window": { area: "house" },
  "binary_sensor.hall_motion": { area: "house", motion: true },
  "binary_sensor.landing_motion": { area: "house", motion: true },
};

interface Row {
  s: string;
  a: Record<string, unknown>;
  lu: number;
}

const attributes = (more: Record<string, unknown> = {}): Record<string, unknown> => ({
  friendly_name: "Alarm (code 1234)",
  supported_features: 1 + 2 + 4 + 32,
  code_format: "number",
  code_arm_required: false,
  changed_by: null,
  arm_mode: null,
  next_state: null,
  open_sensors: null,
  bypassed_sensors: null,
  delay: null,
  last_triggered: null,
  ...more,
});

export const alarmEntities = [
  { entity_id: ALARM, state: "disarmed", attributes: attributes() },
  {
    entity_id: GARAGE,
    state: "armed_home",
    attributes: attributes({ friendly_name: "Garage", arm_mode: "armed_home" }),
  },
];

/** `[days ago, hour, minute, second]` */
type When = readonly [number, number, number, number?];

const time = ([days, hour, minute, second = 0]: When): number =>
  new Date(Date.now() - days * DAY).setHours(hour, minute, second, 0) / 1000;

const row = (when: When, s: string, more: Record<string, unknown> = {}): Row => ({
  s,
  a: attributes(more),
  lu: time(when),
});

const away = { arm_mode: "armed_away" };
const inFront = { "binary_sensor.front_door": "on" };

/** What happened to the alarm. The third night is the interesting one. */
const PAST: readonly Row[] = [
  row([6, 7, 40], "arming", { ...away, changed_by: "Anna" }),
  row([6, 7, 41], "armed_away", { ...away, changed_by: "Anna" }),
  row([6, 16, 20], "pending", { ...away, open_sensors: inFront }),
  row([6, 16, 20, 14], "disarmed", { changed_by: "Ben" }),
  row([5, 7, 52], "disarmed", { open_sensors: { "binary_sensor.kitchen_window": "on" } }),
  row([5, 7, 54], "arming", { ...away, changed_by: "Anna" }),
  row([5, 7, 55], "armed_away", { ...away, changed_by: "Anna" }),
  row([5, 17, 3], "pending", { ...away, open_sensors: inFront }),
  row([5, 17, 3, 21], "disarmed", { changed_by: "Anna" }),
  row([3, 23, 10], "armed_night", { arm_mode: "armed_night", changed_by: "Ben" }),
  row([2, 2, 41, 7], "triggered", {
    arm_mode: "armed_night",
    open_sensors: { "binary_sensor.terrace_door": "on" },
  }),
  row([2, 2, 44, 30], "disarmed", { changed_by: "Ben" }),
  row([1, 8, 5], "arming", { ...away, changed_by: "Ben" }),
  row([1, 8, 6], "armed_away", { ...away, changed_by: "Ben" }),
  row([1, 15, 48], "pending", { ...away, open_sensors: inFront }),
  row([1, 15, 48, 12], "disarmed", { changed_by: "Anna" }),
];

/** What the sensors noticed that night. */
const NIGHT: readonly (readonly [string, number])[] = [
  ["binary_sensor.terrace_door", 7],
  ["binary_sensor.hall_motion", 33],
  ["binary_sensor.landing_motion", 58],
  ["binary_sensor.hall_motion", 121],
  ["binary_sensor.front_door", 134],
];

const past = (id: string): Row[] => {
  if (id === ALARM) return [...PAST];
  const presence = pastPresence(id);
  if (presence) return presence;
  const news = pastNews(id);
  if (/^(person|lock)\./.test(id)) return news;
  const start = time([2, 2, 41, 0]);
  return [
    ...news,
    { s: "off", a: {}, lu: time([7, 0, 0]) },
    ...NIGHT.flatMap(([sensor, at]) =>
      sensor === id
        ? [
            { s: "on", a: {}, lu: start + at },
            { s: "off", a: {}, lu: start + at + 9 },
          ]
        : [],
    ),
    ...[1, 5, 6].flatMap((day): Row[] => {
      const came = PAST.find(
        (p) => p.s === "pending" && Math.abs(p.lu - time([day, 16, 0])) < 5000,
      );
      if (!came || (id !== "binary_sensor.front_door" && id !== "binary_sensor.hall_motion"))
        return [];
      const lu = came.lu + (id === "binary_sensor.front_door" ? 0 : 6);
      return [
        { s: "on", a: {}, lu },
        { s: "off", a: {}, lu: lu + 20 },
      ];
    }),
  ].sort((a, b) => a.lu - b.lu);
};

export class FakeAlarm {
  private readonly home: FakeHome;
  private readonly rows = new Map<string, Row[]>();
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(home: FakeHome) {
    this.home = home;
  }

  /** Remembers what happens while the page is open. */
  record(id: string, state: string, a: Record<string, unknown>): void {
    const rows = this.rows.get(id) ?? [];
    rows.push({ s: state, a: { ...a }, lu: Date.now() / 1000 });
    this.rows.set(id, rows);
    const alarm = this.home.hass.states[ALARM];
    if (SENSORS[id] && state === "on" && alarm && /^(armed|pending)/.test(alarm.state)) {
      this.noticed(id);
    }
  }

  history(message: Record<string, unknown>): Record<string, Row[]> {
    const from = Date.parse(String(message["start_time"])) / 1000;
    const to = message["end_time"] ? Date.parse(String(message["end_time"])) / 1000 : Infinity;
    return Object.fromEntries(
      (message["entity_ids"] as string[]).map((id) => {
        const all = [...past(id), ...(this.rows.get(id) ?? [])];
        const before = all.filter((r) => r.lu < from).slice(-1);
        const now = all.filter((r) => r.lu >= from && r.lu <= to);
        return [id, [...before, ...now]];
      }),
    );
  }

  answer(type: string): unknown {
    if (type === "alarmo/entities") {
      return [
        { entity_id: ALARM, area_id: "house" },
        { entity_id: GARAGE, area_id: "garage" },
      ];
    }
    if (type === "alarmo/areas") {
      return { house: { name: "House" }, garage: { name: "Garage" } };
    }
    return Object.fromEntries(
      Object.entries(SENSORS).map(([id, { area, motion }]) => [
        id,
        {
          area,
          enabled: true,
          // At night and with somebody at home, people move around.
          modes: ["armed_away", "armed_vacation", ...(motion ? [] : ["armed_home", "armed_night"])],
          always_on: false,
          type: motion ? "motion" : id.endsWith("window") ? "window" : "door",
        },
      ]),
    );
  }

  private set(id: string, state: string, more: Record<string, unknown>): void {
    const { friendly_name } = this.home.hass.states[id]!.attributes;
    this.home.set(id, state, attributes({ friendly_name, ...more }));
  }

  /** Returns whether it was for an alarm. */
  service(id: string, service: string, data: Record<string, unknown>): boolean {
    const state = this.home.hass.states[id];
    if (!state || !id.startsWith("alarm_control_panel.")) return false;
    clearTimeout(this.timer);
    const right = data["code"] === CODE;
    const by = right ? "Anna" : null;
    if (service === "alarm_disarm") {
      // Like Alarmo: a wrong code changes nothing, and nobody says so.
      if (right) this.set(id, "disarmed", { changed_by: by });
      return true;
    }
    const name = service === "arm" ? String(data["mode"]) : service.replace("alarm_arm_", "");
    const arm_mode = `armed_${name}`;
    const open = Object.entries(SENSORS).filter(
      ([sensor, { motion }]) =>
        id === ALARM && !motion && this.home.hass.states[sensor]?.state === "on",
    );
    const open_sensors = Object.fromEntries(open.map(([sensor]) => [sensor, "on"]));
    if (open.length > 0 && !data["force"]) {
      this.set(id, "disarmed", { open_sensors });
      return true;
    }
    const bypassed_sensors = open.length > 0 ? Object.keys(open_sensors) : null;
    const more = { arm_mode, changed_by: by, bypassed_sensors };
    this.set(id, "arming", { ...more, next_state: arm_mode, delay: LEAVE });
    this.timer = setTimeout(() => this.set(id, arm_mode, more), LEAVE * 1000);
    return true;
  }

  private noticed(sensor: string): void {
    const { arm_mode } = this.home.hass.states[ALARM]!.attributes;
    const more = { arm_mode, open_sensors: { [sensor]: "on" } };
    const alarm = (): void => {
      this.set(ALARM, "triggered", { ...more, last_triggered: new Date().toISOString() });
    };
    // There is time to disarm it at the front door. Everything else sets it off at once.
    clearTimeout(this.timer);
    if (sensor === "binary_sensor.front_door") {
      this.set(ALARM, "pending", { ...more, next_state: "triggered", delay: ENTER });
      this.timer = setTimeout(alarm, ENTER * 1000);
    } else alarm();
  }
}
