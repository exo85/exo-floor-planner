import { readFile } from "node:fs/promises";
import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { FURNITURE } from "../../src/core/furniture.ts";
import { area } from "../../src/core/geometry/polygon.ts";
import type { Device, Floor, Plan, Room } from "../../src/core/types.ts";
import {
  device,
  Editor,
  lookOf,
  middleOf,
  onPlainDay,
  onPlan,
  open,
  sample,
  savedPlan,
  setState,
} from "./helpers.ts";

/** Three rooms that share walls: two next to each other, and one below both. */
async function drawThreeRooms(editor: Editor): Promise<void> {
  await editor.tool("Room");
  await editor.drag(0, 0, 4, 3);
  await editor.drag(4.05, 0.04, 7, 2.97);
  await editor.drag(0.03, 3.04, 6.96, 5.5);
}

test("draw three rooms with doors, place lights, save and load again", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await drawThreeRooms(editor);

  await editor.tool("Doors");
  await editor.tap(4.15, 1.5); // Tapped on the right, so it opens to the right.
  await editor.tap(2, 3.2);
  await page.getByRole("radio", { name: "Window" }).click();
  await editor.tap(2, 0);

  await editor.tool("Select");
  await editor.tap(1, 1);
  await page.getByLabel("Area in Home Assistant").selectOption({ label: "Living room" });
  await page.getByRole("button", { name: "Place Living room ceiling" }).click();
  await page.getByRole("button", { name: "Place Living room floor lamp" }).click();
  await editor.tap(5.5, 2.5);
  await page.getByLabel("Area in Home Assistant").selectOption({ label: "Kitchen" });
  await page.getByRole("button", { name: "Place Kitchen ceiling" }).click();

  const plan = await editor.save();
  // The floors come from Home Assistant.
  expect(plan.floors.map((f) => f.name)).toEqual(["Ground floor", "First floor", "Attic"]);
  const [floor] = plan.floors;
  expect(floor!.rooms.map((r) => r.name)).toEqual(["Living room", "Kitchen", ""]);
  // Four walls, three more, and three more: nothing is doubled.
  expect(floor!.walls).toHaveLength(10);
  expect(floor!.openings.map((o) => o.type)).toEqual(["door", "door", "window"]);
  expect(floor!.devices.map((d) => d.entity_id)).toEqual([
    "light.living_room_ceiling",
    "light.living_room_floor_lamp",
    "light.kitchen_ceiling",
  ]);

  // Close and open again: the same plan, now live.
  await editor.button("Close the editor").click();
  await expect(page.locator("exo-floor-planner-view-2d [data-device]")).toHaveCount(3);
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(editor.button("Saved")).toBeVisible();
  await expect(page.locator("exo-floor-planner-editor-canvas [data-device]")).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("a free shape is drawn corner by corner", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("plan=none");
  await editor.tool("Room");
  for (const [x, y] of [
    [0, 0],
    [5, 0],
    [5, 2],
    [2, 2],
    [2, 4],
    [0, 4],
    [0, 0],
  ] as const) {
    await editor.tap(x, y);
  }
  const plan = await editor.save();
  expect(plan.floors[0]!.rooms[0]!.points).toHaveLength(6);
  expect(plan.floors[0]!.walls).toHaveLength(6);
});

test("a room gets the exact size that is typed, also with a comma", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 4, 3);
  await page.getByLabel("Width").fill("3,42");
  await page.getByLabel("Width").press("Enter");
  await page.getByLabel("Depth").fill("2.75 m");
  await page.getByLabel("Depth").press("Enter");
  const plan = await editor.save();
  const { points } = plan.floors[0]!.rooms[0]!;
  // 12 cm walls: the centre lines are 12 cm further apart than the room is wide.
  expect(Math.max(...points.map((p) => p[0])) - Math.min(...points.map((p) => p[0]))).toBeCloseTo(
    3.54,
  );
  expect(Math.max(...points.map((p) => p[1])) - Math.min(...points.map((p) => p[1]))).toBeCloseTo(
    2.87,
  );
});

test("dragging a shared wall moves both rooms, and undo brings it back", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("plan=none");
  await drawThreeRooms(editor);
  await editor.tool("Select");
  await editor.tap(4, 1.5);
  await editor.drag(4, 1.5, 5, 1.6);
  const moved = await editor.save();
  const widths = (): number[] =>
    moved.floors[0]!.rooms.map((r) => {
      const xs = r.points.map((p) => p[0]);
      return Math.max(...xs) - Math.min(...xs);
    });
  expect(widths()[0]).toBeCloseTo(5);
  expect(widths()[1]).toBeCloseTo(2);
  expect(widths()[2]).toBeCloseTo(7);

  await page.keyboard.press("Control+z");
  const before = await editor.save();
  expect(before.floors[0]!.rooms[0]!.points).toContainEqual([4, 0]);
  await page.keyboard.press("Control+Shift+z");
  const again = await editor.save();
  expect(again.floors).toEqual(moved.floors);
});

test("furniture snaps to the wall, turns, and is copied and deleted with keys", async ({
  page,
}) => {
  const editor = new Editor(page);
  await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 5, 4);
  await editor.tool("Furniture");
  await editor.button("Sofa").click();
  await editor.tap(0.6, 2);
  await editor.tool("Furniture");
  await editor.button("Dining room").click();
  await editor.button("Dining table").click();
  const p = await editor.at(3, 2);
  await page.mouse.move(p.x, p.y);
  await page.keyboard.press("t");
  await editor.tap(3, 2);

  let [floor] = (await editor.save()).floors;
  const [sofa, table] = floor!.furniture;
  expect(sofa).toMatchObject({ type: "sofa", x: 0.51, rotation: 270 });
  expect(table).toMatchObject({ type: "dining_table", x: 3, y: 2, rotation: 90 });

  await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+v");
  await page.keyboard.press("ArrowRight");
  [floor] = (await editor.save()).floors;
  expect(floor!.furniture).toHaveLength(3);
  await page.keyboard.press("Delete");
  [floor] = (await editor.save()).floors;
  expect(floor!.furniture).toHaveLength(2);
});

/**
 * An open room with thick walls and a short one that ends in it, zoomed in as people do for
 * exact work.
 */
async function drawOpenRoom(editor: Editor): Promise<void> {
  await editor.tool("Room");
  await editor.drag(0, 0, 9, 6);
  await editor.tool("Select");
  await editor.tap(-1, 3);
  await editor.page.getByLabel("Outer walls").fill("30");
  await editor.page.getByLabel("Outer walls").press("Enter");
  await editor.tool("Wall");
  // Where people see it: from the inner side of the outer wall. Its middle is 15 cm further.
  await editor.drag(5, 0.15, 5, 2.5);
  await editor.tool("Select");
  await editor.canvas.evaluate((element) => {
    const canvas = element as unknown as { view: object; requestUpdate(): void };
    canvas.view = { ...canvas.view, center: [4.5, 3.4], zoom: 105 };
    canvas.requestUpdate();
  });
}

test("a room is divided by two taps that are not exact", async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await drawOpenRoom(editor);
  await editor.tap(2, 4);
  await page.getByLabel("Name").first().fill("Living room");
  await editor.button("Divide this room").click();
  // On the side of the short wall, above its end.
  await editor.tap(5.05, 2.1);
  await expect(page.getByText("Now tap where it should end.")).toBeVisible();
  const line = editor.canvas.locator(".overlay .scale-line");
  const at = await editor.at(5.04, 5);
  await page.mouse.move(at.x, at.y);
  // Along the short wall, and on to the outer wall.
  await expect(line).toHaveCount(2);
  await editor.tap(5.04, 5.84);
  await expect(page.getByRole("heading", { name: "Room", exact: true })).toBeVisible();
  await page.getByLabel("Name").first().fill("Hall");
  const [floor] = (await editor.save()).floors;
  const size = (name: string): number => area(floor!.rooms.find((r) => r.name === name)!.points);
  expect(size("Living room")).toBeCloseTo(30, 5);
  expect(size("Hall")).toBeCloseTo(24, 5);
  // Only the short wall is between them.
  expect(floor!.walls.filter((w) => w.a[0] === 5 && w.b[0] === 5)).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("a door flips, moves along the wall and gets its sensor", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 5, 4);
  await editor.tool("Doors");
  await editor.tap(2, 4.1);
  await page.getByRole("button", { name: "Switch hinge side" }).click();
  await page.getByText("Open/close sensor").locator("..").getByRole("button").click();
  // The cursor is in the search field already.
  await expect(page.getByPlaceholder("Search devices")).toBeFocused();
  await page.keyboard.type("front");
  await expect(page.getByPlaceholder("Search devices")).toHaveValue("front");
  await page.getByRole("button", { name: /Front door/ }).click();
  await expect(page.getByText("Open/close sensor").locator("..")).toContainText("Front door");
  await editor.tool("Select");
  await editor.drag(2, 4, 3.5, 4.02);
  const plan = await editor.save();
  const [door] = plan.floors[0]!.openings;
  expect(door).toMatchObject({ hinge: "right", contact_entity: "binary_sensor.front_door" });
  const wall = plan.floors[0]!.walls.find((w) => w.id === door!.wall_id)!;
  const x = wall.a[0] + Math.sign(wall.b[0] - wall.a[0]) * door!.offset;
  expect(x).toBeCloseTo(3.5, 1);
});

