import { expect, test, type Page } from "@playwright/test";
import { armchair, makeGlb } from "../make-glb.ts";
import { Editor } from "./helpers.ts";

const bring = (page: Page, file: Uint8Array, name = "Reading chair.glb"): Promise<void> =>
  page
    .locator("#model-file")
    .setInputFiles({ name, mimeType: "model/gltf-binary", buffer: Buffer.from(file) });

test("an own 3D model is brought, placed, saved and used again", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Furniture");
  await expect(editor.button("Add a 3D model")).toBeVisible();
  await bring(page, armchair());
  await expect(page.getByText(/Tap to put it down/)).toBeVisible();
  await editor.tap(3, 2);
  await expect(page.getByRole("heading", { name: "Reading chair" })).toBeVisible();
  // Metres from the file, and a shape with a seat and a back.
  const [piece] = (await editor.save()).floors[0]!.furniture;
  expect(piece).toMatchObject({ type: "own_model", w: 0.9, d: 0.8, h: 0.9, color: null });
  expect(piece!.model).toMatchObject({ name: "Reading chair" });
  expect(piece!.model!.layers).toHaveLength(2);
  await expect(
    page.locator(`[data-furniture="${piece!.id}"] path, .furniture path`).first(),
  ).toBeVisible();

  // It grows as a whole.
  const width = page.getByRole("textbox", { name: "Width" });
  await width.fill("1.8");
  await width.press("Enter");
  expect((await editor.save()).floors[0]!.furniture[0]).toMatchObject({ w: 1.8, d: 1.6, h: 1.8 });

  // It is in the list now, and does not have to be sent again.
  await page.keyboard.press("Escape");
  await editor.tool("Furniture");
  await editor.button("Reading chair").click();
  await editor.tap(5, 3);
  const { furniture } = (await editor.save()).floors[0]!;
  expect(furniture).toHaveLength(2);
  expect(furniture[1]!.model).toEqual(piece!.model);
  expect(errors).toEqual([]);
});

test("3D shows the file itself, and stands still afterwards", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Furniture");
  await bring(page, armchair());
  await editor.tap(3, 2);
  await editor.save();
  await editor.button("Close the editor").click();
  await page.getByRole("button", { name: "Show in 3D" }).click();
  const view = page.locator("exo-floor-planner-view-3d");
  const seen = () =>
    view.evaluate((element) => {
      const { scene } = element as unknown as {
        scene: { frames: number; ownModels: Map<string, unknown> } | null;
      };
      return { frames: scene?.frames ?? 0, models: scene?.ownModels.size ?? 0 };
    });
  await expect.poll(async () => (await seen()).models).toBe(1);
  await page.waitForTimeout(2500);
  const before = (await seen()).frames;
  await page.waitForTimeout(600);
  expect((await seen()).frames).toBe(before);
  expect(errors).toEqual([]);
});

test("a file that can not be used is explained", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Furniture");
  await bring(page, new TextEncoder().encode("solid something else entirely"));
  await expect(page.getByText(/not a \.glb file, or it is damaged/)).toBeVisible();
  await bring(
    page,
    makeGlb([{ blocks: [[0, 0, 0, 1, 1, 1]], color: [1, 1, 1] }], (model) => {
      model["extensionsRequired"] = ["KHR_draco_mesh_compression"];
    }),
  );
  await expect(page.getByText(/compressed/)).toBeVisible();
  // Nothing was placed.
  await expect(editor.button("Saved")).toBeVisible();
  expect(errors).toEqual([]);
});
