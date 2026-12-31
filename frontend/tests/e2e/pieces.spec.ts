import { expect, test, type Locator, type Page } from "@playwright/test";
import { calls, device, Editor, middleOf, onPlan, open, setState, silence } from "./helpers.ts";

const LAMP = "light.reading_lamp";
/** The lamp itself. */
const lamp = (page: Page): Locator =>
  page.locator("[data-piece]").and(page.getByRole("button", { name: /^Reading lamp, / }));
const lampCalls = async (page: Page): Promise<unknown[]> =>
  (await calls(page)).filter((c) => JSON.stringify(c).includes(LAMP));
const tap = async (page: Page): Promise<void> => {
  const { x, y } = await middleOf(lamp(page));
  await page.mouse.click(x, y);
};

for (const view of ["2d", "3d"]) {
  test(`a tap on a lamp of the furniture switches its light in ${view}`, async ({ page }) => {
    const errors = await open(page);
    await silence(page);
    if (view === "3d") {
      await page.getByRole("button", { name: "Show in 3D", exact: true }).click();
      await expect(page.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
      await page.waitForTimeout(1500);
    }
    await expect(lamp(page)).toHaveAttribute("aria-label", "Reading lamp, On");
    await expect(page.locator("[data-device]", { hasText: "Reading lamp" })).toHaveCount(0);

    await tap(page);
    await expect(lamp(page)).toHaveAttribute("aria-label", "Reading lamp, Off");
    await expect(page.locator("exo-floor-planner-room-panel")).toHaveCount(0);
    await page.waitForTimeout(400);
    await tap(page);
    await expect(lamp(page)).toHaveAttribute("aria-label", "Reading lamp, On");
    expect(await lampCalls(page)).toHaveLength(2);
    expect(errors).toEqual([]);
  });
}

test("the lamp glows and shines on the floor only while it is on", async ({ page }) => {
  await open(page);
  const glow = page.locator(".piece-glows > g");
  await expect(lamp(page)).toBeVisible();
  const before = await glow.count();
  const light = page.locator(".glows path");
  const lit = await light.count();
  await setState(page, LAMP, "off");
  await expect(glow).toHaveCount(before - 1);
  await expect(light).toHaveCount(lit - 1);
});

test("the keyboard reaches the lamp, and holding it opens its window", async ({ page }) => {
  await open(page);
  await silence(page);
  await lamp(page).focus();
  await page.keyboard.press("Enter");
  await expect(lamp(page)).toHaveAttribute("aria-label", "Reading lamp, Off");

  const { x, y } = await middleOf(lamp(page));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(page.getByRole("dialog")).toContainText("Reading lamp");
  await page.mouse.up();
  expect(await lampCalls(page)).toHaveLength(1);
});

test("a lamp that can not be reached says so and is not shown as off", async ({ page }) => {
  await open(page);
  await setState(page, LAMP, "unavailable");
  await expect(lamp(page)).toHaveAttribute("aria-label", "Reading lamp, Unavailable");
  await expect(lamp(page).locator("b")).toBeVisible();
});

test("next to the lamp is still the room", async ({ page }) => {
  await open(page);
  await silence(page);
  const [x, y] = await onPlan(page, 4.15, 0.9);
  await page.mouse.click(x, y);
  await page.waitForTimeout(500);
  expect(await lampCalls(page)).toHaveLength(0);
});

test("in the editor, the light is the first thing of a lamp, and its icon can go", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const inspector = page.getByRole("complementary", { name: "Properties" });
  const icon = device(page, /^Living room ceiling, /);
  await expect(icon).toBeVisible();

  await editor.tap(4.15, 2.35);
  await expect(inspector.getByRole("heading", { name: "Floor lamp" })).toBeVisible();
  await expect(inspector.locator(".field").first()).toContainText("Linked light");
  await expect(inspector).toContainText("Tapping this item switches “Reading lamp”.");

  await inspector.getByRole("button", { name: "Reading lamp", exact: true }).click();
  const options = page.locator("exo-floor-planner-entity-list .option");
  await expect(options.first()).toBeVisible();
  // Nothing that one can not switch, such as the temperature of the room.
  await expect(options.filter({ hasText: "temperature" })).toHaveCount(0);
  await options.filter({ hasText: "Living room ceiling" }).click();
  await expect(inspector).toContainText("It also has its own icon on the plan.");
  await inspector.getByRole("button", { name: "Hide the icon" }).click();
  await expect(inspector).not.toContainText("It also has its own icon on the plan.");
  await expect(inspector.getByRole("button", { name: "Show the icon" })).toBeVisible();
  // Only faint, but one can still select it.
  await expect(icon).toHaveCSS("opacity", "0.4");

  const plan = await editor.save();
  const [floor] = plan.floors;
  expect(floor!.furniture.find((f) => f.type === "floor_lamp")!.entity).toBe(
    "light.living_room_ceiling",
  );
  expect(floor!.devices.find((d) => d.entity_id === "light.living_room_ceiling")!.display).toBe(
    "hidden",
  );
  expect(errors).toEqual([]);
});

