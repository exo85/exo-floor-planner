/**
 * The invented three-floor demo house, built with the same functions as the editor.
 * Used by the demo page, the test Home Assistant, the tests and the screenshots.
 */
import { wireDemo } from "./wire.ts";
import { addBalcony, addBalconyDoor, addBalconyPosts } from "../../frontend/src/core/balcony.ts";
import { layRoofWindows } from "../../frontend/src/core/roof-windows.ts";
import { PLAIN_ROOF } from "../../frontend/src/core/roof.ts";
import { snapFurnitureToWall, nearestWall } from "../../frontend/src/core/snap.ts";
import {
  GROUND_KINDS,
  addDevice,
  addFloor,
  addFurniture,
  addGround,
  addOpening,
  addRoom,
  emptyPlan,
  stripAlong,
  updateFloor,
  updateItem,
} from "../../frontend/src/core/ops.ts";
import { labelPoint } from "../../frontend/src/core/geometry/polygon.ts";
import { newPreset } from "../../frontend/src/core/presets.ts";
import { openAbove, stairsFromBelow } from "../../frontend/src/core/stairwell.ts";
import type {
  Chore,
  Device,
  Floor,
  FloorMaterial,
  Furniture,
  Ground,
  Opening,
  OpeningType,
  Plan,
  Point,
  Preset,
  Room,
} from "../../frontend/src/core/types.ts";

const OUTER = 0.3;

/** Green fronts, light sides and a dark top. */
const KITCHEN = { top: "#4a4f55", body: "#e8e6df", front: "#7f9a8b", handle: "#c9a227" } as const;

class FloorBuilder {
  floor: Floor;

  constructor(floor: Floor) {
    this.floor = floor;
  }

  room(name: string, area_id: string, floor_material: FloorMaterial, points: Point[]): this {
    const { floor, id } = addRoom(this.floor, points, { name, area_id });
    this.floor = updateItem(floor, { kind: "room", id }, { floor_material });
    return this;
  }

  /** Lawn, terrace and so on. */
  ground(points: Point[], options: Partial<Ground>): this {
    this.floor = addGround(this.floor, points, options).floor;
    return this;
  }

  /** With its railing, and a glass door from the house. */
  balcony(name: string, points: Point[], door: Partial<Opening> = {}): this {
    const drawn = addBalcony(this.floor, points, "glass_railing", name);
    const { floor, id } = addBalconyDoor(drawn.floor, drawn.id)!;
    this.floor = updateItem(floor, { kind: "opening", id }, door);
    return this;
  }

  /** Another floor, or another finish or colour for the walls. */
  look(name: string, patch: Partial<Room>): this {
    const { id } = this.floor.rooms.find((r) => r.name === name)!;
    this.floor = updateItem(this.floor, { kind: "room", id }, patch);
    return this;
  }

  /** Makes the walls on the outline of the house thicker. */
  outerWalls(): this {
    const uses = (a: Point, b: Point): number =>
      this.floor.rooms.filter((r) =>
        [a, b].every((p) => r.points.some((q) => q[0] === p[0] && q[1] === p[1])),
      ).length;
    this.floor = {
      ...this.floor,
      walls: this.floor.walls.map((w) => (uses(w.a, w.b) < 2 ? { ...w, thickness: OUTER } : w)),
    };
    return this;
  }

  opening(type: OpeningType, at: Point, options: Partial<Opening> = {}): this {
    const wall = nearestWall(this.floor, at, 0.05);
    if (!wall) throw new Error(`No wall at ${at.join(", ")}`);
    const { floor, id } = addOpening(this.floor, wall.wallId, wall.offset, type)!;
    this.floor = updateItem(floor, { kind: "opening", id }, options);
    return this;
  }

  /** Pieces that belong against a wall are put there, like in the editor. */
  put(type: string, at: Point, options: Partial<Furniture> & { free?: boolean } = {}): this {
    const { free, ...patch } = options;
    const { floor, id } = addFurniture(this.floor, type, at, options.rotation ?? 0);
    this.floor = updateItem(floor, { kind: "furniture", id }, patch);
    const piece = this.floor.furniture.find((f) => f.id === id)!;
    const snapped = free ? null : snapFurnitureToWall(this.floor, at, piece, 0.45);
    if (snapped && options.rotation === undefined) {
      const [x, y] = snapped.point;
      this.floor = updateItem(
        this.floor,
        { kind: "furniture", id },
        { x, y, rotation: snapped.rotation },
      );
    }
    return this;
  }

