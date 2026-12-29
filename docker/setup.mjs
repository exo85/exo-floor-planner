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
