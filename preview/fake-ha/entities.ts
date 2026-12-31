/** Invented entities for the demo house. The Docker test system has the same ones. */
import type { EntityState } from "../../frontend/src/core/entity-state.ts";

type Attributes = Record<string, unknown>;

const now = new Date().toISOString();
const entity = (
  entity_id: string,
  name: string,
  state: string,
  more: Attributes = {},
): EntityState => ({
  entity_id,
  state,
  attributes: { friendly_name: name, ...more },
  last_changed: now,
  last_updated: now,
});

const light = (id: string, name: string, on: boolean, more: Attributes = {}): EntityState =>
  entity(`light.${id}`, name, on ? "on" : "off", {
    supported_color_modes: ["color_temp", "hs"],
    min_color_temp_kelvin: 2000,
    max_color_temp_kelvin: 6500,
    ...(on ? { brightness: 220, color_mode: "color_temp", color_temp_kelvin: 2700, ...more } : {}),
  });
const contact = (id: string, name: string, on: boolean, device_class: string): EntityState =>
  entity(`binary_sensor.${id}`, name, on ? "on" : "off", { device_class });
const sensor = (
  id: string,
  name: string,
  value: string,
  unit_of_measurement: string,
  device_class: string,
): EntityState =>
  entity(`sensor.${id}`, name, value, {
    unit_of_measurement,
    device_class,
    state_class: "measurement",
  });
const cover = (id: string, name: string, position: number, device_class: string): EntityState =>
  entity(`cover.${id}`, name, position > 0 ? "open" : "closed", {
    current_position: position,
    device_class,
    supported_features: 1 + 2 + 4 + 8,
  });

const tomorrow = new Date(Date.now() + 24 * 60 * 60_000).toLocaleDateString("sv");
const inMinutes = (minutes: number): string =>
  new Date(Date.now() + minutes * 60_000).toISOString();

/** Areas with their floor and the entities in them. */
export const AREAS: Readonly<
  Record<string, { name: string; floor: string; entities: EntityState[] }>