  device(entity: string, at: Point | string, options: Partial<Device> = {}): this {
    const point: Point =
      typeof at === "string" ? labelPoint(this.floor.rooms.find((r) => r.name === at)!.points) : at;
    const { floor, id } = addDevice(this.floor, entity, point);
    this.floor = updateItem(floor, { kind: "device", id }, options);
    return this;
  }
}

function groundFloor(empty: Floor): Floor {
  return (
    new FloorBuilder({ ...empty, name: "Ground floor", ha_floor_id: "ground_floor" })
      .room("Living room", "living_room", "wood", [
        [0, 0],
        [6, 0],
        [6, 5.2],
        [0, 5.2],
      ])
      .room("Kitchen", "kitchen", "tile", [
        [6, 0],
        [11, 0],
        [11, 4.2],
        [6, 4.2],
      ])
      .room("Hall", "hall", "stone", [
        [3.6, 5.2],
        [6, 5.2],
        [6, 4.2],
        [8.6, 4.2],
        [8.6, 8.4],
        [3.6, 8.4],
      ])
      .room("Study", "study", "dark_wood", [
        [0, 5.2],
        [3.6, 5.2],
        [3.6, 8.4],
        [0, 8.4],
      ])
      .room("Toilet", "toilet", "tile", [
        [8.6, 4.2],
        [11, 4.2],
        [11, 6],
        [8.6, 6],
      ])
      .room("Utility room", "utility_room", "tile", [
        [8.6, 6],
        [11, 6],
        [11, 8.4],
        [8.6, 8.4],
      ])
      .room("Garage", "garage", "concrete", [
        [11, 2.4],
        [14.8, 2.4],
        [14.8, 8.4],
        [11, 8.4],
      ])
      .outerWalls()
      .opening("opening", [6, 2.1], { width: 1.8 })
      .opening("sliding_door", [3, 0], { width: 2.4, contact_entity: "binary_sensor.terrace_door" })
      .opening("window", [0, 1.4], { cover_entity: "cover.living_room_blind_left" })
      .opening("window", [0, 3.8], { cover_entity: "cover.living_room_blind_right" })
      .opening("door", [5.2, 5.2], { hinge: "right" })
      .opening("door", [3.6, 5.9])
      .opening("window", [0, 6.8], { width: 1.4 })
      .opening("window", [1.8, 8.4], { width: 1.4 })
      .opening("door", [7.2, 8.4], {
        width: 1,
        contact_entity: "binary_sensor.front_door",
        lock_entity: "lock.front_door_lock",
      })
      .opening("door", [8.6, 5.1], { width: 0.8 })
      .opening("door", [8.6, 6.8], { width: 0.8, hinge: "right" })
      .opening("door", [11, 7.6], { width: 0.85, swing: "out" })
      .opening("door", [7.9, 4.2], { swing: "out" })
      .opening("window", [11, 1.2], { contact_entity: "binary_sensor.kitchen_window" })
      .opening("window", [8.7, 0], { width: 1.8 })
      .opening("garage_door", [12.9, 8.4], { width: 2.6, cover_entity: "cover.garage_door" })
      .look("Living room", { floor_material: "herringbone", wall_color: "#efe7d8" })
      .look("Kitchen", { floor_material: "large_tile", wall_material: "metro" })
      .look("Study", { wall_color: "#c9d8d3" })
      .look("Toilet", {
        floor_material: "hexagon",
        wall_material: "wainscot",
        wall_color: "#a9c3c9",
      })
      .look("Utility room", { floor_material: "small_tile" })
      .put("rug", [2.3, 3.55], { w: 2.8, d: 1.9, color: "#8fa3a8" })
      .put("corner_sofa", [2.3, 2.2], { free: true, color: "#6d7f8b" })
      .put("coffee_table", [2.1, 3.6])
      .put("tv", [2.2, 4.9], { w: 1.8, entity: "media_player.living_room" })
      .put("armchair", [4.6, 3.7], { rotation: 90, color: "#c2855a" })
      .put("bookshelf", [0.8, 0.4], { w: 1.1 })
      .put("plant", [5.5, 0.55], { chores: [chore("sensor.living_room_plant")] })
      .put("vacuum_dock", [5.75, 2.1], {
        entity: "vacuum.robot_vacuum",
        travel: { place: "sensor.robot_vacuum_room", battery: null, charging: null },
      })
      .put("plant", [0.55, 4.7], { w: 0.4, d: 0.4, h: 0.9 })
      .put("dishwasher", [6.45, 0.5], {
        entity: "sensor.dishwasher_power",
        show_state: true,
        values: [{ entity: "sensor.dishwasher_energy", name: null, period: "day" }],
      })
      .put("kitchen_counter", [7.45, 0.5], {
        w: 1.3,
        doors: 1,
        drawers: 3,
        drawers_at: "left",
        part_colors: KITCHEN,
      })
      .put("wall_cabinet", [6.7, 0.3], { w: 1, part_colors: KITCHEN })
      .put("hood", [9.4, 0.4], { w: 0.7 })
      .put("kitchen_sink", [8.6, 0.5], { part_colors: KITCHEN })
      .put("stove", [9.4, 0.5])
      .put("kitchen_counter", [9.95, 0.5], { w: 0.5, doors: 0, drawers: 4, part_colors: KITCHEN })
      .put("fridge", [10.5, 0.5], {
        door_entities: ["binary_sensor.fridge_door"],
        entity: "sensor.fridge_power",
      })
      .put("dining_table", [8.6, 2.5])
      .put("chair", [8.1, 1.85])
      .put("chair", [9.1, 1.85])
      .put("chair", [8.1, 3.15], { rotation: 180 })
      .put("chair", [9.1, 3.15], { rotation: 180 })
      .put("stairs", [4.95, 7.7], {
        rotation: 90,
        d: 2.4,
        stairs: { steps: null, railing: "left", closed: false, turn: "right" },
      })
      .put("desk", [0.5, 6.8])
      // Only linked to the furniture: the plan shows what it plays.
      .put("smart_speaker", [0.45, 6.1], { z: 0.74, entity: "media_player.study_speaker" })
      .put("office_chair", [1.15, 6.8], { rotation: 90 })
      .put("bookshelf", [1.6, 5.45], { w: 1.6 })
      .put("toilet", [10.6, 5.1])
      .put("washbasin", [9.9, 4.5], { w: 0.5, d: 0.4 })
      .put("washing_machine", [9.6, 6.4])
      .put("washing_machine", [10.3, 6.4], { chores: [chore("sensor.washing_machine_ready")] })
      .put("laundry_basket", [10.7, 8])
      .put("fuse_box", [8.8, 7.85])
      .put("coat_rack", [7.6, 4.4], { w: 0.9 })
      .put("car", [12.9, 5.6], {
        rotation: 0,
        color: "#7c93a6",
        travel: {
          place: "binary_sensor.car_at_home",
          battery: "sensor.car_battery",
          charging: "binary_sensor.car_charging",
        },
      })
      .put("storage_rack", [13.2, 2.75], { w: 2, color: "#7d93a8" })
      .put("bicycle", [11.65, 5.2], { free: true, color: "#c2553f" })
      .put("battery", [14.65, 6.3])
      .put("inverter", [11.2, 2.9])
      .put("wallbox", [14.7, 4.3], { entity: "sensor.wallbox_power" })
      .ground(
        [
          [-9, -9],
          [24, -9],
          [24, 15],
          [-9, 15],
        ],
        GROUND_KINDS.lawn,
      )
      .ground(
        [
          [0.4, -4.4],
          [8.4, -4.4],
          [8.4, 0],
          [0.4, 0],
        ],
        {
          ...GROUND_KINDS.terrace,
          name: "Terrace",
          area_id: "garden",
        },
      )
      .ground(
        stripAlong(
          [
            [7.2, 8.4],
            [7.2, 11],
            [8.4, 13],
            [8.4, 15],
          ],
          1.3,
        ),
        GROUND_KINDS.path,
      )
      .ground(
        [
          [11.15, 8.4],
          [14.65, 8.4],
          [14.65, 15],
          [11.15, 15],
        ],
        GROUND_KINDS.driveway,
      )
      .ground(
        [
          [0.6, 8.7],
          [5.4, 8.7],
          [5.4, 9.6],
          [0.6, 9.6],
        ],
        GROUND_KINDS.bed,
      )
      .put("garden_set", [2.6, -2.2], { free: true, color: "#8ba0a8" })
      .put("garden_lounge", [6.8, -2.9], { free: true, color: "#d9cdb8" })
      .put("parasol", [2.6, -2.2], { free: true, color: "#d98d6f" })
      .put("bbq", [0.95, -0.6], { free: true, rotation: 0 })
      .put("heat_pump", [-0.6, 6.2], { free: true, rotation: 90, entity: "sensor.heat_pump_power" })
      .put("pool", [14.2, -4.6], { free: true, w: 7, d: 3.4 })
      .put("sun_lounger", [11.4, -1.5], { free: true, color: "#cfe3e8" })
      .put("sun_lounger", [12.5, -1.5], { free: true, color: "#cfe3e8" })
      .put("tree", [-5.6, -5.4], { free: true, w: 3.4, d: 3.4 })
      .put("tree", [-5.2, 11.6], { free: true })
      .put("tree", [20.6, 4.6], { free: true, w: 3.6, d: 3.6 })
      .put("conifer", [21.6, -6.2], { free: true })
      .put("hedge", [-3, -8.6], { free: true, w: 10 })
      .put("hedge", [17.6, -8.6], { free: true, w: 10 })
      .put("bush", [-1.4, 1.2], { free: true })
      .put("bush", [-1.6, 8.2], { free: true })
      .put("flower_bed", [1.8, 9.15], { free: true, w: 2.2, d: 0.7, color: "#c2557a" })
      .put("flower_bed", [4.2, 9.15], { free: true, w: 2.2, d: 0.7, color: "#d3a03a" })
      .put("trampoline", [18.8, 0.4], { free: true, color: "#35677a" })
      .put("waste_bins", [15.9, 8.9], {
        free: true,
        rotation: 0,
        chores: [
          chore("sensor.paper_bin", "Paper", "#3f78b5"),
          chore("sensor.garden_waste", "Garden", "#4f8a4c"),
        ],
      })
      .put("mailbox", [9.6, 14.2], {
        free: true,
        color: "#a8493c",
        chores: [chore("input_boolean.demo_post")],
        door_entities: ["binary_sensor.mailbox"],
      })
      // The lamps themselves are the buttons. There is no icon for them.
      .put("floor_lamp", [4.15, 2.35], { entity: "light.reading_lamp" })
      .put("garden_lamp", [6.2, 10.6], { free: true, entity: "light.path_light" })
      .device("light.living_room_ceiling", [2.6, 2.9])
      .device("light.living_room_floor_lamp", [5.45, 4.65], { z: 1.5 })
      .device("light.living_room_tv_strip", [0.9, 4.95], { z: 0.6 })
      .device("sensor.living_room_temperature", [4.6, 1.3])
      .device("climate.living_room_thermostat", [5.6, 3.4])
      .device("vacuum.robot_vacuum", [5.55, 1.2])
      .device("media_player.living_room", [2.9, 4.8])
      .device("light.kitchen_ceiling", [8.6, 2.5])
      .device("light.kitchen_counter", [7.2, 0.75], { z: 1.6 })
      .device("switch.coffee_machine", [6.65, 0.75])
      .device("light.hall_ceiling", [7.2, 6.2])
      .device("lock.front_door_lock", [6.4, 8])
      .device("alarm_control_panel.alarmo", [8.3, 7.7], { z: 1.4 })
      .device("binary_sensor.hall_motion", [6.4, 4.75])
      .device("light.study_desk_lamp", [0.7, 7.5], { z: 1.1 })
      .device("sensor.study_co2", [2.3, 7])
      .device("light.toilet_light", [9.5, 5.3])
      .device("light.utility_room_light", [9.7, 7.3])
      .device("switch.washing_machine", [10.3, 6.5])
      .device("sensor.washing_machine_energy", [10.35, 7.95], { period: "month" })
      .device("binary_sensor.utility_room_leak", [9.1, 8])
      .device("light.garage_light", [12.9, 3.7])
      .device("sensor.garage_temperature", [14.1, 7.5])
      .device("camera.demo_camera", [14.3, 2.9], {
        camera: { direction: 38, angle: 95, range: 6, motion_entity: null },
      })
      .device("camera.demo_camera_without_stream", [8.5, 8.75], {
        z: 2.4,
        display: "picture",
        camera: {
          direction: 12,
          angle: 100,
          range: 6.5,
          motion_entity: "binary_sensor.porch_motion",
        },
      })
      .device("light.terrace_light", [4.6, -0.7], { z: 2.2 }).floor
  );
}

