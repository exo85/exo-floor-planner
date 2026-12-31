import { expect, test, type Locator, type Page } from "@playwright/test";
import { Editor, open, savedPlan, setState } from "./helpers.ts";

const MACHINE = "switch.washing_machine";
const button = (page: Page, name: RegExp): Locator =>
  page.locator("[data-device]").and(page.getByRole("button", { name }));
const machine = (page: Page): Locator => button(page, /^Washing machine, /);
const inspector = (page: Page): Locator => page.getByRole("complementary", { name: "Properties" });
const at = async (page: Page, entity: string): Promise<[number, number]> => {
  const { x, y } = (await savedPlan(page)).floors[0]!.devices.find((d) => d.entity_id === entity)!;
  return [x, y];
};
/** The background has its own box behind the text. */
const back = (locator: Locator, name: string): Promise<string> =>
  locator.evaluate((e, p) => getComputedStyle(e, "::before").getPropertyValue(p), name);
const sizeOf = async (locator: Locator): Promise<{ width: number; height: number }> =>
  (await locator.boundingBox())!;

test("a button has own words with line breaks, their size, and an own icon", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  await editor.tap(...(await at(page, MACHINE)));
  const small = await sizeOf(machine(page));
  await inspector(page).getByLabel("Own text in the button").fill("Laundry\n<b>cellar</b>");
  await expect(machine(page).locator("u")).toHaveText(["Laundry", "<b>cellar</b>"]);
  const usual = await sizeOf(machine(page));
  expect(usual.width).toBeGreaterThan(small.width * 1.5);

  await inspector(page).getByLabel("Size of the text").fill("200");
  await expect.poll(async () => (await sizeOf(machine(page))).width).toBeGreaterThan(usual.width);
  await inspector(page).getByRole("checkbox", { name: "Everything below each other" }).check();
  const [first, second, icon] = await Promise.all([
    machine(page).locator("u").first().boundingBox(),
    machine(page).locator("u").last().boundingBox(),
    machine(page).locator(".core").boundingBox(),
  ]);
  expect(icon!.y + icon!.height).toBeLessThanOrEqual(first!.y + 1);
  expect(first!.y + first!.height).toBeLessThanOrEqual(second!.y + 1);

  const name = inspector(page).getByLabel("Own icon");
  await name.fill("not an icon");
  await name.press("Tab");
  await expect(name).toHaveValue("");
  await name.fill("mdi:water-boiler");
  await name.press("Tab");
  await expect(machine(page).locator('ha-icon[data-icon="mdi:water-boiler"]')).toBeVisible();

  const saved = await editor.save();
  expect(saved.floors[0]!.devices.find((d) => d.entity_id === MACHINE)!.style).toMatchObject({
    text: "Laundry\n<b>cellar</b>",
    size: 200,
    stacked: true,
    icon: "mdi:water-boiler",
  });
  expect(errors).toEqual([]);
});

test("more than four lines do not fit", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("");
  await editor.tap(...(await at(page, MACHINE)));
  const text = inspector(page).getByLabel("Own text in the button");
  await text.fill("1\n2\n3\n4\n5");
  await expect(text).toHaveValue("1\n2\n3\n4");
  await text.fill("");
  await editor.save().catch(() => null);
  const plan = await savedPlan(page);
  expect(plan.floors[0]!.devices.find((d) => d.entity_id === MACHINE)!.style).toBeNull();
});

test("the background can go from one colour to another, and be see-through", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  await editor.tap(...(await at(page, MACHINE)));
  const pick = async (label: string, color: string): Promise<void> => {
    await inspector(page)
      .locator("exo-floor-planner-color", { hasText: label })
      .evaluate(
        (element, value) =>
          element.dispatchEvent(new CustomEvent("color-picked", { detail: { color: value } })),
        color,
      );
  };
  await expect(inspector(page).getByText("Choose a background first.")).toBeVisible();
  await pick("Background when it is: Off", "#263238");
  await pick("Second colour when it is: Off", "#ff7043");
  await expect
    .poll(() => back(machine(page), "background-image"))
    .toBe("linear-gradient(rgb(38, 50, 56), rgb(255, 112, 67))");
  await inspector(page).getByLabel("Direction of the gradient").selectOption("To the right");
  await expect.poll(() => back(machine(page), "background-image")).toContain("90deg");

  await inspector(page).getByLabel("See-through background").fill("70");
  await expect.poll(() => back(machine(page), "opacity")).toBe("0.3");
  // Only the background, not what stands on it.
  await expect(machine(page)).toHaveCSS("opacity", "1");
  await editor.save();
  await editor.button("Close the editor").click();

  // Nobody overlooks a problem.
  await setState(page, MACHINE, "unavailable");
  await expect(machine(page)).toHaveClass(/problem/);
  await expect(machine(page)).not.toHaveClass(/faint/);
  await setState(page, MACHINE, "off");
  await expect(machine(page)).toHaveClass(/faint/);

  // The same in 3D.
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(page.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
  await expect.poll(() => back(machine(page), "background-image")).toContain("90deg");
  expect(errors).toEqual([]);
});

