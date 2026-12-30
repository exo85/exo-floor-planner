/** The energy settings of Home Assistant for the demo house: a sunny day in spring. */
import type { EntityState } from "../../frontend/src/core/entity-state.ts";
import type { DeviceRegistryEntry, EntityRegistryEntry } from "../../frontend/src/data/hass.ts";
import type { FakeHome } from "./fake-hass.ts";

interface Consumer {
  readonly name: string;
  readonly watts: number;
  /** Kilowatt hours today, in 7 and in 30 days. */
  readonly kwh: readonly [number, number, number];
  /** Another entity of the same device, which is on the plan already. */
  readonly with?: string;
  readonly area?: string;
}

const CONSUMERS: Readonly<Record<string, Consumer>> = {
  heat_pump: { name: "Heat pump", watts: 520, kwh: [4.6, 38, 171], area: "garden" },
  dishwasher: { name: "Dishwasher", watts: 1150, kwh: [1.1, 6.3, 25], area: "kitchen" },
  washing_machine: {
    name: "Washing machine",
    watts: 0,
    kwh: [0.9, 5.2, 23],
    with: "switch.washing_machine",
  },
  wallbox: { name: "Wallbox", watts: 0, kwh: [0, 31, 118], area: "garage" },
  fridge: { name: "Fridge", watts: 65, kwh: [0.8, 5.5, 24], area: "kitchen" },
  tv: { name: "TV", watts: 95, kwh: [0.6, 5.1, 21], with: "media_player.living_room" },
  server: { name: "Server", watts: 85, kwh: [2, 14.3, 61], with: "switch.server_rack" },
  computer: { name: "Computer", watts: 110, kwh: [0.5, 4.4, 19], area: "study" },
  heater: { name: "Bathroom heater", watts: 0, kwh: [0.4, 3.1, 12], area: "bathroom" },
};
/** Lamps and small things that nobody measures. */
const REST = 335;

const COUNTERS: Readonly<Record<string, readonly [number, number, number]>> = {
  "sensor.solar_energy": [18.4, 121, 498],
  "sensor.grid_import": [2.1, 34, 158],
  "sensor.grid_export": [6.2, 35, 131],
  "sensor.battery_charged": [4, 26.5, 109],
  "sensor.battery_discharged": [2.9, 25.1, 103],
  ...Object.fromEntries(Object.entries(CONSUMERS).map(([id, c]) => [`sensor.${id}_energy`, c.kwh])),
};

const PREFS = {
  energy_sources: [
    {
      type: "grid",
      stat_energy_from: "sensor.grid_import",
      stat_energy_to: "sensor.grid_export",
      stat_rate: "sensor.grid_power",
    },
    { type: "solar", stat_energy_from: "sensor.solar_energy", stat_rate: "sensor.solar_power" },
    {
      type: "battery",
      stat_energy_from: "sensor.battery_discharged",
      stat_energy_to: "sensor.battery_charged",
      stat_rate: "sensor.battery_power",
      stat_soc: "sensor.battery_level",
    },
  ],
  // Without the sensors for right now, as most people have it. They are found by themselves.
  device_consumption: Object.keys(CONSUMERS).map((id) => ({
    stat_consumption: `sensor.${id}_energy`,
  })),
};

const sensor = (id: string, name: string, value: number, unit: "W" | "kWh" | "%"): EntityState => ({
  entity_id: `sensor.${id}`,
  state: String(value),
  attributes: {
    friendly_name: name,
    unit_of_measurement: unit,
    device_class: { W: "power", kWh: "energy", "%": "battery" }[unit],
    state_class: unit === "kWh" ? "total_increasing" : "measurement",
  },
});

export class FakeEnergy {
  /** Counters without numbers, for the tests. */
  readonly silent = new Set<string>();
  private readonly home: FakeHome;
  private solar = 4200;
  private battery = -1200;
  private readonly watts = new Map(Object.entries(CONSUMERS).map(([id, c]) => [id, c.watts]));
  private seconds = 0;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(home: FakeHome) {
    this.home = home;
  }

  /** Adds everything to a new home. */
  static install(
    states: Record<string, EntityState>,
    entities: Record<string, EntityRegistryEntry>,
    devices: Record<string, DeviceRegistryEntry>,
  ): void {
    const add = (state: EntityState, device_id: string | null, area_id: string | null): void => {
      const now = new Date().toISOString();
      states[state.entity_id] = { ...state, last_changed: now, last_updated: now };
      entities[state.entity_id] = { entity_id: state.entity_id, device_id, area_id };
    };
    add(sensor("solar_power", "Solar power", 4200, "W"), null, null);
    add(sensor("grid_power", "Grid power", -640, "W"), null, null);
    add(sensor("battery_power", "Battery power", -1200, "W"), null, null);
    add(sensor("battery_level", "Battery level", 78, "%"), null, null);
    for (const [id, { name, watts, kwh, area, with: other }] of Object.entries(CONSUMERS)) {
      devices[id] = { id, name, area_id: area ?? null };
      add(sensor(`${id}_power`, `${name} power`, watts, "W"), id, null);
      add(sensor(`${id}_energy`, `${name} energy`, 100 + kwh[2], "kWh"), id, null);
      if (other && entities[other]) entities[other] = { ...entities[other], device_id: id };
    }
  }

  /** Null when it is no question about energy. */
  answer(message: Record<string, unknown> & { type: string }): unknown {
    if (message.type === "energy/get_prefs") return PREFS;
    if (message.type === "recorder/statistics_during_period") return {};
    if (message.type !== "recorder/statistic_during_period") return null;
    const { start_time } = message["fixed_period"] as { start_time: string };
    const days = (Date.now() - Date.parse(start_time)) / 86_400_000;
    const id = String(message["statistic_id"]);
    const values = this.silent.has(id) ? undefined : COUNTERS[id];
    if (!values) return { change: null };
    // Longer than a month: about as much as in the last one.
    const more = days <= 31 ? 1 : days / 30;
    return { change: values[days <= 1.05 ? 0 : days <= 7.05 ? 1 : 2] * more };
  }

  /** A switch that belongs to something with a sensor. */
  switched(id: string, on: boolean): void {
    if (id !== "switch.washing_machine") return;
    this.watts.set("washing_machine", on ? 1930 : 0);
    this.show();
  }

  /** Clouds, and devices that need a little more or less. Only for people, not for tests. */
  start(): void {
    this.timer = setInterval(() => {
      this.seconds += 3;
      const cloud = Math.max(0, Math.sin(this.seconds / 19)) ** 3;
      this.solar = Math.round(4300 * (1 - 0.65 * cloud) + 90 * Math.sin(this.seconds / 5));
      for (const [id, { watts }] of Object.entries(CONSUMERS)) {
        if (watts > 0) this.watts.set(id, Math.round(watts * (0.96 + Math.random() * 0.08)));
      }
      this.battery = this.solar > 2500 ? -1200 : this.solar > 1900 ? 0 : 500;
      this.show();
    }, 3000);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  private show(): void {
    const used = [...this.watts.values()].reduce((a, b) => a + b, REST);
    const states = { ...this.home.hass.states };
    const time = new Date().toISOString();
    const put = (id: string, value: number): void => {
      const old = states[`sensor.${id}`]!;
      if (old.state === String(value)) return;
      states[old.entity_id] = {
        ...old,
        state: String(value),
        last_changed: time,
        last_updated: time,
      };
    };
    put("solar_power", this.solar);
    put("battery_power", this.battery);
    put("grid_power", used - this.solar - this.battery);
    for (const [id, watts] of this.watts) put(`${id}_power`, watts);
    this.home.update({ states });
  }
}
