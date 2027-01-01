import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { buildDemoPlan } from "../../../../preview/demo/build-plan.ts";
import { migrate, parsePlan } from "../../../src/core/schema.ts";
import { SCHEMA_VERSION, type ButtonStyle, type Plan } from "../../../src/core/types.ts";
import { normalizeFloor } from "../../../src/core/topology.ts";

const dir = new URL("../../../../tests/fixtures/plans/", import.meta.url).pathname;
const files = (kind: string): [string, unknown][] =>
  readdirSync(dir + kind).map((name) => [
    name,
    JSON.parse(readFileSync(`${dir}${kind}/${name}`, "utf8")),
  ]);

const all = { seen_by: null };
/** Before version 19, everybody saw everything. */
/** Before version 20, nobody could decide about each line of a button. */
const noLines = (floors: Plan["floors"]): Plan["floors"] => {
  const add = <T extends { readonly style: ButtonStyle | null }>(item: T): T => ({
    ...item,
    style: item.style && { ...item.style, rows: null, show_icon: true },
  });
  return floors.map((f) => ({
    ...f,
    roof: null,
    devices: f.devices.map(add),
    furniture: f.furniture.map(add),
  }));
};

const forAll = (old: Plan): Plan["floors"] =>
  old.floors.map((f) => ({
    ...f,
    ...all,
    roof: null,
    rooms: f.rooms.map((r) => ({ ...r, ...all })),
    // The first versions had none.
    ...(f.grounds && { grounds: f.grounds.map((g) => ({ ...g, ...all })) }),
    openings: f.openings.map((o) => ({ ...o, ...all, wings: [] })),
    furniture: f.furniture.map((piece) => ({
      ...piece,
      ...all,
      ...NO_PARTS,
      tilt: 0,
      mark: null,
      mark_color: null,
      group: null,
      locked: false,
      looks: [],
      mark_size: null,
      model: null,
      screen: null,
      chores: [],
      travel: null,
      out: 100,
    })),
    devices: f.devices.map((d) => ({ ...d, ...all, group: null, locked: false, looks: [] })),
  }));
/** Before version 22, there were no roofs, and nobody chose the weather. */
const NO_WEATHER = { weather: "auto", sunlight: true, lengths: "auto" };
/** Before version 26, no roof had solar modules. */
const noSolar = (floors: Plan["floors"]): Plan["floors"] =>
  noChores(floors).map((f) => ({ ...f, roof: f.roof && { ...f.roof, solar: [] } }));
/** What the current version has. Before version 32, no furniture stood out as a button. */
const NOW = {
  schema: SCHEMA_VERSION,
  piece_mark: "none",
  piece_mark_color: null,
  piece_mark_size: 2.5,
};
/** Before version 35, nothing changed its look on a condition. */
const noLooks = (floors: Plan["floors"]): Plan["floors"] =>
  floors.map((f) => ({
    ...f,
    furniture: f.furniture.map((p) => ({ ...p, looks: [], mark_size: null })),
    devices: f.devices.map((d) => ({ ...d, looks: [] })),
  }));
/** Before version 34, nothing was locked. */
const noLocks = (floors: Plan["floors"]): Plan["floors"] =>
  noLooks(floors).map((f) => ({
    ...f,
    furniture: f.furniture.map((p) => ({ ...p, locked: false })),
    devices: f.devices.map((d) => ({ ...d, locked: false })),
  }));
/** Before version 33, nothing belonged together. */
const noGroups = (floors: Plan["floors"]): Plan["floors"] =>
  noLocks(floors).map((f) => ({
    ...f,
    furniture: f.furniture.map((p) => ({ ...p, group: null })),
    devices: f.devices.map((d) => ({ ...d, group: null })),
  }));
const noMarks = (floors: Plan["floors"]): Plan["floors"] =>
  noGroups(floors).map((f) => ({
    ...f,
    furniture: f.furniture.map((p) => ({ ...p, mark: null, mark_color: null })),
  }));
