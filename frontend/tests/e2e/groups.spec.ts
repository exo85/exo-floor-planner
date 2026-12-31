import { expect, test, type Locator } from "@playwright/test";
import type { Furniture, Plan } from "../../src/core/types.ts";
import { buildDemoPlan } from "../../../preview/demo/build-plan.ts";
import { Editor } from "./helpers.ts";

// On a small screen, the name of the room covers the chairs.
test.use({ viewport: { width: 1280, height: 860 } });

/** Around the table in the kitchen. The name of the room lies on the fourth one. */
const CHAIRS = [
  [8.1, 1.85],
  [8.1, 3.15],
  [9.1, 3.15],
] as const;
const MIDDLE = [8.433, 2.717] as const;

const chairsOf = (plan: Plan): Furniture[] =>
  plan.floors[0]!.furniture.filter((f) => f.type === "chair" && f.id !== "f20");
const selected = (editor: Editor): Locator => editor.canvas.locator(".selected");
const heading = (editor: Editor, name: string): Locator =>
  editor.page.locator("aside").getByRole("heading", { name, level: 2 });

async function selectChairs(editor: Editor): Promise<void> {
  await editor.tap(...CHAIRS[0]);
  await editor.page.keyboard.down("Shift");
  for (const [x, y] of CHAIRS.slice(1)) await editor.tap(x, y);
  await editor.page.keyboard.up("Shift");
}

test("things that are grouped are selected and moved together", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await selectChairs(editor);
  await expect(heading(editor, "3 things selected")).toBeVisible();
  await editor.button("Group").click();
  await expect(heading(editor, "Group of 3")).toBeVisible();
  await expect(editor.button("Group")).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(selected(editor)).toHaveCount(0);
  await editor.tap(...CHAIRS[1]);
  await expect(heading(editor, "Group of 3")).toBeVisible();
  const before = chairsOf(await editor.save());
  expect(before.map((f) => f.group)).toEqual(["k1", "k1", "k1"]);
  await editor.drag(8.1, 3.15, 8.1, 3.65);
  const after = chairsOf(await editor.save());
  expect(new Set(after.map((f) => f.group)).size).toBe(1);
  after.forEach((f, i) => expect(f.y - before[i]!.y).toBeCloseTo(0.5, 1));

  // A copy is a group of its own.
  await page.keyboard.press("Control+d");
  await expect(heading(editor, "Group of 3")).toBeVisible();
  const all = chairsOf(await editor.save());
  expect(all).toHaveLength(6);
  expect(new Set(all.map((f) => f.group)).size).toBe(2);

  await editor.button("Ungroup").click();
  await expect(heading(editor, "3 things selected")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a double tap selects one thing of a group, and only that one changes", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start();
  await selectChairs(editor);
  await page.keyboard.press("Control+g");
  await expect(heading(editor, "Group of 3")).toBeVisible();
  await page.keyboard.press("Escape");
  const { x, y } = await editor.at(...CHAIRS[0]);
  await page.mouse.dblclick(x, y);
  await expect(heading(editor, "Chair")).toBeVisible();
  // Another tap on it does not bring the others back.
  await editor.tap(...CHAIRS[0]);
  await expect(heading(editor, "Chair")).toBeVisible();
  await page.getByLabel("Height above the floor").fill("0.4");
  await page.keyboard.press("Tab");
  const heights = chairsOf(await editor.save()).map((f) => f.z);
  expect(heights.filter((z) => z === 0.4)).toHaveLength(1);
});

