import { describe, expect, test } from "vitest";
import { deviceState, entitiesOf, type States } from "../../../src/core/device-state.ts";
import { floorGeometry } from "../../../src/core/floor-geometry.ts";
import { area, pointInPolygon } from "../../../src/core/geometry/polygon.ts";
import { addDevice, addRoom, updateItem } from "../../../src/core/ops.ts";
import { directionTo, lookingTo, sightsOf, type Sight } from "../../../src/core/sights.ts";
import type { DeviceCamera, Floor, Opening, Point } from "../../../src/core/types.ts";
import { motionSensorOf } from "../../../src/data/entities.ts";
import type { HomeAssistant } from "../../../src/data/hass.ts";
import { door, floor } from "./helpers.ts";

const state = (id: string, value: string, attributes = {}) => ({
  [id]: { entity_id: id, state: value, attributes },
});

/** One room of 6 by 4 metres. */
const house = (): Floor =>
  addRoom(floor(), [
    [0, 0],
    [6, 0],
    [6, 4],
    [0, 4],
  ]).floor;

function withCamera(base: Floor, at: Point, camera: Partial<DeviceCamera> = {}): Floor {
  const { floor: next, id } = addDevice(base, "camera.a", at);
  const device = next.devices.find((d) => d.id === id)!;
  return updateItem(next, { kind: "device", id }, { camera: { ...device.camera!, ...camera } });
}

const sight = (f: Floor, states: States | null = null): Sight =>
  sightsOf(floorGeometry(f), states)[0]!;
const sees = (f: Floor, p: Point, states: States | null = null): boolean =>
  pointInPolygon(p, sight(f, states).area);

describe("directions", () => {
  test("0 looks down the plan, and it goes clockwise", () => {
    const round = (p: Point): number[] => p.map((v) => Math.round(v) + 0);
    expect([0, 90, 180, 270].map((d) => round(lookingTo(d)))).toEqual([
      [0, 1],
      [-1, 0],
      [0, -1],
      [1, 0],
    ]);
    for (const d of [0, 37, 90, 181, 270, 359]) {
      const [x, y] = lookingTo(d);
      expect(directionTo([2, 3], [2 + x * 5, 3 + y * 5])).toBe(d);
    }
  });

  test("a new camera looks into the middle of its room", () => {
    const { floor: f } = addDevice(house(), "camera.a", [0.2, 0.2], "binary_sensor.moves");
    const { camera } = f.devices[0]!;
    expect(camera).toMatchObject({ angle: 90, motion_entity: "binary_sensor.moves" });
    const [x, y] = lookingTo(camera!.direction);
    expect(x).toBeGreaterThan(0.5);
    expect(y).toBeGreaterThan(0.3);
    expect(addDevice(house(), "camera.a", [20, 20]).floor.devices[0]!.camera!.direction).toBe(0);
    expect(addDevice(house(), "light.a", [1, 1]).floor.devices[0]!.camera).toBeNull();
  });
});

