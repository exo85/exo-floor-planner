import {
  EMPTY_BACKGROUND,
  type Floor,
  type Opening,
  type Point,
  type Room,
  type Wall,
} from "../../../src/core/types.ts";

export const wall = (id: string, a: Point, b: Point, thickness = 0.1): Wall => ({
  id,
  a,
  b,
  thickness,
  height: null,
  color: null,
  material: null,
  turn: 0,
});

export const room = (id: string, points: Point[]): Room => ({
  id,
  name: id,
  name_at: null,
  area_id: null,
  points,
  floor_material: "wood",
  floor_color: null,
  floor_turn: 0,
  wall_material: "paint",
  wall_color: null,
  wall_turn: 0,
  sensors: {},
  seen_by: null,
});

export const door = (id: string, wall_id: string, offset: number, width = 0.9): Opening => ({
  id,
  wall_id,
  offset,
  type: "door",
  width,
  height: 2.05,
  sill: 0,
  hinge: "left",
  swing: "in",
  contact_entity: null,
  cover_entity: null,
  lock_entity: null,
  seen_by: null,
});

export const floor = (parts: Partial<Floor> = {}): Floor => ({
  id: "ground",
  name: "Ground floor",
  ha_floor_id: null,
  elevation: 0,
  height: 2.5,
  background: EMPTY_BACKGROUND,
  outside_color: null,
  outside_material: "paint",
  outside_turn: 0,
  roof: null,
  seen_by: null,
  rooms: [],
  walls: [],
  openings: [],
  grounds: [],
  holes: [],
  furniture: [],
  devices: [],
  wiring: [],
  ...parts,
});
