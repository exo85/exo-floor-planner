import { devices, expect, test, type Page } from "@playwright/test";
import type { Camera } from "../../src/core/camera.ts";
import { cameraAxes } from "../../src/core/camera.ts";
import type { ExoView3d } from "../../src/view3d/exo-floor-planner-view-3d.ts";
import { open, setState } from "./helpers.ts";

const view = (page: Page) => page.locator("exo-floor-planner-view-3d");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const camera = (page: Page): Promise<Camera> => view(page).evaluate((v) => (v as ExoView3d).camera);
const eye = async (page: Page) => cameraAxes(await camera(page)).eye;
const frames = (page: Page): Promise<number> =>
  view(page).evaluate((v) => (v as ExoView3d).scene?.frames ?? 0);

async function rests(page: Page): Promise<number> {
  let last = -1;
  await expect
    .poll(
      async () => {
        const now = await frames(page);
        const still = now > 0 && now === last;
        last = now;
        return still;
      },
      { intervals: [250], timeout: 15_000 },
    )
    .toBe(true);
  return last;
}

async function goInside(page: Page): Promise<string[]> {
  const errors = await open(page);
  await button(page, "Show in 3D").click();
  await rests(page);
  await button(page, "Walk through the house").click();
  await rests(page);
  return errors;
}

test("one stands in the house, walks, turns and leaves again", async ({ page }) => {
  const errors = await goInside(page);
  const start = await eye(page);
  expect(start[2]).toBeCloseTo(1.6);
  expect((await camera(page)).polar).toBeGreaterThan(80);

  // A key that stays down.
  await page.keyboard.down("ArrowUp");
  await expect
    .poll(async () => {
      const [x, y] = await eye(page);
      return Math.hypot(x - start[0], y - start[1]);
    })
    .toBeGreaterThan(0.3);
  await page.keyboard.up("ArrowUp");
  // Nothing is drawn when somebody only stands there.
  const after = await rests(page);
  await page.waitForTimeout(500);
  expect(await frames(page)).toBe(after);

  // One drags the room to the right, and so looks to the left.
  const { azimuth } = await camera(page);
  const box = (await view(page).boundingBox())!;
  const middle = { x: box.x + box.width / 2, y: box.y + box.height * 0.72 };
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await page.mouse.move(middle.x + 100, middle.y, { steps: 4 });
  await page.mouse.up();
  const turned = ((await camera(page)).azimuth - azimuth + 360) % 360;
  expect(turned).toBeGreaterThan(8);
  expect(turned).toBeLessThan(30);

  await page.keyboard.press("Escape");
  await rests(page);
  expect((await camera(page)).distance).toBeGreaterThan(8);
  expect((await camera(page)).polar).toBeLessThan(70);
  await expect(button(page, "Go ahead")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a button walks as long as a finger is on it, and also with one key press", async ({
  page,
}) => {
  const errors = await goInside(page);
  const before = await camera(page);
  const right = (await button(page, "Turn right").boundingBox())!;
  await page.mouse.move(right.x + 20, right.y + 20);
  await page.mouse.down();
  await expect.poll(async () => (await camera(page)).azimuth).not.toBe(before.azimuth);
  await page.mouse.up();
  const after = await rests(page);
  await page.waitForTimeout(400);
  expect(await frames(page)).toBe(after);

  const at = await eye(page);
  await button(page, "Go back").focus();
  await page.keyboard.press("Enter");
  await rests(page);
  const [x, y] = await eye(page);
  expect(Math.hypot(x - at[0], y - at[1])).toBeGreaterThan(0.1);
  expect(errors).toEqual([]);
});

test("a tap on the floor goes there, and lamps can be switched from inside", async ({ page }) => {
  const errors = await goInside(page);
  const start = await eye(page);
  const box = (await view(page).boundingBox())!;
  // Below the horizon, beside the buttons at the bottom.
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.8);
  await expect
    .poll(async () => {
      const [x, y] = await eye(page);
      return Math.hypot(x - start[0], y - start[1]);
    })
    .toBeGreaterThan(0.2);
  await rests(page);
  // Buttons of other rooms are behind walls.
  const seen = await view(page).evaluate(
    (v) =>
      [...v.shadowRoot!.querySelectorAll<HTMLElement>("[data-device]")].filter(
        (e) => e.checkVisibility() && getComputedStyle(e).visibility !== "hidden",
      ).length,
  );
  const all = await view(page).evaluate(
    (v) => v.shadowRoot!.querySelectorAll("[data-device]").length,
  );
  expect(seen).toBeLessThan(all);
  expect(errors).toEqual([]);
});

