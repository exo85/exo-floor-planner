import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { calls, device, Editor, open, setState } from "./helpers.ts";

const TV = "media_player.living_room";
const tv = (page: Page): Locator => device(page, /^Living room TV, /);
/** It is only the linked device of a piece of furniture. */
const speaker = (page: Page): Locator => device(page, /^Study speaker, /);
const panel = (page: Page): Locator => page.locator("exo-floor-planner-media");
const button = (page: Page, name: string): Locator =>
  panel(page).getByRole("button", { name, exact: true });
const lastCall = async (page: Page): Promise<unknown> => (await calls(page)).pop();

test("the plan shows what plays, and a tap opens the player", async ({ page }) => {
  const errors = await open(page);
  await expect(tv(page)).toContainText("The last lighthouse");
  await expect(tv(page).locator(".cover img")).toBeVisible();

  await tv(page).click();
  await expect(panel(page)).toContainText("The last lighthouse");
  await expect(panel(page)).toContainText("45:");
  await button(page, "Pause").click();
  expect(await lastCall(page)).toMatchObject({
    domain: "media_player",
    service: "media_pause",
    entity_id: [TV],
  });
  await button(page, "Play").click();
  await expect(button(page, "Pause")).toBeVisible();
  await button(page, "Next").click();
  expect(await lastCall(page)).toMatchObject({ service: "media_next_track" });

  await panel(page).getByLabel("Volume").fill("60");
  expect(await lastCall(page)).toMatchObject({
    service: "volume_set",
    data: { volume_level: 0.6 },
  });
  await expect(panel(page)).toContainText("60 %");
  await panel(page).getByLabel("Position").fill("600");
  expect(await lastCall(page)).toMatchObject({
    service: "media_seek",
    data: { seek_position: 600 },
  });
  await panel(page).getByLabel("Source").selectOption("HDMI 1");
  expect(await lastCall(page)).toMatchObject({
    service: "select_source",
    data: { source: "HDMI 1" },
  });
  await button(page, "Mute").click();
  await expect(button(page, "Sound on")).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("a player that is linked to furniture is on the plan as well", async ({ page }) => {
  await open(page);
  await expect(speaker(page)).toContainText("Paper boats");
  await speaker(page).click();
  await expect(panel(page)).toContainText("The Lanterns");
  await button(page, "Repeat: off").click();
  await expect(button(page, "Repeat: all")).toBeVisible();
});

test("it turns off and on again", async ({ page }) => {
  await open(page);
  await tv(page).click();
  await button(page, "Turn off").click();
  await expect(button(page, "Turn on")).toBeVisible();
  // An old title in the attributes is not shown.
  await expect(panel(page)).not.toContainText("The last lighthouse");
  await expect(tv(page)).not.toContainText("The last lighthouse");
  await button(page, "Turn on").click();
  await expect(tv(page)).toContainText("The last lighthouse");
});

test("only buttons that the player understands", async ({ page }) => {
  await open(page);
  await setState(page, TV, "on", {
    supported_features: 1024,
    volume_level: undefined,
    media_title: undefined,
    source_list: undefined,
  });
  await tv(page).click();
  await expect(panel(page)).toContainText("Demo films");
  await button(page, "Louder").click();
  expect(await lastCall(page)).toMatchObject({ service: "volume_up" });
  await expect(panel(page).locator(".buttons button")).toHaveCount(2);

  await setState(page, TV, "unavailable");
  await expect(panel(page)).toContainText("Unavailable");
  await expect(panel(page).locator(".buttons button")).toHaveCount(0);
  await button(page, "More in Home Assistant").click();
  await expect(page.locator("dialog.more-info")).toContainText("Living room TV");
});

test("pictures from the internet are not loaded", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => asked.push(r.url()));
  await open(page);
  await setState(page, TV, "playing", { entity_picture: "https://pictures.example/a.jpg" });
  await expect(tv(page).locator(".cover img")).toHaveCount(0);
  await expect(tv(page).locator(".cover svg, .cover ha-state-icon")).toBeVisible();
  await tv(page).click();
  await expect(panel(page).locator(".cover svg")).toBeVisible();
  expect(asked.filter((url) => url.includes("pictures.example"))).toEqual([]);
});

