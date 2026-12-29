import { expect, test } from "@playwright/test";

test("the card draws without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("planhaus-card ha-card")).toBeVisible();
  expect(errors).toEqual([]);
});
