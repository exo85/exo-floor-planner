import { expect, test, type Locator, type Page } from "@playwright/test";
import { calls, Editor, onPlainDay, open, savedPlan, setState, silence } from "./helpers.ts";

const MACHINE = "switch.washing_machine";
const ENERGY = "sensor.washing_machine_energy";
const POWER = "sensor.washing_machine_power";

const button = (page: Page, name: RegExp): Locator =>
  page.locator("[data-device]").and(page.getByRole("button", { name }));
const at = async (page: Page, entity: string): Promise<[number, number]> => {
  const { x, y } = (await savedPlan(page)).floors[0]!.devices.find((d) => d.entity_id === entity)!;
  return [x, y];
};

test("two buttons of the same device become one, with or without the period", async ({ page }) => {
  await onPlainDay(page);
  const editor = new Editor(page);
  const errors = await editor.start("");
  await editor.tap(...(await at(page, MACHINE)));
  const inspector = page.getByRole("complementary", { name: "Properties" });
  const machine = button(page, /^Washing machine, /);
  await expect(button(page, /^Washing machine energy/)).toHaveCount(1);
  await inspector.getByRole("button", { name: "Merge with “Energy”" }).click();
  await expect(button(page, /^Washing machine energy/)).toHaveCount(0);
  await expect(machine).toHaveText(/^\s*23 kWh\s+this month\s*$/);

  await inspector.getByRole("button", { name: "Add “Power”" }).click();
  await expect(machine).toHaveText(/^\s*23 kWh\s+this month\s*0 W\s*$/);
  await inspector.getByRole("checkbox", { name: /^Show the time/ }).uncheck();
  await expect(machine).toHaveText(/^\s*23 kWh\s*0 W\s*$/);
  // Whoever points at it can still read which time it is.
  await expect(machine).toHaveAttribute("title", /Energy: 23 kWh this month, Power: 0 W/);
  await inspector.getByLabel("Label").first().fill("Used");
  await expect(machine).toHaveText(/^\s*Used 23 kWh\s*0 W\s*$/);

  // It is one step back, and forward again.
  const saved = await editor.save();
  const devices = saved.floors[0]!.devices;
  expect(devices.some((d) => d.entity_id === ENERGY)).toBe(false);
  expect(devices.find((d) => d.entity_id === MACHINE)).toMatchObject({
    show_period: false,
    values: [
      { entity: ENERGY, name: "Used", period: "month" },
      { entity: POWER, name: null, period: null },
    ],
  });
  await editor.button("Close the editor").click();

  // The values change while one looks at them, and the button still switches the machine.
  await silence(page);
  await setState(page, POWER, "430");
  await expect(machine).toContainText("430 W");
  await machine.click();
  expect(await calls(page)).toEqual([
    expect.objectContaining({ service: "toggle", entity_id: [MACHINE] }),
  ]);
  await setState(page, POWER, "unavailable");
  await expect(machine).toContainText("Unavailable");

  // The list of its room always says the time.
  await page.locator("[data-room]", { hasText: "Utility" }).first().focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(`[data-entity="${MACHINE}"]`)).toContainText("Used: 23 kWh this month");
  expect(errors).toEqual([]);
});

test("a value can also move into the button of its device", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  await editor.tap(...(await at(page, ENERGY)));
  const inspector = page.getByRole("complementary", { name: "Properties" });
  await inspector.getByRole("button", { name: "Move into the “Washing machine” button" }).click();
  await expect(
    inspector.getByRole("heading", { name: "Washing machine", exact: true }),
  ).toBeVisible();
  await expect(button(page, /^Washing machine energy/)).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(button(page, /^Washing machine energy/)).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("a counter can hide its period", async ({ page }) => {
  await onPlainDay(page);
  const editor = new Editor(page);
  await editor.start("");
  await editor.tap(...(await at(page, ENERGY)));
  const marker = button(page, /^Washing machine energy/);
  await page.getByRole("checkbox", { name: /^Show the time/ }).uncheck();
  await expect(marker).toHaveText(/^\s*23 kWh\s*$/);
  await expect(marker).toHaveAttribute("title", /this month/);
});

test("furniture tells whether its device is on, and what it needs right now", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  const plan = await savedPlan(page);
  const piece = plan.floors[0]!.furniture.find((f) => f.type === "fridge")!;
  await editor.tap(piece.x, piece.y);
  const inspector = page.getByRole("complementary", { name: "Properties" });
  await inspector.locator(".field", { hasText: "Linked device" }).locator(".chooser").click();
  await page.getByRole("searchbox").fill("washing");
  await page.locator("exo-floor-planner-entity-list .option", { hasText: MACHINE }).click();
  await inspector.getByLabel("Show status on the plan").check();
  const plate = button(page, /^Washing machine, Off/).filter({ hasText: "Off" });
  await expect(plate).toHaveText(/^\s*Off\s*$/);
  await inspector.getByRole("button", { name: "Add “Power”" }).click();
  await expect(plate).toHaveText(/^\s*Off\s*0 W\s*$/);
  // A tap on something with a plug opens its window, until somebody wants it to switch.
  await expect(inspector.getByLabel("When tapped")).toHaveValue("default");

  const saved = await editor.save();
  const { id } = piece;
  expect(saved.floors[0]!.furniture.find((f) => f.id === id)).toMatchObject({
    entity: MACHINE,
    show_state: true,
    values: [{ entity: POWER, name: null, period: null }],
    tap_action: null,
  });
  await editor.button("Close the editor").click();
  await silence(page);
  await setState(page, MACHINE, "on");
  await setState(page, POWER, "1930");
  const now = button(page, /^Washing machine, On/).filter({ hasText: "W" });
  await expect(now).toHaveText(/^\s*On\s*1930 W\s*$/);
  await now.click();
  await expect(page.getByRole("dialog")).toContainText("Washing machine");
  expect(await calls(page)).toEqual([]);
  await page.getByRole("dialog").getByRole("button").first().click();

  await page.getByRole("button", { name: "Show in 3D", exact: true }).click();
  await expect(page.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
  await expect(now).toHaveText(/^\s*On\s*1930 W\s*$/);
  expect(errors).toEqual([]);
});

test("on a small plan, buttons stay small", async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 700 });
  await open(page);
  const plate = button(page, /^Dishwasher power, 1150 W, Dishwasher energy: /);
  await expect(plate).toBeVisible();
  await expect(plate.locator(".extras")).toBeHidden();
});