test("a window shows where its hinges are, and a sliding door where it slides", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 6, 4);
  await editor.tool("Doors");
  await page.getByRole("radio", { name: "Window" }).click();
  await editor.tap(1.5, 0.2);
  const sign = editor.canvas.locator(".opens path").last();
  /** Where the line starts and ends, in metres: at the hinges, and at the open sash. */
  const drawn = async (): Promise<number[][]> => {
    const d = (await sign.getAttribute("d"))!;
    const [zero, one] = await Promise.all([editor.at(0, 0), editor.at(1, 1)]);
    const box = (await editor.canvas.boundingBox())!;
    return [...d.matchAll(/[ML]([-\d.]+)[ ,]([-\d.]+)/g)].map(([, x, y]) => [
      Math.round(((box.x + Number(x) - zero.x) / (one.x - zero.x)) * 10) / 10,
      Math.round(((box.y + Number(y) - zero.y) / (one.y - zero.y)) * 10) / 10,
    ]);
  };
  // 1.2 metres wide, and it opens to the side where the tap was.
  expect(await drawn()).toEqual([
    [0.9, 0],
    [0.9, 1.2],
  ]);
  await page.getByRole("button", { name: "Switch hinge side" }).click();
  expect(await drawn()).toEqual([
    [2.1, 0],
    [2.1, 1.2],
  ]);
  await page.getByRole("button", { name: "Switch opening direction" }).click();
  expect(await drawn()).toEqual([
    [2.1, 0],
    [2.1, -1.2],
  ]);
  // The same when it is selected later, and nothing when something else is.
  await editor.tool("Select");
  await editor.tap(4, 2);
  await expect(sign).toHaveCount(0);
  await editor.tap(1.5, 0);
  expect((await drawn())[1]).toEqual([2.1, -1.2]);

  await page.getByLabel("Type").selectOption("Sliding door");
  const [from, , to] = await drawn();
  await page.getByRole("button", { name: "Switch hinge side" }).click();
  const [from2, , to2] = await drawn();
  expect(Math.sign(to![0]! - from![0]!)).toBe(-Math.sign(to2![0]! - from2![0]!));
  // The plan itself shows it for doors.
  await page.getByLabel("Type").selectOption("Door");
  await expect(sign).toHaveCount(0);
  const [saved] = (await editor.save()).floors[0]!.openings;
  expect(saved).toMatchObject({ type: "door", hinge: "left", swing: "out" });
  expect(errors).toEqual([]);
});

test("a window gets several wings, each with its own side, width and sensor", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 6, 4);
  await editor.tool("Doors");
  await page.getByRole("radio", { name: "Window" }).click();
  await editor.tap(3, 0.1);
  await page.getByLabel("Width").fill("2.4");
  await page.getByLabel("Width").press("Enter");
  await page.getByLabel("Number of panels").selectOption("3");
  const wing = (n: number) => page.getByRole("group", { name: `Panel ${n}` });
  await expect(wing(1).getByLabel("How it opens")).toHaveValue(/left|right/);
  await expect(wing(1).getByLabel("How it opens").locator("option:checked")).toHaveText(
    "Hinged left",
  );
  await expect(wing(3).getByLabel("How it opens").locator("option:checked")).toHaveText(
    "Hinged right",
  );
  await wing(2).getByLabel("How it opens").selectOption({ label: "Tilts" });
  await expect(editor.canvas.locator(".opens")).toHaveCount(3);
  await wing(2).getByLabel("Width").fill("1.2");
  await wing(2).getByLabel("Width").press("Enter");
  await wing(3).getByText("Open/close sensor").locator("..").getByRole("button").click();
  await page.keyboard.type("front");
  await page.getByRole("button", { name: /Front door/ }).click();
  await expect(wing(3)).toContainText("Front door");

  const floor = (await editor.save()).floors[0]!;
  const [window] = floor.openings;
  const wall = floor.walls.find((w) => w.id === window!.wall_id)!;
  const wings = wall.b[0] > wall.a[0] ? window!.wings : [...window!.wings].reverse();
  expect(wings.map((w) => w.contact_entity)).toEqual([null, null, "binary_sensor.front_door"]);
  const all = wings.reduce((sum, w) => sum + w.share, 0);
  expect(wings.map((w) => Math.round((w.share / all) * 240) / 100)).toEqual([0.6, 1.2, 0.6]);

  // Outside of the editor, only the wing with the open sensor is drawn open.
  await editor.button("Close the editor").click();
  const drawn = page.locator(".wings .opening");
  await setState(page, "binary_sensor.front_door", "off");
  await expect(drawn).toHaveCount(3);
  await expect(page.locator(".wings .opening.open")).toHaveCount(0);
  await setState(page, "binary_sensor.front_door", "on");
  await expect(page.locator(".wings .opening.open")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("a sensor gets its own colours, and a room a wall colour", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  const before = await savedPlan(page);
  const floor = before.floors[0]!;
  const sensor = floor.devices.find((d) => d.entity_id === "sensor.garage_temperature")!;
  await editor.tap(sensor.x, sensor.y);
  const colors = page.getByLabel("Value colours");
  await expect(colors).toHaveValue("usual");
  await colors.selectOption("Custom");
  // Starts with the usual ones.
  const rows = page.locator(".thresholds > div");
  await expect(rows).toHaveCount(4);
  await rows.last().getByRole("button", { name: "Remove this colour" }).click();
  await rows.last().getByLabel(/From/).fill("12,5");
  await rows.last().getByLabel(/From/).press("Enter");
  const garage = floor.rooms.find((r) => r.name === "Garage")!;
  const [x, y] = garage.points[0]!;
  await editor.tap(x + 0.4, y + 0.4);
  const wall = page.getByRole("group", { name: "Wall colour" });
  await wall.getByRole("button", { name: "Standard colour" }).click();
  await wall.getByRole("button", { name: "#cfe3e8" }).click();
  const saved = (await editor.save()).floors[0]!;
  const { thresholds } = saved.devices.find((d) => d.id === sensor.id)!;
  // From the lowest to the highest, also after typing.
  expect(thresholds!.map((v) => v.from)).toEqual([-50, 12.5, 18]);
  expect(saved.rooms.find((r) => r.id === garage.id)!.wall_color).toBe("#cfe3e8");
  expect(errors).toEqual([]);
});

test("a switch has a background and an outline for on and for off, in 2D and in 3D", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  const id = "switch.coffee_machine";
  const { x, y } = (await savedPlan(page)).floors[0]!.devices.find((d) => d.entity_id === id)!;
  await editor.tap(x, y);
  await editor.color("Background when: On", "#2e9e4f");
  await editor.color("Outline when: On", "#1e88e5");
  await editor.color("Background when: Off", "#e53935");
  // All others of this kind can follow with one tap.
  await editor.button(/^Apply to all: Switches and plugs/).click();
  await expect(editor.button(/^Apply to all: Switches and plugs/)).toHaveCount(0);
  const plan = await editor.save();
  const switches = plan.floors
    .flatMap((f) => f.devices)
    .filter((d) => /^(switch|input_boolean)\./.test(d.entity_id));
  expect(switches.length).toBeGreaterThan(1);
  for (const d of switches) {
    expect([d.color_on, d.color_off]).toEqual(["#2e9e4f", "#e53935"]);
    expect([d.outline_on, d.outline_off]).toEqual(["#1e88e5", null]);
  }
  await editor.button("Close the editor").click();

  const marker = device(page, /^Coffee machine/);
  const [GREEN, RED, WHITE] = ["rgb(46, 158, 79)", "rgb(229, 57, 53)", "rgb(255, 255, 255)"];
  const BLUE = "rgb(30, 136, 229)";
  for (const view of ["2D", "3D"]) {
    if (view === "3D") await page.getByRole("button", { name: "Show in 3D" }).click();
    await setState(page, id, "on");
    await expect.poll(async () => (await lookOf(marker)).background, view).toBe(GREEN);
    await expect.poll(async () => (await lookOf(marker)).shadow, view).toContain(BLUE);
    await setState(page, id, "off");
    await expect.poll(async () => (await lookOf(marker)).background, view).toBe(RED);
    await expect.poll(async () => (await lookOf(marker)).shadow, view).not.toContain(BLUE);
    // Not reachable is something else than off.
    await setState(page, id, "unavailable");
    await expect.poll(async () => (await lookOf(marker)).background, view).toBe(WHITE);
    await expect(marker).toHaveClass(/problem/);
  }
  expect(errors).toEqual([]);
});

test("a button that shows words or a number has a real background, with a text to read", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  const floor = (await savedPlan(page)).floors[0]!;
  const place = (id: string): Device => floor.devices.find((d) => d.entity_id === id)!;
  const machine = place("switch.coffee_machine");
  await editor.tap(machine.x, machine.y);
  await page.getByLabel("Show as").selectOption("label");
  await editor.color("Background when: On", "#fbc02d");
  const sensor = place("sensor.garage_temperature");
  await editor.tap(sensor.x, sensor.y);
  // It is never on or off.
  await expect(page.getByRole("group", { name: /when it is/ })).toHaveCount(0);
  await editor.color("Background", "#1e88e5");
  await editor.color("Outline", "#e53935");
  await editor.save();
  await editor.button("Close the editor").click();
  await setState(page, "switch.coffee_machine", "on");

  const [YELLOW, BLUE, RED] = ["rgb(251, 192, 45)", "rgb(30, 136, 229)", "rgb(229, 57, 53)"];
  const [DARK, WHITE] = ["rgb(29, 29, 29)", "rgb(255, 255, 255)"];
  for (const view of ["2D", "3D"]) {
    if (view === "3D") await page.getByRole("button", { name: "Show in 3D" }).click();
    const coffee = device(page, /^Coffee machine/);
    const garage = device(page, /^Garage temperature/);
    await expect(coffee).toHaveText(/On/);
    await expect.poll(() => lookOf(coffee), view).toMatchObject({ background: YELLOW, text: DARK });
    await expect
      .poll(() => lookOf(garage), view)
      .toMatchObject({ background: BLUE, text: WHITE, shadow: expect.stringContaining(RED) });
  }
  expect(errors).toEqual([]);
});

