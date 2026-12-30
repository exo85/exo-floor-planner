import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { Editor, open, setState } from "./helpers.ts";

const chip = (page: Page): Locator => page.getByRole("button", { name: "Heat map of the rooms" });
const legend = (page: Page): Locator => page.locator("exo-floor-planner-heat-legend");
const list = (page: Page): Locator => page.locator("exo-floor-planner-heat");
const name = (page: Page, room: string): Locator => page.locator("[data-room]", { hasText: room });
const tint = (page: Page, room: string): Locator => page.locator(`path[data-tint="${room}"]`);

const configure = (page: Page, config: object): Promise<void> =>
  page.locator("exo-floor-planner-card").evaluate(
    (element, more) =>
      (element as unknown as { setConfig(config: object): void }).setConfig({
        type: "custom:exo-floor-planner-card",
        ...more,
      }),
    config,
  );

/** Ids of rooms by their name on the first floor of the plan. */
const roomIds = (page: Page): Promise<Record<string, string>> =>
  page
    .locator("exo-floor-planner-view-2d")
    .evaluate((view) =>
      Object.fromEntries(
        (view as unknown as { floor: { rooms: { id: string; name: string }[] } }).floor.rooms.map(
          (r) => [r.name, r.id],
        ),
      ),
    );

const choose = (page: Page, kind: string): Promise<unknown> =>
  legend(page).getByLabel("What the colours show").selectOption({ label: kind });

