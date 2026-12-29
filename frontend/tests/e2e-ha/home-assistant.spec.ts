import { expect, test, type Page } from "@playwright/test";
import { connect } from "../../../docker/ha-client.mjs";
import type { Plan } from "../../src/core/types.ts";

const sample = new URL("../../../tests/fixtures/import/flat.pdf", import.meta.url).pathname;
const url = process.env["HA_URL"] ?? "http://localhost:8123";

async function login(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.locator('input[name="username"]').fill("demo");
  await page.locator('input[name="password"]').fill("demo");
  await page.keyboard.press("Enter");
  await page.waitForURL(`**${path}**`);
  // The login is only complete when the page behind it is there.
  await expect(page.locator("home-assistant-main")).toBeAttached();
}

test("the sidebar page fills the window, also in the editor", async ({ page }) => {
  await login(page, "/planhaus");
  const { height } = page.viewportSize()!;
  const bottomOf = async (selector: string): Promise<number> => {
    const box = await page.locator(selector).boundingBox();
    return box ? box.y + box.height : 0;
  };
  await expect(page.locator("planhaus-view-2d")).toBeVisible();
  expect(await bottomOf("planhaus-view-2d")).toBe(height);
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.locator("planhaus-editor-canvas")).toBeVisible();
  expect(await bottomOf("planhaus-editor-canvas")).toBe(height);
  await expect(page.getByRole("button", { name: "Add a floor" })).toBeInViewport({ ratio: 1 });
});

test("the card has a useful size in every kind of dashboard", async ({ page }) => {
  const ha = await connect(url);
  const card = { type: "custom:planhaus-card" };
  await ha.ws({
    type: "lovelace/dashboards/create",
    url_path: "plan-sizes",
    title: "Sizes",
    mode: "storage",
    show_in_sidebar: false,
    require_admin: false,
  });
  try {
    await ha.ws({
      type: "lovelace/config/save",
      url_path: "plan-sizes",
      config: {
        views: [
          { title: "Masonry", path: "masonry", type: "masonry", cards: [card] },
          { title: "Panel", path: "panel", type: "panel", cards: [card] },
          { title: "Sidebar", path: "sidebar", type: "sidebar", cards: [card] },
          {
            title: "Sections",
            path: "sections",
            type: "sections",
            sections: [{ type: "grid", cards: [card] }],
          },
        ],
      },
    });
    await login(page, "/plan-sizes/masonry");
    for (const view of ["masonry", "panel", "sidebar", "sections"]) {
      await page.goto(`/plan-sizes/${view}`);
      const plan = page.locator("planhaus-card planhaus-view-2d");
      await expect(plan, view).toBeVisible();
      const box = (await plan.boundingBox())!;
      expect(box.height, view).toBeGreaterThan(250);
      expect(box.width, view).toBeGreaterThan(250);
    }
  } finally {
    const all = await ha.ws<{ id: string; url_path: string }[]>({
      type: "lovelace/dashboards/list",
    });
    const mine = all.find((d) => d.url_path === "plan-sizes");
    if (mine) await ha.ws({ type: "lovelace/dashboards/delete", dashboard_id: mine.id });
    ha.close();
  }
});

test("trace a PDF page, draw a room and save it", async ({ page }) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const ha = await connect(url);
  type Summary = { id: string; revision: number };
  type Saved = { revision: number; plan: Plan };
  const [before] = await ha.ws<Summary[]>({ type: "planhaus/plan/list" });

  await login(page, "/planhaus");
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("button", { name: "Add a floor" }).click();
  await page.getByRole("button", { name: "Empty floor" }).click();
  await expect(page.getByLabel("Name").first()).toHaveValue("Floor 4");

  // Uploaded with a login, and shown with a signed address.
  await page.locator("nav.tools").getByRole("button", { name: "Picture" }).click();
  await page.locator("#picture-file").setInputFiles(sample);
  const picture = page.locator("image.picture");
  await expect(picture).toHaveCount(1, { timeout: 20_000 });
  expect(await picture.getAttribute("href")).toContain("authSig=");
  await page.waitForTimeout(500);
  const box = (await picture.boundingBox())!;
  const at = (x: number, y: number): [number, number] => [
    box.x + (box.width * x) / 297,
    box.y + (box.height * y) / 210,
  ];
  await page.mouse.click(...at(50, 60));
  await page.waitForTimeout(340);
  await page.mouse.click(...at(150, 60));
  await page.getByLabel("Type the real distance").fill("10");
  await page.keyboard.press("Enter");

  await page.locator("nav.tools").getByRole("button", { name: "Room" }).click();
  const canvas = (await page.locator("planhaus-editor-canvas").boundingBox())!;
  const [x, y] = [canvas.x + canvas.width / 3, canvas.y + canvas.height / 3];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 100, y + 60, { steps: 4 });
  await page.mouse.move(x + 200, y + 150, { steps: 4 });
  await page.mouse.up();
  await page.getByLabel("Area in Home Assistant").selectOption({ label: "Cinema" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();

  const saved = await ha.ws<Saved>({ type: "planhaus/plan/get", plan_id: before!.id });
  expect(saved.revision).toBe(before!.revision + 1);
  const floor = saved.plan.floors.find((f) => f.name === "Floor 4")!;
  expect(floor.rooms[0]).toMatchObject({ name: "Cinema", area_id: "cinema" });
  expect(floor.background.image_id).toMatch(/^[0-9a-f]{32}$/);
  expect(errors).toEqual([]);

  // Leave the test system as it was.
  await ha.ws({
    type: "planhaus/plan/restore",
    plan_id: before!.id,
    revision: before!.revision,
    base_revision: saved.revision,
  });
  ha.close();
});

test("the card is live: a lamp changes in both directions", async ({ page }) => {
  const ha = await connect(url);
  const lamp = "light.kitchen_ceiling";
  const service = (name: string): Promise<unknown> =>
    ha.ws({
      type: "call_service",
      domain: "light",
      service: name,
      target: { entity_id: lamp },
    });
  const stateOf = async (): Promise<string | undefined> => {
    const states = await ha.ws<{ entity_id: string; state: string }[]>({ type: "get_states" });
    return states.find((s) => s.entity_id === lamp)?.state;
  };

  await service("turn_off");
  await login(page, "/plan-demo/0");
  const marker = page
    .locator("planhaus-card [data-device]")
    .and(page.getByRole("button", { name: /^Kitchen ceiling/ }));
  await expect(marker).toBeVisible();
  await expect(marker).not.toHaveClass(/\bon\b/);
  await expect(page.getByText("Custom element doesn't exist")).toHaveCount(0);

  // From the plan to Home Assistant.
  await marker.click();
  await expect.poll(stateOf).toBe("on");
  await expect(marker).toHaveClass(/\bon\b/);

  // From Home Assistant to the plan.
  await service("turn_off");
  await expect(marker).not.toHaveClass(/\bon\b/);

  // The dialog of Home Assistant opens for everything that is not a switch.
  await page
    .locator("planhaus-card [data-device]")
    .and(page.getByRole("button", { name: /^Front door lock/ }))
    .click();
  await expect(page.locator("ha-more-info-dialog")).toContainText("Front door lock");
  ha.close();
});