/** Before version 31, nothing leaned like a roof. */
const noTilt = (floors: Plan["floors"]): Plan["floors"] =>
  noMarks(floors).map((f) => ({ ...f, furniture: f.furniture.map((p) => ({ ...p, tilt: 0 })) }));
/** Before version 30, every door and window had one wing. */
const noWings = (floors: Plan["floors"]): Plan["floors"] =>
  noTilt(floors).map((f) => ({ ...f, openings: f.openings.map((o) => ({ ...o, wings: [] })) }));
/** Before version 28, nobody knew where a robot or a car is. */
const noTravel = (floors: Plan["floors"]): Plan["floors"] =>
  noWings(floors).map((f) => ({
    ...f,
    furniture: f.furniture.map((p) => ({ ...p, travel: null })),
  }));
/** Before version 27, no furniture told about the work at home. */
const noChores = (floors: Plan["floors"]): Plan["floors"] =>
  noTravel(floors).map((f) => ({
    ...f,
    furniture: f.furniture.map((p) => ({ ...p, chores: [] })),
  }));
/** Before version 25, nobody chose what a screen shows. */
const noScreens = (floors: Plan["floors"]): Plan["floors"] =>
  noSolar(floors).map((f) => ({
    ...f,
    furniture: f.furniture.map((p) => ({ ...p, screen: null })),
  }));
/** Before version 24, nobody had own 3D models. */
const noModels = (floors: Plan["floors"]): Plan["floors"] =>
  noScreens(floors).map((f) => ({
    ...f,
    furniture: f.furniture.map((p) => ({ ...p, model: null, out: 100 })),
  }));

/** Before version 23, nobody chose how stairs and kitchens are built. */
const NO_PARTS = { stairs: null, units: null };
const noParts = (floors: Plan["floors"]): Plan["floors"] =>
  noModels(floors).map((f) => ({
    ...f,
    furniture: f.furniture.map((p) => ({ ...p, ...NO_PARTS })),
  }));
const NO_RIGHTS = { open: null, edit: [], buttons: {} };

/** Before version 18, nobody could choose the text, the icon and the size of a button. */
const usualButtons = (old: Plan): Plan["floors"] =>
  forAll(old).map((f) => ({
    ...f,
    devices: f.devices.map((d) => ({ ...d, style: null })),
    furniture: f.furniture.map((piece) => ({ ...piece, style: null, plate_colors: {} })),
  }));

/** Before version 17, a button had one value, and furniture told nothing about its device. */
const oneValue = (old: Plan): Plan["floors"] =>
  usualButtons(old).map((f) => ({
    ...f,
    devices: f.devices.map((d) => ({ ...d, show_period: true, values: [] })),
    furniture: f.furniture.map((piece) => ({
      ...piece,
      tap_action: null,
      show_state: false,
      values: [],
      show_period: true,
    })),
  }));

/** And the light always followed the sun. */
const unlit = (old: Plan): Plan["presets"] => old.presets.map((p) => ({ ...p, daytime: null }));

/** Before version 16, all lamps gave the usual light. */
const usualLight = (old: Plan): Plan["floors"] =>
  oneValue(old).map((f) => ({
    ...f,
    devices: f.devices.map((d) => ({ ...d, light: null })),
    furniture: f.furniture.map((piece) => ({ ...piece, light: null })),
  }));

/**
 * Before version 13, counters had no period, and the colours of a button that shows its value were
 * the line around it.
 */
const uncounted = (old: Plan): Plan["floors"] =>
  usualLight(old).map((f) => ({
    ...f,
    devices: f.devices.map((d) => {
      const isLine = d.display === "label";
      const { color_on = null, color_off = null } = d;
      return {
        ...d,
        color_on: isLine ? null : color_on,
        color_off: isLine ? null : color_off,
        outline_on: isLine ? color_on : null,
        outline_off: isLine ? color_off : null,
        period: null,
      };
    }),
  }));