test("a counter says which time its number is about, and one can choose it", async ({ page }) => {
  await onPlainDay(page);
  const editor = new Editor(page);
  const errors = await editor.start("");
  const id = "sensor.washing_machine_energy";
  const { x, y } = (await savedPlan(page)).floors[0]!.devices.find((d) => d.entity_id === id)!;
  await editor.tap(x, y);
  const period = page.getByRole("combobox", { name: /^Time period/ });
  await expect(period).toHaveValue("month");
  const marker = page
    .locator("[data-device][title^='Washing machine energy']")
    .filter({ hasText: "kWh" });
  await expect(marker).toHaveText(/^\s*[\d.]+ kWh\s*this month\s*$/);
  await period.selectOption("Total meter reading");
  await expect(marker).toHaveText(/^\s*123 kWh\s*meter\s*$/);
  // Without statistics, a dash is better than a wrong number.
  await page.evaluate(() => window.demo.home.energy.silent.add("sensor.washing_machine_energy"));
  await period.selectOption("This quarter");
  await expect(marker).toHaveCount(0);
  await expect(page.locator(".device.value").filter({ hasText: "–" })).toHaveText(
    /–\s*this quarter/,
  );
  await page.evaluate(() => window.demo.home.energy.silent.clear());
  await period.selectOption("This year");
  await expect(marker).toHaveText(/^\s*[\d.]+ kWh\s*this year\s*$/);
  const saved = await editor.save();
  expect(saved.floors[0]!.devices.find((d) => d.entity_id === id)!.period).toBe("year");
  // A sensor without statistics can not have a period, and the editor says why.
  await page.evaluate(
    (sensor) => window.demo.home.set(sensor, "123", { state_class: undefined }),
    id,
  );
  await expect(period).toHaveCount(0);
  await expect(page.getByText(/keeps no statistics for this sensor/)).toBeVisible();
  await page.evaluate(
    (sensor) => window.demo.home.set(sensor, "123", { state_class: "total_increasing" }),
    id,
  );
  await editor.button("Close the editor").click();

  // The same in the list of its room, for somebody who can not see it, and in 3D.
  await expect(device(page, /^Washing machine energy, [\d.]+ kWh this year$/)).toBeVisible();
  await page.locator("[data-room]", { hasText: "Utility" }).first().focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(`[data-entity="${id}"]`)).toContainText(/kWh this year/);
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(marker).toHaveText(/^\s*[\d.]+ kWh\s*this year\s*$/);
  expect(errors).toEqual([]);
});

test("one can place where the power comes in, and choose the main fuse box", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  const before = (await savedPlan(page)).floors[0]!;
  const first = before.furniture.find((f) => f.type === "fuse_box")!;
  // Somebody who looks for it at the breakers finds it there as well.
  const heading = page.getByRole("heading", { name: "Power supply" });
  await editor.tool("Electrics");
  await expect(heading).toBeVisible();
  await page.keyboard.press("Escape");
  // Nothing is selected: these are the settings of the plan.
  await expect(heading).toBeVisible();
  await editor.button("Place the connection").click();
  await editor.tap(13.5, 10.6);
  await editor.button("Done").or(editor.button("Select")).first().click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await editor.button("Show the connection").click();
  await expect(page.getByRole("heading", { name: "Street power connection" })).toBeVisible();

  // A second fuse box, which becomes the main one.
  await page.keyboard.press("Escape");
  await editor.button("Show the fuse box").click();
  await expect(editor.button("Set as main fuse box")).toHaveCount(0);
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+v");
  await editor.button("Set as main fuse box").click();
  await expect(page.getByText("This is the main fuse box")).toBeVisible();
  const saved = await editor.save();
  const boxes = saved.floors[0]!.furniture.filter((f) => f.type === "fuse_box");
  expect(boxes).toHaveLength(2);
  expect(saved.main_box).toBe(boxes.find((f) => f.id !== first.id)!.id);
  const connection = saved.floors[0]!.furniture.find((f) => f.type === "grid_connection")!;
  expect(Math.hypot(connection.x - 13.5, connection.y - 10.6)).toBeLessThan(0.6);
  await editor.button("Close the editor").click();

  // On the plan, the grid is there now.
  await page.locator("exo-floor-planner-energy-chip, [data-energy]").first().click();
  const grid = page.locator("exo-floor-planner-energy-layer .tag.grid");
  await expect(grid).toBeVisible();
  const [x, y] = await onPlan(page, connection.x, connection.y);
  await expect
    .poll(async () => {
      const at = await middleOf(grid);
      return Math.hypot(at.x - x, at.y - y);
    })
    .toBeLessThan(40);
  expect(errors).toEqual([]);
});

test("a room gets a floor, a wall finish and any colour, and all rooms can follow", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  const floor = (await savedPlan(page)).floors[0]!;
  const garage = floor.rooms.find((r) => r.name === "Garage")!;
  const [x, y] = garage.points[0]!;
  await editor.tap(x + 0.4, y + 0.4);

  await page.locator(".materials summary", { hasText: "Floor" }).click();
  await page.getByRole("radio", { name: "Herringbone" }).click();
  const color = page.getByRole("group", { name: "Floor colour" });
  await color.getByRole("button", { name: "Standard colour" }).click();
  await color.getByLabel("Colour code").fill("A05");
  await color.getByLabel("Colour code").press("Enter");
  await expect(color.getByRole("button", { name: "#aa0055" }).first()).toBeVisible();
  // One step to undo, however far somebody drags.
  await color.getByLabel("Brightness").focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  await page.locator(".materials summary", { hasText: "Walls" }).click();
  await page.getByRole("radio", { name: "Metro tiles" }).click();
  await editor.button("Use these walls in all rooms").click();

  const saved = (await editor.save()).floors[0]!;
  const room = saved.rooms.find((r) => r.id === garage.id)!;
  expect(room).toMatchObject({ floor_material: "herringbone", wall_material: "metro" });
  expect(room.floor_color).toMatch(/^#[0-9a-f]{6}$/);
  expect(room.floor_color).not.toBe("#aa0055");
  expect(saved.rooms.every((r) => r.wall_material === "metro")).toBe(true);
  expect(new Set(saved.rooms.map((r) => r.floor_material)).size).toBeGreaterThan(2);
  expect(errors).toEqual([]);
});

test("what is selected can be deleted right on the plan, and brought back", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const remove = editor.canvas.getByRole("button", { name: /^Delete: / });
  const count = async (kind: "devices" | "furniture"): Promise<number> =>
    page.evaluate((what) => {
      const panel = document.querySelector("exo-floor-planner-panel")!;
      const element = panel.shadowRoot!.querySelector("exo-floor-planner-editor") as unknown as {
        state: { floor: Record<string, unknown[]> };
      };
      return element.state.floor[what]!.length;
    }, kind);
  await expect(remove).toHaveCount(0);

  // A lamp: the button stands next to it, not on it.
  await editor.tap(8.6, 2.5);
  await expect(remove).toHaveAccessibleName("Delete: Kitchen ceiling");
  const lamp = await editor.at(8.6, 2.5);
  const box = (await remove.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  expect(Math.hypot(box.x + 22 - lamp.x, box.y + 22 - lamp.y)).toBeGreaterThan(36);
  const before = await count("devices");
  await remove.click();
  expect(await count("devices")).toBe(before - 1);
  await expect(remove).toHaveCount(0);
  const message = page.getByRole("status").filter({ hasText: "Deleted: Kitchen ceiling" });
  await message.getByRole("button", { name: "Undo" }).click();
  expect(await count("devices")).toBe(before);
  await expect(message).toHaveCount(0);

  // It is away while somebody drags, and follows the piece.
  await editor.tap(18.8, 0.4);
  await expect(remove).toHaveAccessibleName("Delete: Trampoline");
  const start = (await remove.boundingBox())!;
  const from = await editor.at(18.8, 0.4);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y + 60, { steps: 4 });
  await expect(remove).toHaveCount(0);
  await page.mouse.up();
  const end = (await remove.boundingBox())!;
  expect(end.y - start.y).toBeGreaterThan(40);

  // With the keyboard, and several things at once.
  await page.keyboard.press("Control+a");
  await expect(remove).toHaveAccessibleName(/^Delete: \d+ items$/);
  await editor.tap(4.6, 3.7);
  await remove.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Deleted: Armchair")).toBeVisible();
  // After another change, the message does not offer to undo that one.
  await editor.tap(2.1, 3.6);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Deleted: Armchair")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a camera is turned with its handles, and gets a motion sensor", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 6, 5);
  await editor.tool("Devices");
  await page.getByPlaceholder("Search devices").fill("garage camera");
  await page.getByRole("button", { name: /^Garage camera/ }).click();
  await editor.tap(3, 0.4);
  const direction = page.getByLabel("Direction");
  // Into the middle of the room.
  await expect(direction).toHaveValue("0");
  await expect(editor.canvas.locator(".sights path")).toHaveCount(1);
  const zoom = await editor.canvas.evaluate(
    (element) => (element as unknown as { view: { zoom: number } }).view.zoom,
  );
  const far = 74 / zoom;
  // The first handle is in front of the camera. It goes to the lower left.
  await editor.drag(3, 0.4 + far, 3 - 1.5, 0.4 + 1.5);
  await expect(direction).toHaveValue("45");
  // The second one is at the side of what it sees: 45 degrees further, so it points to the left.
  await editor.drag(3 - far, 0.4, 3 - 2, 0.4 + 2 * Math.tan((15 * Math.PI) / 180));
  await expect(page.getByLabel("Viewing angle")).toHaveValue("60");
  await page.locator(".field", { hasText: "Motion sensor" }).getByRole("button").first().click();
  await page.getByPlaceholder("Search devices").last().fill("porch");
  await page.getByRole("button", { name: /^Porch motion/ }).click();
  const saved = (await editor.save()).floors[0]!.devices[0]!;
  expect(saved.camera).toEqual({
    direction: 45,
    angle: 60,
    range: 6,
    motion_entity: "binary_sensor.porch_motion",
  });
  await page.getByLabel("Show camera view area").uncheck();
  await expect(editor.canvas.locator(".sights path")).toHaveCount(0);
  expect((await editor.save()).floors[0]!.devices[0]!.camera).toBeNull();
  expect(errors).toEqual([]);
});

