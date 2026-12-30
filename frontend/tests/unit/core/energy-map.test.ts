import { describe, expect, test } from "vitest";
import { energyByPlace, energyMap, hubOf, type EnergySpot } from "../../../src/core/energy-map.ts";
import {
  energyNow,
  readSetup,
  type EnergyNow,
  type EnergySetup,
} from "../../../src/core/energy.ts";
import type { States } from "../../../src/core/device-state.ts";
import { buildDemoPlan } from "../../../../preview/demo/build-plan.ts";
import type { Plan, Point } from "../../../src/core/types.ts";

const plan = buildDemoPlan();
const [ground, , attic] = plan.floors as [Plan["floors"][0], unknown, Plan["floors"][0]];

const setup: EnergySetup = readSetup({
  energy_sources: [
    { type: "grid", stat_energy_from: "sensor.grid", stat_rate: "sensor.grid_w" },
    { type: "solar", stat_energy_from: "sensor.sun", stat_rate: "sensor.sun_w" },
    { type: "solar", stat_energy_from: "sensor.sun2", stat_rate: "sensor.sun2_w" },
  ],
  device_consumption: ["oven", "tv", "radio", "server", "lamp"].map((id) => ({
    stat_consumption: `sensor.${id}`,
    stat_rate: `sensor.${id}_w`,
  })),
});
const now = (watts: Record<string, number>): EnergyNow =>
  energyNow(
    setup,
    Object.fromEntries(
      Object.entries(watts).map(([id, w]) => [
        `sensor.${id}_w`,
        {
          entity_id: `sensor.${id}_w`,
          state: String(w),
          attributes: { unit_of_measurement: "W" },
        },
      ]),
    ) as States,
  );
const spot = (at: Point, floorId = ground.id, placeId: string | null = null): EnergySpot => ({
  floorId,
  at,
  z: 1,
  placeId,
});
const spots = new Map([
  ["sensor.oven", spot([9.4, 0.5])],
  ["sensor.tv", spot([2.2, 4.8])],
  ["sensor.radio", spot([2.2, 4.8])],
  ["sensor.server", spot([10, 5], attic.id)],
]);
const sunny = now({
  grid: -500,
  sun: 1500,
  sun2: 700,
  oven: 900,
  tv: 60,
  radio: 30,
  server: 80,
  lamp: 3,
});

describe("the ground floor", () => {
  const map = energyMap(plan, ground, sunny, spots);
  const tag = (id: string) => map.tags.find((t) => t.id === id);

  test("all cables meet at the fuse box", () => {
    const box = ground.furniture.find((f) => f.type === "fuse_box")!;
    expect(hubOf(plan)).toMatchObject({ floorId: ground.id, at: [box.x, box.y] });
    expect(tag("home")).toMatchObject({ kind: "home", at: [box.x, box.y], watts: 1700 });
  });

  test("with several fuse boxes, one can choose the main one", () => {
    const box = ground.furniture.find((f) => f.type === "fuse_box")!;
    const second = { ...box, id: "second", x: 1, y: 2 };
    const other = plan.floors[1]!;
    const two = (main_box: string | null): Plan => ({
      ...plan,
      main_box,
      floors: plan.floors.map((f) =>
        f.id === other.id ? { ...f, furniture: [...f.furniture, second] } : f,
      ),
    });
    expect(hubOf(two(null))).toMatchObject({ floorId: ground.id, at: [box.x, box.y] });
    expect(hubOf(two("second"))).toMatchObject({ floorId: other.id, at: [1, 2] });
    // It was deleted, or it is something else.
    for (const id of ["gone", ground.furniture.find((f) => f.type !== "fuse_box")!.id]) {
      expect(hubOf(two(id))).toMatchObject({ floorId: ground.id, at: [box.x, box.y] });
    }
  });

  test("sources without a place stand outside, both roofs together", () => {
    expect(tag("outside-solar")).toMatchObject({ watts: 2200, ids: ["sensor.sun", "sensor.sun2"] });
    expect(tag("outside-grid")).toMatchObject({ watts: -500 });
    for (const id of ["outside-solar", "outside-grid"]) {
      const [x, y] = tag(id)!.at;
      const inside = ground.rooms.some((r) => {
        const xs = r.points.map((p) => p[0]);
        const ys = r.points.map((p) => p[1]);
        return (
          x > Math.min(...xs) && x < Math.max(...xs) && y > Math.min(...ys) && y < Math.max(...ys)
        );
      });
      expect(inside).toBe(false);
    }
  });

  test("two devices at one place share a number, and small ones are left out", () => {
    expect(map.tags.filter((t) => t.kind === "device").map((t) => [t.ids, t.watts])).toEqual([
      [["sensor.oven"], 900],
      [["sensor.tv", "sensor.radio"], 90],
    ]);
  });

  test("energy flows from the sun to the fuse box, and from there to everything else", () => {
    const { at } = tag("home")!;
    const ends = map.flows.map(({ id, way, watts, mix }) => {
      const isAt = ([x, y]: readonly number[]): boolean =>
        Math.hypot(x! - at[0], y! - at[1]) < 0.01;
      return [id, isAt(way[0]!), isAt(way[way.length - 1]!), watts, mix[0]!.kind];
    });
    expect(ends).toEqual([
      ["outside-solar", false, true, 2200, "solar"],
      ["outside-grid", true, false, 500, "solar"],
      ["sensor.oven", true, false, 900, "solar"],
      ["sensor.tv", true, false, 90, "solar"],
    ]);
  });

  test("a cable is as thick as everything that goes through it", () => {
    const most = Math.max(...map.pipes.map((p) => p.watts));
    const least = Math.min(...map.pipes.map((p) => p.watts));
    expect(least).toBe(90);
    expect(most).toBeGreaterThanOrEqual(2200);
  });
});

