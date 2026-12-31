import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { calls, device, Editor, open, setState } from "./helpers.ts";

const TV = "media_player.living_room";
const tv = (page: Page): Locator => device(page, /^Living room TV, /);
/** It is only the linked device of a piece of furniture. */
const speaker = (page: Page): Locator => device(page, /^Study speaker, /);
const panel = (page: Page): Locator => page.locator("exo-floor-planner-media");
const button = (page: Page, name: string): Locator =>
  panel(page).getByRole("button", { name, exact: true });
const card = (page: Page, name: string): Locator =>
  page.locator("exo-floor-planner-players").getByRole("region", { name });
/** Only the titles next to the buttons. */
const withoutCards = (page: Page): Promise<void> =>
  page.locator("exo-floor-planner-card").evaluate((element) => {
    (element as unknown as { setConfig(config: object): void }).setConfig({
      type: "custom:exo-floor-planner-card",
      show_player_cards: false,
    });
  });
const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
type Box = { x: number; y: number; width: number; height: number };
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
  await expect(button(page, "Unmute")).toHaveAttribute("aria-pressed", "true");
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

test("an app has its logo, or at least a name that one can read", async ({ page }) => {
  const errors = await open(page);
  const nothing = { media_title: undefined, source: undefined, entity_picture: undefined };
  await setState(page, TV, "playing", { ...nothing, app_name: "com.netflix.ninja" });
  await expect(tv(page)).toHaveAccessibleName(/Netflix/);
  // The path of the logo, in the button on the plan and in the card.
  const logo = 'path[d^="m5.398 0"]';
  await expect(tv(page).locator(logo)).toHaveCount(1);
  await expect(card(page, "Living room TV").locator(logo)).toHaveCount(1);

  await setState(page, TV, "playing", { ...nothing, app_name: "com.disney.disneyplus" });
  await expect(tv(page)).toContainText("Disney+");
  await expect(card(page, "Living room TV").locator("b")).toHaveText("Disney+");
  await withoutCards(page);
  await tv(page).click();
  await expect(panel(page).locator(".cover")).toHaveText("Disney+");
  await expect(page.locator("body")).not.toContainText("com.disney");
  expect(errors).toEqual([]);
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
  await button(page, "Volume up").click();
  expect(await lastCall(page)).toMatchObject({ service: "volume_up" });
  await expect(panel(page).locator(".buttons button")).toHaveCount(2);

  await setState(page, TV, "unavailable");
  await expect(panel(page)).toContainText("Unavailable");
  await expect(panel(page).locator(".buttons button")).toHaveCount(0);
  await button(page, "Open in Home Assistant").click();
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
      await withoutCards(page);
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
    await withoutCards(page);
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

test.describe("a card on the plan", () => {
  for (const view of ["2D", "3D"]) {
    test(`says what plays and has the buttons, in ${view}`, async ({ page }) => {
      const errors = await open(page);
      if (view === "3D") {
        await page.getByRole("button", { name: "Show in 3D" }).click();
        await expect(page.locator("exo-floor-planner-view-3d")).toBeVisible({ timeout: 30_000 });
      }
      const music = card(page, "Study speaker");
      await expect(music).toBeInViewport({ ratio: 0.99 });
      await expect(music).toContainText("Playing");
      await expect(music).toContainText("Paper boats");
      await expect(music).toContainText("The Lanterns");
      await expect(music).toContainText("45 %");
      await expect(music.locator("img")).toBeVisible();

      await music.getByRole("button", { name: "Next" }).click();
      expect(await lastCall(page)).toMatchObject({
        service: "media_next_track",
        entity_id: ["media_player.study_speaker"],
      });
      await music.getByLabel("Volume").fill("70");
      expect(await lastCall(page)).toMatchObject({
        service: "volume_set",
        data: { volume_level: 0.7 },
      });
      await expect(music).toContainText("70 %");
      // After a pause, one can go on.
      await music.getByRole("button", { name: "Pause" }).click();
      await expect(music).toContainText("Paused");
      await music.getByRole("button", { name: "Play" }).click();
      await expect(music).toContainText("Playing");
      await expect(panel(page)).toHaveCount(0);

      const film = card(page, "Living room TV");
      // In 3D they move for a moment, until everything has its place.
      await expect
        .poll(async () => overlap((await film.boundingBox())!, (await music.boundingBox())!))
        .toBe(0);
      await film.getByTitle("Show player").click();
      await expect(panel(page)).toContainText("The last lighthouse");
      expect(errors).toEqual([]);
    });
  }

  test("goes away when the player is off, and comes back", async ({ page }) => {
    await open(page);
    await expect(card(page, "Living room TV")).toBeVisible();
    await setState(page, TV, "off");
    await expect(card(page, "Living room TV")).toHaveCount(0);
    await setState(page, TV, "on", {
      media_title: undefined,
      app_name: undefined,
      source: undefined,
    });
    await expect(card(page, "Living room TV").locator("b")).toHaveText("On");
  });

  test("moving the volume does not move the plan, and the card follows the plan", async ({
    page,
  }) => {
    await open(page);
    const music = card(page, "Study speaker");
    await expect(music).toBeVisible();
    const before = (await speaker(page).boundingBox())!;
    const slider = (await music.getByLabel("Volume").boundingBox())!;
    await page.mouse.move(slider.x + slider.width / 2, slider.y + slider.height / 2);
    await page.mouse.down();
    await page.mouse.move(slider.x + slider.width - 4, slider.y + 40, { steps: 4 });
    await page.mouse.up();
    expect(await lastCall(page)).toMatchObject({ service: "volume_set" });
    expect((await speaker(page).boundingBox())!.x).toBeCloseTo(before.x, 0);

    const first = (await music.boundingBox())!;
    await page.mouse.move(700, 700);
    await page.mouse.down();
    await page.mouse.move(740, 690, { steps: 4 });
    await page.mouse.up();
    expect((await music.boundingBox())!.x).toBeGreaterThan(first.x + 20);
  });

  test("can be switched off", async ({ page }) => {
    await open(page);
    await expect(card(page, "Study speaker")).toBeVisible();
    await withoutCards(page);
    await expect(card(page, "Study speaker")).toHaveCount(0);
    await expect(speaker(page).getByText("Paper boats")).toBeVisible();
  });

  test("gets small with its button, also after a new start, and comes back", async ({ page }) => {
    await open(page);
    await card(page, "Study speaker").getByRole("button", { name: "Show title only" }).click();
    await expect(card(page, "Study speaker")).toHaveCount(0);
    await expect(speaker(page).getByText("Paper boats")).toBeVisible();
    await expect(card(page, "Living room TV")).toBeVisible();

    await page.reload();
    await expect(card(page, "Living room TV")).toBeVisible();
    await expect(card(page, "Study speaker")).toHaveCount(0);
    await speaker(page).click();
    const toggle = panel(page).getByRole("button", { name: "Show player on the plan" });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await button(page, "Close").click();
    await expect(card(page, "Study speaker")).toBeVisible();
  });

  test("makes room for the energy", async ({ page }) => {
    await open(page);
    await expect(card(page, "Study speaker")).toBeVisible();
    await page.locator("exo-floor-planner-energy-chip button").click();
    await expect(card(page, "Study speaker")).toHaveCount(0);
  });
});

test.describe("cards on a phone", () => {
  const { viewport, isMobile, hasTouch, userAgent } = devices["Pixel 7"];
  test.use({ viewport, isMobile, hasTouch, userAgent });

  test("are completely on the screen, and not below the buttons", async ({ page }) => {
    await open(page);
    const all = page.locator("exo-floor-planner-players section");
    await expect(all).toHaveCount(1);
    const chips = page.locator(".chips > button, .chips > exo-floor-planner-energy-chip");
    for (const one of await all.all()) {
      await expect(one).toBeInViewport({ ratio: 0.99 });
      const box = (await one.boundingBox())!;
      for (const chip of await chips.all()) {
        expect(overlap(box, (await chip.boundingBox())!)).toBe(0);
      }
    }
    await all.first().getByRole("button", { name: "Pause" }).tap();
    expect(await lastCall(page)).toMatchObject({ service: "media_pause" });
  });
});
