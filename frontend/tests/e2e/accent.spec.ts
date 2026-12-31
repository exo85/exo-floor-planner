import { expect, test, type Page } from "@playwright/test";
import { open } from "./helpers.ts";

const color = (page: Page, selector: string, name: string): Promise<string> =>
  page
    .locator(selector)
    .first()
    .evaluate((e, prop) => getComputedStyle(e).getPropertyValue(prop), name);

test("closed and open boxes of the menu have the same outline", async ({ page }) => {
  await open(page, "page=panel");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const box = page.locator("exo-floor-planner-editor details.section").first();
  const line = (): Promise<string> => box.evaluate((e) => getComputedStyle(e).borderTopColor);
  const isOpen = await box.evaluate((e) => (e as HTMLDetailsElement).open);
  const before = await line();
  await box.locator("summary").click();
  await expect(box).toHaveJSProperty("open", !isOpen);
  expect(await line()).toBe(before);
  const accent = await color(page, "exo-floor-planner-editor", "--ph-accent");
  expect(
    await box.evaluate((e, c) => ((e.style.color = c), getComputedStyle(e).color), accent),
  ).toBe(before);
});

test("the options have an own accent colour, and this device remembers it", async ({ page }) => {
  const errors = await open(page, "page=panel");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const box = "exo-floor-planner-editor details.section";
  const usual = await color(page, box, "border-top-color");
  await page.getByRole("button", { name: "Options" }).click();
  const field = page.getByRole("group", { name: "Accent colour" });
  await field.getByRole("button", { name: "Same as Home Assistant" }).click();
  await field.getByRole("button", { name: "#8e24aa" }).click();
  await expect.poll(() => color(page, box, "border-top-color")).toBe("rgb(142, 36, 170)");

  // With all colours open, the last entry can still be reached.
  const last = page.getByRole("menuitem", { name: "Delete this plan" });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });

  await page.reload();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect.poll(() => color(page, box, "border-top-color")).toBe("rgb(142, 36, 170)");
  // The modern look has it as well.
  await page.getByRole("button", { name: "Options" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Modern style" }).click();
  expect(await color(page, "exo-floor-planner-editor", "--menu-chosen")).toBe("#8e24aa");
  await page.getByRole("menuitemcheckbox", { name: "Modern style" }).click();
  await field.getByRole("button", { name: "Reset" }).click();
  await expect.poll(() => color(page, box, "border-top-color")).toBe(usual);
  expect(errors).toEqual([]);
});
