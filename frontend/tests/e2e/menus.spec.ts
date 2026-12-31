import { expect, test, type Locator, type Page } from "@playwright/test";
import { calls, Editor, open, setState } from "./helpers.ts";

const panel = (page: Page): Locator => page.locator("exo-floor-planner-room-panel");
const part = (page: Page, name: string): Locator =>
  panel(page).getByRole("group", { name, exact: true });
const row = (page: Page, id: string): Locator => panel(page).locator(`[data-entity="${id}"]`);
const lastCall = async (page: Page): Promise<unknown> => (await calls(page)).slice(-1)[0];

/** As if somebody had chosen the modern menus on this device before. */
const modern = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
    const key = "exo-floor-planner";
    const old = JSON.parse(localStorage.getItem(key) ?? "{}") as object;
    localStorage.setItem(key, JSON.stringify({ menus: "modern", ...old }));
  });

async function openRoom(page: Page, name: string): Promise<void> {
  await page.locator("[data-room]", { hasText: name }).first().focus();
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("heading", { name, level: 2 })).toBeVisible();
}

test("the options switch the look of the menus, and this device remembers it", async ({ page }) => {
  const errors = await open(page, "page=panel");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = page.locator("exo-floor-planner-editor");
  const toggle = page.getByRole("menuitemcheckbox", { name: "Modern style" });
  await expect(editor).not.toHaveAttribute("modern");

  await page.getByRole("button", { name: "Options" }).click();
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  // The menu stays open, so one can look at both.
  await expect(toggle).toBeChecked();
  await expect(editor).toHaveAttribute("modern");

  await page.reload();
  await openRoom(page, "Living room");
  await expect(panel(page)).toHaveAttribute("modern");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: "Options" }).click();
  await toggle.click();
  await expect(editor).not.toHaveAttribute("modern");
  expect(errors).toEqual([]);
});

test("without a choice, everything looks as before", async ({ page }) => {
  await open(page);
  await openRoom(page, "Living room");
  await expect(panel(page)).not.toHaveAttribute("modern");
  await expect(part(page, "Lights")).toHaveCount(0);
  await expect(panel(page).getByRole("button", { name: /^Turn everything off/ })).toHaveCount(0);
});

