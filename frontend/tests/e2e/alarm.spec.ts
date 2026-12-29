import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { calls, device, open, setState } from "./helpers.ts";

const ALARM = "alarm_control_panel.alarmo";
const shield = (page: Page): Locator => page.locator(".alarm-chip button").first();
const panel = (page: Page): Locator => page.locator("exo-floor-planner-alarm");
const pins = (page: Page): Locator => page.locator("[data-pin]");

async function openAlarm(page: Page): Promise<void> {
  await shield(page).click();
  await expect(panel(page).getByText("What happened")).toBeVisible();
}

const configure = (page: Page, config: object): Promise<void> =>
  page.locator("exo-floor-planner-card").evaluate(
    (element, more) =>
      (element as unknown as { setConfig(config: object): void }).setConfig({
        type: "custom:exo-floor-planner-card",
        ...more,
      }),
    config,
  );

/** The question has to be there for a moment before "Yes" works. */
async function answer(page: Page, name: string): Promise<void> {
  const button = page.getByRole("dialog").getByRole("button", { name, exact: true });
  await expect(button).toBeVisible();
  await page.waitForTimeout(550);
  await button.click();
}

test("an open window stops the arming, and one can arm anyway", async ({ page }) => {
  const errors = await open(page);
  await expect(shield(page)).toHaveAccessibleName("Alarm (code 1234): Disarmed");
  await openAlarm(page);
  const now = panel(page).locator(".open");
  await expect(now).toContainText("Open right now");
  await expect(now.getByRole("listitem")).toHaveText(["Kitchen window", "Bedroom window"]);

  await panel(page).getByRole("button", { name: "Arm: Away" }).click();
  // It asks first, and "no" means no.
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(await calls(page)).toEqual([]);
  await panel(page).getByRole("button", { name: "Arm: Away" }).click();
  await answer(page, "Arm");
  await expect(now).toContainText("It could not be armed, because this is open:");
  await expect(panel(page).locator(".events li").first()).toContainText("Could not be armed");

  // Where are they? One is on another floor.
  await now.getByRole("button", { name: "Show on the plan" }).click();
  await expect(pins(page)).toHaveCount(1);
  await expect(page.getByRole("tab", { name: "First floor" }).locator(".floor-mark")).toHaveText(
    "!",
  );

  await now.getByRole("button", { name: "Arm anyway: Away" }).click();
  await answer(page, "Arm");
  await expect(shield(page)).toHaveAccessibleName("Alarm (code 1234): Arming");
  await expect(shield(page)).toContainText(/Arming\s+\d s/);
  expect((await calls(page)).map((c) => [c.domain, c.service, c.data])).toEqual([
    ["alarm_control_panel", "alarm_arm_away", { entity_id: ALARM }],
    ["alarmo", "arm", { entity_id: ALARM, mode: "away", force: true }],
  ]);
  await expect(shield(page)).toHaveAccessibleName("Alarm (code 1234): Armed: Away", {
    timeout: 12_000,
  });
  await expect(panel(page).locator("p.quiet")).toHaveText(
    "Left out: Kitchen window, Bedroom window",
  );
  expect(errors).toEqual([]);
});

test("disarming needs the code, and a wrong one says so", async ({ page }) => {
  await open(page);
  await setState(page, ALARM, "armed_night", { arm_mode: "armed_night" });
  await openAlarm(page);
  await panel(page).getByRole("button", { name: "Disarm" }).click();
  const code = panel(page).getByLabel("Code to disarm");
  await expect(code).toBeFocused();
  await expect(code).toHaveAttribute("type", "password");
  for (const digit of ["9", "8", "7", "6"]) {
    await panel(page).getByRole("button", { name: digit, exact: true }).click();
  }
  await panel(page).getByRole("button", { name: "Delete the last digit" }).click();
  await expect(code).toHaveValue("987");
  await panel(page).getByRole("button", { name: "OK" }).click();
  await expect(panel(page).getByRole("alert")).toHaveText("Nothing changed. Was the code right?");
  await expect(shield(page)).toHaveAccessibleName("Alarm (code 1234): Armed: Night");

  // With a keyboard, too. Nothing asks again: who types a code has thought about it.
  await panel(page).getByRole("button", { name: "Disarm" }).click();
  await expect(code).toHaveValue("");
  await page.keyboard.type("1234");
  await page.keyboard.press("Enter");
  await expect(shield(page)).toHaveAccessibleName("Alarm (code 1234): Disarmed");
  await expect(code).toHaveCount(0);
  await expect(panel(page).locator(".events li").first()).toContainText("Disarmed");
  await expect(panel(page).locator(".events li").first()).toContainText("by Anna");
  // The code is not kept anywhere.
  const kept = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(kept).not.toContain("1234");
});

