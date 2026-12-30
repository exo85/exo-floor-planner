import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { calls, onPlan, open, setState, silence } from "./helpers.ts";

const panel = (page: Page): Locator => page.locator("exo-floor-planner-room-panel");
const row = (page: Page, id: string): Locator => panel(page).locator(`[data-entity="${id}"]`);

/** Opens a room with the keyboard, which works wherever its name is. */
async function openRoom(page: Page, name: string): Promise<void> {
  await page.locator("[data-room]", { hasText: name }).first().focus();
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("heading", { name })).toBeVisible();
}

const lastCall = async (page: Page): Promise<unknown> => (await calls(page)).slice(-1)[0];

test("a room shows its devices, and all its lights go off together", async ({ page }) => {
  const errors = await open(page);
  await openRoom(page, "Living room");
  await expect(row(page, "light.living_room_ceiling")).toContainText("Ceiling");
  await expect(row(page, "light.living_room_ceiling").getByRole("switch")).toBeChecked();
  // Not on the plan, but in the area.
  await expect(row(page, "scene.movie_night")).toContainText("Movie night");
  // A study lamp is somewhere else.
  await expect(row(page, "light.study_desk_lamp")).toHaveCount(0);

  await panel(page).getByRole("button", { name: "All lights off" }).click();
  expect(await calls(page)).toEqual([
    {
      domain: "light",
      service: "turn_off",
      data: {},
      entity_id: [
        "light.living_room_ceiling",
        "light.living_room_floor_lamp",
        "light.living_room_tv_strip",
        // It has no icon. The floor lamp of the furniture is its button.
        "light.reading_lamp",
      ],
    },
  ]);
  await expect(panel(page).getByRole("button", { name: "All lights off" })).toBeDisabled();
  await expect(row(page, "light.living_room_ceiling").getByRole("switch")).not.toBeChecked();
  // The lamps on the plan follow.
  await expect(page.locator('[data-device][aria-label^="Living room ceiling"]')).not.toHaveClass(
    /\bon\b/,
  );
  await panel(page).getByRole("button", { name: "Close this list" }).click();
  await expect(panel(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("one tap opens a room, a second one closes it, and two quick ones show everything", async ({
  page,
}) => {
  await open(page);
  await silence(page);
  const view = page.locator("exo-floor-planner-view-2d");
  const zoom = (): Promise<number> =>
    view.evaluate((element) => (element as unknown as { view: { zoom: number } }).view.zoom);
  const start = await zoom();
  const stairs = [4.9, 7.6] as const;
  // Outside of the rooms: to the whole garden, and back to the house.
  await page.mouse.dblclick(...(await onPlan(page, 11, 0.5)));
  await expect.poll(zoom).toBeLessThan(start * 0.7);
  await page.waitForTimeout(400);
  await expect(panel(page)).toHaveCount(0);
  await page.mouse.dblclick(...(await onPlan(page, -6, 3)));
  await expect.poll(zoom).toBeCloseTo(start, 1);
  await page.waitForTimeout(400);
  await expect(panel(page)).toHaveCount(0);

  await page.mouse.click(...(await onPlan(page, ...stairs)));
  await expect(panel(page)).toHaveCount(1);
  const name = await panel(page).getByRole("heading").textContent();
  await page.locator("[data-room]", { hasText: name!.trim() }).focus();
  await page.keyboard.press("Enter");
  await expect(panel(page)).toHaveCount(0);
});

test("every kind of device has its control", async ({ page }) => {
  const errors = await open(page);
  await openRoom(page, "Living room");

  const slider = row(page, "light.living_room_ceiling").getByRole("slider");
  await slider.fill("40");
  expect(await lastCall(page)).toMatchObject({
    domain: "light",
    service: "turn_on",
    data: { brightness_pct: 40 },
  });
  await expect(row(page, "light.living_room_ceiling")).toContainText("40 %");

  const heating = row(page, "climate.living_room_thermostat");
  await expect(heating).toContainText("21.4");
  await heating.getByRole("button", { name: "Warmer: " }).click();
  expect(await lastCall(page)).toMatchObject({
    service: "set_temperature",
    data: { temperature: 21.5 },
  });
  await expect(heating.locator("output")).toHaveText("21.5°");

  const tv = row(page, "media_player.living_room");
  await tv.getByRole("button", { name: "Pause: " }).click();
  await expect(tv.getByRole("button", { name: "Play: " })).toBeVisible();

  const vacuum = row(page, "vacuum.robot_vacuum");
  await vacuum.getByRole("button", { name: "Start: " }).click();
  await expect(vacuum.getByRole("button", { name: "Go to the dock: " })).toBeVisible();

  const blind = panel(page).locator('[data-entity^="cover."]').first();
  await blind.getByRole("button", { name: "Close: " }).click();
  await expect(blind).toContainText("Closed");
  await expect(blind.getByRole("button", { name: "Close: " })).toBeDisabled();

  await row(page, "scene.movie_night").getByRole("button", { name: "Start: " }).click();
  expect(await lastCall(page)).toMatchObject({ domain: "scene", service: "turn_on" });

  // Everything else is in the dialog of Home Assistant.
  await vacuum.getByRole("button", { name: /^Robot vacuum/ }).click();
  await expect(page.locator("dialog.more-info")).toContainText("Robot vacuum");
  expect(errors).toEqual([]);
});

test("locks and garage doors ask first, in the panel as well", async ({ page }) => {
  await open(page);
  await openRoom(page, "Hall");
  await row(page, "lock.front_door_lock").getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("This changes: Front door lock")).toBeVisible();
  await page.keyboard.press("Escape");
  expect(await calls(page)).toEqual([]);
  await row(page, "lock.front_door_lock").getByRole("button", { name: "Unlock" }).click();
  await page.waitForTimeout(550); // A second tap right away does not count.
  await page.getByRole("button", { name: "Yes, continue" }).click();
  await expect.poll(() => calls(page)).toMatchObject([{ domain: "lock", service: "unlock" }]);

  await openRoom(page, "Garage");
  const door = panel(page).locator('[data-entity^="cover."]');
  await door.getByRole("button", { name: "Open: " }).click();
  await expect(page.getByText(/^This changes: /)).toBeVisible();
  await page.keyboard.press("Escape");
  expect(await calls(page)).toHaveLength(1);
});

test("broken devices are shown as broken, without a control", async ({ page }) => {
  await open(page);
  await openRoom(page, "Utility room");
  const broken = row(page, "light.utility_room_light");
  await expect(broken).toContainText("Unavailable");
  await expect(broken.getByRole("switch")).toHaveCount(0);
  await setState(page, "light.utility_room_light", "on");
  await expect(broken.getByRole("switch")).toBeChecked();
});

test("values have colours", async ({ page }) => {
  await open(page);
  const dot = (id: string): Promise<string> =>
    page
      .locator(`[data-device][title^="${id}"] .level`)
      .evaluate((e) => getComputedStyle(e).backgroundColor);
  const cold = await dot("Garage temperature");
  await setState(page, "sensor.garage_temperature", "35");
  await expect.poll(() => dot("Garage temperature")).not.toBe(cold);
});

test("a person is shown with the picture from Home Assistant, but never from elsewhere", async ({
  page,
}) => {
  await open(page);
  const lock = page.locator('[data-device][title^="Front door lock"]');
  await expect(lock).toBeVisible();
  // Turns the marker of the lock into a person, the quickest way to get one.
  const show = (picture: string): Promise<void> =>
    page.evaluate((p) => {
      const { home } = window.demo;
      // Somebody who is not at home changes no number on a button, so the card does not draw again.
      home.set("person.demo", "not_home", { friendly_name: "Demo person", entity_picture: p });
      const view = document
        .querySelector("exo-floor-planner-card")!
        .shadowRoot!.querySelector("exo-floor-planner-view-2d")! as unknown as {
        floor: { devices: { entity_id: string }[] };
        hass: unknown;
      };
      view.floor = {
        ...view.floor,
        devices: view.floor.devices.map((d) =>
          /^(lock|person)\./.test(d.entity_id) ? { ...d, entity_id: "person.demo" } : d,
        ),
      };
      view.hass = home.hass;
    }, picture);
  const person = page.locator('[data-device][title^="Demo person"]');
  await show("/picture-of-somebody.png");
  await expect(person.locator("img")).toHaveAttribute("src", "/picture-of-somebody.png");
  for (const outside of ["https://example.com/a.png", "//example.com/a.png"]) {
    await show(outside);
    await expect(person.locator("img")).toHaveCount(0);
  }
});

const configure = (page: Page, config: object): Promise<void> =>
  page.evaluate((c) => {
    const card = document.querySelector("exo-floor-planner-card") as unknown as {
      setConfig(config: object): void;
    };
    card.setConfig({ type: "custom:exo-floor-planner-card", ...c });
  }, config);

const roomIds = (page: Page, names: string[]): Promise<string[]> =>
  page
    .locator("exo-floor-planner-view-2d")
    .evaluate(
      (view, wanted) =>
        (view as unknown as { floor: { rooms: { id: string; name: string }[] } }).floor.rooms
          .filter((r) => wanted.includes(r.name))
          .map((r) => r.id),
      names,
    );

test("a card with only one room, without names and panel", async ({ page }) => {
  const errors = await open(page);
  const rooms = await roomIds(page, ["Kitchen"]);
  await configure(page, { rooms, show_room_names: false, show_room_panel: false });
  await expect(page.locator("[data-room]")).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(0);
  const names = await page
    .locator("[data-device]")
    .evaluateAll((all) => all.map((e) => e.getAttribute("title") ?? ""));
  expect(names.length).toBeGreaterThan(1);
  for (const name of names) expect(name).toMatch(/Kitchen|Coffee|Dishwasher|Fridge/);
  const box = (await page.locator("exo-floor-planner-view-2d").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.62);
  await page.waitForTimeout(400);
  await expect(panel(page)).toHaveCount(0);
  await configure(page, { show_devices: false });
  await expect(page.locator("[data-device]")).toHaveCount(0);
  await expect(page.locator("[data-room]").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("kiosk mode has no buttons and goes back to the start", async ({ page }) => {
  await page.clock.install();
  await open(page);
  await configure(page, { kiosk: true });
  await expect(page.getByRole("button", { name: "Show in 3D" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show everything" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Attic" }).click();
  await openRoom(page, "Studio");
  await page.clock.runFor(100_000);
  await expect(panel(page)).toBeVisible();
  await page.clock.runFor(30_000);
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Ground floor" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("wrong settings get a clear message", async ({ page }) => {
  await open(page);
  for (const [config, message] of [
    [{ rooms: "r1" }, '"rooms" must be a list'],
    [{ kiosk: "yes" }, '"kiosk" must be true or false'],
    [{ camera: { azimuth: 20 } }, '"camera" needs azimuth'],
    [{ camera: { azimuth: 20, polar: 95 } }, '"camera" needs azimuth'],
  ] as const) {
    await expect(configure(page, config)).rejects.toThrow(message);
  }
});

test("the form of the card writes only what is not standard", async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(async () => {
    const card = document.querySelector("exo-floor-planner-card") as unknown as { hass: unknown };
    const type = customElements.get("exo-floor-planner-card") as unknown as {
      getConfigElement(): Promise<HTMLElement & { hass: unknown; setConfig(c: object): void }>;
    };
    const form = await type.getConfigElement();
    form.hass = card.hass;
    form.setConfig({ type: "custom:exo-floor-planner-card" });
    form.addEventListener("config-changed", (event) => {
      const { config } = (event as CustomEvent<{ config: object }>).detail;
      (window as unknown as { config: object }).config = config;
      form.setConfig(config);
    });
    document.body.replaceChildren(form);
  });
  const config = (): Promise<unknown> =>
    page.evaluate(() => (window as unknown as { config: object }).config);
  const form = page.locator("exo-floor-planner-card-editor");

  await form.getByRole("combobox", { name: /First floor to show/ }).selectOption("First floor");
  await form.getByRole("button", { name: "Bathroom" }).click();
  const { rooms, floor } = (await config()) as { rooms: string[]; floor: string };
  expect(rooms).toHaveLength(1);
  await form.getByRole("combobox", { name: /View/ }).selectOption({ index: 1 });
  await form.getByLabel("Choose where to look from in 3D").check();
  await form.getByRole("slider", { name: /Direction/ }).fill("-90");
  await form.getByLabel("Names of rooms").uncheck();
  await form.getByLabel("Kiosk mode").check();
  await form.getByRole("combobox", { name: /Presets/ }).selectOption("Hidden");
  expect(await config()).toEqual({
    type: "custom:exo-floor-planner-card",
    floor,
    rooms,
    view: "3d",
    camera: { azimuth: -90, polar: 48 },
    show_room_names: false,
    kiosk: true,
    preset: "hidden",
  });
  await form.getByRole("combobox", { name: /Presets/ }).selectOption("Start with: Night");
  expect(await config()).toMatchObject({ preset: "night" });
  await form.getByRole("combobox", { name: /Presets/ }).selectOption({ index: 0 });
  await form.getByLabel("Names of rooms").check();
  await form.getByLabel("Fill the whole screen").check();
  await form.getByRole("slider", { name: /Darker at night/ }).fill("70");
  await form.getByLabel("When it is night").selectOption("Between two times");
  await form.getByLabel("Until").fill("07:15");
  expect(await config()).toMatchObject({
    full_screen: true,
    night_dimming: 70,
    night_from: "22:00",
    night_to: "07:15",
  });
  await form.getByRole("slider", { name: /Darker at night/ }).fill("0");
  await form.getByLabel("Fill the whole screen").uncheck();
  await form.getByLabel("Kiosk mode").uncheck();
  await form.getByLabel("Choose where to look from in 3D").uncheck();
  await form.getByRole("button", { name: "Bathroom" }).click();
  await form.getByRole("combobox", { name: /First floor to show/ }).selectOption({ index: 0 });
  await form.getByRole("combobox", { name: /View/ }).selectOption({ index: 0 });
  expect(await config()).toEqual({ type: "custom:exo-floor-planner-card" });
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  const { defaultBrowserType: _type, ...phone } = devices["Pixel 7"];
  test.use(phone);

  test("the panel comes from below, and the plan stays visible", async ({ page }) => {
    const errors = await open(page);
    await openRoom(page, "Living room");
    const plan = (await page.locator("exo-floor-planner-view-2d").boundingBox())!;
    const list = (await panel(page).boundingBox())!;
    expect(plan.height).toBeGreaterThan(200);
    expect(list.y).toBeGreaterThanOrEqual(plan.y + plan.height - 1);
    expect(list.y + list.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
    // Fingers need space.
    for (const button of await panel(page).getByRole("button").all()) {
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    expect(errors).toEqual([]);
  });
});
