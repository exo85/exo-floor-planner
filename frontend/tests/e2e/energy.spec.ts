import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { open, setState } from "./helpers.ts";

const chip = (page: Page): Locator => page.locator("exo-floor-planner-energy-chip button");
const panel = (page: Page): Locator => page.locator("exo-floor-planner-energy");
const layer = (page: Page): Locator => page.locator("exo-floor-planner-energy-layer");
const tag = (page: Page, name: string | RegExp): Locator =>
  layer(page).getByRole("button", { name });

async function openEnergy(page: Page): Promise<void> {
  await chip(page).click();
  await expect(panel(page).getByRole("heading", { name: "Energy", exact: true })).toBeVisible();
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

/** How many pictures of the moving cables were drawn. */
const pictures = (page: Page): Promise<number> =>
  layer(page).evaluate((e) => (e as unknown as { pictures: number }).pictures);

test("the energy of the home: a number, cables, and where everything goes", async ({ page }) => {
  const errors = await open(page);
  await expect(chip(page)).toHaveAccessibleName("Energy: 2.36 kW");
  await expect(layer(page)).toHaveCount(0);
  const lamps = page.locator("[data-device]");
  const before = await lamps.count();

  await openEnergy(page);
  await expect(panel(page).locator(".hero")).toContainText("2.36 kW");
  await expect(panel(page).locator(".sources").first().locator("li")).toHaveText([
    /Solar\s*producing\s*4\.2 kW/,
    /Battery\s*charging · 78 % charged\s*1\.2 kW/,
    /Grid\s*exporting\s*640 W/,
  ]);
  // The numbers have the plan for themselves.
  await expect(lamps).toHaveCount(0);
  await expect(tag(page, "Your home, 2.36 kW")).toBeVisible();
  await expect(tag(page, "Solar, 4.2 kW")).toBeVisible();
  await expect(tag(page, "Battery, 1.2 kW, 78 %")).toBeVisible();
  await expect(tag(page, "Grid, 640 W, exporting")).toBeVisible();
  await expect(tag(page, "Dishwasher, 1.15 kW")).toBeVisible();
  // Nothing flows to what is switched off.
  await expect(tag(page, /Washing machine/)).toHaveCount(0);
  await expect(page.locator("[data-room]", { hasText: "Kitchen" })).toContainText("1.2 kW");
  await expect(page.getByRole("tab", { name: /Attic/ }).locator(".floor-mark")).toHaveText("85 W");

  await expect(panel(page).getByText("13.2 kWh used")).toBeVisible();
  await expect(panel(page).getByText("84 % from your own solar panels")).toBeVisible();
  await expect(
    panel(page).getByRole("img", { name: "Solar 62 %, Battery 22 %, Grid 16 %" }),
  ).toHaveCount(1);
  const rows = panel(page).locator(".rows li");
  await expect(rows.first()).toContainText(/Heat pump\s*4\.6 kWh\s*Outside · 520 W/);
  await expect(rows.last()).toContainText(/Other\s*2\.3 kWh\s*335 W/);

  await panel(page).getByRole("button", { name: "Close the energy window" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(layer(page)).toHaveCount(0);
  await expect(lamps).toHaveCount(before);
  await expect(page.locator(".floor-mark")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("what is switched on appears a moment later", async ({ page }) => {
  await open(page);
  await openEnergy(page);
  await expect(tag(page, "Grid, 640 W, exporting")).toBeVisible();
  await setState(page, "switch.washing_machine", "on");
  // Found by itself: its switch is on the plan, and its counter belongs to the same device.
  await expect(tag(page, "Washing machine, 1.93 kW")).toBeVisible();
  await expect(tag(page, "Grid, 1.29 kW")).toBeVisible();
  await expect(chip(page)).toHaveAccessibleName("Energy: 4.29 kW");
  await expect(panel(page).locator(".hero")).toContainText("4.29 kW");
});

test("days, rooms, and the way to a device on another floor", async ({ page }) => {
  const errors = await open(page);
  await openEnergy(page);
  await panel(page).getByRole("button", { name: "Last 7 days" }).click();
  await expect(panel(page).getByText("119 kWh used")).toBeVisible();
  await expect(panel(page).locator(".rows li").nth(1)).toContainText(/Wallbox\s*31 kWh/);
  await panel(page).getByRole("button", { name: "Last 30 days" }).click();
  await expect(panel(page).getByText("519 kWh used")).toBeVisible();

  await panel(page).getByRole("button", { name: "Rooms" }).click();
  await expect(panel(page).locator(".rows li", { hasText: "Kitchen" })).toContainText(
    "Dishwasher, Fridge · 1.22 kW",
  );
  await panel(page).getByRole("button", { name: "Devices" }).click();
  await panel(page).getByRole("button", { name: "Show Server on the plan" }).click();
  await expect(page.getByRole("tab", { name: /Attic/ })).toHaveAttribute("aria-selected", "true");
  await expect(tag(page, "Server, 85 W")).toBeInViewport({ ratio: 1 });
  await expect(tag(page, "This floor, 85 W")).toHaveCount(1);
  // The modules are on its roof, but the grid is not here.
  await expect(tag(page, "Solar, 4.2 kW")).toHaveCount(1);
  await expect(tag(page, /^Grid/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a tap on a number opens the details, and the numbers can be reached by keyboard", async ({
  page,
}) => {
  await open(page);
  await openEnergy(page);
  await tag(page, "Dishwasher, 1.15 kW").click();
  const details = page.locator("dialog.more-info");
  await expect(details.locator("h2")).toHaveText("Dishwasher power");
  await details.getByRole("button", { name: "Close" }).click();
  await tag(page, "Solar, 4.2 kW").focus();
  await page.keyboard.press("Enter");
  await expect(details.locator("h2")).toHaveText("Solar power");
});

test("only the cables move: the plan and 3D rest", async ({ page }) => {
  const errors = await open(page);
  await openEnergy(page);
  await page.getByRole("button", { name: "Show in 3D" }).click();
  const view = page.locator("exo-floor-planner-view-3d");
  await expect(view.locator("canvas").first()).toBeVisible();
  await expect(tag(page, "Dishwasher, 1.15 kW")).toBeVisible();
  await page.waitForTimeout(1500);
  const frames = (): Promise<number> =>
    view.evaluate((v) => (v as unknown as { scene: { frames: number } }).scene.frames);
  const [scene, cables] = [await frames(), await pictures(page)];
  // A meter that tells something new is no reason to draw the house again.
  await setState(page, "sensor.solar_power", "3900");
  await expect(tag(page, "Solar, 3.9 kW")).toBeVisible();
  await page.waitForTimeout(700);
  expect(await frames()).toBe(scene);
  expect(await pictures(page)).toBeGreaterThan(cables + 8);
  await panel(page).getByRole("button", { name: "Close the energy window" }).click();
  await expect(layer(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("nothing moves for people who do not want that", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await openEnergy(page);
  await expect(tag(page, "Solar, 4.2 kW")).toBeVisible();
  await page.waitForTimeout(600);
  const before = await pictures(page);
  await page.waitForTimeout(600);
  expect(await pictures(page)).toBe(before);
  // The arrows are there anyway.
  const inked = await layer(page).evaluate((e) => {
    const canvas = e.shadowRoot!.querySelector("canvas")!;
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    return data.some((v) => v > 0);
  });
  expect(inked).toBe(true);
});

test("when the grid does not answer, nobody claims to know everything", async ({ page }) => {
  await open(page);
  await openEnergy(page);
  await setState(page, "sensor.grid_power", "unavailable");
  await expect(tag(page, "Grid, no answer")).toBeVisible();
  await expect(tag(page, "Your home, no answer")).toBeVisible();
  await expect(panel(page).locator(".hero")).toContainText("Your devices are using");
  await expect(panel(page).getByText("Not responding: Grid")).toBeVisible();
  await expect(chip(page)).toHaveAccessibleName("Energy: 2.03 kW");
});

test("a counter without numbers: what is known stays, but there is no wrong sum", async ({
  page,
}) => {
  await open(page);
  await openEnergy(page);
  await expect(panel(page).getByText("13.2 kWh used")).toBeVisible();
  await page.evaluate(() => {
    window.demo.home.energy.silent.add("sensor.grid_import");
    window.demo.home.energy.silent.add("sensor.fridge_energy");
  });
  await panel(page).getByRole("button", { name: "Last 7 days" }).click();
  await expect(panel(page).getByText("No data for this period from: Grid.")).toBeVisible();
  await expect(panel(page).getByText(/kWh used/)).toHaveCount(0);
  await expect(panel(page).getByText(/from your own solar panels/)).toHaveCount(0);
  await expect(panel(page).locator(".sources li", { hasText: "From solar" })).toContainText(
    "121 kWh",
  );
  await expect(panel(page).locator(".rows li", { hasText: "Fridge" })).toContainText("no data");
});

test("always on the plan, hidden, or a home without energy settings", async ({ page }) => {
  await open(page);
  await configure(page, { energy: "always", kiosk: true });
  await expect(tag(page, "Your home, 2.36 kW")).toBeVisible();
  // People can still use their lamps.
  await expect(page.locator("[data-device]").first()).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await tag(page, "Your home, 2.36 kW").click();
  await expect(panel(page)).toBeVisible();

  await configure(page, { energy: "hidden" });
  await expect(chip(page)).toHaveCount(0);
  await expect(layer(page)).toHaveCount(0);

  const errors = await open(page, "energy=none");
  await expect(page.locator(".alarm-chip")).toBeVisible();
  await expect(chip(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("an old page after an update says that it has to be loaded again", async ({ page }) => {
  // The files of the old version are gone. A tablet on the wall still shows the old page.
  await page.route(/\/(energy|alarm|view3d)-[\w-]+\.js$/, (route) => route.abort());
  await open(page);
  const message = page.locator(".view-message");
  await expect(chip(page)).toHaveAccessibleName("Energy: 2.36 kW");
  await chip(page).click();
  await expect(message).toContainText("please reload the page");
  await expect(chip(page)).toHaveAttribute("aria-expanded", "false");
  await page.locator(".alarm-chip button").first().click();
  await expect(message).toContainText("please reload the page");
  await expect(page.locator("exo-floor-planner-alarm")).toHaveCount(0);
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(message).toContainText("please reload the page");
  // Everything else still works.
  await expect(page.locator("[data-device]").first()).toBeVisible();
});

test("there is space for one window: energy, alarm or a room", async ({ page }) => {
  await open(page);
  await openEnergy(page);
  await page.locator(".alarm-chip button").first().click();
  await expect(page.locator("exo-floor-planner-alarm")).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await openEnergy(page);
  await expect(page.locator("exo-floor-planner-alarm")).toHaveCount(0);
  await page.locator("[data-room]", { hasText: "Kitchen" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("exo-floor-planner-room-panel")).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await openEnergy(page);
  await expect(page.locator("exo-floor-planner-room-panel")).toHaveCount(0);
});

type Box = { x: number; y: number; width: number; height: number };

test.describe("on a phone", () => {
  const { defaultBrowserType: _type, ...phone } = devices["Pixel 7"];
  test.use(phone);

  test("no number is below a button or another number", async ({ page }) => {
    await open(page);
    await chip(page).tap();
    await expect(tag(page, "Solar, 4.2 kW")).toBeVisible();
    await page.waitForTimeout(900);
    const boxesOf = (some: Locator): Promise<Box[]> =>
      some.evaluateAll((all) =>
        all.map((e) => {
          const { x, y, width, height } = e.getBoundingClientRect();
          return { x, y, width, height };
        }),
      );
    const chips = await boxesOf(page.locator(".chips > *"));
    // Two rows at most, so that the plan is not hidden.
    expect(new Set(chips.map((c) => c.y)).size).toBeLessThanOrEqual(2);
    const boxes = [...chips, ...(await boxesOf(layer(page).locator("[data-tag]")))];
    expect(boxes.length).toBeGreaterThan(12);
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach((b) => {
        const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
        expect(w > 0.5 && h > 0.5).toBe(false);
      }),
    );
  });
});

test("in 3D, a card above each device says more, and one can switch that off", async ({ page }) => {
  const errors = await open(page);
  await openEnergy(page);
  await expect(tag(page, "Dishwasher, 1.15 kW")).toBeVisible();
  await page.getByRole("button", { name: "Show in 3D" }).click();
  // What it has used today, and its part of everything right now.
  const card = tag(page, /^Dishwasher, 1.15 kW, .* today$/);
  await expect(card).toBeVisible();
  await expect(card).toContainText("Dishwasher");
  await expect(card).toContainText(/kWh today/);
  const choice = panel(page).getByRole("checkbox", { name: "Show cards above devices in 3D" });
  await expect(choice).toBeChecked();
  await choice.uncheck();
  await expect(tag(page, "Dishwasher, 1.15 kW")).toBeVisible();
  await expect(layer(page)).not.toHaveAttribute("raised");
  // This device keeps it.
  await page.reload();
  await openEnergy(page);
  await expect(tag(page, "Dishwasher, 1.15 kW")).toBeVisible();
  await expect(layer(page)).not.toHaveAttribute("raised");
  expect(errors).toEqual([]);
});

test("beside an open panel, the buttons above the plan do not cover it", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 620 });
  const errors = await open(page);
  await openEnergy(page);
  const { x } = (await panel(page).boundingBox())!;
  const chips = page.locator(".chips > *");
  expect(await chips.count()).toBeGreaterThan(8);
  for (const button of await chips.all()) {
    const box = (await button.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(x);
  }
  expect(errors).toEqual([]);
});
