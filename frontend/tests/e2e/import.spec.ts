import { devices, expect, test, type Page } from "@playwright/test";
import { area } from "../../src/core/geometry/polygon.ts";
import type { Floor } from "../../src/core/types.ts";
import { Editor, open, sample, savedPlan } from "./helpers.ts";

const add = (page: Page, name: string): Promise<void> =>
  page.locator("#picture-file").setInputFiles(sample(name));

const count = (page: Page, name: string): Promise<string | null> =>
  page.locator("dl.counts div", { hasText: name }).locator("dd").textContent();

async function accept(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Yes, it is right" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: "Use this plan" })).toBeEnabled();
}

const names = (floor: Floor): string[] => floor.rooms.map((r) => r.name).sort();
const ALL = ["Bathroom", "Bedroom", "Hall", "Kitchen", "Living room", "Study"];

const box = (floor: Floor): number[] => {
  const points = floor.walls.flatMap((w) => [w.a, w.b]);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

test("a DXF with two floors, from the start page to the saved plan", async ({ page }) => {
  const errors = await open(page, "page=panel&plan=none");
  await page
    .getByLabel("Import a floor plan (PDF, DXF, picture or Sweet Home 3D)")
    .setInputFiles(sample("two-floors.dxf"));
  await expect(page.getByText("This home is 9.3 × 8.9 m.")).toBeVisible();
  expect(await count(page, "Rooms")).toBe("9");
  expect(await count(page, "Windows")).toBe("9");

  // The size has to be checked first.
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Please check the size first.")).toBeVisible();
  await accept(page);
  await expect(page.getByText("Nothing looks doubtful.")).toBeVisible();
  await page.getByRole("button", { name: "Use this plan" }).click();

  const editor = new Editor(page);
  const plan = await editor.save();
  // The empty floors from Home Assistant are filled, from the bottom to the top.
  expect(plan.floors.map((f) => [f.name, f.rooms.length])).toEqual([
    ["Ground floor", 6],
    ["First floor", 3],
    ["Attic", 0],
  ]);
  const [ground, first] = plan.floors as [Floor, Floor];
  expect(names(ground)).toEqual(ALL);
  expect(ground.rooms.find((r) => r.name === "Kitchen")!.area_id).toBe("kitchen");
  expect(ground.openings).toHaveLength(13);
  // Both stand on each other, near zero, although the file has them far away and side by side.
  expect(box(ground).slice(0, 2)).toEqual([0, 0]);
  expect(box(first).slice(0, 3)).toEqual(box(ground).slice(0, 3));
  // The drawing itself is not kept.
  expect(ground.background.image_id).toBeNull();

  // The whole import is one step.
  await editor.button("Undo").click();
  await expect(editor.button("Undo")).toBeDisabled();
  expect((await editor.save()).floors.map((f) => f.walls.length)).toEqual([0, 0, 0]);
  expect(errors).toEqual([]);
});

test("furniture comes along, and a guess can be swapped for the right piece", async ({ page }) => {
  const errors = await open(page, "page=panel&plan=none");
  await page
    .getByLabel("Import a floor plan (PDF, DXF, picture or Sweet Home 3D)")
    .setInputFiles(sample("furnished.dxf"));
  await expect(page.getByText("This home is 9.3 × 8.9 m.")).toBeVisible();
  expect(await count(page, "Furniture")).toBe("21");
  const wanted = page.getByLabel("Take over the furniture");
  await wanted.uncheck();
  await expect(page.locator("dl.counts div", { hasText: "Furniture" })).toHaveCount(0);
  await wanted.check();
  await accept(page);

  // Only one piece is a guess. With another one in its place, the question is gone.
  const guess = page.getByText("Not sure about this one: Sideboard?");
  await expect(guess).toBeVisible();
  await page.getByRole("button", { name: "Something else" }).click();
  await page.keyboard.type("low book");
  await page
    .locator("exo-floor-planner-dialog")
    .getByRole("button", { name: "Low bookshelf" })
    .click();
  await expect(page.getByRole("heading", { name: "Low bookshelf" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Nothing looks doubtful.")).toBeVisible();
  await expect(guess).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  expect(await count(page, "Furniture")).toBe("20");
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.getByText("Nothing looks doubtful.")).toBeVisible();
  await page.getByRole("button", { name: "Use this plan" }).click();

  const editor = new Editor(page);
  const [ground] = (await editor.save()).floors as [Floor];
  expect(ground.furniture).toHaveLength(21);
  expect(new Set(ground.furniture.map((f) => f.id)).size).toBe(21);
  const toilet = ground.furniture.find((f) => f.type === "toilet")!;
  expect([toilet.w, toilet.d, toilet.rotation]).toEqual([0.36, 0.68, 90]);
  expect(errors).toEqual([]);
});

test("a page of a PDF becomes a new floor on top of the plan that is there", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  const before = await savedPlan(page);
  await editor.tool("Import");
  await add(page, "three-pages.pdf");
  await page.getByRole("button", { name: "Page 3" }).click();
  await expect(page.getByText("The scale 1:50 is written on the page.")).toBeVisible();
  // No empty floor, and floors with something on them are not offered.
  await expect(page.getByText("It is added as a new floor.")).toBeVisible();
  await accept(page);
  await page.getByLabel("Keep the drawing as a picture under the plan").check();
  await page.getByRole("button", { name: "Use this plan" }).click();
  const plan = await editor.save();
  expect(plan.floors).toHaveLength(before.floors.length + 1);
  // Windows in the roof follow it, and it is another one below a new floor.
  const still = (floor: Floor) => ({
    ...floor,
    furniture: floor.furniture.filter((f) => f.type !== "roof_window"),
  });
  for (const floor of before.floors) {
    expect(still(plan.floors.find((f) => f.id === floor.id)!)).toEqual(still(floor));
  }
  const added = plan.floors.find((f) => !before.floors.some((b) => b.id === f.id))!;
  expect(added.name).toBe("First floor");
  expect(names(added)).toEqual(ALL);
  expect(added.background.image_id).not.toMatch(/^local/);
  await expect(page.locator("image.picture")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("doubtful places are listed and fixed one by one", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Import");
  await add(page, "open-plan.dxf");
  await accept(page);
  const checks = page.locator("ol.checks > li");
  await expect(checks).toHaveCount(4);
  await expect(page.locator("exo-floor-planner-editor-canvas .mark")).toHaveCount(4);

  // The gap gets a door. Then the bedroom is a room of its own.
  const gap = checks.filter({ hasText: "There is a gap in the wall." });
  await gap.getByRole("button", { name: "Door", exact: true }).click();
  await expect(gap).toHaveCount(0);
  await expect(page.locator("[data-room]", { hasText: "Bedroom" })).toHaveCount(1);
  await checks
    .filter({ hasText: "Is this a window?" })
    .getByRole("button", { name: "Yes" })
    .click();
  await checks
    .filter({ hasText: "This room has no name." })
    .getByRole("button", { name: "No name needed" })
    .click();

  // Kitchen and living room: from the end of the short wall to the wall below.
  const openRoom = checks.filter({ hasText: "Several names in one open room" });
  await expect(openRoom).toContainText("Kitchen, Living room");
  await page.waitForTimeout(400);
  await openRoom.getByRole("button", { name: "Divide this room" }).click();
  await expect(page.getByText("Tap where the line between both rooms begins")).toBeVisible();
  const state = await page.locator("exo-floor-planner-editor-canvas").evaluate((element) => {
    const { floor } = element as unknown as { floor: Floor };
    const ends = floor.walls.flatMap((w) => [w.a, w.b]);
    // The free end of the wall between both.
    return ends.find((p) => ends.filter((q) => q[0] === p[0] && q[1] === p[1]).length === 1)!;
  });
  await editor.tap(state[0], state[1]);
  await editor.tap(state[0], state[1] + 2.25);
  await expect(checks).toHaveCount(0);
  await page.getByRole("button", { name: "Use this plan" }).click();

  const [floor] = (await editor.save()).floors;
  expect(names(floor!)).toEqual(["", "Bedroom", "Kitchen", "Living room"]);
  const size = (name: string): number => area(floor!.rooms.find((r) => r.name === name)!.points);
  expect(size("Kitchen")).toBeCloseTo(3.9 * 4.4, 0);
  expect(size("Living room")).toBeCloseTo(5.8 * 4.4, 0);
  expect(floor!.openings.map((o) => o.type).sort()).toEqual(["door", "window"]);
  expect(errors).toEqual([]);
});

test("finishing with open questions asks first, and stopping changes nothing", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("");
  const before = await savedPlan(page);
  await editor.tool("Import");
  await add(page, "open-plan.dxf");
  await accept(page);
  await page.getByRole("button", { name: "Use this plan" }).click();
  await expect(page.getByText("Finish without checking everything?")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Stop the import" }).click();
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(editor.button("Saved")).toBeDisabled();
  await expect(page.getByRole("heading", { name: before.name })).toBeVisible();
  expect(await savedPlan(page)).toEqual(before);
});

test("the import as a second plan, and only one part of the sheet", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("");
  await editor.tool("Import");
  await add(page, "two-floors.dxf");
  await page.getByLabel(/Drawing 1/).uncheck();
  await expect(page.getByText("This home is 9.3 × 5.7 m.")).toBeVisible();
  await page.getByRole("combobox", { name: /^Plan/ }).selectOption({ label: "A new plan" });
  await accept(page);
  await page.getByRole("button", { name: "Use this plan" }).click();
  await expect(page.getByText("Imported as a new plan.")).toBeVisible();
  await expect(editor.button("Saved")).toBeDisabled();
  const plan = await savedPlan(page);
  expect(plan.floors).toHaveLength(1);
  expect(names(plan.floors[0]!)).toEqual(["Hall", "Kitchen", "Living room"]);
});

test("a marked area, other layers, and a measured size", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Import");
  await add(page, "no-scale.pdf");
  await expect(page.getByText("This is only a guess.")).toBeVisible();
  await expect(page.getByText("This home is 9.3 × 8.9 m.")).toBeVisible();

  // Without walls there is nothing to continue with.
  const walls = page.getByLabel("What is Filled, line 1.10 pt?");
  await page.getByText("Layers of the drawing").click();
  await walls.selectOption("Ignore");
  await expect(page.getByText("No walls were found.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await walls.selectOption("Walls");
  await expect(page.getByText("This home is 9.3 × 8.9 m.")).toBeVisible();

  // Measure from one outer wall to the other, and say that it is longer.
  const wizard = page.locator("exo-floor-planner-import");
  await wizard.getByRole("button", { name: "Measure" }).click();
  const image = (await wizard.locator("image.picture").boundingBox())!;
  const found = wizard.locator(".walls");
  const home = (await found.boundingBox())!;
  expect(image.width).toBeGreaterThan(home.width);
  await page.mouse.click(home.x, home.y + home.height / 2);
  await page.waitForTimeout(340);
  await page.mouse.click(home.x + home.width, home.y + home.height / 2);
  await page.getByLabel("Type the real distance").fill("18.6");
  await page.keyboard.press("Enter");
  await expect(page.getByText(/This home is 18\.[56]\d × 17\.[78]\d m\./)).toBeVisible();
  await expect(page.getByText("You checked the size.")).toBeVisible();

  // Only the left half.
  await wizard.getByRole("button", { name: "Mark an area" }).click();
  await page.waitForTimeout(300);
  const now = (await found.boundingBox())!;
  await page.mouse.move(now.x - 10, now.y - 10);
  await page.mouse.down();
  await page.mouse.move(now.x + now.width * 0.5, now.y + now.height + 10, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByText("Only the area that you marked.")).toBeVisible();
  await wizard.getByRole("button", { name: "Whole sheet" }).click();
  await expect(page.getByText(/This home is 18\.[56]\d/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("a drawing can also be only a picture, in the right size", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("plan=none");
  await editor.tool("Import");
  await add(page, "flat-cm.dxf");
  await page.getByRole("button", { name: "Yes, it is right" }).click();
  await page.getByRole("button", { name: "Only use it as a picture" }).click();
  await expect(page.locator("exo-floor-planner-import")).toHaveCount(0);
  await expect(page.locator("image.picture")).toHaveCount(1);
  const [floor] = (await editor.save()).floors;
  expect(floor!.walls).toEqual([]);
  const { width } = await page
    .locator("image.picture")
    .evaluate((image) => ({ width: Number(image.getAttribute("width")) }));
  // From the outer wall to the open front door.
  expect(floor!.background.scale * width).toBeGreaterThan(9.2);
  expect(floor!.background.scale * width).toBeLessThan(10.5);
});

test("names from a file are shown as plain text", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Import");
  const evil = "<img src=x onerror=alert(1)>";
  const { readFile } = await import("node:fs/promises");
  const text = await readFile(sample("flat-mm.dxf"), "utf8");
  await page.locator("#picture-file").setInputFiles({
    name: `${evil}.dxf`,
    mimeType: "image/vnd.dxf",
    buffer: Buffer.from(text.replace("Living room", evil).replaceAll("A-DOOR", `A-DOOR${evil}`)),
  });
  await expect(page.getByRole("heading", { name: `Import ${evil}.dxf` })).toBeVisible();
  await page.getByText("Layers of the drawing").click();
  await expect(page.getByText(`A-DOOR${evil}`)).toBeVisible();
  await accept(page);
  await page.getByRole("button", { name: "Use this plan" }).click();
  const [floor] = (await editor.save()).floors;
  expect(floor!.rooms.map((r) => r.name)).toContain(evil);
  expect(await page.locator("img[src=x]").count()).toBe(0);
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  const { defaultBrowserType: _type, ...phone } = devices["Pixel 7"];
  test.use(phone);

  test("import, check and save", async ({ page }) => {
    const editor = new Editor(page);
    const errors = await editor.start("plan=none");
    await editor.tool("Import");
    await add(page, "flat.pdf");
    await expect(page.getByText("This home is 9.3 × 8.9 m.")).toBeInViewport();
    await accept(page);
    await expect(page.getByText("Nothing looks doubtful.")).toBeInViewport();
    await page.getByRole("button", { name: "Use this plan" }).click();
    expect(names((await editor.save()).floors[0]!)).toEqual(ALL);
    // Nothing is wider than the screen.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );
    expect(errors).toEqual([]);
  });
});