describe("what a camera sees", () => {
  test("in the open: a part of a circle that starts at the camera", () => {
    const f = withCamera(floor(), [0, 0], { direction: 0, angle: 90, range: 4 });
    const { area: seen, from } = sight(f);
    expect(seen[0]).toEqual(from);
    expect(area(seen)).toBeCloseTo((Math.PI * 16) / 4, 1);
    expect(sees(f, [0, 3.9])).toBe(true);
    expect(sees(f, [2.6, 2.7])).toBe(true);
    expect(sees(f, [0, 4.1])).toBe(false);
    expect(sees(f, [2.8, 2.6])).toBe(false);
    expect(sees(f, [0, -1])).toBe(false);
  });

  test("across the left side, where angles start again", () => {
    // To the left of the plan, atan2 jumps from 180 to -180 degrees.
    const f = withCamera(floor(), [0, 0], { direction: 90, angle: 60, range: 4 });
    expect(area(sight(f).area)).toBeCloseTo((Math.PI * 16) / 6, 1);
    expect(sees(f, [-3, 0.5])).toBe(true);
    expect(sees(f, [-3, -0.5])).toBe(true);
    expect(sees(f, [3, 0])).toBe(false);
  });

  test("it stops at walls, and one looks through windows", () => {
    const f = withCamera(house(), [3, 2], { direction: 0, angle: 80, range: 8 });
    expect(sees(f, [3, 3.8])).toBe(true);
    expect(sees(f, [3, 5])).toBe(false);
    const wall = f.walls.find((w) => w.a[1] === 4 && w.b[1] === 4)!;
    const window: Opening = { ...door("o1", wall.id, 3), type: "window", width: 1.2 };
    expect(sees({ ...f, openings: [window] }, [3, 5])).toBe(true);
  });

  test("a closed door is in the way, and an open one is not", () => {
    const f = withCamera(house(), [3, 2], { direction: 0, angle: 80, range: 8 });
    const wall = f.walls.find((w) => w.a[1] === 4 && w.b[1] === 4)!;
    const o = { ...door("o1", wall.id, 3), contact_entity: "binary_sensor.door" };
    const all = { ...f, openings: [o] };
    expect(sees(all, [3, 5], state("binary_sensor.door", "off"))).toBe(false);
    expect(sees(all, [3, 5], state("binary_sensor.door", "on"))).toBe(true);
    // Nobody knows about this one. It is drawn open, so one also looks through it.
    expect(sees({ ...f, openings: [{ ...o, contact_entity: null }] }, [3, 5], {})).toBe(true);
  });

  test("a camera on the outside of a wall looks outside, even if it was placed inside of it", () => {
    for (const y of [3.96, 4, 4.04]) {
      const f = withCamera(house(), [3, y], { direction: 0, angle: 100, range: 5 });
      expect(sees(f, [3, 7])).toBe(true);
      expect(sees(f, [3, 3])).toBe(false);
    }
  });

  test("motion comes from its sensor, and a camera that is off sees nothing", () => {
    const f = withCamera(floor(), [0, 0], { motion_entity: "binary_sensor.moves" });
    const idle = state("camera.a", "idle");
    expect(sight(f, { ...idle, ...state("binary_sensor.moves", "off") }).motion).toBe(false);
    const now = { ...idle, ...state("binary_sensor.moves", "on") };
    expect(sight(f, now)).toMatchObject({ motion: true, blind: false });
    expect(deviceState(f.devices[0]!, now)).toMatchObject({ motion: true, active: true });
    expect(sight(f, state("camera.a", "unavailable")).blind).toBe(true);
    expect(sight(f, state("camera.a", "off")).blind).toBe(true);
    expect(sight(f, null).blind).toBe(false);
    expect([...entitiesOf(f)]).toEqual(["camera.a", "binary_sensor.moves"]);
  });
});

test("the motion sensor of a camera is found by itself", () => {
  const entry = (id: string, device_id: string | null) => ({ [id]: { entity_id: id, device_id } });
  const motion = { device_class: "motion" };
  const hass = {
    entities: {
      ...entry("camera.yard", "d1"),
      ...entry("binary_sensor.yard_person", "d1"),
      ...entry("binary_sensor.yard_motion", "d1"),
      ...entry("binary_sensor.yard_battery", "d1"),
      ...entry("binary_sensor.hall_motion", "d2"),
      ...entry("camera.other", null),
    },
    states: {
      ...state("binary_sensor.yard_person", "off", { device_class: "occupancy" }),
      ...state("binary_sensor.yard_motion", "off", motion),
      ...state("binary_sensor.yard_battery", "off", { device_class: "battery" }),
      ...state("binary_sensor.hall_motion", "off", motion),
    },
  } as unknown as HomeAssistant;
  expect(motionSensorOf(hass, "camera.yard")).toBe("binary_sensor.yard_motion");
  expect(motionSensorOf(hass, "camera.other")).toBeNull();
});