test.describe("a number that one has just typed", () => {
  const start = async (page: Page): Promise<{ editor: Editor; errors: string[] }> => {
    const editor = new Editor(page);
    const errors = await editor.start("plan=none");
    await editor.tool("Room");
    await editor.drag(0, 0, 6, 5);
    await editor.tool("Devices");
    await page.getByPlaceholder("Search devices").fill("garage camera");
    await page.getByRole("button", { name: /^Garage camera/ }).click();
    await editor.tap(3, 0.4);
    await editor.save();
    await page.getByLabel("Direction").click();
    await page.keyboard.type("77");
    return { editor, errors };
  };
  const directionOf = async (page: Page): Promise<number> =>
    (await savedPlan(page)).floors[0]!.devices[0]!.camera!.direction;

  test("stays when a device changes meanwhile", async ({ page }) => {
    const { editor, errors } = await start(page);
    await setState(page, "camera.garage", "recording");
    await editor.canvas.evaluate(async (element) => {
      const { host } = element.getRootNode() as ShadowRoot;
      (host as unknown as { requestUpdate(): void }).requestUpdate();
      await (host as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    });
    await expect(page.getByLabel("Direction")).toHaveValue("77");
    await editor.save();
    expect(await directionOf(page)).toBe(77);
    expect(errors).toEqual([]);
  });

  test("is saved with Ctrl S, and one can go on typing", async ({ page }) => {
    const { editor } = await start(page);
    await page.keyboard.press("Control+s");
    await expect(editor.button("Saved")).toBeVisible();
    await expect.poll(() => directionOf(page)).toBe(77);
    await expect(page.getByLabel("Direction")).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.press("Backspace");
    await editor.save();
    expect(await directionOf(page)).toBe(7);
  });

  test("is saved when the button does not take the focus, as on an iPhone", async ({ page }) => {
    const { editor } = await start(page);
    await expect(editor.button("Save")).toBeEnabled();
    await editor.button("Save").evaluate((button: HTMLButtonElement) => button.click());
    await expect.poll(() => directionOf(page)).toBe(77);
  });

  test("belongs to what was selected, not to the next thing", async ({ page }) => {
    const { editor } = await start(page);
    await editor.tap(5, 4);
    await expect(page.getByRole("heading", { name: "Room", exact: true }).first()).toBeVisible();
    await editor.save();
    expect(await directionOf(page)).toBe(77);
  });

  test("is not thrown away when one closes the editor", async ({ page }) => {
    await start(page);
    await page.getByRole("button", { name: "Close the editor" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).last().click();
    await expect.poll(() => directionOf(page)).toBe(77);
  });
});

test("an awning is on the plan as far out as its motor says", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Furniture");
  await page.getByPlaceholder("Search furniture").fill("marquise terrace");
  await editor.button("Awning").click();
  await editor.tap(3, 2);
  await expect(page.getByRole("heading", { name: "Awning", exact: true }).first()).toBeVisible();
  const motor = page.locator(".field", { hasText: "Motor" }).getByRole("button").first();
  await motor.click();
  await page.getByPlaceholder("Search devices").fill("living room");
  // Only what can move it, no sensors.
  await expect(page.getByRole("button", { name: /^Living room temperature/ })).toHaveCount(0);
  await page.getByRole("button", { name: /^Living room blind left/ }).click();
  await expect(motor).toHaveText("Living room blind left");

  const [awning] = (await editor.save()).floors[0]!.furniture;
  expect(awning!.door_entities).toEqual(["cover.living_room_blind_left"]);

  await editor.button("Close the editor").click();
  const cloth = page.locator(".piece-doors .cloth");
  const depth = async (): Promise<number> => (await cloth.boundingBox())!.height;
  await setState(page, "cover.living_room_blind_left", "open", { current_position: 100 });
  await expect(cloth).toHaveCount(1);
  const whole = await depth();
  await setState(page, "cover.living_room_blind_left", "open", { current_position: 50 });
  await expect.poll(async () => (await depth()) / whole).toBeLessThan(0.6);
  expect((await depth()) / whole).toBeGreaterThan(0.4);
  await setState(page, "cover.living_room_blind_left", "closed", { current_position: 0 });
  await expect(cloth).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("an awning without a motor is opened and rolled up by hand", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Furniture");
  await page.getByPlaceholder("Search furniture").fill("marquise terrace");
  await editor.button("Awning").click();
  await editor.tap(3, 2);
  const out = page.getByRole("slider", { name: "How far it is extended" });
  await expect(out).toHaveValue("100");
  await editor.button("Retracted").click();
  await expect(out).toHaveValue("0");
  await out.fill("40");
  expect((await editor.save()).floors[0]!.furniture[0]).toMatchObject({ type: "awning", out: 40 });
  await editor.button("Extended").click();
  expect((await editor.save()).floors[0]!.furniture[0]!.out).toBe(100);
  expect(errors).toEqual([]);
});

test("a tap on an awning moves its motor", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Furniture");
  await page.getByPlaceholder("Search furniture").fill("marquise terrace");
  await editor.button("Awning").click();
  await editor.tap(3, 2);
  await page.locator(".field", { hasText: "Motor" }).getByRole("button").first().click();
  await page.getByPlaceholder("Search devices").fill("living room");
  await page.getByRole("button", { name: /^Living room blind left/ }).click();
  // How far it is out, the motor says.
  await expect(page.getByRole("slider", { name: "How far it is extended" })).toHaveCount(0);
  await editor.save();
  await editor.button("Close the editor").click();
  const id = "cover.living_room_blind_left";
  await setState(page, id, "open", { current_position: 100 });
  const awning = page.getByRole("button", { name: /^Living room blind left, / });
  await awning.click();
  await expect(page.locator(".piece-doors .cloth")).toHaveCount(0);
  await awning.click();
  await expect(page.locator(".piece-doors .cloth")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("each door of a piece gets its own sensor", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await editor.tap(10.5, 0.5);
  await expect(page.getByRole("heading", { name: "Fridge", exact: true })).toBeVisible();
  const field = (name: string): Locator =>
    page.locator(".field", { hasText: name }).getByRole("button").first();
  await expect(field("Upper door")).toHaveText("Fridge door");
  await field("Lower door").click();
  await page.getByPlaceholder("Search devices").fill("kitchen window");
  await page.getByRole("button", { name: /^Kitchen window/ }).click();
  await expect(field("Lower door")).toHaveText("Kitchen window");
  await page.getByRole("button", { name: "Remove Fridge door" }).click();
  await expect(field("Upper door")).toHaveText("Choose…");
  let fridge = (await editor.save()).floors[0]!.furniture.find((f) => f.type === "fridge")!;
  expect(fridge.door_entities).toEqual([null, "binary_sensor.kitchen_window"]);
  // Nothing stays behind when the last one is gone.
  await page.getByRole("button", { name: "Remove Kitchen window" }).click();
  fridge = (await editor.save()).floors[0]!.furniture.find((f) => f.type === "fridge")!;
  expect(fridge.door_entities).toEqual([]);
  // A sofa has no doors.
  await editor.tap(2.3, 2.2);
  await expect(page.getByRole("heading", { name: "Door sensors" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a garden: lawn, terrace, a path and a corner that is dragged", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 6, 4);
  await editor.tool("Garden");
  await editor.button("Add a lawn around the house").click();
  await expect(page.getByRole("heading", { name: "Outdoor area" })).toBeVisible();
  await page.waitForTimeout(500); // The view flies to the new size.

  await editor.tool("Garden");
  await page.getByRole("radio", { name: "Terrace" }).click();
  await editor.drag(1, 4, 5, 6.5);
  await expect(page.getByLabel("Name")).toHaveValue("Terrace");
  await page.locator(".materials summary", { hasText: "Surface" }).click();
  await page.getByRole("radio", { name: "Stone" }).click();

  await page.getByRole("radio", { name: "Path" }).click();
  for (const [x, y] of [
    [-1, 2],
    [-3, 2],
    [-3, 5],
  ] as const) {
    await editor.tap(x, y);
  }
  await page.keyboard.press("Enter");

  // The terrace gets larger, and the house stays as it is.
  await editor.tool("Select");
  await editor.tap(3, 5.5);
  await editor.drag(5, 6.5, 6, 7.5);
  const saved = (await editor.save()).floors[0]!;
  const [lawn, terrace, path] = saved.grounds;
  expect(lawn).toMatchObject({
    material: "grass",
    points: [
      [-5, -5],
      [11, -5],
      [11, 9],
      [-5, 9],
    ],
  });
  expect(terrace).toMatchObject({ name: "Terrace", material: "stone" });
  expect(terrace!.points).toContainEqual([6, 7.5]);
  expect(path!.points).toHaveLength(6);
  expect(saved.rooms[0]!.points).toHaveLength(4);

  await page.keyboard.press("Delete");
  expect((await editor.save()).floors[0]!.grounds).toHaveLength(2);
  expect(errors).toEqual([]);
});

test("furniture is found by other words, and gets two colours", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 5, 4);
  await editor.tool("Furniture");
  await page.getByPlaceholder("Search furniture").fill("couch u");
  await expect(editor.button("U-shaped sofa")).toBeVisible();
  await page.getByPlaceholder("Search furniture").fill("xyz");
  await expect(page.getByText("No furniture found for “xyz”.")).toBeVisible();
  await page.getByPlaceholder("Search furniture").fill("desk computer");
  await editor.button("Desk").click();
  await editor.tap(2.5, 2);
  for (const name of ["Colour", "Wood colour"]) {
    const field = page.getByRole("group", { name, exact: true });
    await field.getByRole("button", { name: "Standard colour" }).click();
    await field.getByRole("button", { name: "#35677a" }).click();
  }
  const [desk] = (await editor.save()).floors[0]!.furniture;
  expect(desk).toMatchObject({ type: "desk", color: "#35677a", wood_color: "#35677a" });
  expect(errors).toEqual([]);
});

test("a counter gets drawers, and other colours for its top and its fronts", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 5, 4);
  await editor.tool("Furniture");
  await page.getByPlaceholder("Search furniture").fill("counter");
  await editor.button("Kitchen counter").click();
  await editor.tap(2.5, 0.3);

  const doors = page.getByRole("group", { name: "Doors", exact: true });
  const drawers = page.getByRole("group", { name: "Drawers", exact: true });
  const place = page.getByLabel("Drawer position");
  await expect(doors.locator("output")).toHaveText("3");
  await expect(drawers.locator("output")).toHaveText("0");
  await expect(drawers.getByRole("button", { name: "Drawers: Decrease" })).toBeDisabled();
  await expect(place).toHaveCount(0);
  await doors.getByRole("button", { name: "Doors: Decrease" }).click();
  for (const count of ["1", "2", "3", "4"]) {
    await drawers.getByRole("button", { name: "Drawers: Increase" }).click();
    await expect(drawers.locator("output")).toHaveText(count);
  }
  await place.selectOption({ label: "Left of the doors" });

  const colors = page.getByText("Colours of individual parts");
  await colors.click();
  for (const name of ["Top", "Doors and drawers"]) {
    const field = page.getByRole("group", { name, exact: true });
    await field.getByRole("button", { name: "Same as the item" }).click();
    await field.getByRole("button", { name: "#35677a" }).click();
  }
  const top = page.getByRole("group", { name: "Top", exact: true });
  let [counter] = (await editor.save()).floors[0]!.furniture;
  expect(counter).toMatchObject({
    type: "kitchen_counter",
    color: null,
    doors: 2,
    drawers: 4,
    drawers_at: "left",
    part_colors: { top: "#35677a", front: "#35677a" },
  });

  await top.getByRole("button", { name: "Reset" }).click();
  await editor.button("Reset to default").click();
  await expect(doors.locator("output")).toHaveText("3");
  await expect(editor.button("Reset to default")).toHaveCount(0);
  [counter] = (await editor.save()).floors[0]!.furniture;
  expect(counter).toMatchObject({
    doors: null,
    drawers: null,
    drawers_at: null,
    part_colors: { front: "#35677a" },
  });
  expect(errors).toEqual([]);
});

test("the boards of a floor are turned, and the walls too, and other rooms can follow", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 4, 4);
  await editor.tool("Room");
  await editor.drag(4, 0, 8, 4);
  await editor.tool("Select");
  await editor.tap(2, 2);
  const floor = page.getByLabel("Floor texture rotation");
  const wall = page.getByLabel("Wall texture rotation");
  await expect(floor).toHaveValue("0");
  // Paint has no direction.
  await expect(wall).toHaveCount(0);
  const turn = editor.button("Rotate 45°");
  await turn.click();
  await expect(floor).toHaveValue("45");
  await turn.click();
  await expect(floor).toHaveValue("90");
  await editor.button("Use this flooring in all rooms").click();

  await page.locator(".materials summary", { hasText: "Walls" }).click();
  await page.getByRole("radio", { name: "Brick" }).click();
  await wall.fill("30");
  await wall.press("Enter");
  const { rooms } = (await editor.save()).floors[0]!;
  expect(rooms.map((r) => [r.floor_turn, r.wall_turn])).toEqual([
    [90, 30],
    [90, 0],
  ]);
  expect(errors).toEqual([]);
});

