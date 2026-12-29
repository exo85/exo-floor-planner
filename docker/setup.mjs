/**
 * Prepares the test Home Assistant: user, floors, areas, Exo Floor Planner and a dashboard.
 * Safe to run again: it only adds what is missing.
 */
import { readFile } from "node:fs/promises";
import { connect } from "./ha-client.mjs";

const url = process.env.HA_URL ?? "http://localhost:8123";
const ha = await connect(url);

const FLOORS = { ground: "Ground floor", first: "First floor", attic: "Attic" };
const AREAS = {
  "Living room": ["ground", ["living_room", "terrace_door", "robot_vacuum"]],
  Kitchen: ["ground", ["kitchen", "coffee", "fridge"]],
  Hall: ["ground", ["hall", "front_door"]],
  Study: ["ground", ["study"]],
  Toilet: ["ground", ["toilet"]],
  "Utility room": ["ground", ["utility", "washing"]],
  Garage: ["ground", ["garage"]],
  Garden: ["ground", ["terrace_light", "path_light", "mailbox", "porch"]],
  Bedroom: ["first", ["bedroom", "bedside", "wardrobe"]],
  Bathroom: ["first", ["bathroom"]],
  "Blue room": ["first", ["blue_room"]],
  "Green room": ["first", ["green_room"]],
  "Guest room": ["first", ["guest_room"]],
  Landing: ["first", ["landing"]],
  Studio: ["attic", ["studio", "attic"]],
  Cinema: ["attic", ["cinema"]],
  Storage: ["attic", ["storage", "server"]],
};

const floors = await ha.ws({ type: "config/floor_registry/list" });
const floorIds = {};
for (const [level, [key, name]] of Object.entries(FLOORS).entries()) {
  const floor =
    floors.find((f) => f.name === name) ??
    (await ha.ws({ type: "config/floor_registry/create", name, level }));
  floorIds[key] = floor.floor_id;
}

const areas = await ha.ws({ type: "config/area_registry/list" });
const entities = await ha.ws({ type: "config/entity_registry/list" });
for (const [name, [floor, prefixes]] of Object.entries(AREAS)) {
  const known = areas.find((a) => a.name.toLowerCase() === name.toLowerCase());
  const { area_id } = known
    ? await ha.ws({
        type: "config/area_registry/update",
        area_id: known.area_id,
        floor_id: floorIds[floor],
      })
    : await ha.ws({ type: "config/area_registry/create", name, floor_id: floorIds[floor] });
  for (const entity of entities) {
    const object = entity.entity_id.split(".")[1];
    const ours = entity.platform === "template" || entity.platform === "generic_thermostat";
    if (ours && entity.area_id !== area_id && prefixes.some((p) => object.startsWith(p))) {
      await ha.ws({
        type: "config/entity_registry/update",
        entity_id: entity.entity_id,
        area_id,
      });
    }
  }
}

const entries = await ha.ws({ type: "config_entries/get", domain: "exo_floor_planner" });
if (!entries.length) {
  const flow = await ha.post("/api/config/config_entries/flow", { handler: "exo_floor_planner" });
  await ha.post(`/api/config/config_entries/flow/${flow.flow_id}`, {});
}

const plans = await ha.ws({ type: "exo_floor_planner/plan/list" });
if (!plans.length) {
  await setFirstStates();
  const file = new URL("../tests/fixtures/plans/valid/demo-house.json", import.meta.url);
  await ha.ws({
    type: "exo_floor_planner/plan/import",
    data: JSON.parse(await readFile(file, "utf8")),
  });
}

await setUpEnergy();

const dashboards = await ha.ws({ type: "lovelace/dashboards/list" });
if (!dashboards.some((d) => d.url_path === "plan-demo")) {
  await ha.ws({
    type: "lovelace/dashboards/create",
    url_path: "plan-demo",
    title: "Plan demo",
    icon: "mdi:home-floor-g",
    show_in_sidebar: true,
    require_admin: false,
    mode: "storage",
  });
  await ha.ws({
    type: "lovelace/config/save",
    url_path: "plan-demo",
    config: {
      views: [
        {
          title: "Home",
          type: "sections",
          max_columns: 2,
          sections: [
            { type: "grid", column_span: 2, cards: [{ type: "custom:exo-floor-planner-card" }] },
          ],
        },
      ],
    },
  });
}

const [entry] = await ha.ws({ type: "config_entries/get", domain: "exo_floor_planner" });
ha.close();
console.log(`Exo Floor Planner: ${entry.state}. Open ${url} and log in with demo / demo.`);
if (entry.state !== "loaded") process.exit(1);