test("a modern room has its devices in parts, and says how warm it is", async ({ page }) => {
  await modern(page);
  const errors = await open(page);
  await openRoom(page, "Living room");
  await expect(panel(page).locator(".air")).toHaveText("21.4 °C · 46 %");
  await setState(page, "sensor.living_room_temperature", "22.1");
  await expect(panel(page).locator(".air")).toHaveText("22.1 °C · 46 %");
  await expect(
    part(page, "Lights").locator('[data-entity="light.living_room_ceiling"]'),
  ).toHaveCount(1);
  await expect(part(page, "Media").locator('[data-entity="media_player.living_room"]')).toHaveCount(
    1,
  );
  await expect(part(page, "Climate")).toBeVisible();

  await part(page, "Lights").getByRole("button", { name: "All lights off" }).click();
  expect(await lastCall(page)).toMatchObject({ domain: "light", service: "turn_off" });
  // Only the television is still on.
  await panel(page).getByRole("button", { name: "Turn everything off (1)" }).click();
  expect(await lastCall(page)).toMatchObject({
    service: "turn_off",
    entity_id: ["media_player.living_room"],
  });
  await expect(panel(page).getByRole("button", { name: /^Turn everything off/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("everything off leaves plugs and locks alone", async ({ page }) => {
  await modern(page);
  await open(page);
  await setState(page, "lock.front_door_lock", "unlocked");
  await setState(page, "light.hall_ceiling", "on");
  await openRoom(page, "Hall");
  await expect(row(page, "lock.front_door_lock")).toBeVisible();
  await panel(page)
    .getByRole("button", { name: /^Turn everything off/ })
    .click();
  const { entity_id } = (await lastCall(page)) as { entity_id: string[] };
  expect(entity_id).toContain("light.hall_ceiling");
  expect(entity_id.filter((id) => !/^(light|fan|media_player)\./.test(id))).toEqual([]);
  await expect(row(page, "lock.front_door_lock")).toContainText("Unlocked");
});

test("a modern lamp has its brightness, its white and its colours", async ({ page }) => {
  await modern(page);
  await open(page);
  await openRoom(page, "Living room");
  const lamp = row(page, "light.living_room_ceiling");
  await expect(lamp.locator(".end")).toHaveText("75 %");
  await lamp.getByRole("slider", { name: /^Brightness/ }).fill("40");
  expect(await lastCall(page)).toMatchObject({ data: { brightness_pct: 40 } });
  await expect(lamp.locator(".end")).toHaveText("40 %");
  await lamp.getByRole("slider", { name: /^Colour temperature/ }).fill("4000");
  expect(await lastCall(page)).toMatchObject({
    service: "turn_on",
    data: { color_temp_kelvin: 4000 },
  });
  await lamp.getByRole("button", { name: /^Blue/ }).click();
  expect(await lastCall(page)).toMatchObject({ data: { rgb_color: [88, 116, 255] } });
  await lamp.getByRole("switch").click();
  await expect(lamp.getByRole("slider")).toHaveCount(0);
  await expect(lamp.getByRole("button", { name: /^Blue/ })).toHaveCount(0);
});

test("modern blinds, heating and players have all their buttons", async ({ page }) => {
  await modern(page);
  await open(page);
  await openRoom(page, "Living room");
  const blind = panel(page).locator('[data-entity^="cover."]').first();
  await blind.getByRole("slider", { name: /^Position/ }).fill("30");
  expect(await lastCall(page)).toMatchObject({
    service: "set_cover_position",
    data: { position: 30 },
  });
  await expect(blind.locator(".end")).toHaveText("30 %");
  await blind.getByRole("button", { name: "Close: " }).click();
  await expect(blind.getByRole("button", { name: "Close: " })).toBeDisabled();

  const heating = row(page, "climate.living_room_thermostat");
  await heating.getByRole("button", { name: "Warmer: " }).click();
  await expect(heating.locator("output")).toHaveText("21.5°");
  await heating.getByRole("button", { name: "auto" }).click();
  expect(await lastCall(page)).toMatchObject({
    service: "set_hvac_mode",
    data: { hvac_mode: "auto" },
  });
  await expect(heating.getByRole("button", { name: "auto" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  const tv = row(page, "media_player.living_room");
  await expect(tv).toContainText("The last lighthouse");
  await tv.getByRole("button", { name: "Pause: " }).click();
  await expect(tv.getByRole("button", { name: "Play: " })).toBeVisible();
});

test("a card can say how its menus look", async ({ page }) => {
  await modern(page);
  await open(page);
  await openRoom(page, "Living room");
  await expect(panel(page)).toHaveAttribute("modern");
  await page.locator("exo-floor-planner-card").evaluate((element) =>
    (element as unknown as { setConfig(config: object): void }).setConfig({
      type: "custom:exo-floor-planner-card",
      menus: "classic",
    }),
  );
  await expect(panel(page)).not.toHaveAttribute("modern");
});

test("the look of the menus can be chosen in 3D, unless the card says it", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(page.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
  await page.getByRole("button", { name: "View options" }).click();
  const choice = page.getByRole("group", { name: "Menu style" });
  await expect(choice.getByRole("button", { name: "Classic" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await choice.getByRole("button", { name: "Modern" }).click();
  await expect(choice.getByRole("button", { name: "Modern" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await openRoom(page, "Living room");
  await expect(panel(page)).toHaveAttribute("modern");
  await page.locator("exo-floor-planner-card").evaluate((element) =>
    (element as unknown as { setConfig(config: object): void }).setConfig({
      type: "custom:exo-floor-planner-card",
      view: "3d",
      menus: "classic",
    }),
  );
  await expect(panel(page)).not.toHaveAttribute("modern");
  await expect(choice).toHaveCount(0);
});

test("the modern furniture list folds, filters and has favourites", async ({ page }) => {
  await modern(page);
  const errors = await open(page, "page=panel");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = new Editor(page);
  await editor.button("Furniture").click();
  const list = page.locator("exo-floor-planner-catalog");
  const group = (name: string): Locator =>
    list.getByRole("button", { name: new RegExp(`^${name} \\d+$`) });
  await expect(group("Living room")).toHaveAttribute("aria-expanded", "true");
  await expect(list.getByRole("button", { name: /^Sofa \d+ × \d+ cm/ })).toBeVisible();
  await group("Living room").click();
  await expect(list.getByRole("button", { name: /^Sofa \d+ × \d+ cm/ })).toHaveCount(0);
  await group("Kitchen").click();
  await list.getByRole("button", { name: "Favourite: Dishwasher" }).click();
  await list.getByRole("button", { name: "Favourites", exact: true }).click();
  await expect(list.locator(".tile")).toHaveCount(1);
  await list.getByRole("button", { name: "Outdoor", exact: true }).click();
  await expect(group("Living room")).toHaveCount(0);
  await expect(group("Garden")).toBeVisible();

  await list.getByRole("button", { name: "All", exact: true }).click();
  await list.getByPlaceholder("Search furniture").fill("couch u");
  await expect(list.getByRole("button", { name: /^U-shaped sofa/ })).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await editor.button("Furniture").click();
  await list.getByRole("button", { name: "Favourites", exact: true }).click();
  await expect(list.getByRole("button", { name: /^Dishwasher/ })).toBeVisible();
  expect(errors).toEqual([]);
});

const WINDOWS = [
  ["exo-floor-planner-energy", /energy/i],
  ["exo-floor-planner-people", /people/i],
  ["exo-floor-planner-security", /security/i],
  ["exo-floor-planner-presets", /preset/i],
  ["exo-floor-planner-alarm", /alarm/i],
] as const;
for (const [tag, name] of WINDOWS) {
  test(`${tag} follows the look at once`, async ({ page }) => {
    await modern(page);
    const errors = await open(page);
    await page.locator(".chips").getByRole("button", { name }).first().click();
    await expect(page.locator(tag)).toHaveAttribute("modern");
    expect(errors).toEqual([]);
  });
}
