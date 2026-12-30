import { describe, expect, test } from "vitest";
import type { States } from "../../../src/core/device-state.ts";
import { deviceKind } from "../../../src/core/device-kinds.ts";
import { deviceState } from "../../../src/core/device-state.ts";
import { floorGeometry, standingOutside } from "../../../src/core/floor-geometry.ts";
import { entitiesInRoom } from "../../../src/core/part.ts";
import { area, pointInPolygon } from "../../../src/core/geometry/polygon.ts";
import { shownDevices } from "../../../src/core/plates.ts";
import { addDevice, addRoom, updateItem } from "../../../src/core/ops.ts";
import { plannedId, plannedKind } from "../../../src/core/planned.ts";
import {
  alarmPlaces,
  coverageOf,
  roomsWithoutSmoke,
  waysIn,
  watchersOf,
  type Watcher,
} from "../../../src/core/coverage.ts";
import { detectorsOf } from "../../../src/core/security.ts";
import { sightsOf } from "../../../src/core/sights.ts";
import type { DeviceCamera, Floor, Ground, Opening, Point } from "../../../src/core/types.ts";
import { door, floor } from "./helpers.ts";

const of = (id: string, value: string, attributes = {}): States => ({
  [id]: { entity_id: id, state: value, attributes },
});
const moves = (id: string, value = "off"): States => of(id, value, { device_class: "motion" });

/** Two rooms of 5 by 4 metres next to each other. */
function house(): Floor {
  const one = addRoom(floor(), [
    [0, 0],
    [5, 0],
    [5, 4],
    [0, 4],
  ]).floor;
  const both = addRoom(one, [
    [5, 0],
    [10, 0],
    [10, 4],
    [5, 4],
  ]).floor;
  return {
    ...both,
    rooms: both.rooms.map((r, i) => ({ ...r, name: i === 0 ? "Left" : "Right" })),
  };
}

const wallAt = (f: Floor, [x, y]: Point): string =>
  f.walls.find(
    ({ a, b }) =>
      (a[0] === b[0] && a[0] === x && y > Math.min(a[1], b[1]) && y < Math.max(a[1], b[1])) ||
      (a[1] === b[1] && a[1] === y && x > Math.min(a[0], b[0]) && x < Math.max(a[0], b[0])),
  )!.id;

const withOpening = (f: Floor, at: Point, patch: Partial<Opening> = {}): Floor => ({
  ...f,
  openings: [...f.openings, { ...door(`o${f.openings.length + 1}`, wallAt(f, at), 1.5), ...patch }],
});

function withDevice(f: Floor, entityId: string, at: Point, camera?: Partial<DeviceCamera>): Floor {
  const { floor: next, id } = addDevice(f, entityId, at);
  if (!camera) return next;
  const looks = { direction: 0, angle: 90, range: 6, motion_entity: null, ...camera };
  return updateItem(next, { kind: "device", id }, { camera: looks });
}

const lawn = (points: Point[]): Ground => ({
  id: "g1",
  name: "Lawn",
  name_at: null,
  area_id: null,
  points,
  material: "grass",
  color: null,
  turn: 0,
  height: 0,
  seen_by: null,
});

const watchers = (f: Floor, states: States = {}): Watcher[] => watchersOf(floorGeometry(f), states);
const reaches = (w: Watcher, p: Point): boolean => pointInPolygon(p, w.area);

