import { expect, test, type Locator, type Page } from "@playwright/test";
import { Editor, savedPlan, setState } from "./helpers.ts";

const POWER = "sensor.fridge_power";
const FRIDGE = [10.5, 0.475] as const;
const LAMP = [4.15, 2.35] as const;
const side = (page: Page): Locator => page.getByRole("complementary", { name: "Properties" });
const openSection = async (page: Page, name: string): Promise<Locator> => {
  const head = side(page).locator("summary", { hasText: name }).first();
  const box = head.locator("..");
  if ((await box.getAttribute("open")) === null) await head.click();
  return box;
};

test("the fridge gets a red outline while it is off, in 2D and in 3D", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await editor.tap(...FRIDGE);
  const box = await openSection(page, "Look by condition");
  await box.getByRole("button", { name: "Add a look condition" }).click();
  // It measures, so the first idea is: below 1.
  await expect(box.getByLabel("Comparison")).toHaveValue("below");
  await expect(box.getByLabel("State or number")).toHaveValue("1");
  const plan = await editor.save();
  expect(plan.floors[0]!.furniture.find((f) => f.type === "fridge")!.looks).toEqual([
    {
      entity: null,
      test: "below",
      value: "1",
      color: null,
      outline: "on",
      outline_color: "#e53935",
    },
  ]);
  await editor.button("Close the editor").click();

  const line = page.locator('[data-mark^="look:"]');
  await setState(page, POWER, "40");
  await expect(line).toHaveCount(0);
  await setState(page, POWER, "0");
  await expect(line).toHaveCount(1);
  await expect(line.locator(".line")).toHaveCSS("stroke", "rgb(229, 57, 53)");
  await page.getByRole("button", { name: "Show in 3D", exact: true }).click();
  await expect(page.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
  await expect(line.locator(".line")).toHaveAttribute("d", /^M/);
  await setState(page, POWER, "40");
  await expect(line).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("one chooses how thick the outline is, for the home and for one piece", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const width = (i: number): Promise<string> =>
    page
      .locator("[data-mark] .line")
      .nth(i)
      .evaluate((e) => getComputedStyle(e).strokeWidth);
  const slider = side(page).getByRole("slider", { name: "Highlight thickness" });
  expect([await width(0), await width(1)]).toEqual(["2.5px", "2.5px"]);
  await openSection(page, "Highlight tappable furniture");
  await slider.fill("5");
  expect([await width(0), await width(1)]).toEqual(["5px", "5px"]);

  await editor.tap(...LAMP);
  await openSection(page, "Highlight");
  await slider.fill("9");
  expect([await width(0), await width(1)].sort()).toEqual(["5px", "9px"]);
  await editor.save();
  const now = await savedPlan(page);
  expect(now.piece_mark_size).toBe(5);
  const lamp = now.floors[0]!.furniture.find((f) => f.type === "floor_lamp")!;
  expect(lamp.mark_size).toBe(9);
  await side(page).getByRole("button", { name: "Reset thickness" }).click();
  expect([await width(0), await width(1)]).toEqual(["5px", "5px"]);
  expect(errors).toEqual([]);
});

test("a condition about another device changes the background of a button", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const plan = await savedPlan(page);
  const device = plan.floors[0]!.devices.find((d) => d.entity_id === "switch.coffee_machine")!;
  await editor.tap(device.x, device.y);
  const box = await openSection(page, "Look by condition");
  await box.getByRole("button", { name: "Add a look condition" }).click();
  await box.getByLabel("Comparison").selectOption({ label: "is not" });
  await box.getByLabel("State or number").selectOption("unavailable");
  const marker = page.locator(`[data-device="${device.id}"]`).first();
  await expect(marker).toHaveClass(/outlined/);
  await expect(marker).not.toHaveClass(/tinted/);
  await box.getByLabel("Outline of the button").selectOption({ label: "Hide" });
  await expect(marker).not.toHaveClass(/outlined/);
  expect(errors).toEqual([]);
});
