import { expect, test, type Locator, type Page } from "@playwright/test";
import { Editor, open, savedPlan, setState } from "./helpers.ts";

const NOON = { elevation: 35, azimuth: 200 };
const chip = (page: Page): Locator => page.getByRole("button", { name: /^Weather: / });
const view3d = (page: Page): Locator => page.locator("exo-floor-planner-view-3d");

async function show3d(page: Page, floors = "one"): Promise<void> {
  await page.evaluate((value) => {
    localStorage.setItem("exo-floor-planner", JSON.stringify({ floors: value }));
  }, floors);
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(view3d(page).locator("canvas").first()).toBeVisible();
}

test("the sun shines through windows in 2D, and clouds take it away", async ({ page }) => {
  const errors = await open(page, "page=panel");
  const shine = page.locator("path.sunshine");
  const shadows = page.locator("g.shadows");
  await setState(page, "sun.sun", "above_horizon", NOON);
  await expect(shine).toHaveCount(1);
  await expect(shadows).toHaveCount(1);
  const bright = Number(await shine.getAttribute("opacity"));
  await setState(page, "weather.home", "cloudy");
  await expect.poll(async () => Number(await shine.getAttribute("opacity"))).toBeLessThan(bright);
  await setState(page, "sun.sun", "below_horizon", { elevation: -20, azimuth: 0 });
  await expect(shine).toHaveCount(0);
  await expect(shadows).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the weather above the plan opens the forecast, and rain falls in 3D", async ({ page }) => {
  const errors = await open(page, "page=panel");
  await expect(chip(page)).toHaveAccessibleName("Weather: Sunny, 17 °C");
  await setState(page, "weather.home", "snowy", { temperature: -2.6 });
  await expect(chip(page)).toHaveAccessibleName("Weather: Snowy, -3 °C");
  await expect(page.locator("path.snow")).toHaveCount(1);
  await setState(page, "weather.home", "unavailable");
  await expect(chip(page)).toHaveAccessibleName(/^Weather: Unavailable/);
  await setState(page, "weather.home", "pouring");
  await show3d(page);
  await expect(page.locator(".weather .rain")).toHaveCount(1);
  await page.getByRole("button", { name: "What is shown" }).click();
  await page
    .getByRole("group", { name: "Rain and snow" })
    .getByRole("button", { name: "Hide" })
    .click();
  await expect(page.locator(".weather")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("falling rain does not draw the house again", async ({ page }) => {
  await open(page, "page=panel");
  await setState(page, "weather.home", "rainy");
  await show3d(page);
  const frames = (): Promise<number> =>
    view3d(page).evaluate(
      (v) => (v as unknown as { scene?: { frames: number } }).scene?.frames ?? 0,
    );
  await expect
    .poll(async () => {
      const before = await frames();
      await page.waitForTimeout(400);
      return (await frames()) - before;
    })
    .toBe(0);
});

test("the house from outside, and a tap goes back in", async ({ page }) => {
  const errors = await open(page, "page=panel");
  await show3d(page, "outside");
  const inside = view3d(page).locator('[data-device][aria-label*="Kitchen"]');
  await expect(view3d(page).locator("[data-device]").first()).toBeAttached();
  await expect(inside).toHaveCount(0);
  const box = (await view3d(page).boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.42, box.y + box.height * 0.45);
  await expect(inside.first()).toBeAttached();
  expect(errors).toEqual([]);
});

test("a roof, the weather and the sunlight in the editor", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await page.locator(".floors .floor", { hasText: "First floor" }).click();
  await page.getByLabel("Shape").selectOption("hip");
  await expect(page.locator("exo-floor-planner-view-3d[preview]")).toBeVisible();
  // Nothing of what is below the roof has a button.
  await expect(page.locator("exo-floor-planner-view-3d [data-device]")).toHaveCount(0);
  await page.getByLabel("How steep").fill("25");
  await page.getByLabel("How steep").press("Enter");
  await editor.button("Turn by 90°").click();
  await page.getByLabel("Low walls below the roof, as in an attic").check();
  await page.getByRole("combobox", { name: "Weather", exact: true }).first().selectOption("off");
  await page.getByLabel("Sunlight and shadows in 2D").uncheck();
  await editor.save();
  const plan = await savedPlan(page);
  expect(plan.floors[1]!.roof).toEqual({
    style: "hip",
    pitch: 25,
    overhang: 0.4,
    turn: 90,
    eaves: 1,
    color: null,
    solar: [],
  });
  expect([plan.weather, plan.sunlight]).toEqual(["off", false]);
  expect(errors).toEqual([]);
});

test("a card without the weather", async ({ page }) => {
  await open(page);
  await expect(chip(page)).toBeVisible();
  await page.locator("exo-floor-planner-card").evaluate((element) => {
    (element as unknown as { setConfig(config: object): void }).setConfig({
      type: "custom:exo-floor-planner-card",
      show_weather: false,
    });
  });
  await expect(page.getByRole("button", { name: "Where is…?", exact: true })).toBeVisible();
  await expect(chip(page)).toHaveCount(0);
});

test("an attic without walls has its roof on the floor", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await page.locator(".floors .floor", { hasText: "Attic" }).click();
  const top = (): Promise<number | undefined> =>
    page.locator("exo-floor-planner-view-3d[preview]").evaluate((view) => {
      const { house } = view as unknown as { house: { roof?: { eaves: number } }[] };
      return house[house.length - 1]?.roof?.eaves;
    });
  await page.getByLabel("Shape").selectOption("gable");
  await expect.poll(top).toBeGreaterThan(2);
  await page.getByLabel("Low walls below the roof").check();
  await page.getByLabel("Height of these walls").fill("0");
  await page.getByLabel("Height of these walls").press("Enter");
  await expect.poll(top).toBe(0);
  expect((await editor.save()).floors[2]!.roof!.eaves).toBe(0);
  expect(errors).toEqual([]);
});

test("a new floor where nothing is drawn can be only a roof", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await editor.button("Add a floor").click();
  await page.getByRole("button", { name: /empty/i }).click();
  await page.getByLabel("Shape").selectOption("gable");
  await expect(page.getByText("the roof stands on the floor")).toBeVisible();
  const faces = (): Promise<number | undefined> =>
    page.locator("exo-floor-planner-view-3d[preview]").evaluate((view) => {
      const { house } = view as unknown as { house: { roof?: { faces: unknown[] } }[] };
      return house[house.length - 1]?.roof?.faces.length;
    });
  await expect.poll(faces).toBeGreaterThan(10);
  expect(errors).toEqual([]);
});

test("a roof window follows the roof when it is moved to the other side", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await page.locator(".floors .floor", { hasText: "Attic" }).click();
  await editor.tap(3.2, 2.2);
  await expect(page.getByText(/It lies in the roof.*leans by 30°/s)).toBeVisible();
  await expect(page.getByRole("button", { name: "Studio roof window", exact: true })).toBeVisible();
  const atticWindow = async () => {
    const plan = await editor.save();
    return plan.floors[2]!.furniture.find((f) => f.type === "roof_window")!;
  };
  // A change, so that there is something to save.
  await page.getByLabel("Width").fill("1.2");
  await page.getByLabel("Width").press("Enter");
  const before = await atticWindow();
  expect(Math.abs(before.rotation)).toBeCloseTo(180);
  await editor.drag(3.2, 2.2, 3.2, 6.1);
  const after = await atticWindow();
  expect(after.rotation).toBeCloseTo(0);
  expect(after.tilt).toBeCloseTo(30, 1);
  expect(after.y).toBeGreaterThan(5.5);
  expect(errors).toEqual([]);
});
