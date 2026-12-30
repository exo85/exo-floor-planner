import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { armchair } from "../make-glb.ts";
import { Editor, open, sample, savedPlan } from "./helpers.ts";

const dialog = (page: Page): Locator => page.locator("exo-floor-planner-backup");

async function menu(page: Page, entry: string): Promise<void> {
  await page.getByRole("button", { name: "Options" }).click();
  await page.getByRole("menuitem", { name: entry }).click();
}

const zip = (buffer: Buffer): { name: string; mimeType: string; buffer: Buffer } => ({
  name: "backup.zip",
  mimeType: "application/zip",
  buffer,
});

async function download(page: Page): Promise<Buffer> {
  await menu(page, "Backup of all plans");
  const started = page.waitForEvent("download");
  await dialog(page).getByRole("button", { name: "Download a backup" }).click();
  const file = await started;
  expect(file.suggestedFilename()).toMatch(/^exo-floor-planner-\d{4}-\d\d-\d\d\.zip$/);
  const data = await readFile(await file.path());
  await dialog(page).getByRole("button", { name: "Hide" }).click();
  await expect(dialog(page)).toHaveCount(0);
  return data;
}

async function rename(page: Page, name: string): Promise<void> {
  await page.keyboard.press("Escape");
  // The first one is the name of the floor. Presets have names as well.
  await page.getByLabel("Name", { exact: true }).nth(1).fill(name);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
}

test("a backup brings back an older plan, and the newer one stays as a version", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const backup = await download(page);
  await rename(page, "Changed house");
  expect((await editor.save()).name).toBe("Changed house");

  await menu(page, "Backup of all plans");
  await dialog(page).locator("input[type=file]").setInputFiles(zip(backup));
  await expect(dialog(page).getByRole("checkbox")).toBeChecked();
  await expect(dialog(page).getByText("3 floors")).toBeVisible();
  await expect(dialog(page).getByText("Replaces “Changed house”")).toBeVisible();
  await dialog(page).getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("Restored plans: 1")).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Demo house");
  expect((await savedPlan(page)).name).toBe("Demo house");

  // What is the same as now is not chosen.
  await menu(page, "Backup of all plans");
  await dialog(page).locator("input[type=file]").setInputFiles(zip(backup));
  await expect(dialog(page).getByText("The same as the plan you have now.")).toBeVisible();
  await expect(dialog(page).getByRole("checkbox")).not.toBeChecked();
  await expect(dialog(page).getByRole("button", { name: "Restore" })).toBeDisabled();
  await dialog(page).getByRole("button", { name: "Hide" }).click();

  await menu(page, "Earlier versions");
  await page.getByRole("button", { name: "#2" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Changed house");
  expect(errors).toEqual([]);
});

test("a new home gets everything back on its start page, also the pictures", async ({
  page,
  context,
}) => {
  const editor = new Editor(page);
  await editor.start("plan=none");
  await editor.tool("Room");
  await editor.drag(0, 0, 6, 4);
  await editor.tool("Import");
  await page.locator("#picture-file").setInputFiles(sample("scan.pdf"));
  await page.getByRole("button", { name: "Use as a picture to trace" }).click();
  await expect(page.locator("image.picture")).toHaveCount(1, { timeout: 10_000 });
  await page.locator("#model-file").setInputFiles({
    name: "Chair.glb",
    mimeType: "model/gltf-binary",
    buffer: Buffer.from(armchair()),
  });
  await expect(page.getByText(/Tap to put it down/)).toBeVisible();
  await editor.tap(2, 2);
  const before = await editor.save();
  expect(before.floors[0]!.background.image_id).toBeTruthy();
  expect(before.floors[0]!.furniture[0]!.model).toBeTruthy();
  const backup = await download(page);

  const other = await context.newPage();
  const errors = await open(other, "page=panel&plan=none");
  await other.locator("input[accept*=zip]").setInputFiles(zip(backup));
  await expect(dialog(other).getByText("This plan is not here now.")).toBeVisible();
  await expect(dialog(other).getByText("Missing background pictures")).toHaveCount(0);
  await dialog(other).getByRole("button", { name: "Restore" }).click();
  await expect(other.locator("exo-floor-planner-view-2d")).toBeVisible();
  expect(await savedPlan(other)).toEqual(before);
  await other.getByRole("button", { name: "Show in 3D" }).click();
  await expect
    .poll(() =>
      other
        .locator("exo-floor-planner-view-3d")
        .evaluate(
          (view) =>
            (view as unknown as { scene: { ownModels: Map<string, unknown> } | null }).scene
              ?.ownModels.size,
        ),
    )
    .toBe(1);
  expect(errors).toEqual([]);
});

test("a wrong file changes nothing, and unsaved work is not lost", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start();
  const backup = await download(page);
  await rename(page, "Not saved yet");

  await menu(page, "Backup of all plans");
  const input = dialog(page).locator("input[type=file]");
  await input.setInputFiles(zip(Buffer.from("PK\x03\x04 something else")));
  await expect(dialog(page).getByRole("alert")).toContainText("not a backup, or it is damaged");

  await input.setInputFiles(zip(backup));
  await dialog(page).getByRole("checkbox").check();
  await dialog(page).getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("heading", { name: "Save your changes?" })).toBeVisible();
  await page.keyboard.press("Escape");
  // Still there, and nothing was restored.
  await expect(dialog(page).getByRole("button", { name: "Restore" })).toBeEnabled();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not saved yet");
  await dialog(page).getByRole("button", { name: "Hide" }).click();
  expect((await editor.save()).name).toBe("Not saved yet");
});