test("on another floor, cables come up where the fuse box is below", () => {
  const map = energyMap(plan, attic, sunny, spots);
  expect(map.tags.map((t) => [t.id, t.kind, t.watts])).toEqual([
    ["riser", "riser", 80],
    ["sensor.server", "device", 80],
  ]);
  expect(map.tags[0]!.at).toEqual(hubOf(plan).at);
  expect(map.flows).toHaveLength(1);
});

test("a floor where nothing runs stays empty", () => {
  const map = energyMap(plan, plan.floors[1]!, sunny, spots);
  expect([map.tags, map.flows, map.pipes]).toEqual([[], [], []]);
});

test("what does not answer has a sign, but nothing flows", () => {
  const map = energyMap(plan, ground, now({ sun: 900, sun2: 0 }), spots);
  const tags = new Map(map.tags.map((t) => [t.id, t.watts]));
  expect(tags.get("outside-grid")).toBeNull();
  expect(tags.get("home")).toBeNull();
  expect(map.flows.map((f) => f.id)).toEqual(["outside-solar"]);
});

test("without a fuse box, cables meet at an outer wall", () => {
  const without: Plan = {
    ...plan,
    floors: plan.floors.map((f) => ({
      ...f,
      furniture: f.furniture.filter((p) => p.type !== "fuse_box"),
    })),
  };
  const hub = hubOf(without);
  expect(hub.floorId).toBe(ground.id);
  expect(hub.at[0]).toBeCloseTo(Math.min(...ground.walls.flatMap((w) => [w.a[0], w.b[0]])), 1);
  const map = energyMap(without, ground, sunny, spots);
  expect(map.flows).toHaveLength(4);
  for (const { id, at } of map.tags.filter((t) => t.id.startsWith("outside"))) {
    expect(at[0], id).toBeLessThan(hub.at[0]);
  }
});

test("a plan without walls", () => {
  const bare: Plan = {
    ...plan,
    floors: [{ ...ground, walls: [], rooms: [], openings: [], furniture: [], grounds: [] }],
  };
  expect(energyMap(bare, bare.floors[0]!, sunny, spots).floorId).toBe(ground.id);
});

test("rooms and floors, also for rooms with the same id on different floors", () => {
  const living = ground.rooms.find((r) => r.name === "Living room")!;
  const values = sunny.devices.map((d) => ({ id: d.device.id, own: d.own }));
  const { rooms, floors } = energyByPlace(plan, values, spots);
  expect(rooms.get(`${ground.id}/${living.id}`)).toBe(90);
  expect(floors.get(ground.id)).toBe(990);
  expect(floors.get(attic.id)).toBe(80);
  expect([...rooms.values()].reduce((a, b) => a + b, 0)).toBe(1070);
});
