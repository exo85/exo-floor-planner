import { expect, test, type Locator, type Page } from "@playwright/test";
import { Editor, open, setState } from "./helpers.ts";

const LAMP = "light.reading_lamp";
const mark = (page: Page): Locator => page.locator("[data-mark]").first();
const boxOf = async (at: Locator): Promise<{ x: number; y: number; w: number; h: number }> => {
  const { x, y, width, height } = (await at.boundingBox())!;
  return { x, y, w: width, h: height };
};

for (const view of ["2d", "3d"]) {
  test(`a line around a lamp shows where one can tap, also in ${view}`, async ({ page }) => {
    const errors = await open(page);
    if (view === "3d") {
      await page.getByRole("button", { name: "Show in 3D", exact: true }).click();
      await expect(page.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
      await page.waitForTimeout(1500);
    }
    // The lamp in the living room and the one at the path.
    await expect(page.locator("[data-mark]")).toHaveCount(2);
    await expect(mark(page)).toHaveClass("outline on");
    const button = await boxOf(page.locator("[data-piece]").first());
    const line = await boxOf(mark(page).locator(".line"));
    expect(Math.abs(line.x + line.w / 2 - button.x - button.w / 2)).toBeLessThan(6);
    expect(Math.abs(line.y + line.h / 2 - button.y - button.h / 2)).toBeLessThan(6);
    expect(line.w).toBeGreaterThan(17);
    await setState(page, LAMP, "off");
    await expect(mark(page)).toHaveClass("outline");
    expect(errors).toEqual([]);
  });
}

test("one chooses for the home and for one piece how it stands out, and sees it at once", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const side = page.getByRole("complementary", { name: "Properties" });
  const look = side.getByRole("combobox", { name: "How it stands out" });
  await expect(page.locator(".outline[data-mark]")).toHaveCount(2);

  await look.selectOption({ label: "Soft glow" });
  await expect(page.locator(".glow[data-mark]")).toHaveCount(2);

  await editor.tap(4.15, 2.35);
  await expect(look.locator("option:checked")).toHaveText(
    "As in the settings of the home: Soft glow",
  );
  await look.selectOption({ label: "Small dot" });
  await expect(page.locator(".dot[data-mark]")).toHaveCount(1);
  await expect(page.locator(".glow[data-mark]")).toHaveCount(1);
  let plan = await editor.save();
  expect(plan.piece_mark).toBe("glow");
  const lamp = (): unknown => plan.floors[0]!.furniture.find((f) => f.type === "floor_lamp");
  expect(lamp()).toMatchObject({ mark: "dot", mark_color: null });

  await look.selectOption({ label: "Not at all" });
  await expect(page.locator("[data-mark]")).toHaveCount(1);
  plan = await editor.save();
  expect(lamp()).toMatchObject({ mark: "none" });
  expect(errors).toEqual([]);
});
