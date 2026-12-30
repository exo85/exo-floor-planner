import { expect, test, type Locator, type Page } from "@playwright/test";
import { open, savedPlan, setState } from "./helpers.ts";

const news = (page: Page): Locator => page.getByRole("region", { name: "What happened" });
const start = (page: Page): Promise<void> =>
  page.getByRole("button", { name: "What happened", exact: true }).click();
const rows = (page: Page, name: string): Locator => news(page).locator("li", { hasText: name });

test("what happened while one was away, and where", async ({ page }) => {
  const errors = await open(page);
  await start(page);
  await expect(news(page).getByText(/You were away from .+ to /)).toBeVisible();
  // Ben came home meanwhile, and Mia left. The own way home is the end of it.
  await expect(rows(page, "Ben")).toContainText("Came home");
  await expect(rows(page, "Mia")).toContainText("Left");
  await expect(rows(page, "Kitchen window")).toContainText("Opened");
  await expect(rows(page, "Front door lock").nth(1)).toContainText("Unlocked for 3 min");

  await news(page)
    .getByRole("button", { name: /^Kitchen window/ })
    .click();
  await expect(page.locator(".pin")).toHaveCount(1);

  await news(page).getByRole("button", { name: "Last 24 hours" }).click();
  await expect(news(page).getByText(/You were away/)).toHaveCount(0);
  await expect(rows(page, "Kitchen window")).toContainText("Opened, and still open");
  await news(page).getByRole("button", { name: "Close" }).click();
  await expect(news(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("weak batteries, and devices that cannot be reached", async ({ page }) => {
  await open(page);
  await start(page);
  const trouble = news(page).locator(".trouble li");
  await expect(trouble.filter({ hasText: "Front door" })).toContainText("Battery 8 %");
  await expect(trouble.filter({ hasText: "Hall motion" })).toContainText("Battery 17 %");
  await expect(trouble.filter({ hasText: "Terrace door" })).toHaveCount(0);
  await expect(trouble.filter({ hasText: "Utility room light" })).toContainText(
    "Cannot be reached",
  );
  const before = await trouble.count();
  await setState(page, "switch.washing_machine", "unavailable");
  await expect(trouble).toHaveCount(before + 1);
});

test("somebody without a person sees the last day, and only what is for them", async ({ page }) => {
  await open(page, "page=panel&user=visitor");
  await start(page);
  await expect(news(page).getByRole("button", { name: "Last 24 hours" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(rows(page, "Ben").first()).toBeVisible();
  await news(page).getByRole("button", { name: "While I was away" }).click();
  await expect(news(page).getByText(/does not know which person you are/)).toBeVisible();

  await page.evaluate(() => {
    const { backend } = window.demo.home;
    const { summary, plan } = backend.current()[0]!;
    backend.put(summary.id, { ...plan, rights: { ...plan.rights, buttons: { news: ["demo"] } } });
  });
  await expect(page.getByRole("button", { name: "What happened", exact: true })).toHaveCount(0);
  await expect(news(page)).toHaveCount(0);
});

test("a card can go without the button", async ({ page }) => {
  await open(page);
  await page.locator("exo-floor-planner-card").evaluate((element) => {
    (element as unknown as { setConfig(config: object): void }).setConfig({
      type: "custom:exo-floor-planner-card",
      show_news: false,
    });
  });
  await expect(page.getByRole("button", { name: "Where is…?", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "What happened", exact: true })).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true });

  test("the buttons stay in one row, and one small card is on the plan", async ({ page }) => {
    const errors = await open(page, "page=panel");
    const chips = page.locator(".chips");
    await expect(chips).toBeVisible();
    expect((await chips.boundingBox())!.height).toBeLessThan(80);
    const last = page.getByRole("button", { name: "What happened", exact: true });
    await last.scrollIntoViewIfNeeded();
    const box = (await last.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);

    const cards = page.locator("exo-floor-planner-players section");
    await expect(cards).toHaveCount(1);
    expect((await cards.first().boundingBox())!.height).toBeLessThan(70);
    await expect(cards.first().getByRole("button", { name: "Pause" })).toBeVisible();
    await expect(cards.first().getByRole("slider")).toHaveCount(0);

    const edit = page.getByRole("button", { name: "Edit" });
    expect((await edit.boundingBox())!.width).toBeLessThan(50);
    await last.click();
    const side = (await news(page).boundingBox())!;
    expect(side.y).toBeGreaterThan(200);
    expect((await savedPlan(page)).floors.length).toBeGreaterThan(1);
    expect(errors).toEqual([]);
  });
});