describe("planned equipment", () => {
  test("has a made-up entity, and nothing else is one", () => {
    expect(plannedId("camera")).toBe("planned.camera");
    expect(plannedKind("planned.motion")).toBe("motion");
    expect(plannedKind("planned.rocket")).toBeNull();
    expect(plannedKind("camera.door")).toBeNull();
  });

  test("a planned camera looks into its room, like a real one", () => {
    const device = withDevice(house(), plannedId("camera"), [0.2, 0.2]).devices[0]!;
    expect(device.camera).toMatchObject({ angle: 90, motion_entity: null });
    expect(device.z).toBe(2.2);
  });

  test("it is only in the editor and in the security view, and never a problem", () => {
    const f = withDevice(house(), plannedId("smoke"), [1, 1]);
    expect(shownDevices(f)).toEqual([]);
    expect(deviceState(f.devices[0]!, {}).problem).toBeNull();
    const cameras = withDevice(house(), plannedId("camera"), [1, 1]);
    expect(sightsOf(floorGeometry(cameras), null)).toEqual([]);
    expect(sightsOf(floorGeometry(cameras), null, true)).toHaveLength(1);
  });

  test("it belongs to a kind of device", () => {
    expect(deviceKind(plannedId("camera"))).toBe("camera");
    expect(deviceKind(plannedId("motion"))).toBe("motion");
    expect(deviceKind(plannedId("water"))).toBe("danger");
  });
});

describe("who watches", () => {
  test("cameras and motion sensors, not lamps or contacts", () => {
    let f = withDevice(house(), "camera.a", [0.3, 0.3]);
    f = withDevice(f, "binary_sensor.m", [9.7, 0.3]);
    f = withDevice(f, "binary_sensor.window", [2, 2]);
    f = withDevice(f, "light.a", [2, 3]);
    f = withDevice(f, plannedId("motion"), [5.3, 3.7]);
    const found = watchers(f, {
      ...of("camera.a", "idle"),
      ...moves("binary_sensor.m"),
      ...of("binary_sensor.window", "on", { device_class: "window" }),
      ...of("light.a", "on"),
    });
    expect(found.map((w) => [w.device.entity_id, w.kind, w.planned])).toEqual([
      ["camera.a", "camera", false],
      ["binary_sensor.m", "motion", false],
      ["planned.motion", "motion", true],
    ]);
  });

  test("a motion sensor without a direction looks into its room, and says that it is a guess", () => {
    const f = withDevice(house(), "binary_sensor.m", [0.3, 0.3]);
    const [w] = watchers(f, moves("binary_sensor.m"));
    expect(w!.assumed).toBe(true);
    expect(reaches(w!, [3, 2.4])).toBe(true);
    const turned = withDevice(house(), "binary_sensor.m", [2.5, 2], { direction: 180, angle: 60 });
    const [known] = watchers(turned, moves("binary_sensor.m"));
    expect(known!.assumed).toBe(false);
    expect(reaches(known!, [2.5, 0.5])).toBe(true);
    expect(reaches(known!, [2.5, 3.5])).toBe(false);
  });

  test("only a camera sees through glass", () => {
    const f = withOpening(house(), [2.5, 4], { type: "window", width: 2 });
    const look = { direction: 0, angle: 60, range: 8 };
    const [camera] = watchers(withDevice(f, "camera.a", [2.2, 2], look), of("camera.a", "idle"));
    const [motion] = watchers(withDevice(f, "binary_sensor.m", [2.2, 2], look), {
      ...moves("binary_sensor.m"),
    });
    expect(area(camera!.area)).toBeGreaterThan(area(motion!.area) + 1);
  });

  test("the motion sensor of a camera is not counted again", () => {
    let f = withDevice(house(), "camera.a", [0.3, 0.3], { motion_entity: "binary_sensor.m" });
    f = withDevice(f, "binary_sensor.m", [0.4, 0.4]);
    const found = watchers(f, { ...of("camera.a", "idle"), ...moves("binary_sensor.m", "on") });
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ kind: "camera", active: true });
  });

  test("what is off or can not be reached sees nothing", () => {
    const f = withDevice(house(), "camera.a", [0.3, 0.3]);
    expect(watchers(f, of("camera.a", "unavailable"))[0]!.blind).toBe(true);
    expect(watchers(f, {})[0]!.blind).toBe(true);
    expect(watchers(f, of("camera.a", "idle"))[0]!.blind).toBe(false);
    const planned = withDevice(house(), plannedId("camera"), [0.3, 0.3]);
    expect(watchers(planned)[0]!.blind).toBe(false);
  });
});

