import { expect, test } from "@playwright/test";
import { Editor, savedPlan } from "./helpers.ts";

test("a balcony: railing by itself, a door, posts, glass, and larger", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await expect(page.locator(".tools").getByRole("button", { name: "Garden" })).toBeVisible();
  await page.locator(".floors .floor", { hasText: "First floor" }).click();
  const before = (await savedPlan(page)).floors;

  await editor.tool("Balcony");
  await expect(page.getByRole("radio", { name: "Balcony" })).toBeChecked();
  // Along the wall of the landing, which has a window there.
  await editor.drag(4, 8.5, 7.6, 9.6);
  await expect(page.getByRole("heading", { name: "Area outside" })).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("Balcony");
  const railing = page.getByRole("combobox", { name: "Railing", exact: true });
  await expect(railing).toHaveValue("railing");
  await railing.selectOption("glass_railing");
  await editor.button("Posts below it").click();
  await expect(editor.button("Posts below it")).toHaveCount(0);
  await editor.button("Set a balcony door").click();
  await expect(page.getByRole("heading", { name: "Sliding door" })).toBeVisible();

  const saved = (await editor.save()).floors;
  const added = saved[1]!.furniture.slice(before[1]!.furniture.length);
  expect(added.map((f) => f.type)).toEqual(Array(3).fill("glass_railing"));
  expect(saved[1]!.openings).toHaveLength(before[1]!.openings.length + 1);
  expect(saved[0]!.furniture).toHaveLength(before[0]!.furniture.length + 2);

  // One step back at a time, and the railing goes with the balcony.
  await editor.tool("Select");
  await editor.tap(5.8, 9.1);
  await page.keyboard.press("Delete");
  const without = (await editor.save()).floors[1]!;
  expect(without.grounds).toHaveLength(before[1]!.grounds.length);
  expect(without.furniture).toHaveLength(before[1]!.furniture.length);
  expect(errors).toEqual([]);
});

test("on the lowest floor, it is still the garden", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start();
  await page.locator(".floors .floor", { hasText: "First floor" }).click();
  await editor.tool("Balcony");
  await page.locator(".floors .floor", { hasText: "Ground floor" }).click();
  await expect(page.getByRole("radio", { name: "Lawn", exact: true })).toBeChecked();
  await expect(page.locator(".tools").getByRole("button", { name: "Garden" })).toBeVisible();
});
