import { expect, test, type Locator, type Page } from "@playwright/test";
import type { Furniture } from "../../src/core/types.ts";
import { Editor } from "./helpers.ts";

const box = (page: Page, name: string): Locator =>
  page.locator("details", { has: page.locator("summary", { hasText: name }) });
const lastPiece = async (editor: Editor): Promise<Furniture> =>
  (await editor.save()).floors[0]!.furniture.slice(-1)[0]!;

async function place(editor: Editor, search: string, name: string): Promise<void> {
  await editor.tool("Furniture");
  await editor.page.getByPlaceholder("Search furniture").fill(search);
  await editor.button(name).first().click();
  // In the garden, where nothing else is.
  await editor.tap(5.5, 10.5);
  await expect(editor.page.getByRole("heading", { name, exact: true })).toBeVisible();
}

test("stairs get a railing, other steps, and turn to the left", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await place(editor, "corner stairs", "Stairs with a corner");
  const stairs = box(page, "How the stairs are built");
  await expect(stairs.getByRole("group", { name: "Steps" }).locator("output")).toHaveText("15");
  await stairs.getByRole("button", { name: "Steps: One more" }).click();
  await stairs.getByLabel("Railing, as one walks up").selectOption({ label: "On both sides" });
  await stairs.getByLabel("Turn, as one walks up").selectOption({ label: "To the left" });
  await stairs.getByLabel("Closed below").check();
  expect((await lastPiece(editor)).stairs).toEqual({
    steps: 16,
    railing: "both",
    closed: true,
    turn: "left",
  });
  expect(errors).toEqual([]);
});

test("a kitchen from parts grows around a corner", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await place(editor, "own build", "Kitchen from parts");
  const units = box(page, "Units");
  const unit = (number: number): Locator => units.getByRole("group", { name: `Unit ${number}` });
  await expect(units.locator("fieldset")).toHaveCount(5);
  await units.getByRole("button", { name: "Delete unit 1" }).click();
  await expect(units.locator("fieldset")).toHaveCount(4);
  await units.getByRole("button", { name: "Add a unit" }).click();
  await unit(5).getByLabel("What it is").selectOption({ label: "Corner" });
  await expect(unit(5).getByLabel("Width")).toHaveCount(0);
  await units.getByRole("button", { name: "Add a unit" }).click();
  await unit(6).getByLabel("What it is").selectOption({ label: "Dishwasher" });
  await unit(6).getByLabel("Width").fill("45");
  await unit(6).getByLabel("Width").press("Enter");
  await units.getByRole("button", { name: "Move unit 2 to the left" }).click();
  const piece = await lastPiece(editor);
  expect(piece.units!.map((u) => u.kind)).toEqual([
    "sink",
    "doors",
    "hob",
    "drawers",
    "corner",
    "dishwasher",
  ]);
  expect(piece.units![5]).toEqual({ kind: "dishwasher", w: 0.45, above: "cabinet" });
  expect(piece.w).toBeCloseTo(2.6 + 0.62);
  expect(piece.d).toBeCloseTo(0.62 + 0.45);
  expect(errors).toEqual([]);
});

test("lengths are in feet and inches when somebody wants that", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const home = box(page, "Name, direction and grid");
  await home.getByLabel("Lengths").selectOption({ label: "Feet and inches" });
  await expect(home.getByLabel("Grid")).toHaveValue("0.0254");
  await place(editor, "bookshelf", "Bookshelf");
  const width = page.getByLabel("Width", { exact: true });
  await expect(width).toHaveValue(/^\d+' \d+(\.\d)?"$/);
  await width.fill(`5' 3"`);
  await width.press("Enter");
  await expect(width).toHaveValue(`5' 3"`);
  expect((await lastPiece(editor)).w).toBeCloseTo(1.6002, 3);
  await width.fill("wide");
  await width.press("Enter");
  await expect(width).toHaveValue(`5' 3"`);
  await width.fill("120 cm");
  await width.press("Enter");
  await expect(width).toHaveValue(`3' 11.2"`);
  expect((await lastPiece(editor)).w).toBeCloseTo(1.2);
  expect(errors).toEqual([]);
});