test("a heat map gives every room its colour and its value", async ({ page }) => {
  const errors = await open(page);
  const lamps = page.locator("[data-device]");
  const before = await lamps.count();
  await expect(legend(page)).toHaveCount(0);

  await chip(page).click();
  await expect(chip(page)).toHaveAttribute("aria-pressed", "true");
  await expect(name(page, "Living room")).toContainText("21.4 °C");
  await expect(name(page, "Garage")).toContainText("11.2 °C");
  await expect(name(page, "Toilet")).toHaveText("Toilet");
  await expect(lamps).toHaveCount(0);

  const ids = await roomIds(page);
  const cold = await tint(page, ids["Garage"]!).getAttribute("fill");
  const warm = await tint(page, ids["Kitchen"]!).getAttribute("fill");
  expect(cold).toMatch(/^#/);
  expect(warm).not.toBe(cold);
  // No sensor: hatched, and not a colour that looks like a value.
  await expect(tint(page, ids["Toilet"]!)).toHaveAttribute("fill", "url(#no-value)");

  await setState(page, "sensor.garage_temperature", "24.9", {
    device_class: "temperature",
    unit_of_measurement: "°C",
  });
  await expect(name(page, "Garage")).toContainText("24.9 °C");
  await expect(tint(page, ids["Garage"]!)).not.toHaveAttribute("fill", cold!);

  // A sensor that tells nothing is not a cold room.
  await setState(page, "sensor.garage_temperature", "unavailable", {
    device_class: "temperature",
    unit_of_measurement: "°C",
  });
  await expect(name(page, "Garage")).toContainText("not available");
  await expect(tint(page, ids["Garage"]!)).toHaveAttribute("fill", "url(#no-value)");

  await legend(page).getByRole("button", { name: "Turn the heat map off" }).click();
  await expect(legend(page)).toHaveCount(0);
  await expect(page.locator("path[data-tint]")).toHaveCount(0);
  await expect(lamps).toHaveCount(before);
  expect(errors).toEqual([]);
});

test("all maps, and the last one is remembered", async ({ page }) => {
  const errors = await open(page);
  await chip(page).click();
  await choose(page, "Temperature differences");
  await expect(name(page, "Garage")).toContainText("−9.2 °C");
  await choose(page, "Humidity");
  await expect(name(page, "Living room")).toContainText("46 %");
  await choose(page, "CO₂");
  await expect(name(page, "Study")).toContainText("1,240 ppm");
  await choose(page, "Air quality");
  await expect(name(page, "Kitchen")).toContainText("fair");
  await expect(name(page, "Living room")).toContainText("good");
  await choose(page, "Power right now");
  await expect(name(page, "Kitchen")).toContainText("1.2 kW");
  await choose(page, "Energy for the size");
  await expect(name(page, "Garage")).toContainText("31 kWh · 2.2×");

  await chip(page).click();
  await expect(legend(page)).toHaveCount(0);
  await chip(page).click();
  await expect(name(page, "Garage")).toContainText("31 kWh · 2.2×");
  expect(errors).toEqual([]);
});

test("the list has all floors, and shows where a value comes from", async ({ page }) => {
  const errors = await open(page);
  await chip(page).click();
  await choose(page, "Energy for the size");
  await legend(page).getByRole("button", { name: "Show all rooms" }).click();
  const rooms = list(page).locator(".room");
  await expect(rooms.first()).toHaveAccessibleName(/^Garage 31 kWh Ground floor · 2\.2× average/);
  await expect(rooms).toHaveCount(7);
  await expect(list(page).getByRole("heading", { name: "Without a sensor" })).toBeVisible();

  await list(page).getByRole("button", { name: "30 days" }).click();
  await expect(rooms.first()).toHaveAccessibleName(/^Garage 118 kWh/);

  // The storage room is in the attic, so the plan goes there.
  const storage = list(page).getByRole("button", { name: /^Storage 61 kWh/ });
  await storage.click();
  await expect(page.getByRole("tab", { name: "Attic" })).toHaveAttribute("aria-selected", "true");
  await expect(name(page, "Storage")).toContainText("61 kWh");
  await expect(storage).toHaveAttribute("aria-expanded", "true");
  await list(page)
    .getByRole("button", { name: /Server/ })
    .click();
  await expect(page.locator("dialog.more-info h2")).toContainText("Server");
  expect(errors).toEqual([]);
});

test("one window at a time, and a room can be opened on the map", async ({ page }) => {
  await open(page);
  await chip(page).click();
  await legend(page).getByRole("button", { name: "Show all rooms" }).click();
  await expect(list(page)).toBeVisible();

  await page.locator("exo-floor-planner-energy-chip button").click();
  await expect(page.locator("exo-floor-planner-energy")).toBeVisible();
  await expect(legend(page)).toHaveCount(0);

  await chip(page).click();
  await expect(page.locator("exo-floor-planner-energy")).toHaveCount(0);
  await legend(page).getByRole("button", { name: "Show all rooms" }).click();
  await page.locator("[data-room]", { hasText: "Hall" }).click();
  await expect(page.locator("exo-floor-planner-room-panel")).toBeVisible();
  await expect(list(page)).toHaveCount(0);
  await expect(legend(page)).toBeVisible();
});

test("a card can start with a map, or have none", async ({ page }) => {
  await open(page);
  await expect(chip(page)).toBeVisible();
  await configure(page, { heatmap: "co2", show_room_names: false });
  await expect(name(page, "Study")).toContainText("1,240 ppm");
  await expect(chip(page)).toHaveCount(0);
  await expect(legend(page).getByRole("button", { name: "Turn the heat map off" })).toHaveCount(0);
  // It is a plan to live with, so the devices stay.
  await expect(page.locator("[data-device]").first()).toBeVisible();

  await configure(page, { heatmap: "hidden" });
  await expect(legend(page)).toHaveCount(0);
  await expect(chip(page)).toHaveCount(0);
  await expect(
    page
      .locator("exo-floor-planner-card")
      .evaluate((e) =>
        (e as unknown as { setConfig(c: object): void }).setConfig({ heatmap: "rainbow" }),
      ),
  ).rejects.toThrow(/heatmap/);
});

test("3D shows the same colours, and rests", async ({ page }) => {
  const errors = await open(page);
  await chip(page).click();
  await expect(name(page, "Garage")).toContainText("11.2 °C");
  await page.getByRole("button", { name: "Show in 3D", exact: true }).click();
  const view = page.locator("exo-floor-planner-view-3d");
  await expect(view.locator("canvas")).toBeVisible();
  await expect(name(page, "Garage")).toContainText("11.2 °C");

  const frames = (): Promise<number> =>
    view.evaluate((e) => (e as unknown as { scene: { frames: number } }).scene.frames);
  await expect
    .poll(async () => {
      const a = await frames();
      await page.waitForTimeout(400);
      return (await frames()) - a;
    })
    .toBe(0);
  const calm = await frames();
  await setState(page, "sensor.garage_temperature", "25", {
    device_class: "temperature",
    unit_of_measurement: "°C",
  });
  await expect(name(page, "Garage")).toContainText("25 °C");
  await expect.poll(frames).toBeGreaterThan(calm);
  expect(errors).toEqual([]);
});

test("in the editor, one chooses the sensors of a room and the colours", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const aside = page.locator("exo-floor-planner-editor aside");
  await editor.tap(2, 1);
  const humidity = aside.getByRole("combobox", { name: "Humidity", exact: true });
  await expect(humidity.locator("option").first()).toHaveText(/^By itself: .+/);
  await humidity.selectOption({ label: "Nothing, leave this room out" });
  await aside.getByRole("combobox", { name: "Temperature", exact: true }).selectOption({
    label: "Choose the sensors",
  });
  await aside.getByRole("button", { name: "Add a sensor" }).click();
  await page.getByPlaceholder("Search devices").fill("garage");
  await page
    .locator("exo-floor-planner-entity-list .option", { hasText: "Garage temperature" })
    .click();
  await expect(aside.locator(".sensors li")).toHaveCount(2);

  await page.keyboard.press("Escape");
  await aside
    .getByRole("combobox", { name: "CO₂", exact: true })
    .selectOption({ label: "Own numbers" });
  await aside.getByRole("textbox", { name: /^To\b/ }).fill("1500");
  await aside.getByRole("textbox", { name: /^To\b/ }).press("Enter");
  const saved = await editor.save();
  expect(saved.heat).toEqual({ co2: { from: 600, to: 1500 } });
  const room = saved.floors[0]!.rooms.find((r) => r.sensors.humidity)!;
  expect(room.sensors.humidity).toEqual([]);
  expect(room.sensors.temperature).toHaveLength(2);
  expect(room.sensors.temperature).toContain("sensor.garage_temperature");
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  const { defaultBrowserType: _, ...phone } = devices["iPhone 15"];
  test.use(phone);

  test("the plan stays visible above the legend, and nothing is cut off", async ({ page }) => {
    await open(page);
    await chip(page).tap();
    await expect(legend(page)).toBeVisible();
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(wide).toBe(0);
    const plan = (await page.locator("exo-floor-planner-view-2d").boundingBox())!;
    const below = (await legend(page).boundingBox())!;
    expect(plan.height).toBeGreaterThan(250);
    expect(below.y).toBeGreaterThanOrEqual(plan.y + plan.height - 1);
    for (const button of await legend(page).getByRole("button").all()) {
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    }
  });
});

test("on a narrow card, the list does not cover the colours, or they the list", async ({
  page,
}) => {
  for (const [width, height] of [
    [390, 620],
    [500, 560],
    [820, 560],
  ] as const) {
    await page.setViewportSize({ width, height });
    await open(page);
    const card = page.locator("exo-floor-planner-card");
    await card.getByRole("button", { name: "Heat map of the rooms" }).click();
    const legend = card.locator("exo-floor-planner-heat-legend");
    await legend.getByRole("button", { name: "Show all rooms" }).click();
    const list = card.locator("exo-floor-planner-heat");
    await expect(list).toBeVisible();
    const [a, b] = [(await legend.boundingBox())!, (await list.boundingBox())!];
    const isApart = a.y + a.height <= b.y + 0.5 || a.x + a.width <= b.x + 0.5;
    expect(isApart, `${width}: ${JSON.stringify([a, b])}`).toBe(true);
  }
});