const chore = (entity: string, name: string | null = null, color: string | null = null): Chore => ({
  entity,
  name,
  color,
  limit: null,
});

function firstFloor(empty: Floor): Floor {
  return new FloorBuilder({ ...empty, name: "First floor", ha_floor_id: "first_floor" })
    .room("Bedroom", "bedroom", "carpet", [
      [0, 0],
      [5, 0],
      [5, 4.4],
      [0, 4.4],
    ])
    .room("Bathroom", "bathroom", "tile", [
      [5, 0],
      [8, 0],
      [8, 3.2],
      [5, 3.2],
    ])
    .room("Blue room", "blue_room", "wood", [
      [8, 0],
      [11, 0],
      [11, 4.4],
      [8, 4.4],
    ])
    .room("Green room", "green_room", "wood", [
      [8, 4.4],
      [11, 4.4],
      [11, 8.4],
      [8, 8.4],
    ])
    .room("Guest room", "guest_room", "carpet", [
      [0, 4.4],
      [3.6, 4.4],
      [3.6, 8.4],
      [0, 8.4],
    ])
    .room("Landing", "landing", "wood", [
      [3.6, 4.4],
      [5, 4.4],
      [5, 3.2],
      [8, 3.2],
      [8, 8.4],
      [3.6, 8.4],
    ])
    .outerWalls()
    .opening("window", [2.5, 0], {
      width: 1.8,
      contact_entity: "binary_sensor.bedroom_window",
      cover_entity: "cover.bedroom_blind",
    })
    .opening("window", [6.5, 0], {
      width: 0.9,
      height: 0.8,
      sill: 1.3,
      contact_entity: "binary_sensor.bathroom_window",
    })
    .opening("window", [9.4, 0])
    .opening("window", [11, 6.4], { width: 1.5 })
    .opening("window", [0, 6.6], { width: 1.5 })
    .opening("window", [7, 8.4], { width: 1.2 })
    .opening("door", [4.3, 4.4], { width: 0.85, swing: "out" })
    .opening("door", [6.6, 3.2], { width: 0.85, swing: "out" })
    .opening("door", [8, 3.8], { width: 0.85, hinge: "right", swing: "out" })
    .opening("door", [8, 5.6], { width: 0.85, swing: "out" })
    .opening("door", [3.6, 5.4], { width: 0.85 })
    .look("Bedroom", { wall_color: "#d5dee0" })
    .look("Bathroom", { floor_material: "marble", wall_material: "tile" })
    .look("Blue room", {
      floor_material: "wide_planks",
      wall_material: "stripes",
      wall_color: "#dfe8f2",
    })
    .look("Green room", { floor_material: "wide_planks", floor_turn: 90, wall_color: "#d3e3cf" })
    .put("rug", [1.9, 2.2], { w: 2.6, d: 2.6, color: "#b9a58c" })
    .put("double_bed", [1.2, 2.2], { color: "#6f87a0" })
    .put("nightstand", [0.4, 1])
    .put("nightstand", [0.4, 3.4])
    .put("wardrobe", [4.6, 1.6], {
      w: 2.2,
      color: "#d9d2c5",
      door_entities: ["binary_sensor.wardrobe_door"],
    })
    .put("bathtub", [5.45, 1.1])
    .put("double_washbasin", [6.6, 0.4], { w: 1.2, color: "#a98a68" })
    .put("shower", [7.45, 0.65], { rotation: 0 })
    .put("toilet", [7.55, 2.4])
    .put("single_bed", [10.3, 1.2], { color: "#5b8dc9" })
    .put("desk", [8.45, 1.4])
    .put("office_chair", [9.05, 1.4], { rotation: 90, color: "#5b8dc9" })
    .put("wardrobe", [10.1, 4], { w: 1.3, color: "#dfe5ea" })
    .put("play_tent", [8.7, 3.2], { free: true, w: 1, d: 1, color: "#e3a13c" })
    .put("single_bed", [10.3, 7.2], { color: "#6fae7c" })
    .put("desk", [9.6, 4.8])
    .put("office_chair", [9.6, 5.4], { rotation: 180, color: "#6fae7c" })
    .put("wardrobe", [8.4, 7.5], {
      w: 1.4,
      drawers: 2,
      color: "#dfe5ea",
      part_colors: { front: "#8fb39a" },
    })
    .put("double_bed", [1.4, 5.5], { color: "#c08a7a" })
    .put("sideboard", [3.35, 7.2])
    .put("stairs", [4.95, 7.7], { rotation: 90, d: 2.4 })
    .put("plant", [6.45, 7.95])
    .put("attic_ladder", [7.3, 7], {
      free: true,
      h: empty.height,
      door_entities: ["binary_sensor.attic_hatch"],
    })
    .balcony(
      "Balcony",
      [
        [0.3, 8.55],
        [3.3, 8.55],
        [3.3, 10],
        [0.3, 10],
      ],
      { width: 1.6 },
    )
    .put("bistro_set", [2.5, 9.35], { free: true, rotation: 0 })
    .device("light.bedroom_ceiling", [2.9, 2.2])
    .device("light.bedside_lamp", [0.45, 3.4], { z: 0.8 })
    .device("sensor.bedroom_temperature", [3.6, 0.8])
    .device("binary_sensor.bedroom_window", [1.2, 0.5])
    .device("light.bathroom_mirror", [6.6, 0.9], { z: 1.9 })
    .device("fan.bathroom_fan", [7.4, 1.6])
    .device("climate.bathroom_thermostat", [5.6, 2.6])
    .device("light.blue_room_ceiling", [9.4, 2.4])
    .device("light.green_room_ceiling", [9.5, 6.3])
    .device("light.landing_light", [6.2, 5.4])
    .device("binary_sensor.landing_motion", [7.3, 4.3])
    .device("light.guest_room_lamp", [2.8, 6.8], { z: 1.4 }).floor;
}

