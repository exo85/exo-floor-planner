import { expect, test, type Page } from "@playwright/test";
import { Editor, open, setState } from "./helpers.ts";

const tag = (page: Page, text: string | RegExp) =>
  page.locator(".device.chores", { hasText: text });

test("bins, post, plants and machines say what there is to do, in 2D and in 3D", async ({
  page,
}) => {
  const errors = await open(page);
  for (const text of ["Paper: tomorrow", "Post", "Needs water", /4[12] min/]) {
    await expect(tag(page, text)).toHaveCount(1);
  }
  // The other bin is only collected in 9 days.
  await expect(page.locator(".device.chores", { hasText: "Garden" })).toHaveCount(0);

  await setState(page, "input_boolean.demo_post", "off", {});
  await expect(tag(page, "Post")).toHaveCount(0);
  await setState(page, "sensor.living_room_plant", "40", {});
  await expect(tag(page, "Needs water")).toHaveCount(0);
  await setState(page, "sensor.washing_machine_ready", "finished", {});
  await expect(tag(page, "Ready")).toHaveCount(1);

  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(tag(page, "Ready")).toBeVisible();
  await tag(page, "Ready").click();
  await expect(page.getByRole("dialog")).toContainText("Washing machine ready at");
  expect(errors).toEqual([]);
});

test("minutes go by without any news from Home Assistant", async ({ page }) => {
  await page.clock.install();
  await open(page);
  await expect(tag(page, /4[12] min/)).toHaveCount(1);
  await page.clock.fastForward(10 * 60_000);
  await expect(tag(page, /3[12] min/)).toHaveCount(1);
  await page.clock.fastForward(35 * 60_000);
  await expect(tag(page, "Ready")).toHaveCount(1);
  await page.clock.fastForward(70 * 60_000);
  await expect(tag(page, "Ready")).toHaveCount(0);
});

test("one chooses in the editor what a bin tells", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Furniture");
  await page.getByPlaceholder("Search furniture").fill("bins");
  await page.locator(".piece, button", { hasText: /bins/i }).first().click();
  await editor.tap(3, 2);
  await editor.button("Add a bin").click();
  await page.getByPlaceholder("Search devices").last().fill("garden waste");
  await page.getByRole("button", { name: /Garden waste/ }).click();
  const bin = page.getByRole("group", { name: "Bin 1" });
  await bin.getByLabel("What is in it").fill("Garden");
  await expect(bin).toContainText("Right now, there is nothing to tell.");
  const days = bin.getByLabel("Show it so many days before");
  await days.fill("10");
  await days.press("Enter");
  await expect(bin).toContainText("Now on the plan: Garden: in 9 days");
  const plan = await editor.save();
  expect(plan.floors[0]!.furniture[0]!.chores).toEqual([
    { entity: "sensor.garden_waste", name: "Garden", color: null, limit: 10 },
  ]);
  expect(errors).toEqual([]);
});

test("what there is to do is also in the list of what needs attention", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "What happened" }).click();
  const list = page.locator(".trouble");
  for (const text of ["Paper: tomorrow", "Post", "Needs water"])
    await expect(list).toContainText(text);
  await expect(list).not.toContainText("min");
});
