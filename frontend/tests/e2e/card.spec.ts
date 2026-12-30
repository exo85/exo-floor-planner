import { devices, expect, test, type Page } from "@playwright/test";
import { calls, device, middleOf, onPlan, open, setState } from "./helpers.ts";

/** Somebody chose "toggle" for a tap on the lock. */
async function lockToggles(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const { backend } = window.demo.home;
    const [summary] = (await backend.handle({ type: "exo_floor_planner/plan/list" })) as {
      id: string;
    }[];
    const text = JSON.stringify(
      await backend.handle({ type: "exo_floor_planner/plan/export", plan_id: summary!.id }),
    );
    const plan = JSON.parse(text) as {
      floors: { devices: { entity_id: string; tap_action: unknown }[] }[];
    };
    const lock = plan.floors[0]!.devices.find((d) => d.entity_id === "lock.front_door_lock")!;
    lock.tap_action = { action: "toggle" };
    await backend.handle({
      type: "exo_floor_planner/plan/save",
      plan_id: summary!.id,
      base_revision: 1,
      plan,
    });
  });
}

test("shows the plan and draws it without errors", async ({ page }) => {
  const errors = await open(page);
  await expect(page.getByRole("tab", { name: "Ground floor" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(device(page, "Kitchen ceiling, Off")).toBeVisible();
  await expect(page.getByRole("button", { name: "Living room", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a tap toggles a lamp, and a change in Home Assistant shows on the plan", async ({ page }) => {
  await open(page);
  await device(page, "Kitchen ceiling, Off").click();
  await expect(device(page, "Kitchen ceiling, On")).toHaveClass(/\bon\b/);
  await expect(page.locator("#lamp-d8")).toHaveCount(1);
  expect(await calls(page)).toMatchObject([
    { domain: "homeassistant", service: "toggle", entity_id: ["light.kitchen_ceiling"] },
  ]);

  await setState(page, "light.kitchen_ceiling", "off");
  await expect(device(page, "Kitchen ceiling, Off")).not.toHaveClass(/\bon\b/);
  await expect(page.locator("#lamp-d8")).toHaveCount(0);
});

test("a tap close to a small icon still hits it", async ({ page }) => {
  await open(page);
  const { x, y } = await middleOf(device(page, "Kitchen ceiling, Off"));
  const box = (await device(page, "Kitchen ceiling, Off").boundingBox())!;
  await page.mouse.click(x, y + box.height / 2 + 8);
  await expect(device(page, "Kitchen ceiling, On")).toBeVisible();
});

test("holding opens the details and does not toggle", async ({ page }) => {
  await open(page);
  const { x, y } = await middleOf(device(page, "Kitchen ceiling, Off"));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(page.locator("dialog.more-info h2")).toHaveText("Kitchen ceiling");
  await page.mouse.up();
  expect(await calls(page)).toEqual([]);
});

test("broken entities are marked and never look like off", async ({ page }) => {
  await open(page);
  await expect(device(page, "Utility room light, Unavailable")).toHaveClass(/problem/);
  await page.evaluate(() => window.demo.home.remove("light.kitchen_ceiling"));
  await expect(device(page, "light.kitchen_ceiling, Does not exist")).toHaveClass(/missing/);
  await setState(page, "binary_sensor.kitchen_window", "unavailable");
  await expect(page.locator(".opening.window.problem")).toHaveCount(1);
});

test("the sign of a lock is never under a window, and a tap on it opens the lock", async ({
  page,
}) => {
  await open(page);
  const lock = page.locator(".locks .lock");
  await expect(lock).toHaveCount(1);
  // Everything that is drawn after the openings is on top of them.
  await expect(page.locator("g.openings ~ g.locks")).toHaveCount(1);
  const { x, y } = await middleOf(lock);
  await page.mouse.click(x, y);
  await expect(page.locator("dialog.more-info h2")).toHaveText("Front door lock");
});

test("a lock opens its dialog, and asks first when a tap is set to toggle", async ({ page }) => {
  await open(page);
  await device(page, "Front door lock, Locked").click();
  await expect(page.locator("dialog.more-info h2")).toHaveText("Front door lock");
  await page.locator("dialog.more-info").getByRole("button", { name: "Close" }).click();
  expect(await calls(page)).toEqual([]);

  await lockToggles(page);
  await page.waitForTimeout(400);
  await device(page, "Front door lock, Locked").click();
  await expect(page.getByRole("dialog", { name: "Are you sure?" })).toContainText(
    "Front door lock",
  );
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(await calls(page)).toEqual([]);

  await page.waitForTimeout(400);
  await device(page, "Front door lock, Locked").click();
  const yes = page.getByRole("button", { name: "Yes, continue" });
  // Somebody who taps twice in a hurry does not open the door.
  await yes.click();
  await expect(yes).toBeVisible();
  expect(await calls(page)).toEqual([]);
  await page.waitForTimeout(550);
  await yes.click();
  await expect(device(page, "Front door lock, Unlocked")).toBeVisible();
});

test("doors follow their sensors", async ({ page }) => {
  await open(page);
  await expect(page.locator(".opening.garage_door.open")).toHaveCount(0);
  await setState(page, "cover.garage_door", "open", { current_position: 100 });
  await expect(page.locator(".opening.garage_door.open")).toHaveCount(1);
  await setState(page, "binary_sensor.front_door", "on");
  await expect(page.locator(".opening.door.open")).toHaveCount(1);
});

test("doors of furniture follow their sensors too, and a tap shows the sensor", async ({
  page,
}) => {
  const errors = await open(page);
  const doors = page.locator(".piece-doors path");
  // At first, only the mailbox is open.
  await expect(doors).toHaveCount(1);
  await setState(page, "binary_sensor.fridge_door", "on");
  await expect(doors).toHaveCount(2);
  await expect(page.locator(".piece-doors .open")).toHaveCount(2);
  const button = page.locator("[data-piece-door]");
  await expect(button.first()).toHaveAttribute("aria-label", "Fridge door, open");

  await page.mouse.click(...(await onPlan(page, 10.5, 0.45)));
  const details = page.locator("dialog.more-info");
  await expect(details.locator("h2")).toHaveText("Fridge door");
  await details.getByRole("button", { name: "Close" }).click();
  await expect(details).toHaveCount(0);
  await button.first().focus();
  await page.keyboard.press("Enter");
  await expect(details.locator("h2")).toHaveText("Fridge door");
  await details.getByRole("button", { name: "Close" }).click();

  // A sensor without a battery is not a closed door.
  await setState(page, "binary_sensor.fridge_door", "unavailable");
  await expect(page.locator(".piece-doors .problem")).toHaveCount(1);
  await expect(button.first()).toHaveAttribute("aria-label", "Fridge door, Unavailable");
  await setState(page, "binary_sensor.fridge_door", "off");
  await expect(doors).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("a camera shows where it looks, its picture, and motion", async ({ page }) => {
  const errors = await open(page);
  const sights = page.locator(".sights path");
  await expect(sights).toHaveCount(2);
  await expect(page.locator(".sights .motion")).toHaveCount(0);
  const camera = device(page, /^Front door camera/);
  await expect(camera.locator("exo-floor-planner-camera img")).toBeVisible();
  await setState(page, "binary_sensor.porch_motion", "on");
  await expect(page.locator(".sights .motion")).toHaveCount(1);
  await expect(camera).toHaveAccessibleName("Front door camera, Idle, motion");
  await setState(page, "camera.demo_camera_without_stream", "unavailable");
  await expect(camera).toHaveAccessibleName("Front door camera, Unavailable, motion");
  // Without a connection there is no old picture that looks like now.
  await expect(camera.locator("exo-floor-planner-camera")).toHaveCount(0);

  await page.locator("[data-room]", { hasText: "Garage" }).focus();
  await page.keyboard.press("Enter");
  const picture = page.getByRole("button", { name: "Watch Garage camera live" });
  await expect(picture.locator("img")).toBeVisible();
  await picture.click();
  await expect(page.locator("dialog.more-info h2")).toHaveText("Garage camera");
  await page.locator("dialog.more-info").getByRole("button", { name: "Close" }).click();

  await page.locator("exo-floor-planner-card").evaluate((element) =>
    (element as unknown as { setConfig(config: object): void }).setConfig({
      type: "custom:exo-floor-planner-card",
      show_devices: false,
    }),
  );
  await expect(sights).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("works with the keyboard only", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "First floor" }).focus();
  await page.keyboard.press("Enter");
  const lamp = device(page, "Guest room lamp, Off");
  await lamp.focus();
  await page.keyboard.press("Enter");
  await expect(device(page, "Guest room lamp, On")).toBeVisible();
  expect(await calls(page)).toHaveLength(1);
});

test("the wheel zooms where the mouse is, and a double click shows everything again", async ({
  page,
}) => {
  await open(page);
  const world = page.locator("#world");
  await expect(world).toHaveAttribute("transform", /matrix/);
  const before = await world.getAttribute("transform");
  const lamp = device(page, "Kitchen ceiling, Off");
  const { x, y } = await middleOf(lamp);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -600);
  await expect(world).not.toHaveAttribute("transform", before!);
  const after = await middleOf(lamp);
  expect(Math.hypot(after.x - x, after.y - y)).toBeLessThan(2);

  // Where no lamp can be switched, two clicks show everything.
  for (const id of await page.evaluate(() => Object.keys(window.demo.home.hass.states))) {
    if (id.startsWith("light.")) await setState(page, id, "unavailable");
  }
  const { x: hallX, y: hallY } = await middleOf(page.locator("exo-floor-planner-view-2d"));
  await page.mouse.dblclick(hallX, hallY + 5);
  await expect(world).toHaveAttribute("transform", before!);
});

test("turning is remembered on this device, and names stay upright", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Turn the plan" }).click();
  await expect(page.locator("#world")).toHaveAttribute("transform", /matrix\((-?0) [1-9]/);
  await page.reload();
  await expect(page.locator("#world")).toHaveAttribute("transform", /matrix\((-?0) [1-9]/);
});

test("a visitor without a plan gets a helpful message", async ({ page }) => {
  await open(page, "plan=none&user=visitor");
  await expect(page.getByText("There is no floor plan yet.")).toBeVisible();
  await expect(page.getByText("Ask an administrator")).toBeVisible();
});

test("an idle plan does nothing", async ({ page }) => {
  await open(page);
  await expect(device(page, "Kitchen ceiling, Off")).toBeVisible();
  await page.waitForTimeout(500);
  const frames = await page.evaluate(async () => {
    let count = 0;
    const original = window.requestAnimationFrame;
    window.requestAnimationFrame = (callback) => {
      count++;
      return original(callback);
    };
    let changes = 0;
    const root = document.querySelector("exo-floor-planner-card")!.shadowRoot!;
    const view = root.querySelector("exo-floor-planner-view-2d")!.shadowRoot!;
    const observer = new MutationObserver((list) => (changes += list.length));
    observer.observe(view, { subtree: true, childList: true, attributes: true });
    // Something else in the house changes all the time.
    for (let i = 0; i < 40; i++) {
      window.demo.home.set("sensor.bedroom_humidity", String(40 + i));
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    observer.disconnect();
    return { count, changes };
  });
  expect(frames).toEqual({ count: 0, changes: 0 });
});

test.describe("on a phone", () => {
  const { defaultBrowserType: _type, ...phone } = devices["Pixel 7"];
  test.use(phone);

  test("one finger scrolls the page until the plan is zoomed in", async ({ page }) => {
    await open(page);
    const stage = page.locator(".stage");
    await expect(stage).toHaveCSS("touch-action", "pan-x pan-y");
    const session = await page.context().newCDPSession(page);
    const { x, y } = await middleOf(stage);
    const touch = (type: string, gap: number): Promise<unknown> =>
      session.send("Input.dispatchTouchEvent", {
        type: type as "touchStart",
        touchPoints:
          type === "touchEnd"
            ? []
            : [
                { x: x - gap, y, id: 1 },
                { x: x + gap, y, id: 2 },
              ],
      });
    await touch("touchStart", 30);
    for (const gap of [45, 60, 80, 110]) await touch("touchMove", gap);
    await touch("touchEnd", 0);
    await expect(stage).toHaveCSS("touch-action", "none");
  });

  for (const mode of ["2D", "3D"]) {
    test(`a tap on a lock does not also answer its question, in ${mode}`, async ({ page }) => {
      await open(page);
      await lockToggles(page);
      if (mode === "3D") {
        await page.getByRole("button", { name: "Show in 3D" }).tap();
        await expect(page.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
        await page.waitForTimeout(1200);
      }
      const lock = device(page, "Front door lock, Locked");
      const yes = page.getByRole("button", { name: "Yes, continue" });
      await lock.focus();
      await page.keyboard.press("Enter");
      const target = await middleOf(yes);
      await page.keyboard.press("Escape");
      await expect(yes).toHaveCount(0);

      // The browser sends a click after a tap. By then, "Yes" is right under the finger.
      const { y } = await middleOf(lock);
      await page.locator("#stage").evaluate((stage, by) => {
        stage.style.transform = `translateY(${by}px)`;
      }, target.y - y);
      const at = await middleOf(lock);
      expect(Math.abs(at.y - target.y)).toBeLessThan(2);
      await page.locator("#stage").evaluate((stage, by) => {
        stage.style.transform += ` translateX(${by}px)`;
      }, target.x - at.x);
      const { x } = await middleOf(lock);
      await page.touchscreen.tap(x, target.y);
      await page.waitForTimeout(400);
      await expect(yes).toBeVisible();
      expect(await calls(page)).toEqual([]);
    });
  }

  test("a tap toggles once", async ({ page }) => {
    await open(page);
    await device(page, "Kitchen ceiling, Off").tap();
    await expect(device(page, "Kitchen ceiling, On")).toBeVisible();
    expect(await calls(page)).toHaveLength(1);
  });
});

test("the demo page remembers what was drawn, until it is told to start over", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Draw your own" }).click();
  await page.getByRole("button", { name: "Start drawing" }).click();
  await page.locator("summary", { hasText: "Name, direction and grid" }).click();
  await page.getByLabel("Name").nth(1).fill("My home");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Demo house" })).toBeVisible();
  await page.getByRole("button", { name: "Draw your own" }).click();
  await expect(page.getByRole("heading", { name: "My home" })).toBeVisible();
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByRole("button", { name: "Start drawing" })).toBeVisible();
});

test("a plan that the demo saved in an older format and under the old name still opens", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Draw your own" }).click();
  await page.evaluate(() => {
    const plan = {
      schema: 1,
      name: "From before",
      floors: [
        {
          id: "a",
          name: "Old floor",
          rooms: [
            {
              id: "r1",
              name: "Old room",
              points: [
                [0, 0],
                [4, 0],
                [4, 3],
                [0, 3],
              ],
            },
          ],
          devices: [{ id: "d1", entity_id: "sensor.hall_temperature", x: 1, y: 1 }],
        },
      ],
    };
    const version = { revision: 3, updated_at: new Date().toISOString(), updated_by: null, plan };
    const record = { id: "plan1", current: version, history: [{ ...version, revision: 2 }] };
    // The project was called Planhaus then.
    localStorage.setItem("planhaus-demo-own", JSON.stringify([record]));
  });
  await page.reload();
  await page.getByRole("button", { name: "Draw your own" }).click();
  await expect(page.getByRole("heading", { name: "From before" })).toBeVisible();
  await expect(page.locator("[data-room]", { hasText: "Old room" })).toBeVisible();
});

test("a theme changes the plan, and another one comes when the sun goes down", async ({ page }) => {
  await page.goto("/?nobar");
  const card = page.locator("exo-floor-planner-card");
  const stage = card.locator(".stage");
  await expect(stage).toBeVisible();
  await expect(stage).not.toHaveAttribute("style", /gradient/);
  await card.evaluate((element) =>
    (element as unknown as { setConfig(config: object): void }).setConfig({
      type: "custom:exo-floor-planner-card",
      theme: "blueprint",
      theme_night: "neon",
    }),
  );
  const sun = (state: string): Promise<void> =>
    page.evaluate(
      (s) =>
        (
          window as unknown as { demo: { home: { set(id: string, state: string): void } } }
        ).demo.home.set("sun.sun", s),
      state,
    );
  await sun("above_horizon");
  await expect(stage).toHaveAttribute("style", /linear-gradient/);
  const blueprint = await stage.getAttribute("style");
  await expect(card.locator(".wall-glow")).toHaveCount(0);
  await sun("below_horizon");
  await expect(stage).not.toHaveAttribute("style", blueprint!);
  await expect(card.locator(".wall-glow").first()).toBeAttached();
  // What things mean does not change.
  await expect(card.locator(".opening.open .leaf").first()).toHaveCSS(
    "stroke",
    /rgb\(255, 160, 74\)/,
  );
  // One card can always show the day.
  await card.evaluate((element) =>
    (element as unknown as { setConfig(config: object): void }).setConfig({
      type: "custom:exo-floor-planner-card",
      theme: "blueprint",
      theme_night: "neon",
      daytime: "day",
    }),
  );
  await expect(stage).toHaveAttribute("style", blueprint!);
  // The sky of a single theme follows the sun too.
  await sun("above_horizon");
  await card.evaluate((element) =>
    (element as unknown as { setConfig(config: object): void }).setConfig({
      type: "custom:exo-floor-planner-card",
      theme: "cozy",
    }),
  );
  await expect(stage).not.toHaveAttribute("style", blueprint!);
  await expect(card.locator(".wall-glow")).toHaveCount(0);
  const day = await stage.getAttribute("style");
  await sun("below_horizon");
  await expect(stage).not.toHaveAttribute("style", day!);
});

test("the card starts at the house, shows the whole garden on request, or hides it", async ({
  page,
}) => {
  await page.goto("/?nobar");
  const card = page.locator("exo-floor-planner-card");
  const kitchen = card.locator("[data-room]", { hasText: "Kitchen" });
  const hall = card.locator("[data-room]", { hasText: "Hall" });
  await expect(kitchen).toBeVisible();
  /** How far two names are from each other on the screen: larger when one is closer. */
  const size = async (): Promise<number> => {
    const [a, b] = [(await kitchen.boundingBox())!, (await hall.boundingBox())!];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const all = card.getByRole("button", { name: "Show everything" });
  const near = await size();
  await all.click();
  await expect.poll(size).toBeLessThan(near * 0.65);
  await all.click();
  await expect.poll(size).toBeGreaterThan(near * 0.95);

  // The terrace is a place with its own devices.
  await card.locator("[data-room]", { hasText: "Terrace" }).focus();
  await page.keyboard.press("Enter");
  await expect(card.getByRole("heading", { name: "Terrace" })).toBeVisible();
  await expect(card.getByText("Path light")).toBeVisible();

  await card.evaluate((element) =>
    (element as unknown as { setConfig(config: object): void }).setConfig({
      type: "custom:exo-floor-planner-card",
      surroundings: "hidden",
    }),
  );
  await expect(card.locator(".grounds path")).toHaveCount(0);
  await expect(card.locator("[data-room]", { hasText: "Terrace" })).toHaveCount(0);
  await expect(kitchen).toBeVisible();
});