function attic(empty: Floor): Floor {
  return new FloorBuilder({ ...empty, name: "Attic", ha_floor_id: "attic" })
    .room("Studio", "studio", "wood", [
      [0, 0],
      [6.4, 0],
      [6.4, 8.4],
      [0, 8.4],
    ])
    .room("Cinema", "cinema", "carpet", [
      [6.4, 0],
      [11, 0],
      [11, 4.8],
      [6.4, 4.8],
    ])
    .room("Storage", "storage", "concrete", [
      [6.4, 4.8],
      [11, 4.8],
      [11, 8.4],
      [6.4, 8.4],
    ])
    .outerWalls()
    .opening("window", [0, 2.2], { width: 1.6 })
    .opening("window", [0, 6], { width: 1.6 })
    .opening("window", [3.2, 0], { width: 2 })
    .opening("window", [11, 6.6], { width: 0.8, height: 0.8, sill: 1.3 })
    .opening("door", [6.4, 4.1], { swing: "out" })
    .opening("door", [6.4, 6.4], { swing: "out" })
    .look("Studio", { floor_material: "chevron" })
    .look("Cinema", { wall_color: "#54505f" })
    .put("rug", [2.2, 5.6], { w: 2.8, d: 2, color: "#a3563f" })
    .put("desk", [0.5, 2.2], { w: 1.8, d: 0.8 })
    .put("office_chair", [1.25, 2.2], { rotation: 90 })
    .put("bookshelf", [5.2, 0.4], { w: 1.8 })
    .put("bookshelf", [1.2, 0.4], { w: 1.4 })
    .put("sofa", [2.2, 6.4], { rotation: 180, free: true, color: "#54707a" })
    .put("coffee_table", [2.2, 5.2])
    .put("armchair", [4, 5], { rotation: 45, color: "#d0a04f" })
    .put("palm", [0.7, 7.8], { w: 0.9, d: 0.9 })
    .put("piano", [0.4, 4.2], { color: "#3a4048" })
    .put("stairs", [4.95, 7.7], { rotation: 90, d: 2.4 })
    .put("sofa", [10.3, 2.4], { w: 2.8, color: "#7b4b54" })
    .put("rug", [8.8, 2.4], { w: 1.8, d: 2.8, color: "#5e5566" })
    .put("tv", [6.75, 1.9], { w: 2.4 })
    .put("bookshelf", [8.6, 8.1], { w: 2.4 })
    .put("sideboard", [9.4, 5.1])
    .put("network_rack", [10.7, 5.6])
    .put("roof_window", [3.2, 2.2], { door_entities: ["binary_sensor.studio_roof_window"] })
    .put("roof_window", [8.9, 2.2])
    .device("light.studio_ceiling", [3.2, 3.6])
    .device("light.studio_desk_lamp", [0.65, 1.5], { z: 1.1 })
    .device("sensor.studio_temperature", [4.8, 2])
    .device("light.cinema_strip", [6.95, 3.4], { z: 0.5 })
    .device("light.storage_light", [8.6, 6.6])
    .device("switch.server_rack", [10.2, 5.4], {
      values: [
        { entity: "sensor.server_power", name: null, period: null },
        { entity: "sensor.server_energy", name: null, period: "month" },
      ],
    })
    .device("binary_sensor.attic_smoke", [3.2, 5]).floor;
}