test("a cabinet hangs as high as one wants, and other furniture too", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 5, 4);
  const add = async (name: string, x: number, y: number): Promise<void> => {
    await editor.tool("Furniture");
    await page.getByPlaceholder("Search furniture").fill(name);
    await editor.button(name).click();
    await editor.tap(x, y);
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  };
  const height = page.getByLabel("Height").first();
  const above = page.getByLabel("Height above the floor");
  await add("Wall cabinet", 2, 0.3);
  // The piece itself, and where its lower edge is.
  await expect(height).toHaveValue("0.7");
  await expect(above).toHaveValue("1.45");
  await above.fill("1,6");
  await above.press("Enter");
  await add("Bookshelf", 4, 0.3);
  await expect(above).toHaveValue("0");
  await above.fill("0.4");
  await above.press("Enter");
  const pieces = (await editor.save()).floors[0]!.furniture;
  expect(pieces.map((f) => [f.type, f.h, f.z])).toEqual([
    ["wall_cabinet", 0.7, 1.6],
    ["bookshelf", 2, 0.4],
  ]);
  expect(errors).toEqual([]);
});

test("the list of furniture shows all that is found, first a part and then the rest", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await editor.tool("Furniture");
  const pieces = page.locator("exo-floor-planner-catalog .pieces button");
  await page.getByPlaceholder("Search furniture").fill("a");
  const many = FURNITURE.filter((f) => f.type.includes("a")).length;
  await expect.poll(() => pieces.count()).toBeGreaterThan(many * 0.9);
  await page.getByPlaceholder("Search furniture").fill("cherry");
  await expect(pieces).toHaveCount(1);
  await editor.button("Cherry tree in bloom").click();
  await editor.tap(2, 2);
  await expect(page.getByRole("heading", { name: "Cherry tree in bloom" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the options say what is installed, and lead to the settings of the home", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const options = editor.button("Options");
  const choose = async (name: string): Promise<void> => {
    await options.click();
    await expect(options).toHaveAttribute("aria-expanded", "true");
    await page.getByRole("menuitem", { name }).click();
  };
  await expect(options).toHaveText("Options");
  await choose("About");
  const { version } = JSON.parse(await readFile("package.json", "utf8")) as { version: string };
  const about = page.locator(".about");
  await expect(about).toContainText(`Exo Floor Planner ${version}`);
  await expect(about).toContainText("2026.12.4");
  await expect(about.getByRole("button", { name: "Reload" })).toHaveCount(0);
  await expect(about.getByRole("link", { name: "What's new" })).toHaveAttribute(
    "href",
    /CHANGELOG/,
  );
  await page.keyboard.press("Escape");
  await expect(about).toHaveCount(0);

  // After an update, the browser can still have the old page.
  await page.evaluate(() => {
    window.demo.home.installed = "99.0.0";
  });
  await choose("About");
  await expect(about).toContainText("Exo Floor Planner 99.0.0");
  await expect(about).toContainText(`this page is still from version ${version}`);
  await expect(about.getByRole("button", { name: "Reload" })).toBeVisible();
  await page.keyboard.press("Escape");

  await choose("Home settings");
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeInViewport();
  await expect(page.getByRole("radio", { name: "Synthwave", exact: true })).toBeInViewport();
  expect(errors).toEqual([]);
});

test("devices go where one taps, also outside of the house", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const place = async (name: string, x: number, y: number): Promise<void> => {
    await editor.tool("Devices");
    await page.getByPlaceholder("Search devices").fill(name);
    await page.locator("exo-floor-planner-entity-list .option").first().click();
    await editor.tap(x, y);
    await expect(page.getByRole("heading", { name })).toBeVisible();
  };
  const before = (await savedPlan(page)).floors[0]!.devices.length;
  // Its area is a room on the plan. One can still choose a place in the garden.
  await place("Fridge energy", 13, -2);
  await place("Bedroom ceiling", -3, 4);
  // And one that is in the house already is dragged out.
  await place("Kitchen window", 4, 3);
  await editor.drag(4, 3, 4, 10.5);
  const { devices } = (await editor.save()).floors[0]!;
  const at = (id: string): number[][] =>
    devices.filter((d) => d.entity_id === id).map((d) => [Math.round(d.x), Math.round(d.y)]);
  expect(devices).toHaveLength(before + 3);
  expect(at("light.bedroom_ceiling")).toEqual([[-3, 4]]);
  expect(at("sensor.fridge_energy")).toEqual([[13, -2]]);
  expect(at("binary_sensor.kitchen_window")).toEqual([[4, 11]]);
  expect(errors).toEqual([]);
});

test("a search word stays in the lists until it is deleted, or the editor is closed", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const devices = page.getByPlaceholder("Search devices");
  const furniture = page.getByPlaceholder("Search furniture");
  const rows = page.locator("exo-floor-planner-entity-list .option");
  await editor.tool("Devices");
  const all = await rows.count();
  await devices.fill("kitchen");
  const kitchen = await rows.count();
  expect(kitchen).toBeLessThan(all);
  // Its room is on the plan, so that is a quick way. Its settings take the place of the list.
  await rows.filter({ hasText: "Kitchen window" }).click();
  // The kitchen is not on this floor.
  await page.locator(".floors .floor", { hasText: "First floor" }).click();
  await expect(editor.button("Add to: Kitchen")).toHaveCount(0);
  await page.locator(".floors .floor", { hasText: "Ground floor" }).click();
  await editor.button("Add to: Kitchen").click();
  await expect(page.getByRole("heading", { name: "Kitchen window" })).toBeVisible();
  await editor.tool("Devices");
  await expect(devices).toHaveValue("kitchen");
  await expect(rows).toHaveCount(kitchen);

  // Each list has its own word.
  await editor.tool("Furniture");
  await expect(furniture).toHaveValue("");
  await furniture.fill("sofa");
  await editor.button("Small sofa").click();
  await editor.tap(2, 2);
  await expect(page.getByRole("heading", { name: "Small sofa" })).toBeVisible();
  await editor.tool("Furniture");
  await expect(furniture).toHaveValue("sofa");
  await editor.tool("Devices");
  await expect(devices).toHaveValue("kitchen");

  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(devices).toHaveValue("");
  await expect(devices).toBeFocused();
  await expect(rows).toHaveCount(all);
  await editor.tool("Furniture");
  await editor.tool("Devices");
  await expect(devices).toHaveValue("");

  await devices.fill("hall");
  await editor.save();
  await editor.button("Close the editor").click();
  await page.getByRole("button", { name: "Edit" }).click();
  await editor.tool("Devices");
  await expect(devices).toHaveValue("");
  await expect(rows).toHaveCount(all);
  expect(errors).toEqual([]);
});

