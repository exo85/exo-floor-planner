import { expect, test, type Page } from "@playwright/test";
import { Editor, open, savedPlan, setState } from "./helpers.ts";

const view = (page: Page) => page.locator("exo-floor-planner-view-3d");
type Inside = {
  scene: { frames: number; solar: { part: number; panes: unknown[] } };
  shine: { pictures: number };
};
const inside = (page: Page) =>
  view(page).evaluate((v) => {
    const { scene, shine } = v as unknown as Inside;
    return {
      frames: scene.frames,
      part: scene.solar.part,
      panes: scene.solar.panes.length,
      pictures: shine.pictures,
    };
  });

async function outside(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await view(page).getByRole("button", { name: "View options" }).click();
  await view(page).getByRole("button", { name: "House exterior" }).click();
  await page.keyboard.press("Escape");
}

test("modules on the roof glow with what the sun gives, and rest at night", async ({ page }) => {
  test.slow();
  const errors = await open(page);
  await outside(page);
  await expect(view(page).locator(".sun-note")).toHaveText("4.2 kW");
  await expect.poll(async () => (await inside(page)).panes).toBeGreaterThan(8);
  const bright = await inside(page);
  expect(bright.part).toBeGreaterThan(0.5);
  // The light moves, and the house is not drawn again for it.
  await page.waitForTimeout(1500);
  const before = await inside(page);
  await page.waitForTimeout(1000);
  const after = await inside(page);
  expect(after.pictures).toBeGreaterThan(before.pictures + 4);
  expect(after.frames).toBe(before.frames);

  await setState(page, "sensor.solar_power", "900");
  await expect(view(page).locator(".sun-note")).toHaveText("900 W");
  await expect.poll(async () => (await inside(page)).part).toBeLessThan(bright.part);
  await setState(page, "sensor.solar_power", "0");
  await expect.poll(async () => (await inside(page)).part).toBe(0);
  await page.waitForTimeout(300);
  const night = await inside(page);
  await page.waitForTimeout(600);
  expect((await inside(page)).pictures).toBe(night.pictures);
  expect(errors).toEqual([]);
});

test("solar modules for a roof in the editor", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await page.locator(".floors .floor", { hasText: "First floor" }).click();
  await page.getByLabel("Roof type").selectOption({ label: "Gable (two slopes)" });
  await page.getByLabel("Bottom side of the plan").check();
  await editor.save();
  expect((await savedPlan(page)).floors[1]!.roof!.solar).toEqual(["bottom"]);
  await page.getByLabel("Roof type").selectOption({ label: "Flat" });
  await expect(page.getByLabel("On this roof")).toBeChecked();
  expect(errors).toEqual([]);
});
