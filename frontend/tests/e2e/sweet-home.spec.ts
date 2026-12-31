import { expect, test, type Page } from "@playwright/test";
import type { Floor } from "../../src/core/types.ts";
import { deflateRawSync } from "node:zlib";
import { homeFile, SMALL_HOME } from "../sweet-home.ts";
import { Editor, open, savedPlan } from "./helpers.ts";

const homeOf = (xml: string, entry = "Home.xml") => ({
  name: "My old house.sh3d",
  mimeType: "application/octet-stream",
  buffer: Buffer.from(homeFile({ [entry]: xml }, (d) => new Uint8Array(deflateRawSync(d)))),
});
const missing = (page: Page) =>
  page.getByRole("dialog", { name: "Imported, but a few things are missing" });

test("a home of Sweet Home 3D becomes the first plan", async ({ page }) => {
  const errors = await open(page, "page=panel&plan=none");
  await page
    .getByLabel("Import a floor plan (PDF, DXF, picture or Sweet Home 3D)")
    .setInputFiles(homeOf(SMALL_HOME));
  await expect(missing(page)).toBeVisible();
  await expect(page.getByText("Dragon", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  const plan = await savedPlan(page);
  expect(plan.name).toBe("My old house");
  const [down, up] = plan.floors as [Floor, Floor];
  expect([down.name, up.name]).toEqual(["Downstairs", "Upstairs"]);
  expect(down.rooms.find((r) => r.name === "Hall")!.area_id).toBe("hall");
  await expect(page.getByRole("button", { name: "Upstairs" })).toBeVisible();
  // It is a plan like any other: it can be seen in 3D.
  await page.locator("header").getByRole("button", { name: "3D" }).click();
  await expect(page.locator("exo-floor-planner-view-3d canvas").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("in the editor, it becomes one more plan, and the open one stays", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start();
  await page.locator("#plan-file").setInputFiles(homeOf(SMALL_HOME.replace("Dragon", "Chair")));
  await expect(page.getByText("Imported as a new plan.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Downstairs" })).toBeVisible();
  // All furniture is known, so there is nothing to tell.
  await expect(missing(page)).toHaveCount(0);
});

test("files that can not be used say why, and change nothing", async ({ page }) => {
  await open(page, "page=panel&plan=none");
  const input = page.getByLabel("Open a file or a backup from Exo Floor Planner");
  await input.setInputFiles(homeOf(SMALL_HOME, "Home"));
  await expect(page.getByRole("alert")).toContainText("Open it in version 5.3 or newer");
  await input.setInputFiles({ ...homeOf(""), buffer: Buffer.from("nothing") });
  await expect(page.getByRole("alert")).toContainText("can not be read");
  await expect(page.getByRole("button", { name: "Start drawing" })).toBeVisible();
});