test("the list of devices is filtered by area, by kind and by what is missing", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const rows = page.locator("exo-floor-planner-entity-list .option");
  const area = page.getByLabel("Area", { exact: true });
  const kind = page.getByLabel("Device type");
  const missing = page.getByRole("checkbox", { name: "Not on the plan yet" });
  await editor.tool("Devices");
  const all = await rows.count();
  await expect(page.getByRole("button", { name: "Show all" })).toHaveCount(0);

  await area.selectOption({ label: "Kitchen (13)" });
  await expect(rows).toHaveCount(13);
  await kind.selectOption({ label: "Lights (2)" });
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Kitchen ceiling");
  // Both are on the plan already.
  await expect(missing).toHaveAccessibleName("Not on the plan yet (0)");
  await missing.check();
  await expect(page.getByText("No devices found.")).toBeVisible();
  await kind.selectOption({ label: "Power and energy (2)" });
  await expect(rows).toHaveCount(2);

  // One less to do, and everything else is as it was.
  await rows.filter({ hasText: "Fridge energy" }).click();
  await editor.button("Add to: Kitchen").click();
  await expect(page.getByRole("heading", { name: "Fridge energy" })).toBeVisible();
  await editor.tool("Devices");
  await expect(rows).toHaveCount(1);
  await expect(area.locator("option:checked")).toHaveText("Kitchen (1)");
  await expect(missing).toBeChecked();

  // Together with a word.
  await page.getByPlaceholder("Search devices").fill("fridge");
  await expect(page.getByText("No devices found.")).toBeVisible();
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(rows).toHaveCount(all);
  await expect(page.getByPlaceholder("Search devices")).toHaveValue("");
  await expect(area).toHaveValue("");

  await area.selectOption({ label: "First floor: all areas (29)" });
  await expect(rows).toHaveCount(29);
  // The windows to choose a sensor have their own search, without filters.
  await editor.tool("Select");
  await editor.tap(10.5, 0.5);
  await page.locator(".field", { hasText: "Lower door" }).getByRole("button").first().click();
  await expect(area).toHaveCount(0);
  await expect(rows.first()).toContainText("Fridge door");
  expect(errors).toEqual([]);
});

test("floor and walls are copied to the rooms one taps, also on another floor", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const look = (plan: Plan, name: string): (string | null)[] => {
    const r = plan.floors.flatMap((f) => f.rooms).find((x) => x.name === name)!;
    return [r.floor_material, r.floor_color, r.wall_material, r.wall_color];
  };
  const before = await savedPlan(page);
  const kitchen = look(before, "Kitchen");
  await editor.tap(6.5, 2);
  await expect(page.getByLabel("Name").first()).toHaveValue("Kitchen");
  await editor.button("Copy style to other rooms").click();
  await expect(page.getByText("Tap the rooms that should look like Kitchen.")).toBeVisible();
  // On the hall, and then only the floor of the garage. A car is in the way.
  await editor.tap(6.5, 5.6);
  await page.getByLabel("Walls and colour").uncheck();
  await editor.tap(12.9, 5.5);
  await page.locator(".floors .floor", { hasText: "First floor" }).click();
  await page.getByLabel("Walls and colour").check();
  await editor.tap(2, 2);
  await page.keyboard.press("Escape");
  await expect(page.getByText("Tap the rooms that should look like Kitchen.")).toHaveCount(0);

  const after = await editor.save();
  expect(look(after, "Hall")).toEqual(kitchen);
  expect(look(after, "Garage")).toEqual([
    ...kitchen.slice(0, 2),
    ...look(before, "Garage").slice(2),
  ]);
  const upstairs = after.floors[1]!.rooms.filter(
    (r) => look(after, r.name).join() === kitchen.join(),
  );
  expect(upstairs).toHaveLength(1);
  // Everything else about them is as it was.
  const rest = (plan: Plan) =>
    plan.floors.flatMap((f) => f.rooms.map((r) => [r.id, r.name, r.area_id, r.points]));
  expect(rest(after)).toEqual(rest(before));
  expect(errors).toEqual([]);
});

test("several rooms are selected, and get the same floor and walls in one go", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await editor.tap(6.5, 2);
  await editor.button("Select more rooms").click();
  await editor.tap(6.5, 5.6);
  await editor.tap(12.9, 5.5);
  await expect(page.getByRole("heading", { name: "3 rooms" })).toBeVisible();
  await expect(page.getByText("Kitchen, Hall, Garage")).toBeVisible();
  // Another tap takes one out again.
  await editor.tap(12.9, 5.5);
  await expect(page.getByRole("heading", { name: "2 rooms" })).toBeVisible();
  await editor.button("Done").click();
  await expect(page.getByRole("heading", { name: "2 rooms" })).toBeVisible();

  const floor = page.locator(".materials summary", { hasText: "Flooring" });
  await expect(floor).toContainText("Different");
  await floor.click();
  await page.getByRole("radio", { name: "Dark wood" }).first().click();
  await expect(floor).toContainText("Dark wood");
  const wall = page.getByRole("group", { name: "Wall colour" });
  await wall.getByRole("button").first().click();
  await wall.getByRole("button", { name: "#35677a" }).click();
  const rooms = async (): Promise<Record<string, (string | null)[]>> =>
    Object.fromEntries(
      (await editor.save()).floors[0]!.rooms.map((r) => [r.name, [r.floor_material, r.wall_color]]),
    );
  const changed = await rooms();
  expect(changed["Kitchen"]).toEqual(["dark_wood", "#35677a"]);
  expect(changed["Hall"]).toEqual(["dark_wood", "#35677a"]);
  expect(changed["Garage"]).toEqual(["concrete", null]);
  // One step back for all of them.
  await page.getByRole("button", { name: "Undo" }).click();
  expect((await rooms())["Hall"]).toEqual(["dark_wood", null]);
  expect(errors).toEqual([]);
});

test("the name of a room is dragged to where one wants it, and can go back", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const garage = (plan: Plan): Room => plan.floors[0]!.rooms.find((r) => r.name === "Garage")!;
  const before = garage(await savedPlan(page));
  expect(before.name_at).toBeNull();
  const name = editor.canvas.locator("[data-room]", { hasText: "Garage" });
  const from = await middleOf(name);
  const zoom = await editor.canvas.evaluate(
    (element) => (element as unknown as { view: { zoom: number } }).view.zoom,
  );
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y + 5, { steps: 3 });
  await page.mouse.move(from.x + 0.5 * zoom, from.y - zoom, { steps: 3 });
  await page.mouse.up();
  // Its settings are open now. The room itself stays where it is.
  await expect(page.getByLabel("Name").first()).toHaveValue("Garage");
  const to = await middleOf(name);
  expect(Math.hypot(to.x - from.x - 0.5 * zoom, to.y - from.y + zoom)).toBeLessThan(2);
  const moved = garage(await editor.save());
  expect(moved.points).toEqual(before.points);

  // The same place in the live view, at another size.
  await editor.button("Close the editor").click();
  const [x, y] = await onPlan(page, ...(moved.name_at as [number, number]));
  const live = await middleOf(
    page.locator("exo-floor-planner-view-2d [data-room]", { hasText: "Garage" }),
  );
  expect(Math.hypot(live.x - x, live.y - y)).toBeLessThan(2);

  // A tap on the name selects its room, and there is the way back.
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(editor.button("Saved")).toBeVisible();
  const again = await middleOf(name);
  await page.mouse.click(again.x, again.y);
  await editor.button("Reset name position").click();
  await expect(editor.button("Reset name position")).toHaveCount(0);
  expect(garage(await editor.save()).name_at).toBeNull();
  expect(errors).toEqual([]);
});

test("a chair below the name of a room can still be selected", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const living = editor.canvas.locator("[data-room]", { hasText: "Living room" });
  const chair = await editor.at(4.6, 3.7);
  const selected = editor.canvas.getByRole("button", { name: /^Delete: / });
  // The name goes exactly onto the armchair.
  const from = await middleOf(living);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 12, from.y + 12, { steps: 2 });
  await page.mouse.move(chair.x, chair.y, { steps: 3 });
  await page.mouse.up();
  await expect(selected).toHaveAccessibleName("Delete: Living room");
  expect(Math.abs((await middleOf(living)).x - chair.x)).toBeLessThan(2);

  // Its room is selected, so the next tap goes through the name.
  await editor.tap(4.6, 3.7);
  await expect(selected).toHaveAccessibleName("Delete: Armchair");
  await editor.tap(4.6, 3.7);
  await expect(selected).toHaveAccessibleName("Delete: Living room");
  expect(errors).toEqual([]);
});

test("stairs get their hole in the floor above, and a hole can also be drawn", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 7, 6);
  await editor.tool("Furniture");
  await page.getByPlaceholder("Search furniture").fill("spiral");
  await page.getByRole("button", { name: "Spiral stairs" }).click();
  await editor.tap(3, 3);
  await editor.button("Add a stair opening in: First floor").click();
  await expect(page.getByText("Stair opening added in: First floor")).toBeVisible();
  await expect(page.getByText("These stairs have an opening in: First floor")).toBeVisible();
  // One tap brings the floor back, and the button too.
  await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
  await editor.button("Add a stair opening in: First floor").click();

  await page.locator(".floors .floor", { hasText: "First floor" }).click();
  await editor.tool("Room");
  await editor.drag(0, 0, 7, 6);
  const holes = editor.canvas.locator(".holes");
  await expect(holes.locator(".hole-edge")).toHaveCount(1);
  // The stairs of the ground floor are in it.
  await expect(holes.locator(".furniture > g")).toHaveCount(1);
  await editor.tool("Select");
  await editor.tap(3, 3);
  await expect(page.getByRole("heading", { name: "Floor opening" })).toBeVisible();
  await expect(page.getByText("You can see this floor through it: Ground floor")).toBeVisible();

  // Drawn by hand, then one corner is pulled further out.
  await editor.tool("Doors");
  await page.getByRole("radio", { name: "Floor opening" }).click();
  await editor.drag(5, 1, 6, 2);
  await editor.drag(6, 2, 6.5, 2.5);
  const plan = await editor.save();
  expect(plan.floors[0]!.holes).toEqual([]);
  const [round, drawn] = plan.floors[1]!.holes;
  expect(round!.points).toHaveLength(24);
  expect(drawn!.points.length).toBeGreaterThanOrEqual(4);
  expect(errors).toEqual([]);
});