test("in the editor one sets how bright a lamp is on the plan, and sees it at once", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const inspector = page.getByRole("complementary", { name: "Properties" });
  const slider = inspector.getByRole("slider", { name: "Light effect strength" });
  const middle = page.locator(".glows stop").first();

  // Lamps are off in the editor, until one is selected.
  await expect(page.locator(".glows path")).toHaveCount(0);
  await editor.tap(4.15, 2.35);
  await expect(page.locator(".glows path")).toHaveCount(1);
  await expect(slider).toHaveAttribute("aria-valuetext", "100 %");
  const usual = Number(await middle.getAttribute("stop-opacity"));

  await slider.focus();
  await page.keyboard.press("Home");
  await expect(slider).toHaveAttribute("aria-valuetext", "5 %");
  expect(Number(await middle.getAttribute("stop-opacity"))).toBeLessThan(usual / 5);
  await page.keyboard.press("End");
  await expect(slider).toHaveAttribute("aria-valuetext", "400 %");
  let plan = await editor.save();
  expect(plan.floors[0]!.furniture.find((f) => f.type === "floor_lamp")!.light).toBe(400);
  await inspector.getByRole("button", { name: "Reset" }).click();
  await expect(slider).toHaveAttribute("aria-valuetext", "100 %");

  // The same for a light with an icon.
  const icon = device(page, /^Living room ceiling, /);
  const { x, y } = await middleOf(icon);
  await page.mouse.click(x, y);
  await expect(inspector.getByRole("heading", { name: "Living room ceiling" })).toBeVisible();
  await expect(page.locator(".glows path")).toHaveCount(1);
  await slider.focus();
  await page.keyboard.press("Home");
  plan = await editor.save();
  const { devices, furniture } = plan.floors[0]!;
  expect(devices.find((d) => d.entity_id === "light.living_room_ceiling")!.light).toBe(5);
  expect(furniture.find((f) => f.type === "floor_lamp")!.light).toBeNull();
  expect(errors).toEqual([]);
});

test("all lamps are in groups of their own, and a new one shines once it has a light", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await editor.tool("Furniture");
  for (const [group, lamps] of [
    ["Outdoor lights", ["Lamp post", "Deck lights"]],
    ["Lamps", ["Floor lamp", "LED strip", "Ring pendant"]],
  ] as const) {
    await page.getByRole("button", { name: group, exact: true }).click();
    for (const name of lamps) {
      await expect(
        page.locator(".pieces").getByRole("button", { name, exact: true }),
      ).toBeVisible();
    }
  }
  await page.locator(".pieces").getByRole("button", { name: "Ring pendant", exact: true }).click();
  await editor.tap(2.2, 1.6);
  const inspector = page.getByRole("complementary", { name: "Properties" });
  await expect(inspector.getByRole("heading", { name: "Ring pendant" })).toBeVisible();
  await expect(page.locator(".glows path")).toHaveCount(0);
  await inspector.locator(".chooser").first().click();
  await page
    .locator("exo-floor-planner-entity-list .option")
    .filter({ hasText: "Reading lamp" })
    .click();
  // The floor lamp has the same light, so both shine.
  await expect(page.locator(".glows path")).toHaveCount(2);
  await expect(page.locator(".piece-glows > g")).toHaveCount(2);
  expect(errors).toEqual([]);
});