/** Before version 12, textures were not turned, and all cabinets had their usual fronts. */
const plain = (old: Plan): Plan["floors"] =>
  uncounted(old).map((f) => ({
    ...f,
    outside_turn: 0,
    rooms: f.rooms.map((r) => ({ ...r, floor_turn: 0, wall_turn: 0 })),
    walls: f.walls.map((w) => ({ ...w, turn: 0 })),
    grounds: f.grounds.map((g) => ({ ...g, turn: 0 })),
    furniture: f.furniture.map((piece) => ({
      ...piece,
      part_colors: {},
      doors: null,
      drawers: null,
      drawers_at: null,
    })),
  }));

/** Before version 11, nobody could draw the electrical installation. */
const unwired = (old: Plan): Plan["floors"] => plain(old).map((f) => ({ ...f, wiring: [] }));

/** Before version 9, nobody could choose the sensors of a room. */
const floorsOfVersion8 = (old: Plan): Plan["floors"] =>
  unwired(old).map((f) => ({ ...f, rooms: f.rooms.map((r) => ({ ...r, sensors: {} })) }));

/** Before version 7, floors had no holes, and devices that are on and off no colours. */
const floorsOfVersion6 = (old: Plan): Plan["floors"] =>
  floorsOfVersion8(old).map((f) => ({
    ...f,
    holes: [],
    devices: f.devices.map((d) => ({ ...d, color_on: null, color_off: null })),
  }));

/** Before version 6, nobody could move the name of a room, or lift furniture. */
const floorsOfVersion5 = (old: Plan): Plan["floors"] =>
  floorsOfVersion6(old).map((f) => ({
    ...f,
    rooms: f.rooms.map((r) => ({ ...r, name_at: null })),
    grounds: f.grounds.map((g) => ({ ...g, name_at: null })),
    furniture: f.furniture.map((piece) => ({ ...piece, z: 0 })),
  }));