test("a piece goes to another floor and back, or stays as a copy", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  const before = await savedPlan(page);
  const piece = before.floors[0]!.furniture.find((f) => f.type === "trampoline")!;
  const count = (plan: Plan): number[] =>
    plan.floors.map((f) => f.furniture.filter((i) => i.type === piece.type).length);
  await editor.tap(piece.x, piece.y);
  await editor.button("Move or copy to another floor").click();
  const dialog = page.locator("exo-floor-planner-dialog");
  await dialog.getByRole("combobox").selectOption("Attic");
  await dialog.getByRole("button", { name: "Move", exact: true }).click();
  await expect(page.getByText("Moved to: Attic")).toBeVisible();
  // The editor goes along, and the piece is selected there.
  await expect(page.locator(".floors [aria-current], .floors [aria-pressed='true']")).toHaveText(
    /Attic/,
  );
  let plan = await editor.save();
  const [ground, , attic] = count(before) as [number, number, number];
  expect(count(plan)).toEqual([ground - 1, count(before)[1], attic + 1]);
  const there = plan.floors[2]!.furniture.find((f) => f.x === piece.x && f.y === piece.y)!;
  expect(there).toEqual({ ...piece, id: there.id });

  await page.getByRole("button", { name: "Undo" }).first().click();
  await editor.tap(piece.x, piece.y);
  await editor.button("Move or copy to another floor").click();
  await dialog.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(page.getByText("Copied to: First floor")).toBeVisible();
  plan = await editor.save();
  expect(count(plan)).toEqual([ground, count(before)[1]! + 1, attic]);
  expect(errors).toEqual([]);
});

test("a fence is drawn, gets a gate with a sensor, and goes around the garden", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Garden");
  await page.getByRole("radio", { name: "Metal fence", exact: true }).click();
  for (const [x, y] of [
    [0, 0],
    [6, 0],
    [6, 4],
  ] as const)
    await editor.tap(x, y);
  await page.keyboard.press("Enter");
  // A tap on the fence sets the gate.
  await page.getByRole("radio", { name: "Metal gate", exact: true }).click();
  await editor.tap(3, 0.1);
  await expect(page.getByRole("heading", { name: "Metal gate" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Door sensors" })).toBeVisible();
  const parts = async (): Promise<[string, number][]> =>
    (await savedPlan(page)).floors[0]!.furniture.map((f) => [f.type, f.w]);
  await editor.save();
  expect(await parts()).toEqual([
    ["metal_fence", 2.45],
    ["metal_gate", 1.1],
    ["metal_fence", 2.45],
    ["metal_fence", 4],
  ]);
  // It slides along the fence, and both sides follow.
  await editor.drag(3, 0, 4, 0.6);
  await editor.save();
  expect((await parts()).slice(0, 3).map(([, w]) => w)).toEqual([3.45, 1.1, 1.45]);
  // The corner takes both sides along.
  await editor.tap(6, 2);
  await expect(page.getByRole("heading", { name: "Metal fence" })).toBeVisible();
  await editor.drag(6, 0, 7, 0);
  await editor.save();
  expect((await parts())[2]![1]).toBeCloseTo(2.45, 1);
  // Without the gate, the fence is whole again.
  await editor.tap(4, 0);
  await page.keyboard.press("Delete");
  await editor.save();
  expect((await parts()).map(([type]) => type)).toEqual(["metal_fence", "metal_fence"]);

  await editor.button("Undo").click();
  await editor.tool("Garden");
  await page.getByRole("radio", { name: "Lawn" }).click();
  await editor.drag(0.5, 1, 5, 6);
  await editor.tool("Garden");
  await editor.button("Add a fence around the garden").click();
  await editor.save();
  expect((await parts()).filter(([type]) => type === "fence")).toHaveLength(4);
  expect(errors).toEqual([]);
});

test("floors can be copied, renamed and deleted", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 5, 4);
  await editor.button("Add a floor").click();
  await page.getByRole("button", { name: "Copy of Ground floor" }).click();
  await expect(page.getByLabel("Name").first()).toHaveValue("Ground floor (copy)");
  await page.getByLabel("Name").first().fill("Mezzanine");
  let plan = await editor.save();
  expect(plan.floors.map((f) => f.name)).toEqual([
    "Ground floor",
    "Mezzanine",
    "First floor",
    "Attic",
  ]);
  expect(plan.floors[1]!.walls).toHaveLength(4);
  expect(plan.floors.map((f) => f.elevation)).toEqual([0, 2.8, 5.6, 8.4]);
  await editor.button("Delete this floor").click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  plan = await editor.save();
  expect(plan.floors).toHaveLength(3);
});

test.describe("pictures", () => {
  const add = (page: Page, name: string): Promise<void> =>
    page.locator("#picture-file").setInputFiles(sample(name));

  test("trace a scan with the right scale", async ({ page }) => {
    const editor = new Editor(page);
    const errors = await editor.start("plan=none");
    await editor.tool("Import");
    await add(page, "scan.pdf");
    await expect(page.getByText("This page is a scan or a photo")).toBeVisible();
    await page.getByRole("button", { name: "Use as background drawing" }).click();
    await expect(page.locator("image.picture")).toHaveCount(1, { timeout: 10_000 });

    // The house is 9.3 m wide. On the page, that is from 57 mm to 243 mm of 420 mm.
    const ends = await page.locator("image.picture").evaluate((image) => {
      const box = image.getBoundingClientRect();
      const at = (mm: number): number => box.left + (box.width * mm) / 420;
      return { y: box.top + (box.height * 80) / 297, left: at(57), right: at(243) };
    });
    await page.mouse.click(ends.left, ends.y);
    await page.waitForTimeout(340);
    await page.mouse.click(ends.right, ends.y);
    await page.getByLabel("Enter the real distance").fill("9,3");
    await page.keyboard.press("Enter");

    // Now the plan is as large as the real home: draw the outline over the picture.
    await page.waitForTimeout(500); // The view flies to the new size.
    const after = await page.locator("image.picture").evaluate((image) => {
      const box = image.getBoundingClientRect();
      return { x: box.left, y: box.top, w: box.width, h: box.height };
    });
    const at = (x: number, y: number): [number, number] => [
      after.x + (after.w * x) / 420,
      after.y + (after.h * y) / 297,
    ];
    await editor.tool("Room");
    await page.mouse.move(...at(60, 47));
    await page.mouse.down();
    await page.mouse.move(...at(240, 219), { steps: 5 });
    await page.mouse.up();
    const plan = await editor.save();
    const xs = plan.floors[0]!.rooms[0]!.points.map((p) => p[0]);
    const ys = plan.floors[0]!.rooms[0]!.points.map((p) => p[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(9, 0);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(8.6, 0);
    // 1:50 on a page of 420 mm: the whole picture is 21 m wide, 4096 pixels.
    expect(plan.floors[0]!.background.scale * 4096).toBeCloseTo(21, 0);
    expect(errors).toEqual([]);
  });

  test("a PDF with a password asks for it, also after a mistake", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start("plan=none");
    await editor.tool("Import");
    await add(page, "password.pdf");
    await page.getByLabel("Password", { exact: true }).fill("wrong");
    await page.keyboard.press("Enter");
    await expect(page.getByText("That is not the right password.")).toBeVisible();
    await page.getByLabel("Password", { exact: true }).fill("open sesame");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Your home is 9.3 × 8.9 m.")).toBeVisible();
  });

  test("files that can not be used get a clear message", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start("plan=none");
    await editor.tool("Import");
    for (const [name, message] of [
      ["damaged.pdf", "This file is damaged or not complete."],
      ["empty.dxf", "There are no lines in this file."],
      ["damaged.dxf", "This file is damaged or not complete."],
      ["binary.dxf", "This is a binary DXF file."],
    ] as const) {
      await add(page, name);
      await expect(page.getByText(message), name).toBeVisible();
    }
    const file = (name: string, text: string): Promise<void> =>
      page
        .locator("#picture-file")
        .setInputFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from(text) });
    await file("plan.dwg", "AC1032 and more");
    await expect(page.getByText("DWG files can not be read.")).toBeVisible();
    await file("plan.svg", "<svg onload='alert(1)'/>");
    await expect(page.getByText("Choose a PDF, DXF, PNG, JPEG or WebP file.")).toBeVisible();
    // Nothing is stuck: a good file still works.
    await add(page, "flat-mm.dxf");
    await expect(page.getByText("Your home is 9.3 × 8.9 m.")).toBeVisible();
  });
});

