import { expect, test, type Locator, type Page } from "@playwright/test";
import { calls, device, middleOf, onPlan, open, savedPlan, setState, silence } from "./helpers.ts";

const search = (page: Page): Locator => page.getByRole("region", { name: "Where is…?" });
const start = (page: Page): Promise<void> =>
  page.getByRole("button", { name: "Where is…?", exact: true }).click();
const field = (page: Page): Locator => search(page).getByRole("textbox");
const row = (page: Page, name: string): Locator =>
  search(page).getByRole("button", { name: `Show ${name} on the plan`, exact: true });

async function openIn(page: Page, view: string): Promise<string[]> {
  const errors = await open(page);
  if (view === "3d") {
    await page.getByRole("button", { name: "Show in 3D" }).click();
    await expect(page.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
  }
  return errors;
}

/** Moves the pressed mouse in small steps, like a finger. */
async function swipe(page: Page, from: { x: number; y: number }, dx: number): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + 2, { steps: 8 });
}

for (const view of ["2d", "3d"]) {
  test(`${view}: what is searched for is shown on its floor with a ring`, async ({ page }) => {
    const errors = await openIn(page, view);
    const { floors } = await savedPlan(page);
    const other = floors.find((f) => f.name === "First floor")!;
    const wanted = other.devices.find((d) => d.entity_id.startsWith("light."))!;
    const name = await page.evaluate(
      (id) => String(window.demo.home.hass.states[id]!.attributes["friendly_name"]),
      wanted.entity_id,
    );
    await start(page);
    await expect(field(page)).toBeFocused();
    await field(page).fill(name.toUpperCase());
    await row(page, name).click();
    await expect(page.locator(".pin")).toHaveCount(1);
    await expect(page.getByRole("tab", { name: other.name })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const { x, y } = await middleOf(page.locator(".pin"));
    const stage = (await page.locator(`exo-floor-planner-view-${view}`).boundingBox())!;
    expect(x).toBeGreaterThan(stage.x);
    expect(x).toBeLessThan(stage.x + stage.width);
    expect(y).toBeGreaterThan(stage.y);
    expect(y).toBeLessThan(stage.y + stage.height);
    // Nothing was switched, and the ring goes away by itself.
    expect(await calls(page)).toEqual([]);
    await expect(page.locator(".pin")).toHaveCount(0, { timeout: 12_000 });
    expect(errors).toEqual([]);
  });

  test(`${view}: a swipe over a lamp dims it, and the plan stays where it is`, async ({ page }) => {
    await openIn(page, view);
    await silence(page);
    await setState(page, "light.kitchen_ceiling", "on", {
      brightness: 128,
      supported_color_modes: ["brightness"],
    });
    const lamp = device(page, /^Kitchen ceiling, /);
    await expect(lamp).toBeVisible();
    await page.waitForTimeout(600);
    const before = await middleOf(lamp);
    await swipe(page, before, 60);
    const bubble = page.locator(".dimming");
    await expect(bubble).toHaveText("80 %");
    // Home Assistant only hears about the end.
    expect(await calls(page)).toEqual([]);
    await page.mouse.up();
    await expect(bubble).toBeHidden();
    const sent = await calls(page);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      domain: "light",
      service: "turn_on",
      data: { brightness_pct: 80 },
    });
    const after = await middleOf(lamp);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(2);

    await swipe(page, after, -250);
    await expect(bubble).toHaveText("Off");
    await page.mouse.up();
    expect((await calls(page)).pop()).toMatchObject({ domain: "light", service: "turn_off" });
  });
}

test("a swipe over a lamp without brightness moves the plan", async ({ page }) => {
  await open(page);
  await setState(page, "light.kitchen_ceiling", "on", { supported_color_modes: ["onoff"] });
  const lamp = device(page, /^Kitchen ceiling, /);
  const before = await middleOf(lamp);
  await swipe(page, before, 60);
  await page.mouse.up();
  expect((await middleOf(lamp)).x).toBeGreaterThan(before.x + 40);
  expect(await calls(page)).toEqual([]);
});

test("favourites stay with the person, and are there at once", async ({ page }) => {
  await open(page);
  await start(page);
  await expect(search(page).getByText("Tap a star")).toBeVisible();
  await field(page).fill("kitchen ceil");
  await search(page).getByRole("button", { name: "Favourite: Kitchen ceiling" }).click();
  await search(page).getByRole("button", { name: "Delete the words" }).click();
  await expect(search(page).getByRole("listitem").first()).toContainText("Kitchen ceiling");
  const kept = await page.evaluate(() => window.demo.home.userData);
  expect(kept).toEqual({ favourites: ["light.kitchen_ceiling"] });

  await search(page).getByRole("switch", { name: "Kitchen ceiling" }).click();
  await expect.poll(async () => (await calls(page)).length).toBe(1);
  await search(page).getByRole("button", { name: "Favourite: Kitchen ceiling" }).click();
  await expect(search(page).getByText("Tap a star")).toBeVisible();
});

test("words that fit nothing say so, and Escape closes the search", async ({ page }) => {
  await open(page);
  await start(page);
  await field(page).fill("submarine");
  await expect(search(page).getByRole("status")).toHaveText("Nothing on the plan has these words.");
  await field(page).press("Escape");
  await expect(field(page)).toHaveValue("");
  await field(page).press("Escape");
  await expect(search(page)).toHaveCount(0);
});

test("two quick taps on a room turn its lights off, and on again", async ({ page }) => {
  await open(page);
  await silence(page);
  await setState(page, "light.kitchen_ceiling", "on", { brightness: 200 });
  const { floors } = await savedPlan(page);
  const kitchen = floors[0]!.rooms.find((r) => r.name === "Kitchen")!;
  // Beside the lamp, which is in the middle.
  const middle = (i: 0 | 1): number =>
    kitchen.points.reduce((sum, p) => sum + p[i], 0) / kitchen.points.length;
  const [x, y] = [middle(0) + 0.2, middle(1) + 0.9];
  await page.mouse.dblclick(...(await onPlan(page, x, y)));
  await expect(page.getByText("Kitchen: lights off")).toBeVisible();
  const off = (await calls(page)).pop()!;
  expect(off).toMatchObject({ domain: "light", service: "turn_off" });
  await expect(device(page, "Kitchen ceiling, Off")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator("exo-floor-planner-room-panel")).toHaveCount(0);

  await page.mouse.dblclick(...(await onPlan(page, x, y)));
  await expect(page.getByText("Kitchen: lights on")).toBeVisible();
});
