import { expect, test, type Locator } from "@playwright/test";
import type { Furniture } from "../../src/core/types.ts";
import { Editor, savedPlan } from "./helpers.ts";

test.use({ viewport: { width: 1280, height: 860 } });

/** Two chairs at the table in the kitchen. */
const [CHAIR, OTHER] = [
  [8.1, 1.85],
  [8.1, 3.15],
] as const;

const near = (all: readonly Furniture[], [x, y]: readonly [number, number]): Furniture =>
  all.find((f) => f.type === "chair" && Math.hypot(f.x - x, f.y - y) < 0.3)!;
const heading = (editor: Editor, name: string): Locator =>
  editor.page.locator("aside").getByRole("heading", { name, level: 2 });
const place = ({ x, y, rotation, w, d }: Furniture): number[] => [x, y, rotation, w, d];

test("a locked chair stays where it is, until somebody unlocks it", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await editor.tap(...CHAIR);
  await expect(heading(editor, "Chair")).toBeVisible();
  const before = near((await savedPlan(page)).floors[0]!.furniture, CHAIR);

  await editor.canvas.getByRole("button", { name: "Lock: Chair", exact: true }).click();
  const unlock = editor.canvas.getByRole("button", { name: "Unlock: Chair", exact: true });
  await expect(unlock).toBeVisible();
  // Nothing to pull at, and nothing that deletes.
  await expect(editor.canvas.locator(".handle")).toHaveCount(0);
  await expect(editor.canvas.getByRole("button", { name: "Delete: Chair" })).toBeDisabled();
  await expect(page.locator("aside").getByRole("button", { name: "Delete" })).toBeDisabled();
  await expect(page.getByLabel("Rotation")).toBeDisabled();

  // It says why.
  await editor.canvas.getByRole("button", { name: "Delete: Chair" }).click({ force: true });
  await expect(page.getByText("This is locked. Unlock it first.")).toBeVisible();

  await editor.drag(8.1, 1.85, 7.4, 1.2);
  await editor.tap(...CHAIR);
  await expect(heading(editor, "Chair")).toBeVisible();
  for (const key of ["ArrowLeft", "t", "Delete", "Backspace", "Control+x"]) {
    await page.keyboard.press(key);
  }
  await expect(page.getByRole("status").filter({ hasText: "locked" }).first()).toBeVisible();
  const locked = near((await editor.save()).floors[0]!.furniture, CHAIR);
  expect(locked.locked).toBe(true);
  expect(place(locked)).toEqual(place(before));

  await unlock.click();
  await page.keyboard.press("ArrowLeft");
  const free = near((await editor.save()).floors[0]!.furniture, CHAIR);
  expect(free.locked).toBe(false);
  expect(free.x).toBeCloseTo(before.x - 0.01, 3);
  expect(errors).toEqual([]);
});

test("of several things, only the locked ones stay", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await editor.tap(...CHAIR);
  await page.keyboard.press("k");
  await editor.tap(...OTHER);
  await page.keyboard.down("Shift");
  await editor.tap(...CHAIR);
  await page.keyboard.up("Shift");
  await expect(heading(editor, "2 items selected")).toBeVisible();
  await editor.drag(8.1, 3.15, 8.1, 3.65);
  const after = (await editor.save()).floors[0]!.furniture;
  expect(near(after, CHAIR).y).toBeCloseTo(1.85, 1);
  expect(near(after, [8.1, 3.65]).y).toBeCloseTo(3.65, 1);

  await page.keyboard.press("Delete");
  await expect(heading(editor, "Chair")).toBeVisible();
  await expect(page.getByText("Deleted everything except locked items (1).")).toBeVisible();
  const left = (await editor.save()).floors[0]!.furniture;
  expect(left).toHaveLength(after.length - 1);
  expect(near(left, CHAIR).locked).toBe(true);
  expect(errors).toEqual([]);
});

test("the button at the side locks as well, and a copy is free", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start();
  await editor.tap(...CHAIR);
  await page.locator("aside").getByRole("button", { name: "Lock", exact: true }).click();
  await expect(
    page.locator("aside").getByRole("button", { name: "Unlock", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Control+d");
  await expect(
    page.locator("aside").getByRole("button", { name: "Lock", exact: true }),
  ).toBeVisible();
  const chairs = (await editor.save()).floors[0]!.furniture.filter((f) => f.type === "chair");
  expect(chairs.filter((f) => f.locked)).toHaveLength(1);
});