describe("how much of a room is seen", () => {
  const cover = (f: Floor, states: States = {}) => {
    const geometry = floorGeometry(f);
    return coverageOf(geometry, watchersOf(geometry, states));
  };

  test("everything, nothing, and twice", () => {
    let f = withDevice(house(), plannedId("camera"), [2.5, 2], { angle: 360, range: 20 });
    const [left, right] = cover(f);
    expect(left).toMatchObject({ name: "Left", indoor: true, twice: 0 });
    expect(left!.seen).toBeCloseTo(1, 2);
    expect(right!.seen).toBe(0);
    f = withDevice(f, plannedId("motion"), [2.5, 0.2], { direction: 0, angle: 180, range: 20 });
    expect(cover(f)[0]!.twice).toBeGreaterThan(0.85);
  });

  test("a part", () => {
    // Half a circle of 2 metres in 5 by 4 metres.
    const f = withDevice(house(), plannedId("camera"), [2.5, 0.1], { angle: 180, range: 2 });
    expect(cover(f)[0]!.seen).toBeGreaterThan(0.27);
    expect(cover(f)[0]!.seen).toBeLessThan(0.38);
  });

  test("what is broken does not count", () => {
    const f = withDevice(house(), "camera.a", [2.5, 2], { angle: 360, range: 20 });
    expect(cover(f, of("camera.a", "unavailable"))[0]!.seen).toBe(0);
  });

  test("the garden only counts when somebody looks at it", () => {
    const garden = {
      ...house(),
      grounds: [
        lawn([
          [-10, -10],
          [20, -10],
          [20, 14],
          [-10, 14],
        ]),
      ],
    };
    const inside = withDevice(garden, plannedId("camera"), [2.5, 2]);
    expect(cover(inside).map((c) => c.name)).toEqual(["Left", "Right"]);
    const outside = withDevice(garden, plannedId("camera"), [2.5, 4.5], { range: 30, angle: 170 });
    const found = cover(outside);
    expect(found.map((c) => c.name)).toEqual(["Left", "Right", "Lawn"]);
    expect(found[2]!.indoor).toBe(false);
    expect(found[2]!.seen).toBeGreaterThan(0.2);
    expect(found[2]!.seen).toBeLessThan(0.6);
  });
});

describe("ways into the home", () => {
  const contact = "binary_sensor.c";
  const stateOf = (patch: Partial<Opening>, states: States): string => {
    const f = withOpening(house(), [2.5, 4], patch);
    return waysIn(floorGeometry(f), states, [])[0]!.state;
  };

  test("only what leads outside, also a window", () => {
    let f = withOpening(house(), [5, 2]);
    f = withOpening(f, [2.5, 4]);
    f = withOpening(f, [7.5, 0], { type: "window" });
    const found = waysIn(floorGeometry(f), {}, []);
    expect(found.map((w) => [w.opening.id, w.roomName])).toEqual([
      ["o2", "Left"],
      ["o3", "Right"],
    ]);
  });

  test("open, closed, locked, unlocked, broken, or not known", () => {
    const lock = "lock.l";
    expect(stateOf({ contact_entity: contact }, of(contact, "on"))).toBe("open");
    expect(stateOf({ contact_entity: contact }, of(contact, "off"))).toBe("closed");
    expect(stateOf({ contact_entity: contact }, of(contact, "unavailable"))).toBe("problem");
    expect(stateOf({}, {})).toBe("no_sensor");
    expect(stateOf({ type: "opening" }, {})).toBe("open");
    const both = { contact_entity: contact, lock_entity: lock };
    const closed = of(contact, "off");
    expect(stateOf(both, { ...closed, ...of(lock, "locked") })).toBe("locked");
    expect(stateOf(both, { ...closed, ...of(lock, "unlocked") })).toBe("unlocked");
    expect(stateOf(both, { ...of(contact, "on"), ...of(lock, "locked") })).toBe("open");
    expect(stateOf({ lock_entity: lock }, of(lock, "locked"))).toBe("locked");
  });

  test("a blind says nothing about the window behind it", () => {
    const blind = { type: "window", cover_entity: "cover.b" } as const;
    expect(stateOf(blind, of("cover.b", "closed"))).toBe("no_sensor");
    const garage = { type: "garage_door", cover_entity: "cover.g" } as const;
    expect(stateOf(garage, of("cover.g", "closed"))).toBe("closed");
    expect(stateOf(garage, of("cover.g", "open"))).toBe("open");
  });

  test("who sees it, from inside or outside", () => {
    const f = withOpening(house(), [2.5, 4]);
    const look = { direction: 0, range: 8 };
    const inside = withDevice(f, plannedId("motion"), [2.2, 1], look);
    const seen = (g: Floor): number =>
      waysIn(floorGeometry(g), {}, watchers(g))[0]!.watchedBy.length;
    expect(seen(f)).toBe(0);
    expect(seen(inside)).toBe(1);
    expect(seen(withDevice(f, plannedId("camera"), [2.2, 8], { direction: 180 }))).toBe(1);
    expect(seen(withDevice(f, plannedId("motion"), [8, 1], look))).toBe(0);
  });
});

