import { expect, test, type Page } from "@playwright/test";
import { open, setState } from "./helpers.ts";

const configure = (page: Page, config: object): Promise<void> =>
  page.locator("exo-floor-planner-card").evaluate((card, c) => {
    (card as unknown as { setConfig(config: object): void }).setConfig({
      type: "custom:exo-floor-planner-card",
      ...c,
    });
  }, config);
const night = (page: Page) => page.locator("ha-card .night");
const frame = (page: Page) => page.locator("exo-floor-planner-card ha-card");
const wayOut = (page: Page) => page.getByRole("button", { name: "Leave full screen" });
const lamp = (page: Page) => page.getByRole("button", { name: /^Kitchen ceiling/ });
const MINUTE = 61_000;

/** How dark the plan is at the end, 0 to 1. */
const darkness = (page: Page): Promise<number> =>
  night(page).evaluate((e) => Number(getComputedStyle(e).opacity));

test("at night the plan is darker, and the first touch only makes it bright", async ({ page }) => {
  await page.clock.install();
  const errors = await open(page);
  await configure(page, { kiosk: true, night_dimming: 80 });
  await setState(page, "sun.sun", "above_horizon", { elevation: 30, azimuth: 180 });
  await page.clock.runFor(MINUTE);
  await expect(night(page)).not.toHaveClass(/dark/);
  await setState(page, "sun.sun", "below_horizon", { elevation: -20, azimuth: 300 });
  await page.clock.runFor(6_000);
  await expect(night(page)).toHaveClass(/dark/);
  await expect.poll(() => darkness(page)).toBeCloseTo(0.8);

  const before = await lamp(page).getAttribute("aria-label");
  const box = (await lamp(page).boundingBox())!;
  const tap = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await tap();
  await expect(night(page)).not.toHaveClass(/dark/);
  expect(await lamp(page).getAttribute("aria-label")).toBe(before);
  await page.clock.runFor(1_000);
  await tap();
  await expect(lamp(page)).not.toHaveAttribute("aria-label", before!);
  await page.clock.runFor(MINUTE);
  await expect(night(page)).toHaveClass(/dark/);
  expect(errors).toEqual([]);
});

test("between two times, and always bright when something is wrong", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 4, 5, 21, 50) });
  await open(page);
  await configure(page, {
    kiosk: true,
    night_dimming: 60,
    night_from: "22:00",
    night_to: "06:00",
  });
  await page.clock.runFor(2 * MINUTE);
  await expect(night(page)).not.toHaveClass(/dark/);
  await page.clock.runFor(10 * MINUTE);
  await expect(night(page)).toHaveClass(/dark/);
  await setState(page, "alarm_control_panel.alarmo", "triggered", {});
  await expect(night(page)).not.toHaveClass(/dark/);
  await setState(page, "alarm_control_panel.alarmo", "disarmed", {});
  await page.clock.runFor(6_000);
  await expect(night(page)).toHaveClass(/dark/);
  await setState(page, "binary_sensor.attic_smoke", "on", { device_class: "smoke" });
  await expect(night(page)).not.toHaveClass(/dark/);
});

test("in full screen, the plan fills the window, and there is a way out", async ({ page }) => {
  await page.clock.install();
  const errors = await open(page);
  await configure(page, { kiosk: true, full_screen: true });
  const { width, height } = page.viewportSize()!;
  await expect.poll(() => frame(page).boundingBox()).toMatchObject({ x: 0, y: 0, width, height });
  await expect(wayOut(page)).toHaveCount(0);
  await page.getByRole("tab", { name: "Attic" }).click();
  await expect(wayOut(page)).toBeVisible();
  await page.clock.runFor(9_000);
  await expect(wayOut(page)).toHaveCount(0);
  await page.getByRole("tab", { name: "Ground floor" }).click();
  await wayOut(page).click();
  await expect(frame(page)).not.toHaveClass(/full/);
  // After a while without a touch, it is a tablet on the wall again.
  await page.clock.runFor(2 * MINUTE);
  await expect(frame(page)).toHaveClass(/full/);
  // Somebody who changes the dashboard has to see the dashboard.
  await page.locator("exo-floor-planner-card").evaluate((card) => {
    (card as unknown as { preview: boolean }).preview = true;
  });
  await expect(frame(page)).not.toHaveClass(/full/);
  expect(errors).toEqual([]);
});

test("without kiosk mode, nothing is dark or in full screen", async ({ page }) => {
  await open(page);
  await configure(page, { full_screen: true, night_dimming: 80 });
  await expect(frame(page)).not.toHaveClass(/full/);
  await expect(night(page)).toHaveCount(0);
});

test("wrong times get a clear message", async ({ page }) => {
  await open(page);
  for (const [config, message] of [
    [{ night_dimming: 100 }, '"night_dimming" must be a number from 0 to 95'],
    [{ night_from: "22:00" }, "only work together"],
    [{ night_from: "22:00", night_to: "late" }, "must be times"],
  ] as const) {
    await expect(configure(page, config)).rejects.toThrow(message);
  }
});
