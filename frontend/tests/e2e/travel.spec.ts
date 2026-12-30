import { expect, test, type Page } from "@playwright/test";
import { Editor, open, setState } from "./helpers.ts";

const tag = (page: Page, text: string | RegExp) => page.locator(".device.notes", { hasText: text });
const view3d = (page: Page) => page.locator("exo-floor-planner-view-3d");

interface Scene {
  frames: number;
  models: {
    model: { travellers: { piece: { type: string }; pose: { at: [number, number] } | null }[] };
  }[];
}
/** Where a robot or a car is in 3D. Null: it is not there. */
const poseOf = (page: Page, type: string): Promise<[number, number] | null | undefined> =>
  view3d(page).evaluate((view, wanted) => {
    const { scene } = view as unknown as { scene?: Scene };
    const found = scene?.models[0]?.model.travellers.find((t) => t.piece.type === wanted);
    return found && (found.pose?.at ?? null);
  }, type);
const frames = (page: Page): Promise<number> =>
  view3d(page).evaluate((v) => (v as unknown as { scene?: Scene }).scene?.frames ?? 0);
const isInKitchen = ([x, y]: readonly number[]): boolean => x! > 6 && x! < 11 && y! > 0 && y! < 4;

test("the robot vacuum drives through the room that its sensor names", async ({ page }) => {
  const errors = await open(page, "page=panel");
  const robot = page.locator("[data-robot]");
  await expect(robot).toHaveCount(0);
  await setState(page, "vacuum.robot_vacuum", "cleaning", { battery_level: 80 });
  await expect(tag(page, "Cleaning: Kitchen")).toContainText("80 %");
  const place = async (): Promise<number[]> =>
    (await robot.getAttribute("transform"))!.match(/-?[\d.]+/g)!.map(Number);
  const before = await place();
  expect(isInKitchen(before)).toBe(true);
  await expect.poll(async () => (await place()).join()).not.toBe(before.join());

  await setState(page, "vacuum.robot_vacuum", "error", { battery_level: 80 });
  await expect(tag(page, "Needs help: Kitchen")).toHaveCount(1);
  const stuck = await place();
  await page.waitForTimeout(400);
  expect(await place()).toEqual(stuck);

  await setState(page, "sensor.robot_vacuum_room", "Attic", {});
  await expect(robot).toHaveCount(0);
  await setState(page, "vacuum.robot_vacuum", "docked", { battery_level: 100 });
  await expect(tag(page, "Kitchen")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("it drives in 3D as well, and the plan rests when it is back", async ({ page }) => {
  const errors = await open(page, "page=panel");
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect.poll(() => poseOf(page, "vacuum_dock")).toBeTruthy();
  const home = await poseOf(page, "vacuum_dock");
  await setState(page, "vacuum.robot_vacuum", "cleaning", { battery_level: 80 });
  await expect.poll(async () => isInKitchen((await poseOf(page, "vacuum_dock"))!)).toBe(true);
  const before = await poseOf(page, "vacuum_dock");
  await expect.poll(() => poseOf(page, "vacuum_dock")).not.toEqual(before);
  await setState(page, "vacuum.robot_vacuum", "docked", { battery_level: 100 });
  await expect.poll(() => poseOf(page, "vacuum_dock")).toEqual(home);
  await expect
    .poll(async () => {
      const count = await frames(page);
      await page.waitForTimeout(400);
      return (await frames(page)) - count;
    })
    .toBe(0);
  expect(errors).toEqual([]);
});

test("nothing drives for somebody who does not like motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "page=panel");
  await setState(page, "vacuum.robot_vacuum", "cleaning", { battery_level: 80 });
  const robot = page.locator("[data-robot]");
  const before = await robot.getAttribute("transform");
  await page.waitForTimeout(400);
  expect(await robot.getAttribute("transform")).toBe(before);
});

test("the car is gone while it is away, and says how full it is", async ({ page }) => {
  const errors = await open(page, "page=panel");
  await expect(tag(page, "72 %")).toHaveCount(1);
  await setState(page, "binary_sensor.car_charging", "on", {});
  await expect(page.locator('[data-note="charging"]')).toHaveCount(1);
  await setState(page, "binary_sensor.car_at_home", "off", {});
  await expect(tag(page, "Away")).toContainText("72 %");
  await expect(page.locator("g.away")).toHaveCount(1);
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect.poll(() => poseOf(page, "car")).toBeNull();
  await setState(page, "binary_sensor.car_at_home", "on", {});
  await expect.poll(() => poseOf(page, "car")).toBeTruthy();
  await tag(page, "72 %").click();
  await expect(page.getByRole("dialog")).toContainText("Car battery");
  expect(errors).toEqual([]);
});

test("one chooses in the editor how the plan knows where the car is", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Furniture");
  await page.getByPlaceholder("Search furniture").fill("suv");
  await page.locator(".piece, button", { hasText: /suv/i }).first().click();
  await editor.tap(3, 2);
  const choose = (label: string) =>
    page.locator(".field", { hasText: label }).getByRole("button", { name: "Choose" });
  await choose("Whether it is here").click();
  await page.getByPlaceholder("Search devices").last().fill("car at");
  await page.getByRole("button", { name: /Car at home/ }).click();
  await choose("Battery").click();
  await page.getByPlaceholder("Search devices").last().fill("car battery");
  await page.getByRole("button", { name: /Car battery/ }).click();
  await expect(page.getByText("Now on the plan: 72 %")).toBeVisible();
  const plan = await editor.save();
  expect(plan.floors[0]!.furniture[0]!.travel).toEqual({
    place: "binary_sensor.car_at_home",
    battery: "sensor.car_battery",
    charging: null,
  });
  expect(errors).toEqual([]);
});