test("a door that is held shows its sensor, and a tap goes through it", async ({ page }) => {
  const errors = await goInside(page);
  await view(page).evaluate((v) => {
    const inside = v as unknown as {
      walker: object;
      put(walker: object): void;
      seen: string[];
    };
    // In front of the terrace door, which one sees large and in the middle.
    inside.put({ ...inside.walker, at: [3, 2.6], azimuth: 0, polar: 80 });
    inside.seen = [];
    v.addEventListener("hass-more-info", (event) => {
      inside.seen.push((event as CustomEvent<{ entityId: string }>).detail.entityId);
    });
  });
  await rests(page);
  const seen = () => view(page).evaluate((v) => (v as unknown as { seen: string[] }).seen);
  const box = (await view(page).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6);
  await page.mouse.down();
  await expect.poll(seen).toEqual(["binary_sensor.terrace_door"]);
  await page.mouse.up();
  await rests(page);
  expect((await eye(page))[1]).toBeCloseTo(2.6);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6);
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(async () => (await eye(page))[1]).toBeLessThan(1.5);
  expect(await seen()).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("at night, one looks through the windows into the dark garden", async ({ page }) => {
  await open(page);
  await setState(page, "sun.sun", "below_horizon", { elevation: -20, azimuth: 300 });
  await button(page, "Show in 3D").click();
  await rests(page);
  // From above, the windows shine. From inside, that would hide what is behind them.
  const shines = () =>
    view(page).evaluate((v) => {
      const { scene } = v as unknown as { scene: { models: { model: unknown }[] } };
      return (scene.models[0]!.model as { lit: { visible: boolean } }).lit.visible;
    });
  await expect.poll(shines).toBe(true);
  await button(page, "Walk through the house").click();
  await rests(page);
  expect(await shines()).toBe(false);
  await page.keyboard.press("Escape");
  await rests(page);
  expect(await shines()).toBe(true);
});

test("the stairs lead to the next floor and back", async ({ page }) => {
  const errors = await goInside(page);
  await view(page).evaluate((v) => {
    const inside = v as unknown as {
      floor: { furniture: { type: string; x: number; y: number }[] };
      walker: object;
      put(walker: object): void;
    };
    const { x, y } = inside.floor.furniture.find((f) => f.type.includes("stairs"))!;
    inside.put({ ...inside.walker, at: [x, y] });
  });
  await page.getByRole("button", { name: /^Go upstairs to/ }).click();
  await expect(page.getByRole("tab", { name: "First floor" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await rests(page);
  expect((await eye(page))[2]).toBeGreaterThan(3.5);
  await page.getByRole("button", { name: /^Go downstairs to/ }).click();
  await rests(page);
  await expect(page.getByRole("tab", { name: "Ground floor" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect((await eye(page))[2]).toBeLessThan(4.5);
  expect(errors).toEqual([]);
});

test("on a phone, all buttons are on the screen and none is on top of another", async ({
  browser,
}) => {
  const { defaultBrowserType: _, ...phone } = devices["iPhone 15"];
  const context = await browser.newContext(phone);
  const page = await context.newPage();
  const errors = await goInside(page);
  const boxes = [];
  for (const name of ["Turn left", "Go back", "Go ahead", "Turn right", "Stop walking"]) {
    boxes.push((await button(page, name).boundingBox())!);
  }
  for (const [i, a] of boxes.entries()) {
    expect(a.width).toBeGreaterThanOrEqual(44);
    expect(a.x).toBeGreaterThanOrEqual(0);
    for (const b of boxes.slice(i + 1)) {
      const apart =
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + a.height <= b.y ||
        b.y + b.height <= a.y;
      expect(apart).toBe(true);
    }
  }
  expect(errors).toEqual([]);
  await context.close();
});
