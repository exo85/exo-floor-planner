import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.locator('input[name="username"]').fill("demo");
  await page.locator('input[name="password"]').fill("demo");
  await page.keyboard.press("Enter");
  await page.waitForURL(`**${path}**`);
}

test("the sidebar page and the card load in Home Assistant", async ({ page }) => {
  await login(page, "/planhaus");
  await expect(page.locator("planhaus-panel")).toBeVisible();

  await page.goto("/plan-demo/0");
  await expect(page.locator("planhaus-card ha-card")).toBeVisible();
  await expect(page.getByText("Custom element doesn't exist")).toHaveCount(0);
});