> = {
  living_room: {
    name: "Living room",
    floor: "ground_floor",
    entities: [
      light("living_room_ceiling", "Living room ceiling", true, { brightness: 190 }),
      light("living_room_floor_lamp", "Living room floor lamp", true, {
        color_mode: "hs",
        rgb_color: [255, 140, 90],
        brightness: 150,
      }),
      light("reading_lamp", "Reading lamp", true, { color_temp_kelvin: 2700, brightness: 170 }),
      light("living_room_tv_strip", "Living room TV strip", true, {
        color_mode: "hs",
        rgb_color: [90, 130, 255],
        brightness: 110,
      }),
      sensor("living_room_temperature", "Living room temperature", "21.4", "°C", "temperature"),
      sensor("living_room_humidity", "Living room humidity", "46", "%", "humidity"),
      sensor("living_room_co2", "Living room CO2", "812", "ppm", "carbon_dioxide"),
      sensor("living_room_pm25", "Living room PM2.5", "7", "µg/m³", "pm25"),
      entity("climate.living_room_thermostat", "Living room thermostat", "heat", {
        current_temperature: 21.4,
        temperature: 21,
        hvac_action: "idle",
        hvac_modes: ["off", "heat", "auto"],
      }),
      entity("media_player.living_room", "Living room TV", "playing", {
        media_content_type: "movie",
        media_title: "The last lighthouse",
        app_name: "Demo films",
        media_duration: 6480,
        media_position: 2705,
        media_position_updated_at: new Date().toISOString(),
        entity_picture: "cover:lighthouse",
        volume_level: 0.32,
        is_volume_muted: false,
        source: "Demo films",
        source_list: ["Demo films", "Television", "HDMI 1"],
        supported_features: 1 + 2 + 4 + 8 + 16 + 32 + 128 + 256 + 2048 + 16384,
      }),
      sensor("living_room_plant", "Living room plant moisture", "14", "%", "moisture"),
      cover("living_room_blind_left", "Living room blind left", 100, "shutter"),
      cover("living_room_blind_right", "Living room blind right", 40, "shutter"),
      contact("terrace_door", "Terrace door", false, "door"),
      entity("vacuum.robot_vacuum", "Robot vacuum", "docked", {
        battery_level: 100,
        supported_features: 8192 + 16 + 4,
      }),
      entity("sensor.robot_vacuum_room", "Robot vacuum room", "Kitchen"),
      entity("scene.movie_night", "Movie night", "unknown"),
    ],
  },
  kitchen: {
    name: "Kitchen",
    floor: "ground_floor",
    entities: [
      light("kitchen_ceiling", "Kitchen ceiling", false),
      light("kitchen_counter", "Kitchen counter", true, {
        color_temp_kelvin: 4500,
        brightness: 160,
      }),
      entity("switch.coffee_machine", "Coffee machine", "on"),
      contact("kitchen_window", "Kitchen window", true, "window"),
      contact("fridge_door", "Fridge door", false, "door"),
      sensor("kitchen_temperature", "Kitchen temperature", "22.3", "°C", "temperature"),
      sensor("kitchen_humidity", "Kitchen humidity", "58", "%", "humidity"),
      sensor("kitchen_pm25", "Kitchen PM2.5", "28", "µg/m³", "pm25"),
    ],
  },
  hall: {
    name: "Hall",
    floor: "ground_floor",
    entities: [
      light("hall_ceiling", "Hall ceiling", false),
      contact("front_door", "Front door", false, "door"),
      entity("lock.front_door_lock", "Front door lock", "locked"),
      contact("hall_motion", "Hall motion", true, "motion"),
      sensor("hall_temperature", "Hall temperature", "19.8", "°C", "temperature"),
    ],
  },
  study: {
    name: "Study",
    floor: "ground_floor",
    entities: [
      entity("media_player.study_speaker", "Study speaker", "playing", {
        media_content_type: "music",
        media_title: "Paper boats",
        media_artist: "The Lanterns",
        media_duration: 214,
        media_position: 48,
        media_position_updated_at: new Date().toISOString(),
        entity_picture: "cover:boats",
        volume_level: 0.45,
        is_volume_muted: false,
        shuffle: false,
        repeat: "off",
        supported_features: 1 + 2 + 4 + 8 + 16 + 32 + 16384 + 32768 + 262144,
      }),
      light("study_desk_lamp", "Study desk lamp", true, {
        color_temp_kelvin: 4000,
        brightness: 230,
      }),
      sensor("study_temperature", "Study temperature", "20.7", "°C", "temperature"),
      sensor("study_co2", "Study CO2", "1240", "ppm", "carbon_dioxide"),
      sensor("study_humidity", "Study humidity", "41", "%", "humidity"),
      sensor("study_pm25", "Study PM2.5", "11", "µg/m³", "pm25"),
    ],
  },
  toilet: {
    name: "Toilet",
    floor: "ground_floor",
    entities: [light("toilet_light", "Toilet light", false)],
  },
  utility_room: {
    name: "Utility room",
    floor: "ground_floor",
    entities: [
      entity("light.utility_room_light", "Utility room light", "unavailable"),
      entity("switch.washing_machine", "Washing machine", "off"),
      entity("sensor.washing_machine_ready", "Washing machine ready at", inMinutes(42), {
        device_class: "timestamp",
      }),
      contact("utility_room_leak", "Utility room leak", false, "moisture"),
    ],
  },
  garage: {
    name: "Garage",
    floor: "ground_floor",
    entities: [
      light("garage_light", "Garage light", false),
      cover("garage_door", "Garage door", 0, "garage"),
      sensor("garage_temperature", "Garage temperature", "11.2", "°C", "temperature"),
      contact("car_at_home", "Car at home", true, "presence"),
      contact("car_charging", "Car is charging", false, "battery_charging"),
      sensor("car_battery", "Car battery", "72", "%", "battery"),
      entity("camera.demo_camera", "Garage camera", "idle", {
        entity_picture: "camera:garage",
      }),
    ],
  },
  garden: {
    name: "Garden",
    floor: "ground_floor",
    entities: [
      light("terrace_light", "Terrace light", true, { color_temp_kelvin: 2700, brightness: 200 }),
      light("path_light", "Path light", false),
      contact("mailbox", "Mailbox", true, "opening"),
      entity("input_boolean.demo_post", "Post in the mailbox", "on"),
      entity("sensor.paper_bin", "Paper bin", tomorrow, { device_class: "date" }),
      entity("sensor.garden_waste", "Garden waste", "9", { unit_of_measurement: "d" }),
      // The name of a camera that the demo of Home Assistant has as well.
      entity("camera.demo_camera_without_stream", "Front door camera", "idle", {
        entity_picture: "camera:front_door",
      }),
      contact("porch_motion", "Porch motion", false, "motion"),
    ],
  },
  bedroom: {
    name: "Bedroom",
    floor: "first_floor",
    entities: [
      light("bedroom_ceiling", "Bedroom ceiling", false),
      light("bedside_lamp", "Bedside lamp", true, { color_temp_kelvin: 2200, brightness: 110 }),
      sensor("bedroom_temperature", "Bedroom temperature", "18.9", "°C", "temperature"),
      sensor("bedroom_humidity", "Bedroom humidity", "52", "%", "humidity"),
      sensor("bedroom_co2", "Bedroom CO2", "640", "ppm", "carbon_dioxide"),
      contact("bedroom_window", "Bedroom window", true, "window"),
      contact("wardrobe_door", "Wardrobe door", true, "door"),
      cover("bedroom_blind", "Bedroom blind", 60, "shutter"),
    ],
  },
  bathroom: {
    name: "Bathroom",
    floor: "first_floor",
    entities: [
      light("bathroom_mirror", "Bathroom mirror", true, { color_temp_kelvin: 5000 }),
      entity("fan.bathroom_fan", "Bathroom fan", "on", { percentage: 60 }),
      entity("climate.bathroom_thermostat", "Bathroom thermostat", "heat", {
        current_temperature: 22.8,
        temperature: 23,
      }),
      sensor("bathroom_temperature", "Bathroom temperature", "22.8", "°C", "temperature"),
      sensor("bathroom_humidity", "Bathroom humidity", "67", "%", "humidity"),
      contact("bathroom_window", "Bathroom window", false, "window"),
    ],
  },
  blue_room: {
    name: "Blue room",
    floor: "first_floor",
    entities: [
      light("blue_room_ceiling", "Blue room ceiling", true, {
        color_mode: "hs",
        rgb_color: [70, 140, 255],
        brightness: 210,
      }),
      sensor("blue_room_temperature", "Blue room temperature", "20.4", "°C", "temperature"),
      sensor("blue_room_humidity", "Blue room humidity", "49", "%", "humidity"),
    ],
  },
  green_room: {
    name: "Green room",
    floor: "first_floor",
    entities: [
      light("green_room_ceiling", "Green room ceiling", true, {
        color_mode: "hs",
        rgb_color: [110, 235, 120],
        brightness: 160,
      }),
      sensor("green_room_temperature", "Green room temperature", "21.1", "°C", "temperature"),
      sensor("green_room_humidity", "Green room humidity", "47", "%", "humidity"),
    ],
  },
  guest_room: {
    name: "Guest room",
    floor: "first_floor",
    entities: [
      light("guest_room_lamp", "Guest room lamp", false),
      sensor("guest_room_temperature", "Guest room temperature", "17.2", "°C", "temperature"),
      sensor("guest_room_humidity", "Guest room humidity", "63", "%", "humidity"),
    ],
  },
  landing: {
    name: "Landing",
    floor: "first_floor",
    entities: [
      light("landing_light", "Landing light", true, { brightness: 120 }),
      contact("landing_motion", "Landing motion", false, "motion"),
    ],
  },
  studio: {
    name: "Studio",
    floor: "attic",
    entities: [
      light("studio_ceiling", "Studio ceiling", true, { color_temp_kelvin: 3500 }),
      light("studio_desk_lamp", "Studio desk lamp", false),
      contact("studio_roof_window", "Studio roof window", false, "window"),
      contact("attic_hatch", "Attic hatch", false, "opening"),
      sensor("studio_temperature", "Studio temperature", "19.6", "°C", "temperature"),
      contact("attic_smoke", "Attic smoke", false, "smoke"),
    ],
  },
  cinema: {
    name: "Cinema",
    floor: "attic",
    entities: [
      light("cinema_strip", "Cinema strip", true, {
        color_mode: "hs",
        rgb_color: [190, 60, 255],
        brightness: 180,
      }),
    ],
  },
  storage: {
    name: "Storage",
    floor: "attic",
    entities: [
      light("storage_light", "Storage light", false),
      entity("switch.server_rack", "Server rack", "on"),
    ],
  },
};

export const WEATHER = entity("weather.home", "Home", "sunny", {
  temperature: 17.4,
  temperature_unit: "°C",
  humidity: 58,
});

export const FLOORS = { ground_floor: "Ground floor", first_floor: "First floor", attic: "Attic" };
