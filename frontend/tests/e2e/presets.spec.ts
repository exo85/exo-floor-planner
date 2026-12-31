import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import type { Plan, Preset } from "../../src/core/types.ts";
import { Editor, calls, onPlan, open, savedPlan, setState } from "./helpers.ts";

const chip = (page: Page): Locator => page.getByRole("button", { name: /^Presets/ });
const panel = (page: Page): Locator => page.locator("exo-floor-planner-presets");
const row = (page: Page, name: string): Locator =>
  panel(page).getByRole("button", { name: new RegExp(`^${name}`) });
const view2d = (page: Page): Locator => page.locator("exo-floor-planner-view-2d");
const view3d = (page: Page): Locator => page.locator("exo-floor-planner-view-3d");
const themeOf = (page: Page): Promise<string> =>
  view2d(page).evaluate((e) => (e as unknown as { theme: string }).theme);

const configure = (page: Page, config: object): Promise<void> =>
  page.locator("exo-floor-planner-card").evaluate(
    (element, more) =>
      (element as unknown as { setConfig(config: object): void }).setConfig({
        type: "custom:exo-floor-planner-card",
        ...more,
      }),
    config,
  );

const choose = async (page: Page, name: string): Promise<void> => {
  await chip(page).click();
  await row(page, name).click();
  await expect(panel(page)).toHaveCount(0);
};

/** As if somebody had saved the plan with other presets. */
const setPresets = async (
  page: Page,
  change: (presets: Preset[]) => Partial<Preset>[],
): Promise<void> => {
  const plan = await savedPlan(page);
  const next = { ...plan, presets: change([...plan.presets]) } as Plan;
  await page.evaluate(async (data) => {
    const { backend } = window.demo.home;
    const [first] = (await backend.handle({ type: "exo_floor_planner/plan/list" })) as {
      id: string;
      revision: number;
    }[];
    await backend.handle({
      type: "exo_floor_planner/plan/save",
      plan_id: first!.id,
      base_revision: first!.revision,
      plan: data,
    });
  }, next);
};
const when = (id: string, patch: Partial<Preset>) => (presets: Preset[]) =>
  presets.map((p) => (p.id === id ? { ...p, ...patch } : p));

test("a preset changes the look, and the usual one comes back", async ({ page }) => {
  const errors = await open(page);
  await expect(chip(page)).toHaveAccessibleName("Presets");
  await chip(page).click();
  await expect(row(page, "Normal day")).toBeVisible();
  await expect(row(page, "Normal view")).toHaveAttribute("aria-pressed", "true");
  await row(page, "Away").click();
  await expect(panel(page)).toHaveCount(0);
  await expect.poll(() => themeOf(page)).toBe("focus");
  await expect(chip(page)).toHaveAccessibleName("Presets: Away");

  await choose(page, "Normal view");
  await expect.poll(() => themeOf(page)).toBe("home");
  await expect(chip(page)).toHaveAccessibleName("Presets");
  expect(errors).toEqual([]);
});

test("the choice stays on this device", async ({ page }) => {
  await open(page);
  await choose(page, "Away");
  await open(page);
  await expect(chip(page)).toHaveAccessibleName("Presets: Away");
  await expect.poll(() => themeOf(page)).toBe("focus");
});