/** Nobody wants the demo house to change by itself, so all of them wait for a tap. */
const PRESETS: readonly Preset[] = [
  newPreset("day", "Normal day", "day"),
  { ...newPreset("night", "Night", "night"), theme: "night", run: "scene.good_night" },
  { ...newPreset("away", "Away", "away"), theme: "focus" },
  { ...newPreset("energy", "Energy", "energy"), layer: "energy" },
  { ...newPreset("security", "Security", "security"), layer: "security" },
  { ...newPreset("movie", "Movie", "movie"), theme: "evening", run: "scene.movie_night" },
];

export function buildDemoPlan(): Plan {
  let plan = emptyPlan("Demo house", "Ground floor");
  plan = { ...plan, piece_mark: "outline" };
  for (const name of ["First floor", "Attic"]) {
    ({ plan } = addFloor(plan, name, { above: plan.floors[plan.floors.length - 1]!.id }));
  }
  const builders = [groundFloor, firstFloor, attic];
  plan.floors.forEach(({ id }, i) => {
    plan = updateFloor(plan, id, builders[i]!);
  });
  // The stairs of the ground floor come up through the first floor, and so on.
  plan = stairsFromBelow(
    plan,
    plan.floors.map((f) => f.id),
  );
  const top = plan.floors[plan.floors.length - 1]!;
  plan = updateFloor(plan, top.id, (f) => ({
    ...f,
    roof: { ...PLAIN_ROOF, pitch: 30, solar: ["bottom"] },
  }));
  const first = plan.floors[1]!;
  const ladder = first.furniture.find((f) => f.type === "attic_ladder")!;
  plan = openAbove(plan, first.id, ladder)!.plan;
  plan = addBalconyPosts(plan, first.id, first.grounds[0]!.id)!;
  // Only the garage has nothing above it.
  plan = updateFloor(plan, plan.floors[0]!.id, (f) => ({
    ...f,
    roof: { ...PLAIN_ROOF, style: "flat", overhang: 0.2, color: "#6b7076" },
  }));
  return wireDemo({
    ...layRoofWindows(plan),
    north: 20,
    alarm_entity: "alarm_control_panel.alarmo",
    presets: PRESETS,
  });
}
