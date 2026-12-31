import { expect, test, type Page } from "@playwright/test";
import { Editor, open, setState } from "./helpers.ts";

const TV = "media_player.living_room";
const view = (page: Page) => page.locator("exo-floor-planner-view-3d");

interface Screens {
  screens: {
    shown: Record<string, string>;
    screens: {
      piece: { type: string };
      mesh: { visible: boolean };
      context: CanvasRenderingContext2D;
    }[];
  };
  frames: number;
}

/** What the screens of one kind show, and how many colours their picture has. */
const seen = (page: Page, type: string) =>
  view(page).evaluate((element, wanted) => {
    const { scene } = element as unknown as { scene: Screens | null };
    const live = scene?.screens.screens.find((s) => s.piece.type === wanted);
    if (!scene || !live) return null;
    const { canvas } = live.context;
    const { data } = live.context.getImageData(0, 0, canvas.width, canvas.height);
    const colors = new Set<number>();
    for (let i = 0; i < data.length; i += 4 * 97) {
      colors.add((data[i]! >> 4) * 256 + (data[i + 1]! >> 4) * 16 + (data[i + 2]! >> 4));
    }
    return {
      key: (live as unknown as { key: string }).key,
      visible: live.mesh.visible,
      colors: colors.size,
      frames: scene.frames,
    };
  }, type);

test("a TV shows in 3D what it plays, and is dark when it is off", async ({ page }) => {
  const errors = await open(page);
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect.poll(async () => (await seen(page, "tv"))?.visible).toBe(true);
  const playing = (await seen(page, "tv"))!;
  expect(playing.key).toContain("The last lighthouse");
  await expect.poll(async () => (await seen(page, "tv"))!.colors).toBeGreaterThan(8);

  await setState(page, TV, "off", {});
  await expect.poll(async () => (await seen(page, "tv"))!.visible).toBe(false);
  await setState(page, TV, "playing", { media_title: "Radio", app_name: "Spotify" });
  await expect.poll(async () => (await seen(page, "tv"))!.key).toContain("Radio");

  // Then nothing is drawn any more.
  await page.waitForTimeout(1500);
  const { frames } = (await seen(page, "tv"))!;
  await page.waitForTimeout(700);
  expect((await seen(page, "tv"))!.frames).toBe(frames);
  expect(errors).toEqual([]);
});

test("a TV without a picture shows the logo of its app", async ({ page }) => {
  const errors = await open(page);
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect.poll(async () => (await seen(page, "tv"))?.visible).toBe(true);
  /** The colour in the middle of the screen, and white parts around it. */
  const white = () =>
    view(page).evaluate((element) => {
      const { scene } = element as unknown as { scene: Screens };
      const { context } = scene.screens.screens.find((s) => s.piece.type === "tv")!;
      const { width: w, height: h } = context.canvas;
      const { data } = context.getImageData(0, h * 0.2, w, h * 0.6);
      let count = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i + 1]! > 240 && data[i + 2]! > 240) count++;
      return count / (data.length / 4);
    });
  const nothing = { media_title: undefined, source: undefined, entity_picture: undefined };
  await setState(page, TV, "playing", { ...nothing, app_name: "com.netflix.ninja" });
  await expect.poll(async () => (await seen(page, "tv"))!.key).toContain("Netflix");
  await expect.poll(white).toBeGreaterThan(0.03);
  await setState(page, TV, "playing", { ...nothing, app_name: "com.disney.disneyplus" });
  await expect.poll(async () => (await seen(page, "tv"))!.key).toContain("Disney+");
  await expect.poll(white).toBeGreaterThan(0.02);
  expect(errors).toEqual([]);
});

test("a screen shows a camera while somebody is at the door", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.tool("Furniture");
  await editor.button(/^TV on a cabinet/).click();
  await editor.tap(3, 2);
  await editor.button("Add a condition").click();
  await page.getByPlaceholder("Search devices").last().fill("porch");
  await page.getByRole("button", { name: /Porch motion/ }).click();
  const rule = page.getByRole("group", { name: "Condition 1" });
  await rule.getByRole("button", { name: "Garage camera", exact: true }).click();
  await page.getByPlaceholder("Search devices").last().fill("front door");
  await page.getByRole("button", { name: /Front door camera/ }).click();
  await expect(rule).toContainText("Front door camera");

  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    editor.button("Choose a picture").first().click(),
  ]);
  const picture = await page.screenshot({ clip: { x: 0, y: 0, width: 80, height: 45 } });
  await chooser.setFiles({ name: "holiday.png", mimeType: "image/png", buffer: picture });
  await expect(page.getByText("Custom picture", { exact: true })).toBeVisible();
  const [piece] = (await editor.save()).floors[0]!.furniture;
  expect(piece!.screen).toEqual({
    shows: expect.stringMatching(/^[0-9a-f]{32}$/),
    rules: [
      {
        entity: "binary_sensor.porch_motion",
        state: "on",
        shows: "camera.demo_camera_without_stream",
      },
    ],
  });

  await editor.button("Close the editor").click();
  await page.getByRole("button", { name: "Show in 3D" }).click();
  await expect.poll(async () => (await seen(page, "tv"))?.key).toMatch(/^own /);
  await expect.poll(async () => (await seen(page, "tv"))!.visible).toBe(true);
  await setState(page, "binary_sensor.porch_motion", "on");
  await expect.poll(async () => (await seen(page, "tv"))!.key).toMatch(/^camera /);
  await expect.poll(async () => (await seen(page, "tv"))!.colors).toBeGreaterThan(8);
  await setState(page, "binary_sensor.porch_motion", "off");
  await expect.poll(async () => (await seen(page, "tv"))!.key).toMatch(/^own /);
  expect(errors).toEqual([]);
});