test("an alarm is hard to miss, on every floor", async ({ page }) => {
  const errors = await open(page);
  await setState(page, ALARM, "armed_away", { arm_mode: "armed_away" });
  await page.getByRole("tab", { name: "First floor" }).click();
  await setState(page, "binary_sensor.front_door", "on");
  // First there is time to disarm it.
  const chip = page.locator(".alarm-chip");
  await expect(chip).toHaveAttribute("role", "alert");
  await expect(chip).toContainText("Disarm now!");
  await expect(chip).toContainText("Front door");
  await expect(page.locator(".plan-view.warns")).toHaveCount(0);
  await openAlarm(page);
  await expect(panel(page).locator(".events li").first()).toContainText("Somebody is coming in");
  await page.waitForTimeout(1200);
  const times = await page
    .locator("exo-floor-planner-countdown")
    .evaluateAll((all) => all.map((e) => e.shadowRoot!.textContent.trim()));
  expect(times).toHaveLength(2);
  expect(times[0]).toBe(times[1]);
  expect(times[0]).toMatch(/^[6-9] s$/);
  await shield(page).click();
  await expect(panel(page)).toHaveCount(0);
  await setState(page, "binary_sensor.terrace_door", "on");

  await expect(chip).toContainText("Alarm!");
  await expect(page.locator(".plan-view.warns")).toHaveCount(1);
  await expect(pins(page)).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Ground floor" }).locator(".floor-mark")).toHaveText(
    "!",
  );
  await page.getByRole("button", { name: "Show", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Ground floor" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(pins(page)).toHaveCount(1);
  await expect(pins(page)).toHaveAccessibleName("Terrace door");
  await expect(pins(page)).toBeInViewport({ ratio: 1 });

  await openAlarm(page);
  await expect(panel(page).locator(".events li").first()).toContainText("still going on");
  await panel(page).getByRole("button", { name: "Disarm now" }).click();
  await page.keyboard.type("1234");
  await page.keyboard.press("Enter");
  await expect(page.locator(".plan-view.warns")).toHaveCount(0);
  await expect(pins(page)).toHaveCount(0);
  await expect(panel(page).locator(".events li").first()).toContainText("by Anna");
  expect(errors).toEqual([]);
});

test("while it goes on, one can follow the way, on any floor", async ({ page }) => {
  await open(page);
  for (const room of ["hall", "landing"]) {
    await setState(page, `binary_sensor.${room}_motion`, "off");
  }
  await setState(page, ALARM, "armed_away", { arm_mode: "armed_away" });
  await setState(page, "binary_sensor.terrace_door", "on");
  await openAlarm(page);
  // The button to stop it is at the very top.
  const now = panel(page).getByRole("button", { name: "Disarm now" });
  await expect(now).toBeInViewport({ ratio: 1 });
  const night = panel(page).locator(".events li").first();
  await expect(night).toContainText("still going on");
  await night.getByRole("button", { name: "Show the way" }).click();
  await expect(pins(page)).toHaveText(["1"]);

  await setState(page, "binary_sensor.hall_motion", "on");
  await expect(pins(page)).toHaveText(["1", "2"]);
  await page.getByRole("tab", { name: "First floor" }).click();
  await setState(page, "binary_sensor.landing_motion", "on");
  await expect(pins(page)).toHaveText(["3"]);
  // A new step does not take people away from the floor that they look at.
  await setState(page, "binary_sensor.kitchen_window", "off");
  await setState(page, "binary_sensor.kitchen_window", "on");
  await expect(night.locator(".steps li")).toHaveCount(4);
  await expect(page.getByRole("tab", { name: "First floor" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  // The history comes some seconds later, and knows the same.
  await page.waitForTimeout(8000);
  await expect(night.locator(".steps li")).toHaveCount(4);
  await expect(night.locator(".steps li").first()).toContainText("Terrace door");
  await setState(page, "binary_sensor.front_door", "on");
  await expect(night.locator(".steps li")).toHaveCount(5);
});

test("what happened that night: the way through the home, with numbers", async ({ page }) => {
  const errors = await open(page);
  await openAlarm(page);
  const night = panel(page).locator(".events li.alarm");
  await expect(night).toContainText("Alarm: Terrace door");
  await expect(night).toContainText("over after 3 min · by Ben");
  await night.getByRole("button", { name: "Show the way" }).click();
  const steps = night.locator(".steps button");
  await expect(steps).toHaveText([
    /1\s*Terrace door\s*Ground floor\s*2:41:07/,
    /2\s*Hall motion\s*Ground floor\s*2:41:33/,
    /3\s*Landing motion\s*First floor\s*2:41:58/,
    /2\s*Hall motion\s*Ground floor\s*2:43:01/,
    /4\s*Front door\s*Ground floor\s*2:43:14/,
  ]);
  await expect(pins(page)).toHaveText(["1", "2", "4"]);
  await expect(page.locator(".way path")).toHaveAttribute("d", /^M[\d. ]+L[\d. ]+L[\d. ]+$/);
  await expect(page.getByRole("tab", { name: "First floor" }).locator(".floor-mark")).toHaveText(
    "3",
  );

  await steps.nth(2).click();
  await expect(page.getByRole("tab", { name: "First floor" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(pins(page)).toHaveText(["3"]);
  await expect(pins(page)).toBeInViewport({ ratio: 1 });
  // The window stays open while one looks around.
  await night.getByRole("button", { name: "Hide the way" }).click();
  await expect(pins(page)).toHaveCount(0);
  await panel(page).getByRole("button", { name: "Garage" }).click();
  await expect(panel(page).getByText("Armed: At home")).toBeVisible();
  await panel(page).getByRole("button", { name: "Close the alarm window" }).click();
  await expect(panel(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the way is also there in 3D, and then nothing moves any more", async ({ page }) => {
  const errors = await open(page);
  await page.getByRole("button", { name: "Show in 3D" }).click();
  const view = page.locator("exo-floor-planner-view-3d");
  await expect(view.locator("canvas")).toBeVisible();
  await openAlarm(page);
  await panel(page)
    .locator(".events li.alarm")
    .getByRole("button", { name: "Show the way" })
    .click();
  await expect(pins(page)).toHaveText(["1", "2", "4"]);
  await page.waitForTimeout(1500);
  await expect(pins(page).first()).toBeInViewport({ ratio: 1 });
  const frames = (): Promise<number> =>
    view.evaluate((v) => (v as unknown as { scene: { frames: number } }).scene.frames);
  const before = await frames();
  await page.waitForTimeout(700);
  expect(await frames()).toBe(before);
  expect(errors).toEqual([]);
});

test("the shield can be hidden, stays in kiosk mode, and shares its place with a room", async ({
  page,
}) => {
  await open(page);
  await openAlarm(page);
  await page.locator("[data-room]", { hasText: "Kitchen" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("exo-floor-planner-room-panel")).toHaveCount(1);
  await expect(panel(page)).toHaveCount(0);
  await openAlarm(page);
  await expect(page.locator("exo-floor-planner-room-panel")).toHaveCount(0);

  await configure(page, { kiosk: true });
  await expect(shield(page)).toBeVisible();
  await configure(page, { show_alarm: false });
  await expect(shield(page)).toHaveCount(0);
  // The keypad in the hall opens the same window.
  await device(page, /^Alarm \(code 1234\)/).click();
  await expect(panel(page).getByText("What happened")).toBeVisible();
  expect(await calls(page)).toEqual([]);
});

test("a window that does not answer is not closed", async ({ page }) => {
  await open(page);
  await openAlarm(page);
  await setState(page, "binary_sensor.bedroom_window", "off");
  await setState(page, "binary_sensor.kitchen_window", "unavailable");
  await expect(panel(page).getByText("No answer from: Kitchen window")).toBeVisible();
  await expect(panel(page).getByText("Everything is closed.")).toHaveCount(0);
  await setState(page, "binary_sensor.kitchen_window", "off");
  await expect(panel(page).getByText("Everything is closed.")).toBeVisible();
});

test("an alarm that is gone never looks disarmed", async ({ page }) => {
  await open(page);
  await setState(page, ALARM, "unavailable");
  await expect(shield(page)).toHaveAccessibleName("Alarm (code 1234): Unavailable");
  await expect(shield(page)).toContainText("Unavailable");
  await shield(page).click();
  await expect(panel(page)).toContainText("Home Assistant does not know the state of this alarm");
  await expect(panel(page).getByRole("button", { name: /^Arm/ })).toHaveCount(0);
});

test.describe("on a phone", () => {
  const { defaultBrowserType: _type, ...phone } = devices["Pixel 7"];
  test.use(phone);

  test("the whole keypad fits on the screen", async ({ page }) => {
    await open(page);
    await setState(page, ALARM, "armed_away", { arm_mode: "armed_away" });
    await shield(page).tap();
    await panel(page).getByRole("button", { name: "Disarm" }).tap();
    for (const name of ["1", "0", "OK", "Cancel"]) {
      await expect(panel(page).getByRole("button", { name, exact: true })).toBeInViewport({
        ratio: 1,
      });
    }
  });
});
