import { describe, expect, test } from "vitest";
import type { EntityState } from "../../../src/core/entity-state.ts";
import { floorGeometry, type FloorGeometry } from "../../../src/core/floor-geometry.ts";
import { pointInPolygon } from "../../../src/core/geometry/polygon.ts";
import { parsePlan } from "../../../src/core/schema.ts";
import {
  homePose,
  onPath,
  robotParts,
  robotPose,
  travelKind,
  travelNow,
  travelRoute,
  type RoomNames,
} from "../../../src/core/travel.ts";
import { SCHEMA_VERSION, type Furniture, type Point } from "../../../src/core/types.ts";

const box = (x: number, y: number, w: number, d: number): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + d],
  [x, y + d],
];
const NOBODY = { place: null, battery: null, charging: null };
const piece = (type: string, more: object = {}): object => ({
  id: "p",
  type,
  x: 0.6,
  y: 0.6,
  w: 0.36,
  d: 0.36,
  h: 0.1,
  ...more,
});
function home(furniture: readonly object[], grounds: readonly object[] = []): FloorGeometry {
  const rooms = [
    { id: "hall", name: "Hall", points: box(0, 0, 5, 4) },
    { id: "bath", name: "Bath", area_id: "bad", points: box(5, 0, 3, 4) },
  ];
  const result = parsePlan({
    schema: SCHEMA_VERSION,
    floors: [{ id: "a", name: "A", rooms, furniture, grounds }],
  });
  if (!result.ok) throw new Error(JSON.stringify(result));
  return floorGeometry(result.plan.floors[0]!);
}
const first = (g: FloorGeometry): Furniture => g.floor.furniture[0]!;
const robot = (more: object = {}): Furniture =>
  first(
    home([
      piece("robot_vacuum", {
        entity: "vacuum.rob",
        travel: { ...NOBODY, place: "sensor.room" },
        ...more,
      }),
    ]),
  );
const car = (travel: object, more: object = {}): Furniture =>
  first(home([piece("car", { travel: { ...NOBODY, ...travel }, ...more })]));

const NAMES: RoomNames = [
  { key: "hall", name: "Hall", areaId: null, areaName: null },
  { key: "bath", name: "Bath", areaId: "bad", areaName: "Bathroom" },
];
const states = (all: Record<string, string | [string, object]>): Record<string, EntityState> =>
  Object.fromEntries(
    Object.entries(all).map(([entity_id, value]) => {
      const [state, attributes] = typeof value === "string" ? [value, {}] : value;
      const last_changed = "2026-12-30T10:00:00Z";
      return [entity_id, { entity_id, state, attributes, last_changed, last_updated: "" }];
    }),
  ) as Record<string, EntityState>;

test("robots and vehicles can be somewhere else, a sofa cannot", () => {
  expect(travelKind("robot_vacuum")).toBe("robot");
  expect(travelKind("vacuum_dock")).toBe("robot");
  expect(travelKind("mower_station")).toBe("robot");
  expect(travelKind("suv")).toBe("vehicle");
  expect(travelKind("bicycle")).toBe("vehicle");
  // It could be the own car.
  expect(travelKind("own_model")).toBe("vehicle");
  expect(travelKind("sofa")).toBeNull();
  expect(travelKind("from_a_newer_version")).toBeNull();
});

test("a dock stays when its robot drives", () => {
  const parts = (type: string): [all: number, robot: number] => {
    const f = robot({ type, w: 0.4, d: 0.5, h: 0.4 });
    return [robotParts(f).still.length, robotParts(f).robot.length];
  };
  expect(parts("robot_vacuum")).toEqual([0, 3]);
  expect(parts("vacuum_dock")).toEqual([1, 2]);
  expect(parts("mower_station")).toEqual([2, 5]);
});