describe("parsePlan", () => {
  test.each(files("valid"))("accepts %s", (_name, plan) => {
    expect(parsePlan(plan)).toMatchObject({ ok: true });
  });

  test.each(files("invalid"))("explains what is wrong in %s", (_name, file) => {
    const { problems, plan } = file as { problems: string[]; plan: unknown };
    const result = parsePlan(plan);
    if (result.ok) throw new Error("should not be accepted");
    expect(result.problems.map((p) => p.path)).toEqual(problems);
    for (const { message } of result.problems) expect(message).not.toBe("");
  });

  test("fills in what is left out", () => {
    const result = parsePlan({ schema: 1, floors: [{ id: "a" }] });
    expect(result).toMatchObject({
      ok: true,
      plan: {
        name: "Home",
        north: 0,
        floors: [{ height: 2.5, rooms: [], background: { image_id: null } }],
      },
    });
  });

  test("a plan of version 1 becomes the current version, with nothing lost", () => {
    const old = files("valid").find(([name]) => name === "version-1.json")![1] as Plan;
    const result = parsePlan(old);
    if (!result.ok) throw new Error("should be accepted");
    expect(result.plan).toMatchObject({ ...old, ...NOW });
    expect(result.plan).toMatchObject({ theme: "home", theme_night: null, accent: null });
    expect(result.plan.floors[0]!.devices.map((d) => d.thresholds)).toEqual([null]);
  });

  test("a plan of version 3 stays as it is: cameras have no direction yet", () => {
    const old = files("valid").find(([name]) => name === "version-3.json")![1] as Plan;
    const result = parsePlan(old);
    if (!result.ok) throw new Error("should be accepted");
    const floors = floorsOfVersion5(old).map((f) => ({
      ...f,
      devices: f.devices.map((d) => ({ ...d, camera: null })),
    }));
    expect(result.plan).toEqual({
      ...old,
      ...NOW,
      ...NO_WEATHER,
      rights: NO_RIGHTS,
      daytime: "auto",
      main_box: null,
      warn_open: "useful",
      presets: [],
      floors,
      alarm_entity: null,
      heat: {},
      people: [],
      circuits: [],
    });
  });

  test("a plan of version 4 stays as it is: nobody has chosen an alarm yet", () => {
    const old = files("valid").find(([name]) => name === "version-4.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        daytime: "auto",
        main_box: null,
        warn_open: "useful",
        presets: [],
        floors: floorsOfVersion5(old),
        alarm_entity: null,
        heat: {},
        people: [],
        circuits: [],
      },
    });
  });

  test("a plan of version 5: names are where they fit best, and what hangs stays where it was", () => {
    const old = files("valid").find(([name]) => name === "version-5.json")![1] as Plan;
    const [floor, ...others] = floorsOfVersion5(old);
    // Its height was the one of the upper edge. Now it is the one of the piece itself.
    const hung: Record<string, object> = {
      wall_cabinet: { h: 0.7, z: 1.45 },
      wall_tv: { h: 0.826, z: 0.924 },
    };
    const furniture = floor!.furniture.map((f) => ({ ...f, ...hung[f.type] }));
    expect(furniture.filter((f) => f.z > 0)).toHaveLength(2);
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        daytime: "auto",
        main_box: null,
        warn_open: "useful",
        presets: [],
        floors: [{ ...floor!, furniture }, ...others],
        heat: {},
        people: [],
        circuits: [],
      },
    });
  });

  test("a plan of version 6 stays as it is: the usual colours", () => {
    const old = files("valid").find(([name]) => name === "version-6.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        daytime: "auto",
        main_box: null,
        warn_open: "useful",
        presets: [],
        floors: floorsOfVersion6(old),
        heat: {},
        people: [],
        circuits: [],
      },
    });
  });

  test("a plan of version 7 stays as it is: version 8 only knows more themes", () => {
    const old = files("valid").find(([name]) => name === "version-7.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        daytime: "auto",
        main_box: null,
        warn_open: "useful",
        presets: [],
        floors: floorsOfVersion8(old),
        heat: {},
        people: [],
        circuits: [],
      },
    });
  });

  test("a plan of version 8 stays as it is: sensors of rooms are found by themselves", () => {
    const old = files("valid").find(([name]) => name === "version-8.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        daytime: "auto",
        main_box: null,
        warn_open: "useful",
        presets: [],
        floors: floorsOfVersion8(old),
        heat: {},
        people: [],
        circuits: [],
      },
    });
  });

  test("a plan of version 9 stays as it is: people are found by themselves", () => {
    const old = files("valid").find(([name]) => name === "version-9.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        daytime: "auto",
        main_box: null,
        warn_open: "useful",
        presets: [],
        people: [],
        circuits: [],
        floors: unwired(old),
      },
    });
  });

  test("a plan of version 10 stays as it is: nothing has a breaker", () => {
    const old = files("valid").find(([name]) => name === "version-10.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        daytime: "auto",
        main_box: null,
        warn_open: "useful",
        presets: [],
        circuits: [],
        floors: unwired(old),
      },
    });
  });

  test("a plan of version 11 stays as it is: no texture is turned", () => {
    const old = files("valid").find(([name]) => name === "version-11.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        daytime: "auto",
        main_box: null,
        warn_open: "useful",
        presets: [],
        floors: plain(old),
      },
    });
  });

  test("a plan of version 12 looks as before: what was a line around a button still is", () => {
    const old = files("valid").find(([name]) => name === "version-12.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        daytime: "auto",
        main_box: null,
        warn_open: "useful",
        presets: [],
        floors: uncounted(old),
      },
    });
  });

  test("a plan of version 13 stays as it is: it warns about open windows when it matters", () => {
    const old = files("valid").find(([name]) => name === "version-13.json")![1] as Plan;
    const result = parsePlan(old);
    if (!result.ok) throw new Error("should be accepted");
    expect(result.plan).toMatchObject({
      ...old,
      ...NOW,
      ...NO_WEATHER,
      rights: NO_RIGHTS,
      warn_open: "useful",
    });
  });

  test("a plan of version 14 stays as it is: it has no presets", () => {
    const old = files("valid").find(([name]) => name === "version-14.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        daytime: "auto",
        presets: [],
        floors: usualLight(old),
      },
    });
  });

  test("a plan of version 15 stays as it is: its lamps give the usual light", () => {
    const old = files("valid").find(([name]) => name === "version-15.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        daytime: "auto",
        presets: unlit(old),
        floors: usualLight(old),
      },
    });
  });

  test("a plan of version 16 stays as it is: every button has one value", () => {
    const old = files("valid").find(([name]) => name === "version-16.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        daytime: "auto",
        presets: unlit(old),
        floors: oneValue(old),
      },
    });
  });

  test("a plan of version 17 stays as it is: all buttons have their usual look", () => {
    const old = files("valid").find(([name]) => name === "version-17.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        floors: usualButtons(old),
      },
    });
  });

  test("a plan of version 18 stays as it is: everybody sees everything", () => {
    const old = files("valid").find(([name]) => name === "version-18.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        rights: NO_RIGHTS,
        floors: noLines(forAll(old)),
      },
    });
  });

  test("a plan of version 19 stays as it is: all buttons keep their text", () => {
    const old = files("valid").find(([name]) => name === "version-19.json")![1] as Plan;
    const floors = noParts(noLines(old.floors));
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: { ...old, ...NOW, ...NO_WEATHER, floors },
    });
  });

  test("a plan of version 21 stays as it is: no house gets a roof by itself", () => {
    const old = files("valid").find(([name]) => name === "version-21.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: {
        ...old,
        ...NOW,
        ...NO_WEATHER,
        floors: noParts(old.floors).map((f) => ({ ...f, roof: null })),
      },
    });
  });

  test("a plan of version 22 stays as it is: all stairs look as before", () => {
    const old = files("valid").find(([name]) => name === "version-22.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: { ...old, ...NOW, lengths: "auto", floors: noParts(old.floors) },
    });
  });

  test("a plan of version 23 stays as it is: all furniture is the one from the list", () => {
    const old = files("valid").find(([name]) => name === "version-23.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: { ...old, ...NOW, floors: noModels(old.floors) },
    });
  });

  test("a plan of version 24 stays as it is: a TV shows what its player plays", () => {
    const old = files("valid").find(([name]) => name === "version-24.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: { ...old, ...NOW, floors: noScreens(old.floors) },
    });
  });

  test("a plan of version 25 stays as it is: no roof gets solar modules by itself", () => {
    const old = files("valid").find(([name]) => name === "version-25.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: { ...old, ...NOW, floors: noSolar(old.floors) },
    });
  });

  test("a plan of version 26 stays as it is: no bin says when it goes out", () => {
    const old = files("valid").find(([name]) => name === "version-26.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: { ...old, ...NOW, floors: noChores(old.floors) },
    });
  });

  test("a plan of version 27 stays as it is: every car is where it was drawn", () => {
    const old = files("valid").find(([name]) => name === "version-27.json")![1] as Plan;
    expect(parsePlan(old)).toEqual({
      ok: true,
      plan: { ...old, ...NOW, floors: noTravel(old.floors) },
    });
  });

  test.each([28, 29])("a plan of version %d stays as it is: all windows have one wing", (n) => {
    const old = files("valid").find(([name]) => name === `version-${n}.json`)![1] as Plan;
    const plan = { ...old, ...NOW, floors: noWings(old.floors) };
    expect(parsePlan(old)).toEqual({ ok: true, plan });
  });

  test("a plan of version 30 stays as it is: nothing leans", () => {
    const old = files("valid").find(([name]) => name === "version-30.json")![1] as Plan;
    const plan = { ...old, ...NOW, floors: noTilt(old.floors) };
    expect(parsePlan(old)).toEqual({ ok: true, plan });
  });

  test("a plan of version 31 stays as it is: no furniture is marked", () => {
    const old = files("valid").find(([name]) => name === "version-31.json")![1] as Plan;
    const plan = { ...old, ...NOW, floors: noMarks(old.floors) };
    expect(parsePlan(old)).toEqual({ ok: true, plan });
  });

  test("a plan of version 32 stays as it is: nothing belongs together", () => {
    const old = files("valid").find(([name]) => name === "version-32.json")![1] as Plan;
    const plan = {
      ...old,
      schema: SCHEMA_VERSION,
      piece_mark_size: 2.5,
      floors: noGroups(old.floors),
    };
    expect(parsePlan(old)).toEqual({ ok: true, plan });
  });

  test("a plan of version 33 stays as it is: nothing is locked", () => {
    const old = files("valid").find(([name]) => name === "version-33.json")![1] as Plan;
    const plan = {
      ...old,
      schema: SCHEMA_VERSION,
      piece_mark_size: 2.5,
      floors: noLocks(old.floors),
    };
    expect(parsePlan(old)).toEqual({ ok: true, plan });
  });

  test("a plan of version 34 stays as it is: no conditions, and lines as wide as before", () => {
    const old = files("valid").find(([name]) => name === "version-34.json")![1] as Plan;
    const plan = {
      ...old,
      schema: SCHEMA_VERSION,
      piece_mark_size: 2.5,
      floors: noLooks(old.floors),
    };
    expect(parsePlan(old)).toEqual({ ok: true, plan });
  });

  test("what is wrong in an old plan is found, and nothing breaks before that", () => {
    const pieces = [
      { id: "f1", type: "wall_tv", x: 0, y: 0, w: "wide", d: 0.1, h: 1.75 },
      { id: "f2", type: 5, x: 0, y: 0, w: 1, d: 0.1, h: 1.75 },
      "not a piece",
    ];
    const result = parsePlan({ schema: 5, floors: [{ id: "a", furniture: pieces }] });
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.problems.map((p) => p.path)).toEqual([
      "floors[0].furniture[0].w",
      "floors[0].furniture[1].type",
      "floors[0].furniture[2]",
    ]);
    expect(parsePlan({ schema: 5, floors: "none" }).ok).toBe(false);
    expect(parsePlan({ schema: 5, floors: [5, { id: "a", furniture: "none" }] }).ok).toBe(false);
  });

  test("a complete plan does not change", () => {
    const plan = buildDemoPlan();
    expect(parsePlan(JSON.parse(JSON.stringify(plan)))).toEqual({ ok: true, plan });
  });

  test("leaves out fields it does not know", () => {
    const result = parsePlan({ schema: 1, evil: 1, floors: [{ id: "a", __proto__x: 2 }] });
    expect(JSON.stringify(result)).not.toMatch(/evil|proto/);
  });
});

describe("migrate", () => {
  test("runs every step in order", () => {
    const steps = {
      1: (p: Record<string, unknown>) => ({ ...p, title: p["name"] }),
      2: (p: Record<string, unknown>) => ({ ...p, title: `${String(p["title"])}!` }),
    };
    expect(migrate({ schema: 1, name: "Home" }, steps, 3)).toEqual({
      schema: 3,
      name: "Home",
      title: "Home!",
    });
  });

  test("a missing step is an error, not a broken plan", () => {
    expect(() => migrate({ schema: 1 }, {}, 2)).toThrow();
  });
});

describe("demo house", () => {
  const plan = buildDemoPlan();

  test("the file in the repository is up to date (npm run demo-plan)", () => {
    const file = JSON.parse(readFileSync(`${dir}valid/demo-house.json`, "utf8")) as unknown;
    expect(file).toEqual(JSON.parse(JSON.stringify(plan)));
  });

  test("is already tidy", () => {
    for (const floor of plan.floors) expect(normalizeFloor(floor)).toEqual(floor);
  });
});