/** The demo entities are "unknown" until something sets them. */
async function setFirstStates() {
  const call = (action, entity_id, service_data = {}) => {
    const [domain, service] = action.split(".");
    return ha.ws({ type: "call_service", domain, service, service_data, target: { entity_id } });
  };
  const ids = (domain) =>
    entities
      .filter((e) => e.platform === "template" && e.entity_id.startsWith(`${domain}.`))
      .map((e) => e.entity_id);
  await call("light.turn_on", ids("light"), { brightness: 200 });
  await call("light.turn_off", ids("light"));
  await call("light.turn_on", ["light.living_room_ceiling", "light.landing_light"]);
  await call("light.turn_on", "light.living_room_tv_strip", { rgb_color: [90, 130, 255] });
  await call("light.turn_on", "light.blue_room_ceiling", { rgb_color: [70, 140, 255] });
  await call("switch.turn_off", ids("switch"));
  await call("switch.turn_on", "switch.coffee_machine");
  await call("fan.turn_off", ids("fan"));
  await call("cover.open_cover", ids("cover"));
  await call("cover.close_cover", "cover.garage_door");
  await call("cover.set_cover_position", "cover.living_room_blind_right", { position: 40 });
  await call("lock.lock", ids("lock"));
  await call("vacuum.return_to_base", ids("vacuum"));
}

/** Like Settings > Energy. With 35 invented days, so that there is something to see. */
async function setUpEnergy() {
  const known = await ha.ws({ type: "energy/get_prefs" }).catch(() => null);
  if (known?.energy_sources.length) return;
  // Kilowatt hours per hour, by day (7 to 19 o'clock) and by night.
  const counters = {
    solar_energy: [1.6, 0],
    grid_import: [0, 0.35],
    grid_export: [0.6, 0],
    battery_charged: [0.35, 0],
    battery_discharged: [0, 0.3],
    dishwasher_energy: [0.09, 0],
    washing_machine_energy: [0.08, 0],
    heat_pump_energy: [0.15, 0.25],
    fridge_energy: [0.03, 0.03],
  };
  const states = await ha.ws({ type: "get_states" });
  const hour = 3_600_000;
  const hours = 35 * 24;
  const now = Math.floor(Date.now() / hour) * hour;
  for (const [id, [day, night]] of Object.entries(counters)) {
    let sum = 0;
    const stats = Array.from({ length: hours }, (_, i) => {
      const start = new Date(now - (hours - i) * hour);
      sum += start.getHours() >= 7 && start.getHours() < 19 ? day : night;
      return { start: start.toISOString(), sum };
    });
    // Home Assistant starts counting a new sensor at 0, with the value that it has now. So the
    // invented past has to end like that. Otherwise the first count after it is a big jump.
    const end = Number(states.find((s) => s.entity_id === `sensor.${id}`).state);
    for (const stat of stats) {
      stat.sum -= sum;
      stat.state = end + stat.sum;
    }
    await ha.ws({
      type: "recorder/import_statistics",
      metadata: {
        has_mean: false,
        mean_type: 0,
        unit_class: "energy",
        has_sum: true,
        name: null,
        source: "recorder",
        statistic_id: `sensor.${id}`,
        unit_of_measurement: "kWh",
      },
      stats,
    });
  }
  const grid = {
    type: "grid",
    stat_energy_from: "sensor.grid_import",
    stat_energy_to: "sensor.grid_export",
    stat_rate: "sensor.grid_power",
    cost_adjustment_day: 0,
  };
  const solar = {
    type: "solar",
    stat_energy_from: "sensor.solar_energy",
    stat_rate: "sensor.solar_power",
  };
  const battery = {
    type: "battery",
    stat_energy_from: "sensor.battery_discharged",
    stat_energy_to: "sensor.battery_charged",
    stat_rate: "sensor.battery_power",
  };
  const devices = ["dishwasher", "washing_machine", "heat_pump", "fridge"].map((id) => ({
    stat_consumption: `sensor.${id}_energy`,
    stat_rate: `sensor.${id}_power`,
  }));
  const save = (batteries) =>
    ha.ws({
      type: "energy/save_prefs",
      energy_sources: [grid, solar, ...batteries],
      device_consumption: devices,
    });
  // Older versions do not know the level of a battery.
  await save([{ ...battery, stat_soc: "sensor.battery_level" }]).catch(() => save([battery]));
}
