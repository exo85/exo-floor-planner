import { expect, test, type Page } from "@playwright/test";
import { Editor, open, savedPlan, setState } from "./helpers.ts";

const HATCH = "binary_sensor.attic_hatch";
const view = (page: Page) => page.locator("exo-floor-planner-view-3d");
const openDoors = (page: Page) => page.locator(".piece-doors path.open");

test("the ladder is there as soon as the hatch is open", async ({ page }) => {
  const errors = await open(page);
  await page.getByText("First floor", { exact: true }).click();
  const before = await openDoors(page).count();
  const steps = page.locator(".piece-doors g rect, .piece-doors g path");
  const drawn = await steps.count();
  await setState(page, HATCH, "on");
  await expect(openDoors(page)).toHaveCount(before + 1);
  await expect.poll(() => steps.count()).toBeGreaterThan(drawn + 8);
  await setState(page, HATCH, "off");
  await expect(openDoors(page)).toHaveCount(before);
  await expect.poll(() => steps.count()).toBe(drawn);
  expect(errors).toEqual([]);
});

test("in 3D one goes up and down there, like on stairs", async ({ page }) => {
  const errors = await open(page);
  await page.getByText("First floor", { exact: true }).click();
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await page.getByRole("button", { name: "Walk through the house" }).click();
  const put = () =>
    view(page).evaluate((v) =>
      (v as unknown as { put(w: object): void }).put({
        at: [7.3, 7.4],
        azimuth: 0,
        polar: 90,
      }),
    );
  await expect(async () => {
    await put();
    await expect(page.locator(".pad button", { hasText: "Attic" })).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.locator(".pad button", { hasText: "Attic" }).click();
  await expect(page.locator(".pad button", { hasText: "First floor" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a new ladder: the hole above it, and the hatch by hand", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await page.locator(".floors .floor", { hasText: "First floor" }).click();
  const holes = (await savedPlan(page)).floors[2]!.holes.length;
  await editor.tool("Furniture");
  await page.getByLabel("Search furniture").fill("attic ladder");
  await page.getByRole("button", { name: /^Attic ladder/ }).click();
  await editor.tap(5.4, 5.8);
  await editor.button(/Attic.*hole|hole.*Attic|Open.*Attic/i).click();
  await page.locator(".floors .floor", { hasText: "First floor" }).click();
  await editor.tool("Select");
  await editor.tap(5.4, 5.8);
  const hatch = page.getByLabel("The hatch is open");
  await expect(hatch).toBeChecked();
  await hatch.uncheck();
  const { floors } = await editor.save();
  const ladder = floors[1]!.furniture.find((f) => f.type === "attic_ladder" && f.x < 6)!;
  expect(ladder).toMatchObject({ out: 0, h: floors[1]!.height, door_entities: [] });
  expect(floors[2]!.holes).toHaveLength(holes + 1);
  expect(errors).toEqual([]);
});
