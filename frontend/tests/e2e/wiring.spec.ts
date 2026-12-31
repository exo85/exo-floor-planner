import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { Editor, calls, onPlan, open, savedPlan, setState } from "./helpers.ts";

const chip = (page: Page): Locator => page.getByRole("button", { name: "Electrics", exact: true });
const panel = (page: Page): Locator => page.locator("exo-floor-planner-wiring");
const layer = (page: Page): Locator => page.locator("exo-floor-planner-wiring-layer");
const breaker = (page: Page, name: string): Locator => panel(page).getByTitle(`Show ${name}`);
const tab = (page: Page, name: string): Locator =>
  panel(page).getByRole("button", { name, exact: true });
const strong = (page: Page): Locator => layer(page).locator(".wire-mark:not(.dim)");

const configure = (page: Page, config: object): Promise<void> =>
  page.locator("exo-floor-planner-card").evaluate(
    (element, more) =>
      (element as unknown as { setConfig(config: object): void }).setConfig({
        type: "custom:exo-floor-planner-card",
        ...more,
      }),
    config,
  );

test("a breaker shows what hangs on it, also on another floor", async ({ page }) => {
  const errors = await open(page);
  await expect(layer(page)).toHaveCount(0);
  await chip(page).click();
  await expect(panel(page)).toContainText("never use this plan to decide where to drill");
  await expect(layer(page).locator(".cable").first()).toBeAttached();
  // Its own signs, not the buttons that switch something.
  await expect(page.locator("[data-device]")).toHaveCount(0);

  await breaker(page, "F1 Living room").click();
  await expect(strong(page)).toHaveCount(6);
  await expect(panel(page).getByRole("button", { name: /Behind the TV/ })).toBeVisible();

  // Nothing of it is on this floor.
  await breaker(page, "F10 Attic").click();
  await expect(page.locator("exo-floor-planner-view-2d").getByText("Studio")).toBeVisible();
  await expect(strong(page)).toHaveCount(5);
  await breaker(page, "F10 Attic").click();
  await expect(layer(page).locator(".wire-mark.dim")).toHaveCount(0);

  await chip(page).click();
  await expect(layer(page)).toHaveCount(0);
  await expect(page.locator("[data-device]").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("the state of a breaker is live", async ({ page }) => {
  await open(page);
  await chip(page).click();
  await setState(page, "switch.washing_machine", "on");
  await expect(breaker(page, "F4 Washing machine")).toContainText("On");
  await setState(page, "switch.washing_machine", "off");
  await expect(breaker(page, "F4 Washing machine")).toContainText("Off");
  await setState(page, "sensor.dishwasher_power", "unavailable");
  await expect(breaker(page, "F3 Dishwasher")).toContainText(/unavailable|no answer/i);
});

test("a tap on the plan tells about a lamp, and switches nothing", async ({ page }) => {
  await open(page);
  await chip(page).click();
  await page.mouse.click(...(await onPlan(page, 8.6, 2.5)));
  const chosen = panel(page).getByRole("status");
  await expect(chosen).toContainText("Kitchen ceiling");
  await expect(chosen).toContainText("F5 Lights ground floor");
  await expect(chosen).toContainText("By the door to the kitchen");
  expect(await calls(page)).toEqual([]);
  await chosen.getByRole("button", { name: "Show all" }).click();
  await expect(chosen).toHaveCount(0);
});

test("switches and the network have their own lists", async ({ page }) => {
  await open(page);
  await chip(page).click();
  await tab(page, "Switches").click();
  await expect(layer(page).locator(".cable")).toHaveCount(0);
  await expect(layer(page).locator(".wire-link")).toHaveCount(3);
  await panel(page)
    .getByRole("button", { name: /Foot of the stairs/ })
    .click();
  // The lamp is on the floor above.
  await expect(panel(page).getByRole("status")).toContainText("Landing light");

  await tab(page, "Network").click();
  await expect(panel(page)).toContainText("Cables run from: Storage, Attic");
  await expect(layer(page).locator(".cable")).toHaveCount(1);
});

test("other windows make space, and the other way round", async ({ page }) => {
  await open(page);
  await chip(page).click();
  await expect(panel(page)).toBeVisible();
  await page.getByRole("button", { name: /^People and rooms/ }).click();
  await expect(panel(page)).toHaveCount(0);
  await chip(page).click();
  await expect(page.locator("exo-floor-planner-people")).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
});

test("a card can hide the button", async ({ page }) => {
  await open(page);
  await expect(chip(page)).toBeVisible();
  await configure(page, { show_wiring: false });
  await expect(chip(page)).toHaveCount(0);
});

test("without breakers and sockets there is no button", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 4, 3);
  await editor.save();
  await editor.button("Close the editor").click();
  await expect(page.locator("exo-floor-planner-view-2d")).toBeVisible();
  await expect(chip(page)).toHaveCount(0);
});

test("the installation is in 3D as well", async ({ page }) => {
  const errors = await open(page);
  await chip(page).click();
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(page.locator("exo-floor-planner-view-3d")).toBeVisible({ timeout: 30_000 });
  await expect(layer(page).locator(".cable").first()).toHaveAttribute("d", /^M/, {
    timeout: 20_000,
  });
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  const { viewport, isMobile, hasTouch, userAgent } = devices["Pixel 7"];
  test.use({ viewport, isMobile, hasTouch, userAgent });

  test("the list is below the plan", async ({ page }) => {
    await open(page);
    await chip(page).tap();
    await breaker(page, "F2 Kitchen sockets").tap();
    await expect(strong(page)).toHaveCount(4);
    const plan = (await page.locator("exo-floor-planner-view-2d").boundingBox())!;
    const list = (await panel(page).boundingBox())!;
    expect(list.y).toBeGreaterThanOrEqual(plan.y + plan.height - 1);
    expect(list.width).toBeLessThanOrEqual(viewport.width);
  });
});

test.describe("in the editor", () => {
  const marks = (editor: Editor): Locator => editor.canvas.locator(".wire-mark");
  const field = (page: Page, name: string): Locator =>
    page.locator("aside label.field").filter({ hasText: name }).locator("input").first();

  test("sockets go to the wall, one with every tap, and hang on the last breaker", async ({
    page,
  }) => {
    const editor = new Editor(page);
    const errors = await editor.start();
    const before = (await savedPlan(page)).floors[0]!.wiring.length;
    await expect(marks(editor)).toHaveCount(0);
    await editor.tool("Electrics");
    await expect(marks(editor).first()).toBeAttached();

    await editor.button("Add a breaker").click();
    await field(page, "Name").fill("Workshop");
    await field(page, "Rated current").fill("20");
    await field(page, "Rated current").blur();
    await page.locator("aside").getByRole("radio", { name: "Socket", exact: true }).click();
    await editor.tap(13, 8.1);
    await editor.tap(12.2, 8.1);
    await field(page, "Custom name").fill("Workbench");

    const plan = await editor.save();
    const added = plan.floors[0]!.wiring.slice(before);
    const workshop = plan.circuits[plan.circuits.length - 1]!;
    expect(workshop).toMatchObject({ name: "Workshop", number: "F11", amps: 20 });
    expect(added.map((w) => [w.kind, w.circuit_id, w.label])).toEqual([
      ["socket", workshop.id, null],
      ["socket", workshop.id, "Workbench"],
    ]);
    for (const { y } of added) expect(Math.abs(y - 8.25)).toBeLessThan(0.15);
    expect(errors).toEqual([]);
  });

  test("a socket can be dragged, deleted and brought back", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start();
    await editor.tool("Electrics");
    const old = (await savedPlan(page)).floors[0]!.wiring.find((w) => w.label === "Old socket")!;
    const count = await marks(editor).count();
    await editor.drag(old.x, old.y, old.x + 0.03, old.y - 1);
    const now = (await editor.save()).floors[0]!.wiring.find((w) => w.id === old.id)!;
    expect(now.y).toBeCloseTo(old.y - 1, 1);
    expect(now.x).toBeCloseTo(old.x, 2);

    await editor.canvas.getByRole("button", { name: /^Delete: Old socket/ }).click();
    await expect(marks(editor)).toHaveCount(count - 1);
    await editor.button("Undo").first().click();
    await expect(marks(editor)).toHaveCount(count);
    // With the other tools, nobody sees them or hits them by accident.
    await editor.tool("Select");
    await expect(marks(editor)).toHaveCount(0);
  });

  test("lamps and devices are tapped to go to a breaker or a switch", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start();
    await editor.tool("Electrics");
    const aside = page.locator("aside");
    await aside.getByRole("button", { name: /^F6 Study/ }).click();
    await editor.button("Choose what is connected").click();
    // The coffee machine was on another breaker, and the desk lamp is taken off.
    await editor.tap(6.65, 0.75);
    await editor.tap(0.7, 7.5);
    await editor.button("Done").click();
    let plan = await editor.save();
    const entities = (name: string): readonly string[] =>
      plan.circuits.find((c) => c.name === name)!.entities;
    expect(entities("Study")).toEqual(["switch.coffee_machine"]);
    expect(entities("Kitchen sockets")).toEqual(["light.kitchen_counter"]);

    const hall = plan.floors[0]!.wiring.find((w) => w.controls.includes("light.hall_ceiling"))!;
    await editor.tap(hall.x, hall.y);
    await editor.button("Choose what it controls").click();
    await editor.tap(9.5, 5.3);
    await editor.button("Done").click();
    await expect(aside).toContainText("Toilet light");
    plan = await editor.save();
    expect(plan.floors[0]!.wiring.find((w) => w.id === hall.id)!.controls).toEqual([
      "light.hall_ceiling",
      "light.toilet_light",
    ]);
  });

  test("a deleted breaker leaves its sockets without one", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start();
    await editor.tool("Electrics");
    const aside = page.locator("aside");
    await aside.getByRole("button", { name: /^F1 Living room/ }).click();
    await editor.button("Remove F1 Living room").click();
    const plan = await editor.save();
    expect(plan.circuits).toHaveLength(9);
    expect(plan.floors[0]!.wiring.find((w) => w.label === "Behind the TV")!.circuit_id).toBeNull();
  });

  test("a copied socket keeps its breaker", async ({ page }) => {
    const editor = new Editor(page);
    await editor.start();
    await editor.tool("Electrics");
    const desk = (await savedPlan(page)).floors[0]!.wiring.find((w) => w.label === "Desk")!;
    await editor.tap(desk.x, desk.y);
    await page.keyboard.press("Control+c");
    await page.keyboard.press("Control+v");
    const plan = await editor.save();
    const copies = plan.floors[0]!.wiring.filter((w) => w.label === "Desk");
    expect(copies.map((w) => w.circuit_id)).toEqual([desk.circuit_id, desk.circuit_id]);
    expect(copies[0]!.id).not.toBe(copies[1]!.id);
  });
});
