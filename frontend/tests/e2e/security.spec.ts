import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { Editor, calls, onPlan, open, savedPlan, setState } from "./helpers.ts";

const chip = (page: Page): Locator => page.getByRole("button", { name: "Security", exact: true });
const panel = (page: Page): Locator => page.locator("exo-floor-planner-security");
const layer = (page: Page): Locator => page.locator("exo-floor-planner-security-layer");
const tab = (page: Page, name: string): Locator =>
  panel(page).getByRole("button", { name, exact: true });
const line = (page: Page, name: string | RegExp): Locator =>
  panel(page).locator(".row").filter({ hasText: name });
const warning = (page: Page): Locator => page.locator(".warning");

const HOLIDAY = { friendly_name: "Anna" };
const away = async (page: Page): Promise<void> => {
  for (const name of ["anna", "ben", "mia"]) {
    await setState(page, `person.${name}`, "not_home", HOLIDAY);
  }
};

test("shows what cameras and motion sensors see, and what nobody sees", async ({ page }) => {
  const errors = await open(page);
  await expect(layer(page)).toHaveCount(0);
  await chip(page).click();
  await expect(panel(page)).toContainText("How much of it is seen");
  await expect(panel(page).locator(".place").first()).toContainText("Garage");
  await expect(panel(page).locator(".place", { hasText: "Study" })).toContainText("0 %");
  const areas = layer(page).locator("path.area");
  await expect(areas).toHaveCount(3);
  await expect(layer(page).locator("rect.blind")).toHaveCount(1);
  await expect(line(page, "Hall motion")).toContainText("direction guessed");

  await tab(page, "Cameras").click();
  await expect(areas).toHaveCount(2);
  await expect(panel(page).locator(".place", { hasText: "Hall" })).toContainText("0 %");

  // One of them stands out.
  await line(page, "Garage camera").click();
  await expect(layer(page).locator("path.area.dim")).toHaveCount(1);
  await expect(layer(page).locator(".mark.chosen")).toHaveCount(1);

  await setState(page, "camera.demo_camera", "unavailable", {});
  await expect(line(page, "Garage camera")).toContainText("sees nothing");
  await expect(areas).toHaveCount(1);

  await chip(page).click();
  await expect(layer(page)).toHaveCount(0);
  await expect(page.locator("[data-device]").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("tells which doors and windows are open, on every floor", async ({ page }) => {
  await open(page);
  await chip(page).click();
  await tab(page, "Doors").click();
  await expect(line(page, "Kitchen window")).toContainText("Open");
  await expect(line(page, "Front door")).toContainText("Locked");
  await expect(line(page, "Garage door")).toContainText("Seen by: Garage camera");
  // A blind does not tell whether the window behind it is open.
  await expect(panel(page)).not.toContainText("blind");
  await expect(page.getByRole("tab", { name: /Ground floor/ })).toContainText("1");

  await setState(page, "binary_sensor.kitchen_window", "off", { device_class: "window" });
  await expect(line(page, "Kitchen window").or(line(page, "kitchen_window"))).toContainText(
    "Closed",
  );
  await setState(page, "lock.front_door_lock", "unlocked", {});
  await expect(line(page, /Not locked/)).toHaveCount(1);

  // A tap in the list also goes to another floor, and switches nothing.
  await line(page, "Bedroom window").click();
  await expect(page.getByRole("tab", { name: /First floor/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(layer(page).locator(".mark.chosen")).toHaveCount(1);
  expect(await calls(page)).toEqual([]);
});

test("shows what sets off the alarm in each mode", async ({ page }) => {
  await open(page);
  await chip(page).click();
  await tab(page, "Alarm").click();
  await tab(page, "Away").click();
  const guarded = layer(page).locator('.mark[data-tone="good"]');
  await expect(line(page, "Hall motion")).toBeVisible();
  const all = await guarded.count();
  expect(all).toBeGreaterThan(2);
  await expect(layer(page).locator("path.room")).not.toHaveCount(0);

  await tab(page, "Night").click();
  await expect(guarded).not.toHaveCount(all);
  await expect(panel(page)).toContainText("Does not set off the alarm");
});

test("shows the rooms without a smoke detector", async ({ page }) => {
  await open(page);
  await chip(page).click();
  await tab(page, "Smoke").click();
  await expect(panel(page)).toContainText("Living room, Kitchen");
  await page.getByRole("tab", { name: "Attic" }).click();
  await expect(line(page, "smoke")).toContainText("OK");
  await setState(page, "binary_sensor.attic_smoke", "on", { device_class: "smoke" });
  await expect(line(page, /smoke/i)).toContainText("Smoke!");
});

test("a tap on a sign chooses it, also in 3D", async ({ page }) => {
  await open(page);
  await chip(page).click();
  const mark = layer(page).locator(".mark").first();
  await expect(mark).toBeVisible();
  const at = (await mark.boundingBox())!;
  await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  await expect(panel(page).locator(".row[aria-pressed=true]")).toHaveCount(1);

  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(page.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
  await expect(layer(page).locator(".mark.chosen")).toBeVisible();
  await expect(layer(page).locator("path.area.strong")).toHaveAttribute("d", /^M/);
  expect(await calls(page)).toEqual([]);
});

test("water is told at once, and leads to its place", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("[data-device]").first()).toBeVisible();
  await expect(warning(page)).toHaveCount(0);
  await page.getByRole("tab", { name: "Attic" }).click();
  await setState(page, "binary_sensor.utility_room_leak", "on", {
    device_class: "moisture",
    friendly_name: "Utility room leak",
  });
  await expect(warning(page)).toHaveRole("alert");
  await expect(warning(page)).toContainText("Utility room leak");
  await page.getByRole("button", { name: "Show", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Ground floor" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  // Somebody has read it. Something new is told again.
  await page.getByRole("button", { name: "Hide this warning" }).click();
  await expect(warning(page)).toHaveCount(0);
  await setState(page, "binary_sensor.attic_smoke", "on", { device_class: "smoke" });
  await expect(warning(page)).toHaveCount(1);
  await expect(warning(page)).toContainText("Smoke");
  await setState(page, "binary_sensor.attic_smoke", "off", { device_class: "smoke" });
  await expect(warning(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("open windows are only told when it matters", async ({ page }) => {
  await open(page);
  await expect(page.locator("[data-device]").first()).toBeVisible();
  // The kitchen window is open, and somebody is at home.
  await expect(warning(page)).toHaveCount(0);
  await away(page);
  await expect(warning(page)).toContainText("Nobody is at home");
  await expect(warning(page)).toContainText("Kitchen window");
  await setState(page, "person.anna", "home", HOLIDAY);
  await expect(warning(page)).toHaveCount(0);
});

test.describe("in the editor", () => {
  test("plans a camera, turns it, and later it is a real one", async ({ page }) => {
    const editor = new Editor(page);
    const errors = await editor.start();
    await editor.tool("Devices");
    await page.getByText("Plan something you do not have yet").click();
    await page.getByRole("button", { name: "Camera", exact: true }).click();
    await editor.tap(3, 3);
    const side = page.locator("exo-floor-planner-editor");
    await expect(side.getByRole("heading", { name: "Planned camera" })).toBeVisible();
    // Two cameras of the demo house, and this one.
    await expect(editor.canvas.locator(".sights path")).toHaveCount(3);
    await page.getByLabel("Direction").fill("45");
    await page.getByLabel("Direction").press("Enter");
    // Nothing that makes no sense for it.
    await expect(side.getByText("When tapped")).toHaveCount(0);

    const planned = (await editor.save()).floors[0]!.devices.slice(-1)[0]!;
    expect(planned).toMatchObject({ entity_id: "planned.camera", camera: { direction: 45 } });

    await setState(page, "camera.hallway", "idle", { friendly_name: "Hallway camera" });
    // Home Assistant also tells that there is a new device.
    await page.evaluate(() => {
      const { home } = window.demo;
      const entity = { entity_id: "camera.hallway" };
      home.update({ entities: { ...home.hass.entities, "camera.hallway": entity } });
    });
    await page.getByRole("button", { name: "I have it now" }).click();
    const found = page.locator("exo-floor-planner-entity-list").last();
    await expect(found.getByRole("button", { name: /Hallway camera/ })).toBeVisible();
    // Only cameras that are not on the plan yet.
    await expect(found).not.toContainText("Garage camera");
    await expect(found).not.toContainText("light");
    await found.getByRole("button", { name: /Hallway camera/ }).click();
    const real = (await editor.save()).floors[0]!.devices.slice(-1)[0]!;
    expect(real).toEqual({ ...planned, entity_id: "camera.hallway" });
    expect(errors).toEqual([]);
  });

  test("a planned device is not in the normal view, but in the security view", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start();
    await editor.tool("Devices");
    await page.getByText("Plan something you do not have yet").click();
    await page.getByRole("button", { name: "Smoke detector", exact: true }).click();
    await editor.tap(3, 3);
    await editor.save();
    await editor.button("Close the editor").click();
    await expect(chip(page)).toBeVisible();
    await expect(page.locator("[data-device]").first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Planned/ })).toHaveCount(0);
    await chip(page).click();
    await tab(page, "Smoke").click();
    await expect(line(page, "Planned smoke detector, Living room")).toBeVisible();
    await expect(layer(page).locator(".mark.planned")).toHaveCount(1);
    await expect(panel(page)).not.toContainText("Living room, Kitchen");
  });

  test("a motion sensor gets a direction, and windows can always warn", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start();
    const plan = await savedPlan(page);
    const sensor = plan.floors[0]!.devices.find((d) => d.entity_id.endsWith("hall_motion"))!;
    await editor.tap(sensor.x, sensor.y);
    await page.getByLabel("Show what it notices").check();
    await expect(page.getByLabel("Angle of view")).toHaveValue("110");
    await page.getByRole("button", { name: "Options" }).click();
    await page.getByRole("menuitem", { name: "Home: name, theme and alarm" }).click();
    await page.getByLabel("Warn about open doors and windows").selectOption("Always");
    await editor.button("Save").click();
    await expect.poll(async () => (await savedPlan(page)).warn_open).toBe("always");
    const saved = await savedPlan(page);
    expect(saved.floors[0]!.devices.find((d) => d.id === sensor.id)!.camera).toMatchObject({
      angle: 110,
      range: 8,
      motion_entity: null,
    });
  });
});

test.describe("on a phone", () => {
  const { defaultBrowserType: _, ...phone } = devices["iPhone 13"];
  test.use(phone);

  test("the plan stays in sight, and the warning can be tapped", async ({ page }) => {
    await open(page);
    await chip(page).click();
    await expect(panel(page)).toBeVisible();
    const [x, y] = await onPlan(page, 12, 5);
    const box = (await panel(page).boundingBox())!;
    expect(y).toBeLessThan(box.y);
    expect(x).toBeGreaterThan(0);
    await away(page);
    await expect(warning(page)).toBeVisible();
    const banner = (await warning(page).boundingBox())!;
    expect(banner.x + banner.width).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: "Hide this warning" }).tap();
    await expect(warning(page)).toHaveCount(0);
  });
});
