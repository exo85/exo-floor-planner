import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { Editor, open, setState } from "./helpers.ts";

const chip = (page: Page): Locator => page.getByRole("button", { name: /^People and rooms/ });
const panel = (page: Page): Locator => page.locator("exo-floor-planner-people");
const layer = (page: Page): Locator => page.locator("exo-floor-planner-people-layer");
const room = (page: Page, name: string): Locator =>
  panel(page).locator(".rooms > li").filter({ hasText: name });

const configure = (page: Page, config: object): Promise<void> =>
  page.locator("exo-floor-planner-card").evaluate(
    (element, more) =>
      (element as unknown as { setConfig(config: object): void }).setConfig({
        type: "custom:exo-floor-planner-card",
        ...more,
      }),
    config,
  );

const inside = async (small: Locator, large: Locator): Promise<boolean> => {
  const a = (await small.boundingBox())!;
  const b = (await large.boundingBox())!;
  const [x, y] = [a.x + a.width / 2, a.y + a.height / 2];
  return x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height;
};

test("people are in their rooms, and move with them", async ({ page }) => {
  const errors = await open(page);
  await expect(chip(page)).toContainText("2");
  await expect(layer(page)).toHaveCount(0);

  await chip(page).click();
  const ben = layer(page).getByRole("img", { name: "Ben: Study" });
  await expect(layer(page).getByRole("img", { name: "Anna: Living room" })).toBeVisible();
  await expect(ben).toBeVisible();
  // At school, so not in the house.
  await expect(layer(page).getByRole("img", { name: /^Mia/ })).toHaveCount(0);
  await expect(panel(page)).toContainText("At: School");

  // In the hall, a sensor notices somebody, and nobody knows who.
  await expect(layer(page).getByRole("img", { name: "Hall: Somebody is there" })).toBeVisible();
  const areas = layer(page).locator("path[data-used]");
  await expect(areas).toHaveCount(3);

  await setState(page, "sensor.ben_phone_area", "kitchen", {});
  const inKitchen = layer(page).getByRole("img", { name: "Ben: Kitchen" });
  await expect(inKitchen).toBeVisible();
  const kitchen = page.locator("[data-room]", { hasText: "Kitchen" });
  await expect
    .poll(async () => {
      const a = (await inKitchen.boundingBox())!;
      const b = (await kitchen.boundingBox())!;
      return Math.hypot(a.x - b.x, a.y - b.y);
    })
    .toBeLessThan(150);

  // Nobody guesses where somebody is.
  await setState(page, "sensor.ben_phone_area", "unavailable", {});
  await expect(inKitchen).toHaveCount(0);
  await expect(panel(page)).toContainText("At home, room not known");
  await setState(page, "person.ben", "unavailable", {});
  await expect(panel(page).locator(".people li", { hasText: "Ben" })).toContainText(/unavailable/i);
  await expect(chip(page)).toContainText("1");

  await chip(page).click();
  await expect(layer(page)).toHaveCount(0);
  await expect(panel(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("rooms show the last movement and the last 24 hours", async ({ page }) => {
  const errors = await open(page);
  await chip(page).click();
  const names = panel(page).locator(".rooms .line > span");
  await expect(names).toHaveText([
    /Living room|Hall|Study/,
    /Living room|Hall|Study/,
    /Living room|Hall|Study/,
    "Kitchen",
    "Bathroom",
    "Bedroom",
    "Landing",
  ]);
  await expect(room(page, "Kitchen")).toContainText("26 min. ago");
  await expect(room(page, "Kitchen").locator(".bar .on")).toHaveCount(7);
  await expect(room(page, "Landing")).toContainText("Not in 24 hours");

  await room(page, "Kitchen").getByRole("button").first().click();
  await expect(room(page, "Kitchen").locator(".visits li")).toHaveCount(7);
  await expect(room(page, "Kitchen").getByRole("button", { name: /Kitchen motion/ })).toBeVisible();

  await setState(page, "binary_sensor.kitchen_motion", "on", { device_class: "motion" });
  await expect(room(page, "Kitchen")).toContainText("Somebody is there");
  await expect(room(page, "Kitchen").locator(".visits li").first()).toContainText("until now");
  await setState(page, "binary_sensor.kitchen_motion", "off", { device_class: "motion" });
  await expect(room(page, "Kitchen").locator(".line")).toContainText("now");
  await setState(page, "binary_sensor.kitchen_motion", "unavailable", { device_class: "motion" });
  await expect(room(page, "Kitchen")).toContainText("No answer");
  await expect(room(page, "Kitchen").locator(".bar .silent")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("another floor says who is there, and a tap on a mark shows its room", async ({ page }) => {
  const errors = await open(page);
  await chip(page).click();
  await setState(page, "sensor.anna_phone_area", "Bedroom", {});
  const upstairs = page.getByRole("tab", { name: /First floor/ });
  await expect(upstairs.locator(".floor-mark")).toHaveText("1");
  await panel(page).getByRole("button", { name: /^Anna/ }).click();
  await expect(upstairs).toHaveAttribute("aria-selected", "true");
  await expect(layer(page).getByRole("img", { name: "Anna: Bedroom" })).toBeVisible();

  await page.getByRole("tab", { name: /Ground floor/ }).click();
  await layer(page).getByRole("img", { name: "Hall: Somebody is there" }).click({ force: true });
  await expect(room(page, "Hall").getByRole("button").first()).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  expect(errors).toEqual([]);
});

test("in 3D, people are in their rooms too", async ({ page }) => {
  const errors = await open(page);
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(page.locator("exo-floor-planner-view-3d")).toBeVisible();
  await chip(page).click();
  const anna = layer(page).getByRole("img", { name: "Anna: Living room" });
  await expect(anna).toBeVisible();
  const before = (await anna.boundingBox())!;
  const view = (await page.locator("exo-floor-planner-view-3d").boundingBox())!;
  await page.mouse.move(view.x + 40, view.y + view.height - 60);
  await page.mouse.down();
  await page.mouse.move(view.x + 200, view.y + view.height - 60, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () => Math.abs((await anna.boundingBox())!.x - before.x))
    .toBeGreaterThan(10);
  expect(await inside(anna, page.locator("exo-floor-planner-view-3d"))).toBe(true);
  expect(errors).toEqual([]);
});

test("a card can always show people, or never", async ({ page }) => {
  const errors = await open(page, "card");
  await configure(page, { people: "always" });
  await expect(layer(page).getByRole("img", { name: "Anna: Living room" })).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await chip(page).click();
  await expect(panel(page)).toBeVisible();
  await panel(page).getByRole("button", { name: "Close people and rooms" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(layer(page)).toHaveCount(1);
  await configure(page, { people: "hidden" });
  await expect(chip(page)).toHaveCount(0);
  await expect(layer(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("in the editor, people get a colour, a picture and a sensor", async ({ page }) => {
  const errors = await open(page);
  const editor = new Editor(page);
  await editor.start();
  const aside = page.locator("aside.inspector, aside").last();
  await aside.getByText("People", { exact: true }).click();
  const anna = aside.getByRole("region", { name: "Anna" });
  await expect(anna).toContainText("By itself: Anna phone area");
  await anna.getByLabel("Picture").selectOption({ label: "Woman" });
  await aside.getByRole("region", { name: "Ben" }).getByLabel("Show on the plan").uncheck();
  await aside.getByRole("button", { name: "Add a pet or somebody else" }).click();
  await page.locator("exo-floor-planner-entity-list .option", { hasText: "Rocky" }).click();
  const rocky = aside.getByRole("region", { name: "Rocky" });
  await rocky.getByLabel("Picture").selectOption({ label: "Dog" });
  const saved = await editor.save();
  const usual = { room_entity: null, color: null, icon: null, hidden: false };
  expect(saved.people).toEqual([
    { ...usual, entity: "person.anna", icon: "woman" },
    { ...usual, entity: "person.ben", hidden: true },
    { ...usual, entity: "device_tracker.rocky", icon: "dog" },
  ]);
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  const { defaultBrowserType: _, ...phone } = devices["iPhone 15"];
  test.use(phone);

  test("the plan stays visible above the window, and nothing is cut off", async ({ page }) => {
    await open(page);
    await chip(page).tap();
    await expect(panel(page)).toBeVisible();
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(wide).toBe(0);
    const plan = (await page.locator("exo-floor-planner-view-2d").boundingBox())!;
    expect(plan.height).toBeGreaterThan(200);
    for (const button of await panel(page).getByRole("button").all()) {
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    }
  });
});