test("without its background, there is no gradient either", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("");
  await editor.tap(...(await at(page, MACHINE)));
  const pick = async (label: string, color: string | null): Promise<void> =>
    inspector(page)
      .locator("exo-floor-planner-color", { hasText: label })
      .evaluate((element, value) => {
        element.dispatchEvent(new CustomEvent("color-picked", { detail: { color: value } }));
      }, color);
  await pick("Background when it is: Off", "#263238");
  await pick("Second colour when it is: Off", "#ff7043");
  await pick("Background when it is: Off", null);
  await expect(machine(page)).not.toHaveClass(/styled/);
  const [saved] = (await editor.save()).floors;
  expect(saved!.devices.find((d) => d.entity_id === MACHINE)).toMatchObject({
    color_off: null,
    style: null,
  });
});

test("what furniture tells has the same choices", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  const piece = (await savedPlan(page)).floors[0]!.furniture.find((f) => f.type === "dishwasher")!;
  // The button of the coffee machine covers it.
  await editor.tap(...(await at(page, "switch.coffee_machine")));
  await page.keyboard.press("Delete");
  await editor.tap(piece.x, piece.y);
  const plate = page.locator(`[data-device="piece:${piece.id}"]`);
  await expect(plate).toBeVisible();
  await inspector(page).getByLabel("Own text in the button").fill("Dishes");
  await expect(plate.locator("u")).toHaveText("Dishes");
  await inspector(page).getByLabel("Own icon").fill("mdi:star");
  await inspector(page).getByLabel("Own icon").press("Tab");
  await expect(plate.locator("ha-icon")).toBeVisible();
  await inspector(page)
    .locator("exo-floor-planner-color", { hasText: "Background" })
    .last()
    .evaluate((element) =>
      element.dispatchEvent(new CustomEvent("color-picked", { detail: { color: "#224466" } })),
    );
  await expect(plate).toHaveCSS("background-color", "rgb(34, 68, 102)");
  const saved = (await editor.save()).floors[0]!.furniture.find((f) => f.id === piece.id)!;
  expect(saved.plate_colors).toEqual({ color_off: "#224466" });
  expect(saved.style).toMatchObject({ text: "Dishes", icon: "mdi:star" });
  // The dishwasher itself keeps its colour.
  expect(saved.color).toBe(piece.color);
  expect(errors).toEqual([]);
});

test("without a choice, buttons look as before", async ({ page }) => {
  await open(page);
  await expect(page.locator(".device").first()).toBeVisible();
  await expect(page.locator(".device.styled, .device.stacked, .device.sized")).toHaveCount(0);
});

test("keys in the icon search of Home Assistant are not shortcuts of the editor", async ({
  page,
}) => {
  const editor = new Editor(page);
  await editor.start("");
  // Like the real one: a button that opens a search, and tells what was chosen.
  await page.evaluate(() => {
    class IconPicker extends HTMLElement {
      connectedCallback(): void {
        const button = document.createElement("div");
        button.tabIndex = 0;
        button.textContent = "Icon search";
        this.attachShadow({ mode: "open" }).append(button);
      }
    }
    customElements.define("ha-icon-picker", IconPicker);
  });
  await editor.tap(...(await at(page, MACHINE)));
  const search = inspector(page).locator("ha-icon-picker").getByText("Icon search");
  await search.focus();
  for (const key of ["r", "w", "Backspace", "Delete", "Escape"]) await page.keyboard.press(key);
  await expect(search).toBeVisible();
  await expect(machine(page)).toBeVisible();
  await search.evaluate((element) => {
    const host = (element.getRootNode() as ShadowRoot).host;
    host.dispatchEvent(new CustomEvent("value-changed", { detail: { value: "mdi:bed" } }));
  });
  await expect(machine(page).locator('ha-icon[data-icon="mdi:bed"]')).toBeVisible();
});