test.describe("nothing gets lost", () => {
  test("two people edit at the same time", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start();
    const saveElsewhere = (name: string): Promise<void> =>
      page.evaluate(async (value) => {
        const { backend } = window.demo.home;
        const [plan] = (await backend.handle({ type: "exo_floor_planner/plan/list" })) as {
          id: string;
          revision: number;
        }[];
        const data = (await backend.handle({
          type: "exo_floor_planner/plan/export",
          plan_id: plan!.id,
        })) as object;
        await backend.handle({
          type: "exo_floor_planner/plan/save",
          plan_id: plan!.id,
          base_revision: plan!.revision,
          plan: { ...data, name: value },
        });
      }, name);
    const name = page.getByLabel("Name").nth(1);

    // Nothing of ours is changed yet: the new version simply appears.
    await saveElsewhere("Theirs 1");
    await expect(name).toHaveValue("Theirs 1");

    await name.fill("Mine");
    await saveElsewhere("Theirs 2");
    await editor.button("Save").click();
    await page.getByRole("button", { name: "Cancel" }).click();
    expect((await savedPlan(page)).name).toBe("Theirs 2");
    await editor.button("Save").click();
    await page.getByRole("button", { name: "Keep my version" }).click();
    await expect(editor.button("Saved")).toBeVisible();
    expect((await savedPlan(page)).name).toBe("Mine");

    // Their version can still be opened.
    await editor.button("Options").click();
    await page.getByRole("menuitem", { name: "Version history" }).click();
    await page.getByRole("button", { name: /^#3/ }).click();
    await expect(name).toHaveValue("Theirs 2");
    await page.keyboard.press("Escape");
    await page.locator("h1").click();
    await page.keyboard.press("Control+z");
    await expect(name).toHaveValue("Mine");
  });

  test("closing asks first, and unsaved work comes back after a reload", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start();
    await page.getByLabel("Name").first().fill("Cellar");
    await editor.button("Close the editor").click();
    await expect(page.getByRole("dialog", { name: "Save your changes?" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();

    // The browser asks as well.
    page.once("dialog", (dialog) => void dialog.accept());
    await page.waitForTimeout(900);
    await page.reload();
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByLabel("Name").first()).toHaveValue("Cellar");
    expect((await editor.save()).floors[0]!.name).toBe("Cellar");
  });

  test("a plan goes out as a file and comes back as a new plan", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start();
    await editor.button("Options").click();
    const download = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: "Export to file" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("exo-floor-planner-Demo-house.json");
    await page.locator("#plan-file").setInputFiles(await file.path());
    await expect(page.getByText("Imported as a new plan.")).toBeVisible();
    expect(await savedPlan(page)).toMatchObject({ name: "Demo house" });

    await page.locator("#plan-file").setInputFiles({
      name: "wrong.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"schema":1,"floors":[{"id":"a","rooms":[{"id":"r"}]}]}'),
    });
    await expect(page.getByText("floors[0].rooms[0].points")).toBeVisible();
  });
});

test("visitors see the plan, but no way to edit it", async ({ page }) => {
  await open(page, "page=panel&user=visitor");
  await expect(page.locator("exo-floor-planner-view-2d [data-device]").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
});

test("letters typed in the editor do not open the search of Home Assistant", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start();
  await page.evaluate(() => {
    Object.assign(window, { leaked: [] });
    window.addEventListener("keydown", (event) =>
      (window as unknown as { leaked: string[] }).leaked.push(event.key),
    );
  });
  await page.getByLabel("Name").first().focus();
  await page.keyboard.type("ecma");
  await page.locator("h1").click();
  await page.keyboard.type("ecma");
  expect(await page.evaluate(() => (window as unknown as { leaked: string[] }).leaked)).toEqual([]);
});

test("several things are selected, moved and deleted together", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 6, 4);
  for (const [name, x, y] of [
    ["Round table", 2, 2],
    ["Chair", 4, 2],
  ] as const) {
    await editor.tool("Furniture");
    // The group stays open for the next piece.
    if (name === "Round table") await editor.button("Dining room").click();
    await editor.button(name).click();
    await editor.tap(x, y);
  }
  await editor.tool("Select");
  await editor.tap(2, 2);
  await page.keyboard.down("Shift");
  await editor.tap(4, 2);
  await page.keyboard.up("Shift");
  await expect(page.getByText("2 items selected")).toBeVisible();
  await editor.drag(4, 2, 4.5, 2.5);
  let [floor] = (await editor.save()).floors;
  expect(floor!.furniture.map((f) => [f.x, f.y])).toEqual([
    [2.5, 2.5],
    [4.5, 2.5],
  ]);

  // A rectangle around both, without the room.
  await editor.tap(5.5, 0.5);
  await page.keyboard.press("Escape");
  await page.keyboard.down("Shift");
  await editor.drag(1, 1, 5.5, 3.5);
  await page.keyboard.up("Shift");
  await expect(page.getByText("2 items selected")).toBeVisible();
  await page.keyboard.press("Delete");
  [floor] = (await editor.save()).floors;
  expect(floor!.furniture).toEqual([]);
  expect(floor!.rooms).toHaveLength(1);
});

test.describe("on a phone", () => {
  const { defaultBrowserType: _type, ...phone } = devices["Pixel 7"];
  test.use(phone);

  test("a list comes back where it was, and settings start at their top", async ({ page }) => {
    const editor = new Editor(page);
    const errors = await editor.start();
    const panel = page.locator("exo-floor-planner-editor aside");
    const top = (): Promise<number> => panel.evaluate((element) => Math.round(element.scrollTop));
    await editor.tool("Devices");
    await page.getByPlaceholder("Search devices").fill("kitchen");
    const last = page.locator("exo-floor-planner-entity-list .option").last();
    await last.scrollIntoViewIfNeeded();
    const before = await top();
    expect(before).toBeGreaterThan(50);
    await last.click();
    await expect(page.getByRole("heading", { name: "Kitchen window" })).toBeInViewport();
    expect(await top()).toBe(0);
    await editor.tool("Devices");
    await expect(last).toBeInViewport();
    expect(await top()).toBe(before);
    // The cross of the word is next to the one that hides the panel, not under it.
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(page.getByPlaceholder("Search devices")).toHaveValue("");
    await expect(panel).toBeVisible();
    expect(await top()).toBe(0);
    expect(errors).toEqual([]);
  });

  /** Moves one or more fingers from place to place, in screen pixels. */
  async function fingers(page: Page, path: [number, number][][]): Promise<void> {
    const session = await page.context().newCDPSession(page);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", points: [number, number][]) =>
      session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: points.map(([x, y], id) => ({ x, y, id })),
      });
    for (const [i, points] of path.entries()) {
      // Fingers come down one after the other.
      if (i === 0)
        for (let n = 1; n <= points.length; n++) await send("touchStart", points.slice(0, n));
      else await send("touchMove", points);
    }
    await send("touchEnd", []);
  }

  test("a finger moves a name only when its room is selected", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start();
    await expect.poll(async () => (await editor.canvas.boundingBox())!.height).toBeGreaterThan(600);
    const look = (): Promise<{ center: number[]; name: number[] | null }> =>
      editor.canvas.evaluate((element) => {
        const { view, floor } = element as unknown as { view: { center: number[] }; floor: Floor };
        const room = floor.rooms.find((r) => r.name === "Kitchen")!;
        return { center: [...view.center], name: room.name_at && [...room.name_at] };
      });
    await editor.canvas.evaluate((element) => {
      const canvas = element as unknown as { view: object; setView(view: object): void };
      canvas.setView({ ...canvas.view, center: [8, 2.6], zoom: 62 });
    });
    const name = editor.canvas.locator("[data-room]", { hasText: "Kitchen" });
    const drag = async (): Promise<void> => {
      const { x, y } = await middleOf(name);
      await fingers(
        page,
        [0, 1, 2, 3, 4].map((i) => [[x + i * 6, y + i * 8]]),
      );
    };
    const before = await look();
    await drag();
    const after = await look();
    expect(after.name).toBeNull();
    expect(after.center).not.toEqual(before.center);

    const { x, y } = await middleOf(name);
    await page.touchscreen.tap(x, y);
    await expect(page.getByLabel("Name").first()).toHaveValue("Kitchen");
    const { center } = await look();
    await drag();
    expect((await look()).name).not.toBeNull();
    expect((await look()).center).toEqual(center);
  });

  test("the delete button stays next to the lamp when the panel makes the plan smaller", async ({
    page,
  }) => {
    const editor = new Editor(page);
    await editor.start();
    const lamp = async (): Promise<{ x: number; y: number }> =>
      middleOf(editor.canvas.locator('[data-device][aria-label^="Kitchen ceiling"]'));
    // The layout for phones comes right after the first one.
    await expect.poll(async () => (await editor.canvas.boundingBox())!.height).toBeGreaterThan(600);
    // Close enough that nothing else is under the finger.
    await editor.canvas.evaluate((element) => {
      const canvas = element as unknown as { view: object; setView(view: object): void };
      canvas.setView({ ...canvas.view, center: [7, 3.4], zoom: 42 });
    });
    const { height } = (await editor.canvas.boundingBox())!;
    const { x, y } = await lamp();
    await page.touchscreen.tap(x, y);
    const remove = editor.canvas.getByRole("button", { name: "Delete: Kitchen ceiling" });
    await expect(remove).toBeVisible();
    // The properties come from below, and take a part of the plan.
    await expect
      .poll(async () => (await editor.canvas.boundingBox())!.height)
      .toBeLessThan(height - 50);
    const gap = async (): Promise<number> => {
      const [a, b] = [await lamp(), await middleOf(remove)];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    await expect.poll(gap).toBeLessThan(110);
    await remove.tap();
    await expect(remove).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).last().tap();
    await expect(editor.canvas.locator('[data-device][aria-label^="Kitchen ceiling"]')).toHaveCount(
      1,
    );
  });

  test("one finger draws, two fingers move the plan", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start("plan=none");
    await editor.tool("Room");
    await fingers(page, [[[80, 250]], [[150, 330]], [[250, 420]], [[300, 450]]]);
    await expect(page.getByLabel("Width")).toBeVisible();
    await page.locator("aside").getByRole("button", { name: "Hide" }).tap();
    await editor.tool("Room");

    const world = page.locator("#world");
    const before = await world.getAttribute("transform");
    await fingers(page, [
      [
        [100, 300],
        [200, 300],
      ],
      [
        [110, 330],
        [210, 330],
      ],
      [
        [130, 380],
        [230, 380],
      ],
    ]);
    expect(await world.getAttribute("transform")).not.toBe(before);
    const plan = await editor.save();
    expect(plan.floors[0]!.rooms).toHaveLength(1);
  });

  test("a sofa is placed in the middle and then dragged", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start("plan=none");
    await editor.tool("Furniture");
    await editor.button("Sofa").tap();
    let [sofa] = (await editor.save()).floors[0]!.furniture;
    const from = await editor.at(sofa!.x, sofa!.y);
    await fingers(page, [
      [[from.x, from.y]],
      [[from.x + 20, from.y + 20]],
      [[from.x + 60, from.y + 40]],
    ]);
    const before = sofa!;
    [sofa] = (await editor.save()).floors[0]!.furniture;
    expect(sofa!.x).toBeGreaterThan(before.x + 0.5);
    expect(sofa!.y).toBeGreaterThan(before.y + 0.3);
  });
});
