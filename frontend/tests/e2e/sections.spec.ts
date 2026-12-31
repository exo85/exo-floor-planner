import { expect, test, type Locator, type Page } from "@playwright/test";
import { Editor } from "./helpers.ts";

const side = (page: Page): Locator => page.getByRole("complementary", { name: "Properties" });
const box = (page: Page, title: string): Locator =>
  side(page).locator("details.section", {
    has: page.getByRole("heading", { name: title, exact: true }),
  });
const head = (page: Page, title: string): Locator => box(page, title).locator("summary").first();
/** The boxes as somebody sees them who opens the editor for the first time. */
async function start(page: Page): Promise<Editor> {
  await page.goto("/?nobar&page=panel");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = new Editor(page);
  await expect(editor.canvas).toBeVisible();
  return editor;
}
const COUNTER = [9.95, 0.6] as const;

test("the settings of a piece are in boxes, and only the first one is open", async ({ page }) => {
  const editor = await start(page);
  await editor.tap(...COUNTER);
  await expect(
    side(page).getByRole("heading", { name: "Kitchen counter", exact: true }),
  ).toBeVisible();
  await expect(side(page).getByLabel("Width")).toBeVisible();
  for (const title of ["Colours", "Doors and drawers", "Door sensors", "Linked device"]) {
    await expect(head(page, title)).toBeVisible();
    await expect(box(page, title)).not.toHaveAttribute("open");
  }
  // All of it without scrolling.
  await expect(head(page, "Linked device")).toBeInViewport();
});

test("a box stays open for the next piece, and after a new start", async ({ page }) => {
  let editor = await start(page);
  await editor.tap(...COUNTER);
  await head(page, "Colours").click();
  await expect(side(page).getByRole("group", { name: "Top" })).toBeVisible();
  await head(page, "Size and position").click();
  await expect(side(page).getByLabel("Width")).toBeHidden();
  // Closed, it says the most important thing.
  await expect(head(page, "Size and position")).toContainText("0.5 × 0.62 × 0.9 m");

  await editor.tap(10.5, 0.6);
  await expect(side(page).getByRole("heading", { name: "Fridge" })).toBeVisible();
  await expect(box(page, "Colours")).toHaveAttribute("open");
  await expect(box(page, "Size and position")).not.toHaveAttribute("open");

  editor = await start(page);
  await editor.tap(...COUNTER);
  await expect(box(page, "Colours")).toHaveAttribute("open");
  await expect(box(page, "Size and position")).not.toHaveAttribute("open");
});

test("one button opens and closes all boxes, also with the keyboard", async ({ page }) => {
  const editor = await start(page);
  await editor.tap(...COUNTER);
  const all = side(page).getByRole("button", { name: "Open or close everything" });
  const closed = side(page).locator("details.section:not([open])");
  await all.click();
  await expect(closed).toHaveCount(0);
  await all.click();
  await expect(side(page).locator("details.section[open]")).toHaveCount(0);
  await head(page, "Colours").focus();
  await page.keyboard.press("Enter");
  await expect(box(page, "Colours")).toHaveAttribute("open");
});

test("a box also stays open where the browser stores nothing", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  const editor = await start(page);
  await editor.tap(...COUNTER);
  await head(page, "Colours").click();
  await side(page).getByLabel("Rotation").fill("45");
  await side(page).getByLabel("Rotation").press("Enter");
  await expect(side(page).getByLabel("Rotation")).toHaveValue("45");
  await expect(box(page, "Colours")).toHaveAttribute("open");
});

test("the home has its own boxes below the floor", async ({ page }) => {
  await start(page);
  for (const title of ["Name and height", "House exterior", "Theme", "Alarm and alerts"]) {
    await expect(head(page, title)).toBeVisible();
  }
  await expect(head(page, "Theme")).toContainText("Standard");
  await head(page, "People").click();
  await expect(
    side(page).getByRole("button", { name: "Add a pet or another person" }),
  ).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 412, height: 839 }, hasTouch: true });

  test("nothing is wider than the panel, and every box is large enough for a finger", async ({
    page,
  }) => {
    const editor = await start(page);
    await editor.tap(...COUNTER);
    const all = side(page).getByRole("button", { name: "Open or close everything" });
    await all.click();
    const width = await side(page).evaluate((e) => e.scrollWidth - e.clientWidth);
    expect(width).toBeLessThanOrEqual(0);
    for (const summary of await side(page).locator("details.section > summary").all()) {
      expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  });
});