test("the list of a room has the title and the volume, and opens the player", async ({ page }) => {
  await open(page);
  await page.locator("[data-room]", { hasText: "Living room" }).click();
  const row = page.locator(`exo-floor-planner-room-panel [data-entity="${TV}"]`);
  await expect(row).toContainText("Playing: The last lighthouse");
  await row.getByLabel("Volume: Living room TV").fill("0");
  expect(await lastCall(page)).toMatchObject({ service: "volume_set", data: { volume_level: 0 } });
  await row.getByRole("button", { name: /^TV/ }).click();
  await expect(panel(page)).toBeVisible();
  await expect(page.locator("exo-floor-planner-room-panel")).toHaveCount(0);
  await button(page, "Close").click();
  await expect(panel(page)).toHaveCount(0);
});

test("there is space for one window", async ({ page }) => {
  await open(page);
  await tv(page).click();
  await expect(panel(page)).toBeVisible();
  await page.getByRole("button", { name: /^People and rooms/ }).click();
  await expect(panel(page)).toHaveCount(0);
  await tv(page).click();
  await expect(panel(page)).toBeVisible();
  await page.locator("[data-room]", { hasText: "Kitchen" }).click();
  await expect(panel(page)).toHaveCount(0);
});

test("without a title, the plan says that it is on", async ({ page }) => {
  await open(page);
  const nothing = { media_title: undefined, app_name: undefined, source: undefined };
  await setState(page, TV, "on", nothing);
  await expect(tv(page).locator("span")).toHaveText("On");
  await setState(page, TV, "playing", nothing);
  await expect(tv(page).locator("span")).toHaveText("Playing");
  await setState(page, TV, "off", nothing);
  await expect(tv(page).locator("span")).toHaveCount(0);
});

test("the editor shows the player of a piece of furniture, and a tap selects the piece", async ({
  page,
}) => {
  await new Editor(page).start();
  await expect(speaker(page)).toContainText("Paper boats");
  const { x, y, width, height } = (await speaker(page).boundingBox())!;
  await page.mouse.click(x + width / 2, y + height / 2);
  await expect(page.locator("aside")).toContainText("Smart speaker");
});

test("the players are in 3D as well", async ({ page }) => {
  const errors = await open(page);
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(page.locator("exo-floor-planner-view-3d")).toBeVisible({ timeout: 30_000 });
  await expect(speaker(page)).toBeVisible();
  await speaker(page).focus();
  await page.keyboard.press("Enter");
  await expect(panel(page)).toContainText("Paper boats");
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  const { viewport, isMobile, hasTouch, userAgent } = devices["Pixel 7"];
  test.use({ viewport, isMobile, hasTouch, userAgent });

  for (const view of ["2D", "3D"]) {
    test(`what plays can be read on the whole plan in ${view}`, async ({ page }) => {
      await open(page);
      if (view === "3D") {
        await page.getByRole("button", { name: "Show in 3D" }).click();
        await expect(page.locator("exo-floor-planner-view-3d")).toBeVisible({ timeout: 30_000 });
      }
      for (const [player, title] of [
        [tv(page), "The last lighthouse"],
        [speaker(page), "Paper boats"],
      ] as const) {
        const text = player.getByText(title);
        await expect(text).toBeVisible();
        const { width, height } = (await text.boundingBox())!;
        expect(width).toBeGreaterThan(40);
        expect(height).toBeGreaterThan(10);
        await expect(player).toBeInViewport({ ratio: 0.99 });
      }
      // What only waits stays small.
      await setState(page, TV, "paused");
      await expect(tv(page).locator("span")).toBeHidden();
    });
  }

  test("the players do not cover each other, and a tap opens the right one", async ({ page }) => {
    await open(page);
    const [a, b] = [(await tv(page).boundingBox())!, (await speaker(page).boundingBox())!];
    const wide = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const high = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    expect(Math.min(wide, high)).toBeLessThan(6);
    await speaker(page).tap();
    await expect(panel(page)).toContainText("The Lanterns");
    await button(page, "Close").click();
    await tv(page).tap();
    await expect(panel(page)).toContainText("The last lighthouse");
  });

  test("the buttons are there without scrolling", async ({ page }) => {
    await open(page);
    await tv(page).tap();
    await expect(button(page, "Pause")).toBeInViewport({ ratio: 1 });
  });
});