describe("smoke and water", () => {
  test("detectors, with what they notice", () => {
    let f = withDevice(house(), "binary_sensor.s", [1, 1]);
    f = withDevice(f, "binary_sensor.w", [6, 1]);
    f = withDevice(f, plannedId("smoke"), [7, 1]);
    f = withDevice(f, "sensor.t", [8, 1]);
    const states = {
      ...of("binary_sensor.s", "on", { device_class: "smoke" }),
      ...of("binary_sensor.w", "unavailable", { device_class: "moisture" }),
    };
    expect(
      detectorsOf(f, states).map((d) => [d.kind, d.alert, d.problem, d.planned, d.roomId]),
    ).toEqual([
      ["smoke", true, null, false, f.rooms[0]!.id],
      ["water", false, "unavailable", false, f.rooms[1]!.id],
      ["smoke", false, null, true, f.rooms[1]!.id],
    ]);
  });

  test("rooms without a smoke detector", () => {
    const f = withDevice(house(), "binary_sensor.h", [1, 1]);
    const states = of("binary_sensor.h", "off", { device_class: "heat" });
    expect(roomsWithoutSmoke(f, detectorsOf(f, states)).map((r) => r.name)).toEqual(["Right"]);
    expect(roomsWithoutSmoke(f, [])).toHaveLength(2);
  });
});

describe("what the alarm watches", () => {
  const c = "binary_sensor.c";
  const m = "binary_sensor.m";
  const plan = (): Floor =>
    withDevice(withOpening(house(), [2.5, 4], { contact_entity: c }), m, [7, 2]);

  test("rooms with movement are zones, and doors are places", () => {
    const found = alarmPlaces(floorGeometry(plan()), new Set([c, m]));
    expect(found.map((p) => [p.entityId, p.openingId, p.roomId])).toEqual([
      [c, "o1", null],
      [m, null, plan().rooms[1]!.id],
    ]);
  });

  test("not what it leaves out", () => {
    expect(alarmPlaces(floorGeometry(plan()), new Set([c])).map((p) => p.entityId)).toEqual([c]);
  });
});

describe("planned devices are nowhere in the normal plan", () => {
  const plan = (): Floor => {
    const inside = addDevice(house(), plannedId("smoke"), [2, 2]).floor;
    return addDevice(inside, plannedId("camera"), [-6, -6]).floor;
  };

  test("not in the list of a room", () => {
    const floor = plan();
    expect(entitiesInRoom(floor, floor.rooms[0]!)).toEqual([]);
  });

  test("and without a post in the garden", () => {
    expect(standingOutside(floorGeometry(plan()))).toEqual([]);
  });
});