test("a button made of lines: breaks where one wants them, and an icon for each line", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  await editor.tap(...(await at(page, MACHINE)));
  const side = inspector(page);
  await side.getByLabel("Own text in the button").fill("Laundry\ncellar");
  await side.getByRole("button", { name: "Decide about every line" }).click();
  const lines = machine(page).locator(".line");
  const texts = async (): Promise<string[]> =>
    (await lines.allInnerTexts()).map((text) => text.replace(/\s+/g, " ").trim());
  // It starts with what the button says already.
  expect((await texts()).slice(0, 2)).toEqual(["Laundry", "cellar"]);
  const before = await lines.count();

  const line = (number: number): Locator => side.getByRole("group", { name: `Line ${number}` });
  await line(1).getByLabel("Text of this line").fill("<b>Now</b>");
  await line(1).getByRole("checkbox", { name: "The state of the device" }).check();
  await line(1).getByLabel("Icon of this line").fill("mdi:flash");
  await line(1).getByLabel("Icon of this line").press("Tab");
  // Text and state stand in one line, and do not break.
  await expect.poll(texts).toContain("<b>Now</b> Off");
  await expect(lines.first().locator('ha-icon[data-icon="mdi:flash"]')).toBeVisible();
  const [text, state] = await Promise.all([
    lines.first().locator("span").boundingBox(),
    lines.first().locator("b").boundingBox(),
  ]);
  expect(Math.abs(text!.y + text!.height / 2 - state!.y - state!.height / 2)).toBeLessThan(2);

  await line(2).getByLabel("Icon of this line").fill("mdi:star");
  await line(2).getByLabel("Icon of this line").press("Tab");
  await expect(lines.nth(1).locator('ha-icon[data-icon="mdi:star"]')).toBeVisible();
  const small = await sizeOf(lines.nth(1).locator("span"));
  await line(2).getByLabel("Size of this line").fill("200");
  await expect
    .poll(async () => (await sizeOf(lines.nth(1).locator("span"))).height)
    .toBeGreaterThan(small.height * 1.7);

  await side.getByRole("button", { name: "Move line 2 up" }).click();
  expect((await texts()).slice(0, 2)).toEqual(["cellar", "<b>Now</b> Off"]);
  await side.getByRole("button", { name: "Add a line" }).click();
  await expect(lines).toHaveCount(before + 1);
  await side.getByRole("button", { name: `Delete line ${before + 1}` }).click();
  await expect(lines).toHaveCount(before);
  await side.getByRole("checkbox", { name: "Large icon of the device" }).uncheck();
  await expect(machine(page).locator(".core")).toHaveCount(0);

  const saved = await editor.save();
  const { style } = saved.floors[0]!.devices.find((d) => d.entity_id === MACHINE)!;
  expect(style!.show_icon).toBe(false);
  expect(style!.rows!.slice(0, 2)).toEqual([
    { icon: "mdi:star", text: "cellar", shows: [], size: 200 },
    { icon: "mdi:flash", text: "<b>Now</b>", shows: ["state"], size: 100 },
  ]);

  await editor.button("Close the editor").click();
  await setState(page, MACHINE, "on");
  await expect.poll(texts).toContain("<b>Now</b> On");
  await setState(page, MACHINE, "unavailable");
  await expect(lines.nth(1).locator(".wrong")).toHaveText("Unavailable");
  await setState(page, MACHINE, "off");
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect(page.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
  await expect.poll(texts).toContain("<b>Now</b> Off");
  expect(errors).toEqual([]);
});

test("another value goes straight into a line, and the old text comes back", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("");
  await editor.tap(...(await at(page, MACHINE)));
  const side = inspector(page);
  await side.getByLabel("Own text in the button").fill("Laundry");
  await side.getByRole("button", { name: "Decide about every line" }).click();
  const first = side.getByRole("group", { name: "Line 1" });
  await first.getByRole("button", { name: "Add another value" }).click();
  await page.getByRole("searchbox", { name: /^Search/ }).fill("kitchen temp");
  await page.getByRole("button", { name: /sensor.kitchen_temperature/ }).click();
  await expect(machine(page).locator(".line").first()).toContainText(/Laundry\s*-?\d.*°C/);

  await side.getByRole("button", { name: "Back to one text" }).click();
  await expect(machine(page).locator(".line")).toHaveCount(0);
  await expect(machine(page).locator("u")).toHaveText(["Laundry"]);
  expect(errors).toEqual([]);
});

test("a section stays open when something else changes in the same moment", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("");
  await editor.tap(...(await at(page, MACHINE)));
  const summary = inspector(page).locator("summary", { hasText: "Text and icon" });
  const isOpen = (): Promise<boolean> =>
    summary.evaluate((s) => (s.parentElement as HTMLDetailsElement).open);
  const before = await isOpen();
  // The browser tells only later that it opened. A state of Home Assistant can come before that.
  await summary.evaluate(async (s) => {
    (s as HTMLElement).click();
    const host = (s.getRootNode() as ShadowRoot).host as HTMLElement & {
      requestUpdate(): void;
      updateComplete: Promise<unknown>;
    };
    host.requestUpdate();
    await host.updateComplete;
  });
  await page.waitForTimeout(100);
  expect(await isOpen()).toBe(!before);
});