test("several things turn together at a handle on the plan", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await selectChairs(editor);
  const before = chairsOf(buildDemoPlan());
  const handle = editor.canvas.locator(".handle.turn");
  await expect(handle).toHaveCount(1);
  const at = (await handle.boundingBox())!;
  const middle = await editor.at(...MIDDLE);
  const [hx, hy] = [at.x + at.width / 2, at.y + at.height / 2];
  await page.mouse.move(hx, hy);
  await page.mouse.down();
  // From below the middle to its left: a quarter turn clockwise.
  await page.mouse.move(middle.x - 60, middle.y + 60, { steps: 4 });
  await page.mouse.move(middle.x - (hy - middle.y), middle.y, { steps: 4 });
  const turned = (await handle.boundingBox())!;
  expect(turned.x).toBeLessThan(middle.x - 30);
  await page.mouse.up();
  const after = chairsOf(await editor.save());
  after.forEach((f, i) => {
    expect((f.rotation - before[i]!.rotation + 360) % 360).toBe(90);
    // What was above the middle is right of it now.
    expect(f.x - MIDDLE[0]).toBeCloseTo(-(before[i]!.y - MIDDLE[1]), 1);
    expect(f.y - MIDDLE[1]).toBeCloseTo(before[i]!.x - MIDDLE[0], 1);
  });

  // One step back is all of it.
  await page.keyboard.press("Control+z");
  await editor.tool("Select");
  const undone = chairsOf(await editor.save());
  expect(undone.map((f) => [f.x, f.y])).toEqual(before.map((f) => [f.x, f.y]));
  expect(errors).toEqual([]);
});

test("a setting changes for all of them, and shows where they are different", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await selectChairs(editor);
  const field = page.locator("aside").getByLabel("Height above the floor");
  await expect(field).toHaveValue("0");
  await field.fill("0.3");
  await field.press("Tab");
  await expect(page.getByLabel("Rotation")).toHaveAttribute("placeholder", "Mixed");
  await expect(page.getByLabel("Rotation")).toHaveValue("");
  await editor.color("Colour", "#858c96");
  const chairs = chairsOf(await editor.save());
  expect(chairs.map((f) => f.z)).toEqual([0.3, 0.3, 0.3]);
  expect(new Set(chairs.map((f) => f.color)).size).toBe(1);
  expect(chairs[0]!.color).not.toBeNull();
  expect(new Set(chairs.map((f) => f.rotation)).size).toBe(2);
  expect(errors).toEqual([]);
});

test("with a finger, more things are added one after the other", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await editor.tap(...CHAIRS[0]);
  await editor.button("Select more").click();
  for (const [x, y] of CHAIRS.slice(1)) await editor.tap(x, y);
  await expect(page.getByText("Selected: 3", { exact: true })).toBeVisible();
  // Once more takes it out again.
  await editor.tap(...CHAIRS[2]);
  await expect(page.getByText("Selected: 2", { exact: true })).toBeVisible();
  // The floor of the room is not meant, and its name does not hide the chair below it.
  await editor.tap(7.4, 3.6);
  await expect(page.getByText("Selected: 2", { exact: true })).toBeVisible();
  await editor.tap(9.1, 1.85);
  await expect(page.getByText("Selected: 3", { exact: true })).toBeVisible();
  await editor.tap(9.1, 1.85);
  await expect(page.getByText("Selected: 2", { exact: true })).toBeVisible();
  await editor.button("Done").click();
  await expect(heading(editor, "2 things selected")).toBeVisible();
  await editor.tap(...CHAIRS[2]);
  await expect(heading(editor, "Chair")).toBeVisible();
  expect(errors).toEqual([]);
});

test("furniture and devices together have their height in common", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await editor.tap(...CHAIRS[0]);
  await page.keyboard.down("Shift");
  const device = editor.canvas.locator("[data-device]").first();
  await device.click({ force: true });
  await page.keyboard.up("Shift");
  await expect(heading(editor, "2 things selected")).toBeVisible();
  await expect(page.locator("aside details.section").first()).toContainText("Height");
  await editor.button("Group").click();
  await expect(heading(editor, "Group of 2")).toBeVisible();
  const count = (plan: Plan): number => {
    const { furniture, devices } = plan.floors[0]!;
    return [...furniture, ...devices].filter((i) => i.z === 1.37).length;
  };
  const field = page.locator("aside").getByLabel("Height above the floor");
  await field.fill("1.37");
  await field.press("Tab");
  expect(count(await editor.save())).toBe(2);
  expect(errors).toEqual([]);
});