describe("a car", () => {
  test.each([
    ["device_tracker.car", "home", false],
    ["device_tracker.car", "not_home", true],
    ["device_tracker.car", "Work", true],
    ["person.anna", "home", false],
    ["binary_sensor.car", "on", false],
    ["binary_sensor.car", "off", true],
    ["input_boolean.car", "off", true],
    ["sensor.car", "Home", false],
    ["sensor.car", "away", true],
    ["sensor.car", "not_home", true],
    // Nobody knows, so it does not disappear.
    ["device_tracker.car", "unavailable", false],
    ["device_tracker.car", "unknown", false],
  ])("%s that is %s", (place, state, isAway) => {
    const now = travelNow(car({ place }), states({ [place]: state }), NAMES);
    expect(now?.isAway).toBe(isAway);
    expect(now?.note?.say ?? null).toBe(isAway ? "away" : null);
  });
  test("a deleted entity does not hide it", () => {
    expect(travelNow(car({ place: "device_tracker.gone" }), {}, NAMES)?.isAway).toBe(false);
  });
  test("says how full its battery is, and whether it is charging", () => {
    const link = { battery: "sensor.soc", charging: "sensor.plug" };
    const at = (soc: string, plug: string): unknown => {
      const note = travelNow(
        car(link),
        states({ "sensor.soc": soc, "sensor.plug": plug }),
        NAMES,
      )?.note;
      return note && [note.battery, note.isCharging];
    };
    expect(at("71.6", "Charging")).toEqual([72, true]);
    expect(at("72", "not_charging")).toEqual([72, false]);
    // A sensor of the power.
    expect(at("72", "7400")).toEqual([72, true]);
    expect(at("72", "0")).toEqual([72, false]);
    expect(at("unavailable", "unavailable")).toBeNull();
    expect(at("unknown", "on")).toEqual([null, true]);
  });
  test("a tap shows what it is about", () => {
    const f = car({ place: "device_tracker.car", battery: "sensor.soc" });
    const now = travelNow(f, states({ "device_tracker.car": "home", "sensor.soc": "50" }), NAMES);
    expect(now?.note?.entity).toBe("sensor.soc");
  });
  test("without a link there is nothing to say", () => {
    expect(travelNow(car({}), {}, NAMES)).toBeNull();
    expect(travelNow(first(home([piece("car")])), {}, NAMES)).toBeNull();
  });
});

describe("a robot", () => {
  const now = (vacuum: string | [string, object], room = "Bathroom") =>
    travelNow(robot(), states({ "vacuum.rob": vacuum, "sensor.room": room }), NAMES)!;
  test("drives where its sensor says", () => {
    expect(now("cleaning")).toMatchObject({ room: "bath", drives: true });
    expect(now("cleaning").note).toMatchObject({ say: "cleaning", room: "Bath" });
    expect(now("returning")).toMatchObject({ room: "bath", drives: true });
    expect(now("returning").note).toMatchObject({ say: "returning", room: null });
  });
  test("stands still when it waits or when it is stuck", () => {
    expect(now("paused")).toMatchObject({ room: "bath", drives: false });
    expect(now("paused").note).toMatchObject({ say: "paused", room: "Bath" });
    expect(now("error").note).toMatchObject({ say: "stuck", room: "Bath" });
    expect(now("error").since).toBe(Date.parse("2026-12-30T10:00:00Z"));
  });
  test("is at its dock otherwise, also when nobody knows", () => {
    for (const state of ["docked", "idle", "unavailable", "unknown"]) {
      expect(now(state)).toMatchObject({ room: null, drives: false, note: null });
    }
    expect(travelNow(robot(), {}, NAMES)).toMatchObject({ room: null, note: null });
  });
  test("stays at its dock when nobody knows the room, but says that it cleans", () => {
    expect(now("cleaning", "unknown")).toMatchObject({ room: null, drives: false });
    expect(now("cleaning", "unknown").note).toMatchObject({ say: "cleaning", room: null });
    // A room on another floor, or one that is not on the plan.
    expect(now("cleaning", "Attic")).toMatchObject({ room: null, drives: false });
    expect(now("cleaning", "Attic").note).toMatchObject({ say: "cleaning", room: "Attic" });
  });
  test("its battery is only worth a tag while it is not full", () => {
    expect(now(["docked", { battery_level: 40 }]).note).toMatchObject({
      say: null,
      battery: 40,
      isCharging: true,
    });
    expect(now(["docked", { battery_level: 100 }]).note).toBeNull();
    expect(now(["cleaning", { battery_level: 100 }]).note).toMatchObject({ battery: 100 });
  });
  test("without its entity, it is only a piece of furniture", () => {
    expect(travelNow(robot({ entity: null }), {}, NAMES)).toBeNull();
    expect(travelNow(robot({ entity: "switch.plug" }), {}, NAMES)).toBeNull();
  });
  test("a mower drives on the lawn where its station is", () => {
    const lawn = { id: "lawn", name: "", points: box(10, 0, 8, 8), material: "grass" };
    const g = home(
      [piece("mower_station", { x: 11, y: 1, w: 0.6, d: 0.95, entity: "lawn_mower.rob" })],
      [lawn],
    );
    const mows = travelNow(first(g), states({ "lawn_mower.rob": "mowing" }), [], g);
    expect(mows).toMatchObject({ room: "lawn", drives: true });
    expect(mows?.note).toMatchObject({ say: "mowing", room: null });
  });
});