test("energy and heat maps are on the plan, without their windows", async ({ page }) => {
  const errors = await open(page);
  await choose(page, "Energy");
  await expect(page.locator("exo-floor-planner-energy-layer")).toBeVisible();
  await expect(page.locator("exo-floor-planner-energy")).toHaveCount(0);

  await setPresets(page, when("energy", { layer: "co2" }));
  await expect(page.locator("exo-floor-planner-heat-legend")).toBeVisible();
  await expect(page.locator("exo-floor-planner-energy-layer")).toHaveCount(0);
  await expect(page.locator("[data-device]").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("the security view stays while somebody opens and closes windows", async ({ page }) => {
  const errors = await open(page);
  await choose(page, "Security");
  const layer = page.locator("exo-floor-planner-security-layer");
  const window = page.locator("exo-floor-planner-security");
  const button = page.getByRole("button", { name: "Security", exact: true });
  await expect(layer).toBeVisible();
  await expect(window).toHaveCount(0);
  await expect(button).toHaveAttribute("aria-pressed", "false");

  await button.click();
  await expect(window).toBeVisible();
  await button.click();
  await expect(window).toHaveCount(0);
  await expect(layer).toBeVisible();

  // Something else has the plan while it is open.
  const people = page.getByRole("button", { name: /^People and rooms/ });
  await people.click();
  await expect(page.locator("exo-floor-planner-people-layer")).toBeVisible();
  await expect(layer).toHaveCount(0);
  await people.click();
  await expect(layer).toBeVisible();

  await page.locator("[data-room]", { hasText: "Kitchen" }).click();
  await expect(page.locator("exo-floor-planner-room-panel")).toBeVisible();
  await expect(layer).toBeVisible();

  // A camera tells what it is, and closed again, nothing stands out.
  const camera = (await savedPlan(page)).floors[0]!.devices.find((d) => d.camera)!;
  await page.mouse.click(...(await onPlan(page, camera.x, camera.y)));
  await expect(window).toBeVisible();
  await expect(window.locator("[aria-pressed=true], [aria-expanded=true]").first()).toBeVisible();
  await window.getByRole("button", { name: /^Close/ }).click();
  await expect(window).toHaveCount(0);
  await expect(layer).toBeVisible();

  await choose(page, "Normal view");
  await expect(layer).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("devices and names can be left out, and 3D can come with it", async ({ page }) => {
  await open(page);
  await setPresets(page, when("away", { devices: false, names: false }));
  await choose(page, "Away");
  await expect(page.locator("[data-device]")).toHaveCount(0);
  await expect(page.locator("[data-room]", { hasText: "Kitchen" })).toHaveCount(0);
  await setPresets(page, when("away", { view: "3d" }));
  await setState(page, "sun.sun", "above_horizon", { elevation: 40, azimuth: 180 });
  // This browser has no graphics chip, so a preset does not force 3D on it.
  await expect(view2d(page)).toBeVisible();
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(view3d(page)).toBeVisible();
  // Another preset without a view: as before.
  await choose(page, "Normal view");
  await expect(view2d(page)).toBeVisible();
});

test("a preset can bring its own light, and somebody can still change it", async ({ page }) => {
  await open(page);
  await setState(page, "sun.sun", "above_horizon", { elevation: 40, azimuth: 180 });
  await setPresets(page, when("away", { theme: null, daytime: "night" }));
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(view3d(page).locator("canvas")).toBeVisible();
  const light = (): Promise<string> =>
    view3d(page).evaluate((v) => (v as unknown as { daytime: string }).daytime);
  expect(await light()).toBe("auto");
  await choose(page, "Away");
  await expect.poll(light).toBe("night");
  await page.getByRole("button", { name: "View options" }).click();
  await page
    .getByRole("group", { name: "Time of day" })
    .getByRole("button", { name: "Day" })
    .click();
  await expect.poll(light).toBe("day");
  // Only for this preset. Nobody asked for daylight everywhere.
  await choose(page, "Normal view");
  await expect.poll(light).toBe("auto");
  await choose(page, "Away");
  await expect.poll(light).toBe("night");
});

test("a preset starts its scene, and a lock in it asks first", async ({ page }) => {
  await open(page);
  await chip(page).click();
  await expect(row(page, "Night")).toContainText("Runs Good night");
  await row(page, "Night").click();
  const question = page.getByRole("dialog");
  await expect(question).toContainText("Front door lock");
  await question.getByRole("button", { name: "Cancel" }).click();
  expect(await calls(page)).toEqual([]);
  await expect(chip(page)).toHaveAccessibleName("Presets");

  await row(page, "Night").click();
  await page.waitForTimeout(600);
  await question.getByRole("button", { name: "Yes, continue" }).click();
  await expect(chip(page)).toHaveAccessibleName("Presets: Night");
  expect(await calls(page)).toEqual([
    { domain: "scene", service: "turn_on", data: {}, entity_id: ["scene.good_night"] },
  ]);

  await choose(page, "Movie");
  expect((await calls(page)).slice(-1)[0]).toMatchObject({ entity_id: ["scene.movie_night"] });
});

test("a script always asks, and a scene that is gone says so", async ({ page }) => {
  await open(page);
  await setPresets(page, (all) =>
    all.map((p) =>
      p.id === "away"
        ? { ...p, run: "script.leave_home" }
        : p.id === "movie"
          ? { ...p, run: "scene.deleted" }
          : p,
    ),
  );
  await chip(page).click();
  await expect(row(page, "Movie")).toContainText("scene.deleted is missing");
  await row(page, "Away").click();
  await expect(page.getByRole("dialog")).toContainText("Leave home");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  // The look still works.
  await row(page, "Movie").click();
  await expect(chip(page)).toHaveAccessibleName("Presets: Movie");
  expect(await calls(page)).toEqual([]);
});

test("presets appear by themselves, but then never start anything", async ({ page }) => {
  await open(page);
  await setPresets(page, (all) =>
    all.map((p) =>
      p.id === "night"
        ? { ...p, when: "night" as const }
        : p.id === "away"
          ? {
              ...p,
              when: "entity" as const,
              when_entity: "input_select.house_mode",
              when_state: "Holiday",
            }
          : p,
    ),
  );
  await setState(page, "sun.sun", "above_horizon", { elevation: 40, azimuth: 180 });
  await expect(chip(page)).toHaveAccessibleName("Presets");
  await setState(page, "sun.sun", "below_horizon", { elevation: -20, azimuth: 300 });
  await expect(chip(page)).toHaveAccessibleName("Presets: Night");
  await expect.poll(() => themeOf(page)).toBe("night");
  await setState(page, "input_select.house_mode", "Holiday", {});
  await expect(chip(page)).toHaveAccessibleName("Presets: Away");

  // What somebody chooses stays, until they choose "Automatic" again.
  await choose(page, "Movie");
  await setState(page, "input_select.house_mode", "Normal", {});
  await expect(chip(page)).toHaveAccessibleName("Presets: Movie");
  await choose(page, "Automatic");
  await expect(chip(page)).toHaveAccessibleName("Presets: Night");
  expect((await calls(page)).map((c) => c.entity_id)).toEqual([["scene.movie_night"]]);
});

test("a preset follows the time", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-05-05T21:58:30") });
  await open(page);
  await setPresets(page, when("night", { when: "time", from: "22:00", to: "22:05" }));
  await expect(chip(page)).toHaveAccessibleName("Presets");
  await page.clock.fastForward("02:00");
  await expect(chip(page)).toHaveAccessibleName("Presets: Night");
  await page.clock.fastForward("05:00");
  await expect(chip(page)).toHaveAccessibleName("Presets");
});

test("a card can start with a preset, or hide them", async ({ page }) => {
  await open(page);
  await configure(page, { preset: "away" });
  await expect(chip(page)).toHaveAccessibleName("Presets: Away");
  // For this card only.
  await choose(page, "Normal view");
  await expect(chip(page)).toHaveAccessibleName("Presets");
  const kept = await page.evaluate(
    () => JSON.parse(localStorage.getItem("exo-floor-planner")!) as Record<string, unknown>,
  );
  expect(kept).not.toHaveProperty("presets");
  await configure(page, { preset: "hidden" });
  await expect(chip(page)).toHaveCount(0);
  await expect.poll(() => themeOf(page)).toBe("home");
});

test.describe("in the editor", () => {
  const home = async (page: Page): Promise<Editor> => {
    const editor = new Editor(page);
    await editor.start();
    await page.getByRole("button", { name: "Options" }).click();
    await page.getByRole("menuitem", { name: "Home settings" }).click();
    return editor;
  };
  const item = (page: Page, name: string): Locator =>
    page.locator("details.preset", { has: page.locator("summary", { hasText: name }) });

  test("ready-made presets, and an own one", async ({ page }) => {
    const editor = await home(page);
    await editor.button("Add suggested presets").click();
    // Only what is not there yet.
    await expect(page.locator("details.preset summary h4")).toHaveText([
      "Normal day",
      "Night",
      "Away",
      "Energy",
      "Security",
      "Movie",
      "Holiday",
    ]);

    await editor.button("New preset").click();
    const mine = page.locator("details.preset[open]");
    await expect(mine).toHaveCount(1);
    await mine.getByLabel("Name", { exact: true }).fill("Reading");
    await mine.getByLabel("Icon").selectOption("Star");
    await mine.getByLabel("Theme").selectOption("Cosy");
    await mine.getByLabel("View").selectOption("3D");
    await mine.getByLabel("Overlay").selectOption("Heat map: CO₂");
    await mine.getByLabel("Device buttons").uncheck();
    await mine.getByLabel("Switch on automatically").selectOption("At set times");
    await mine.getByLabel("From", { exact: true }).fill("19:30");
    await mine.getByLabel("Until", { exact: true }).fill("21:00");
    const saved = await editor.save();
    expect(saved.presets.slice(-1)[0]).toMatchObject({
      name: "Reading",
      icon: "star",
      theme: "cozy",
      view: "3d",
      layer: "co2",
      devices: false,
      names: true,
      when: "time",
      from: "19:30",
      to: "21:00",
    });
  });

  test("a scene, and the state of an entity", async ({ page }) => {
    const editor = await home(page);
    await item(page, "Away").locator("summary").click();
    const away = item(page, "Away");
    await away.getByRole("button", { name: "None", exact: true }).click();
    const picker = page.locator("exo-floor-planner-dialog");
    // Only what can be started.
    await expect(picker).not.toContainText("light.");
    await picker.getByPlaceholder("Search devices").fill("leave home");
    await picker.getByRole("button", { name: /Leave home/ }).click();
    await expect(away).toContainText("Leave home");

    await away
      .getByLabel("Switch on automatically")
      .selectOption("When an entity has a certain state");
    await away.getByRole("button", { name: "Choose…" }).click();
    await picker.getByPlaceholder("Search devices").fill("house mode");
    await picker.getByRole("button", { name: /House mode/ }).click();
    // It knows the states of a list.
    await away.getByRole("combobox", { name: "State", exact: true }).selectOption("Holiday");
    const saved = await editor.save();
    expect(saved.presets.find((p) => p.id === "away")).toMatchObject({
      run: "script.leave_home",
      when: "entity",
      when_entity: "input_select.house_mode",
      when_state: "Holiday",
    });
  });

  test("the order can be changed, and one can be deleted", async ({ page }) => {
    const editor = await home(page);
    await item(page, "Night").locator("summary").click();
    await item(page, "Night").getByRole("button", { name: "Move up" }).click();
    await item(page, "Night").getByRole("button", { name: "Delete" }).click();
    const saved = await editor.save();
    expect(saved.presets.map((p) => p.id)).toEqual(["day", "away", "energy", "security", "movie"]);
    await editor.button("Undo").click();
    await expect(page.locator("details.preset summary h4").first()).toHaveText("Night");
  });
});

test.describe("on a phone", () => {
  const { defaultBrowserType: _, ...phone } = devices["iPhone 13"];
  test.use(phone);

  test("the buttons need two lines at most, and the list can be used", async ({ page }) => {
    await open(page);
    const tops = await page.locator(".chips > button, .chips > div").evaluateAll((all) =>
      all
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.height > 0)
        .map((r) => r.top),
    );
    expect(new Set(tops.map(Math.round)).size).toBeLessThanOrEqual(2);
    await chip(page).tap();
    const box = (await row(page, "Energy").boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    await row(page, "Energy").tap();
    await expect(chip(page)).toHaveAccessibleName("Presets: Energy");
  });
});