describe("its way through a room", () => {
  const sofa = piece("sofa", { id: "s", x: 2.5, y: 2, w: 1.6, d: 0.8, h: 0.8 });
  const g = home([piece("robot_vacuum", { entity: "vacuum.rob" }), sofa]);
  const route = travelRoute(g, "hall", first(g))!;
  const length = route.length;
  const places = Array.from({ length: 800 }, (_, i) => onPath(route, (i / 800) * length).at);

  test("goes all over the floor", () => {
    expect(length).toBeGreaterThan(25);
    for (const corner of [
      [0.5, 3.5],
      [4.5, 0.5],
      [4.5, 3.5],
    ]) {
      const nearest = Math.min(
        ...places.map(([x, y]) => Math.hypot(x - corner[0]!, y - corner[1]!)),
      );
      expect(nearest).toBeLessThan(0.5);
    }
  });
  test("stays in the room, and does not go through a sofa", () => {
    for (const p of places) {
      expect(pointInPolygon(p, box(0.15, 0.15, 4.7, 3.7))).toBe(true);
      expect(pointInPolygon(p, box(1.6, 1.5, 1.8, 1))).toBe(false);
    }
  });
  test("comes back to where it started, without a jump", () => {
    for (let i = 0; i <= places.length; i++) {
      const [a, b] = [places[i % 800]!, places[(i + 1) % 800]!];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan((length / 800) * 1.01);
    }
  });
  test("drives under a table that is high enough, and over a rug", () => {
    const more = [
      piece("rug", { id: "r", x: 2.5, y: 2, w: 4, d: 3, h: 0.01 }),
      piece("wall_shelf", { id: "w", x: 2.5, y: 2, w: 4, d: 3, h: 0.3, z: 1.2 }),
    ];
    const free = home([piece("robot_vacuum"), ...more]);
    const way = travelRoute(free, "hall", first(free))!;
    const under = Array.from({ length: 800 }, (_, i) => onPath(way, (i / 800) * way.length).at);
    expect(under.some((p) => pointInPolygon(p, box(2.2, 1.7, 0.6, 0.6)))).toBe(true);
  });
  test("there is none in a room that is full, or that is gone", () => {
    const full = home([
      piece("robot_vacuum"),
      piece("sofa", { id: "s", x: 2.5, y: 2, w: 5, d: 4, h: 1 }),
    ]);
    expect(travelRoute(full, "hall", first(full))).toBeNull();
    expect(travelRoute(g, "attic", first(g))).toBeNull();
  });
  test("a mower goes around a pond, and not through the house", () => {
    const grounds = [
      { id: "lawn", name: "Lawn", points: box(-10, -10, 30, 30), material: "grass" },
      { id: "pond", name: "Pond", points: box(10, 10, 4, 4), material: "gravel" },
    ];
    const garden = home([piece("mower_station", { x: -5, y: -5 })], grounds);
    const way = travelRoute(garden, "lawn", first(garden))!;
    for (let i = 0; i < 2000; i++) {
      const { at } = onPath(way, (i / 2000) * way.length);
      expect(pointInPolygon(at, box(0, 0, 8, 4))).toBe(false);
      expect(pointInPolygon(at, box(10, 10, 4, 4))).toBe(false);
    }
  });
  test("a very large lawn does not take long", () => {
    const grounds = [
      { id: "lawn", name: "", points: box(-100, -100, 200, 200), material: "grass" },
    ];
    const garden = home([piece("mower_station", { x: -5, y: -5 })], grounds);
    const start = performance.now();
    expect(travelRoute(garden, "lawn", first(garden))).not.toBeNull();
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe("where it is right now", () => {
  const g = home([
    piece("robot_vacuum", { entity: "vacuum.rob", travel: { ...NOBODY, place: "sensor.room" } }),
  ]);
  const f = first(g);
  const at = (state: string, ms: number) =>
    robotPose(g, travelNow(f, states({ "vacuum.rob": state, "sensor.room": "Bath" }), NAMES)!, ms);

  test("at its dock, as it was drawn", () => {
    expect(at("docked", 5000)).toBeNull();
    expect(homePose(f)).toEqual({ at: [0.6, 0.6], angle: 0 });
  });
  test("it moves a little every second, and looks where it goes", () => {
    const [a, b] = [at("cleaning", 1000)!, at("cleaning", 2000)!];
    const way = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);
    expect(way).toBeGreaterThan(0.05);
    expect(way).toBeLessThan(0.5);
    expect(pointInPolygon(a.at, box(5, 0, 3, 4))).toBe(true);
  });
  test("it does not jump when somebody pauses it", () => {
    const paused = Date.parse("2026-12-30T10:00:00Z");
    expect(at("paused", 0)).toEqual(at("paused", 99_999));
    expect(at("paused", 0)!.at).toEqual(at("cleaning", paused)!.at);
  });
});
