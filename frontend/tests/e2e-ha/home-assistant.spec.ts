import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { connect } from "../../../docker/ha-client.mjs";
import { armchair } from "../make-glb.ts";
import type { Plan } from "../../src/core/types.ts";

const sample = (name: string): string =>
  new URL(`../../../tests/fixtures/import/${name}`, import.meta.url).pathname;
const url = process.env["HA_URL"] ?? "http://localhost:8123";

// On a first visit, Home Assistant loads the page again as soon as its service worker is
// ready, at any moment. That is not what these tests are about.
test.use({ serviceWorkers: "block" });

/** Errors in the page, without one of Home Assistant itself: it has no service worker here. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => {
    if (!message.includes("(reading 'addEventListener')")) errors.push(message);
  });
  return errors;
}

async function login(page: Page, path: string, user = "demo"): Promise<void> {
  await page.goto(path);
  await page.locator('input[name="username"]').fill(user);
  await page.locator('input[name="password"]').fill(user);
  await page.keyboard.press("Enter");
  await page.waitForURL(`**${path}**`);
  // The login is only complete when the page behind it is there.
  await expect(page.locator("home-assistant-main")).toBeAttached();
}

test("the sidebar page fills the window, also in the editor", async ({ page }) => {
  await login(page, "/exo-floor-planner");
  const { height } = page.viewportSize()!;
  const bottomOf = async (selector: string): Promise<number> => {
    const box = await page.locator(selector).boundingBox();
    return box ? box.y + box.height : 0;
  };
  await expect(page.locator("exo-floor-planner-view-2d")).toBeVisible();
  expect(await bottomOf("exo-floor-planner-view-2d")).toBe(height);
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.locator("exo-floor-planner-editor-canvas")).toBeVisible();
  expect(await bottomOf("exo-floor-planner-editor-canvas")).toBe(height);
  await expect(page.getByRole("button", { name: "Add a floor" })).toBeInViewport({ ratio: 1 });
});

test("the card has a useful size in every kind of dashboard", async ({ page }) => {
  const ha = await connect(url);
  const card = { type: "custom:exo-floor-planner-card" };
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
      const plan = page.locator("exo-floor-planner-card exo-floor-planner-view-2d");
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

test("a tablet on the wall: the plan is above the menu, and windows are above the plan", async ({
  page,
}) => {
  const errors = watchErrors(page);
  const ha = await connect(url);
  const card = { type: "custom:exo-floor-planner-card", kiosk: true, full_screen: true };
  await ha.ws({
    type: "lovelace/dashboards/create",
    url_path: "plan-tablet",
    title: "Tablet",
    mode: "storage",
    show_in_sidebar: false,
    require_admin: false,
  });
  /** Whether one sees and touches the plan at this place. */
  const isPlanAt = (x: number, y: number): Promise<boolean> =>
    page.evaluate(
      ([u, v]) => {
        let element = document.elementFromPoint(u!, v!);
        while (element) {
          if (element.localName === "exo-floor-planner-card") return true;
          const inside: Element | null = element.shadowRoot?.elementFromPoint(u!, v!) ?? null;
          if (!inside || inside === element) return false;
          element = inside;
        }
        return false;
      },
      [x, y],
    );
  try {
    await ha.ws({
      type: "lovelace/config/save",
      url_path: "plan-tablet",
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
    const { width, height } = page.viewportSize()!;
    await login(page, "/plan-tablet/masonry");
    for (const view of ["masonry", "panel", "sidebar", "sections"]) {
      await page.goto(`/plan-tablet/${view}`);
      const frame = page.locator("exo-floor-planner-card ha-card");
      await expect(frame.locator("exo-floor-planner-view-2d"), view).toBeVisible();
      expect(await frame.boundingBox(), view).toEqual({ x: 0, y: 0, width, height });
      for (const [x, y] of [
        [20, 20],
        [20, height / 2],
        [width - 20, 20],
        [width / 2, 30],
        [20, height - 20],
      ] as const) {
        await expect.poll(() => isPlanAt(x, y), `${view} ${x},${y}`).toBe(true);
      }
      // The window of a device opens above it.
      await page.locator("exo-floor-planner-card").evaluate((e) => {
        const detail = { entityId: "sun.sun" };
        const more = new CustomEvent("hass-more-info", { detail, bubbles: true, composed: true });
        e.dispatchEvent(more);
      });
      await expect.poll(() => isPlanAt(width / 2, height / 2), view).toBe(false);
      await page.keyboard.press("Escape");
      await expect.poll(() => isPlanAt(width / 2, height / 2), view).toBe(true);
    }
    // Who edits the dashboard sees the dashboard.
    await page.goto("/plan-tablet/masonry?edit=1");
    await expect(page.locator("exo-floor-planner-card ha-card").first()).not.toHaveClass(/full/);
    expect(errors).toEqual([]);
  } finally {
    const all = await ha.ws<{ id: string; url_path: string }[]>({
      type: "lovelace/dashboards/list",
    });
    const mine = all.find((d) => d.url_path === "plan-tablet");
    if (mine) await ha.ws({ type: "lovelace/dashboards/delete", dashboard_id: mine.id });
    ha.close();
  }
});

test("import a DXF as a new floor, keep the drawing, and save", async ({ page }) => {
  test.slow();
  const errors = watchErrors(page);
  const ha = await connect(url);
  type Summary = { id: string; revision: number };
  type Saved = { revision: number; plan: Plan };
  const [before] = await ha.ws<Summary[]>({ type: "exo_floor_planner/plan/list" });

  await login(page, "/exo-floor-planner");
  await page.getByRole("button", { name: "Edit" }).click();
  await page.locator("nav.tools").getByRole("button", { name: "Import" }).click();
  // The worker, and for the PDF also pdf.js, come from Home Assistant.
  await page.locator("#picture-file").setInputFiles(sample("flat.pdf"));
  await expect(page.getByText("The scale 1:50 is written on the page.")).toBeVisible();
  await page.getByRole("button", { name: "Cancel the import" }).click();
  await page.locator("#picture-file").setInputFiles(sample("flat-blocks.dxf"));
  await expect(page.getByText("Your home is 9.3 × 8.9 m.")).toBeVisible();
  await page.getByRole("button", { name: "Yes, that's right" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Keep the drawing as a background").check();
  await page.getByRole("button", { name: "Use this plan" }).click();

  // Uploaded with a login, and shown with a signed address.
  const picture = page.locator("image.picture");
  await expect(picture).toHaveAttribute("href", /authSig=/, { timeout: 20_000 });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();

  const saved = await ha.ws<Saved>({ type: "exo_floor_planner/plan/get", plan_id: before!.id });
  expect(saved.revision).toBe(before!.revision + 1);
  const floor = saved.plan.floors.find((f) => f.name === "Floor 4")!;
  expect(floor.rooms).toHaveLength(6);
  expect(floor.openings).toHaveLength(13);
  // Rooms with the name of an area are linked to it.
  expect(floor.rooms.find((r) => r.name === "Kitchen")!.area_id).toBe("kitchen");
  expect(floor.background.image_id).toMatch(/^[0-9a-f]{32}$/);
  expect(errors).toEqual([]);

  // Leave the test system as it was.
  await ha.ws({
    type: "exo_floor_planner/plan/restore",
    plan_id: before!.id,
    revision: before!.revision,
    base_revision: saved.revision,
  });
  ha.close();
});

test("an own 3D model is stored by Home Assistant, and comes back in 3D", async ({ page }) => {
  test.slow();
  const errors = watchErrors(page);
  const ha = await connect(url);
  type Summary = { id: string; revision: number };
  type Saved = { revision: number; plan: Plan };
  const [before] = await ha.ws<Summary[]>({ type: "exo_floor_planner/plan/list" });

  await login(page, "/exo-floor-planner");
  await page.getByRole("button", { name: "Edit" }).click();
  await page.locator("nav.tools").getByRole("button", { name: "Furniture" }).click();
  await page.locator("#model-file").setInputFiles({
    name: "Reading chair.glb",
    mimeType: "model/gltf-binary",
    buffer: Buffer.from(armchair()),
  });
  await expect(page.getByText(/Tap to place it/)).toBeVisible();
  await page.locator("exo-floor-planner-editor-canvas").click();
  await expect(page.getByRole("heading", { name: "Reading chair" })).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
  const saved = await ha.ws<Saved>({ type: "exo_floor_planner/plan/get", plan_id: before!.id });
  const piece = saved.plan.floors[0]!.furniture.find((f) => f.model)!;
  expect(piece).toMatchObject({ type: "own_model", w: 0.9, d: 0.8, h: 0.9 });

  // After loading the page again, the file has to come from the server.
  await page.reload();
  const file = page.waitForResponse((r) => r.url().endsWith(`/images/${piece.model!.id}`));
  await page.getByRole("button", { name: "Show in 3D" }).click();
  expect((await file).status()).toBe(200);
  await expect
    .poll(() =>
      page
        .locator("exo-floor-planner-view-3d")
        .evaluate(
          (view) =>
            (view as unknown as { scene: { ownModels: Map<string, unknown> } | null }).scene
              ?.ownModels.size,
        ),
    )
    .toBe(1);
  expect(errors).toEqual([]);

  // Leave the test system as it was.
  await ha.ws({
    type: "exo_floor_planner/plan/restore",
    plan_id: before!.id,
    revision: before!.revision,
    base_revision: saved.revision,
  });
  ha.close();
});

test("a TV shows a real camera in 3D, and an own picture when a rule is true", async ({ page }) => {
  test.slow();
  const errors = watchErrors(page);
  const ha = await connect(url);
  type Summary = { id: string; revision: number };
  type Saved = { revision: number; plan: Plan };
  const [before] = await ha.ws<Summary[]>({ type: "exo_floor_planner/plan/list" });
  const plan_id = before!.id;
  const get = (): Promise<Saved> => ha.ws<Saved>({ type: "exo_floor_planner/plan/get", plan_id });
  const guests = (state: string): Promise<unknown> =>
    ha.post("/api/states/input_boolean.test_guests", { state, attributes: {} });
  await guests("off");

  // The picture goes to the server the usual way.
  await login(page, "/exo-floor-planner");
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.locator("exo-floor-planner-editor-canvas")).toBeVisible();
  const photo = await page.screenshot({ clip: { x: 0, y: 0, width: 160, height: 90 } });
  const own = await page.evaluate(async (data) => {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(data)], { type: "image/png" }), "photo.png");
    const { hass } = document.querySelector("home-assistant") as unknown as {
      hass: { fetchWithAuth(path: string, init: RequestInit): Promise<Response> };
    };
    const answer = await hass.fetchWithAuth("/api/exo_floor_planner/images", {
      method: "POST",
      body: form,
    });
    return ((await answer.json()) as { image_id: string }).image_id;
  }, Array.from(photo));

  const { plan, revision } = await get();
  const [first, ...others] = plan.floors;
  const screen = {
    shows: "camera.demo_camera",
    rules: [{ entity: "input_boolean.test_guests", state: "on", shows: own }],
  };
  const furniture = first!.furniture.map((f) => (f.type === "tv" ? { ...f, screen } : f));
  await ha.ws({
    type: "exo_floor_planner/plan/save",
    plan_id,
    base_revision: revision,
    plan: { ...plan, floors: [{ ...first!, furniture }, ...others] },
  });

  await page.goto("/plan-demo/0");
  await page.getByRole("button", { name: "Show in 3D" }).first().click();
  /** What it shows, and how many different pixels that has. */
  const tv = (): Promise<string> =>
    page
      .locator("exo-floor-planner-view-3d")
      .first()
      .evaluate((view) => {
        type Live = {
          piece: { type: string };
          key: string;
          mesh: { visible: boolean };
          context: CanvasRenderingContext2D;
        };
        const { scene } = view as unknown as { scene: { screens: { screens: Live[] } } | null };
        const live = scene?.screens.screens.find((s) => s.piece.type === "tv");
        if (!live?.mesh.visible) return "";
        const { width, height } = live.context.canvas;
        const pixels = live.context.getImageData(0, 0, width, height).data;
        const colors = new Set<number>();
        for (let i = 0; i < pixels.length; i += 4 * 31)
          colors.add(pixels[i]! * 256 + pixels[i + 1]!);
        return `${live.key}: ${colors.size > 12 ? "picture" : "empty"}`;
      });
  await expect.poll(tv, { timeout: 20_000 }).toBe("camera camera.demo_camera: picture");
  await guests("on");
  await expect.poll(tv).toMatch(new RegExp(`^own ${own}: `));
  await guests("off");
  await expect.poll(tv).toBe("camera camera.demo_camera: picture");
  expect(errors).toEqual([]);

  // Leave the test system as it was.
  await ha.ws({
    type: "exo_floor_planner/plan/restore",
    plan_id,
    revision: before!.revision,
    base_revision: (await get()).revision,
  });
  ha.close();
});

test("bins, post, plants and machines: a real calendar, a real timer and a real helper", async ({
  page,
}) => {
  test.slow();
  const errors = watchErrors(page);
  const ha = await connect(url);
  type Summary = { id: string; revision: number };
  type Saved = { revision: number; plan: Plan };
  const [before] = await ha.ws<Summary[]>({ type: "exo_floor_planner/plan/list" });
  const plan_id = before!.id;
  const get = (): Promise<Saved> => ha.ws<Saved>({ type: "exo_floor_planner/plan/get", plan_id });
  const call = (domain: string, service: string, entity_id: string): Promise<unknown> =>
    ha.ws({ type: "call_service", domain, service, target: { entity_id } });
  const chore = (entity: string) => [{ entity, name: null, color: null, limit: null }];
  const { plan, revision } = await get();
  const [first, ...others] = plan.floors;
  const furniture = first!.furniture.map((f) =>
    f.type === "washing_machine" && f.chores.length > 0
      ? { ...f, chores: chore("timer.demo_dryer") }
      : f.type === "waste_bins"
        ? { ...f, chores: chore("calendar.calendar_2") }
        : f,
  );
  await ha.ws({
    type: "exo_floor_planner/plan/save",
    plan_id,
    base_revision: revision,
    plan: { ...plan, floors: [{ ...first!, furniture }, ...others] },
  });
  await call("timer", "start", "timer.demo_dryer");
  await call("input_boolean", "turn_on", "input_boolean.demo_post");

  await login(page, "/plan-demo/0");
  const tags = page.locator("exo-floor-planner-view-2d").first().locator(".device.notes");
  await expect(tags.filter({ hasText: /(39|40) min/ })).toHaveCount(1);
  await expect(tags.filter({ hasText: "Current Event: today" })).toHaveCount(1);
  await expect(tags.filter({ hasText: "Needs water" })).toHaveCount(1);
  await expect(tags.filter({ hasText: "Mail" })).toHaveCount(1);
  await call("input_boolean", "turn_off", "input_boolean.demo_post");
  await expect(tags.filter({ hasText: "Mail" })).toHaveCount(0);
  await call("timer", "cancel", "timer.demo_dryer");
  await expect(tags.filter({ hasText: "min" })).toHaveCount(0);
  expect(errors).toEqual([]);

  // Leave the test system as it was.
  await ha.ws({
    type: "exo_floor_planner/plan/restore",
    plan_id,
    revision: before!.revision,
    base_revision: (await get()).revision,
  });
  ha.close();
});

test("the direction of a camera is saved, although devices change meanwhile", async ({ page }) => {
  const ha = await connect(url);
  const [{ id }] = await ha.ws<[{ id: string }]>({ type: "exo_floor_planner/plan/list" });
  const load = (): Promise<{ plan: Plan; revision: number }> =>
    ha.ws({ type: "exo_floor_planner/plan/get", plan_id: id });
  const cameraOf = (plan: Plan) =>
    plan.floors[0]!.devices.find((d) => d.entity_id === "camera.demo_camera")!;
  const before = await load();
  const { x, y } = cameraOf(before.plan);
  await login(page, "/exo-floor-planner");
  await page.getByRole("button", { name: "Edit" }).click();
  const canvas = page.locator("exo-floor-planner-editor-canvas");
  await expect(canvas).toBeVisible();
  const position = await canvas.evaluate(
    (element, at) => {
      const { view, size } = element as unknown as {
        view: { center: [number, number]; zoom: number };
        size: { width: number; height: number };
      };
      return {
        x: size.width / 2 + (at.x - view.center[0]) * view.zoom,
        y: size.height / 2 + (at.y - view.center[1]) * view.zoom,
      };
    },
    { x, y },
  );
  await canvas.click({ position });
  await page.getByText("Camera", { exact: true }).first().click();
  const direction = page.getByLabel("Direction").first();
  await direction.click();
  await page.keyboard.type("123");
  for (let i = 0; i < 2; i++) {
    await ha.ws({
      type: "call_service",
      domain: "light",
      service: "toggle",
      target: { entity_id: "light.kitchen_ceiling" },
    });
  }
  // Long enough for both of them to arrive.
  await page.waitForTimeout(800);
  await expect(direction).toHaveValue("123");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(async () => cameraOf((await load()).plan).camera!.direction).toBe(123);
  await ha.ws({
    type: "exo_floor_planner/plan/save",
    plan_id: id,
    base_revision: (await load()).revision,
    plan: before.plan,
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
    .locator("exo-floor-planner-card [data-device]")
    .and(page.getByRole("button", { name: /^Kitchen ceiling/ }));
  await expect(marker).toBeVisible();
  // On a small dashboard, the card of a player can lie on another device.
  const small = page.getByRole("button", { name: "Show title only" });
  await expect(small).toHaveCount(1);
  await small.click();
  await expect(small).toHaveCount(0);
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
    .locator("exo-floor-planner-card [data-device]")
    .and(page.getByRole("button", { name: /^Front door lock/ }))
    .click();
  await expect(page.locator("ha-more-info-dialog")).toContainText("Front door lock");
  ha.close();
});

test("the card also comes when it is loaded before Home Assistant itself", async ({ page }) => {
  const errors = watchErrors(page);
  await page.route(/\/frontend_latest\/app\.[^/]+\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await route.continue();
  });
  await login(page, "/plan-demo/0");
  await expect(page.locator("exo-floor-planner-card [data-device]").first()).toBeVisible();
  // A page that is opened again has the login already, so the order is different.
  await page.reload();
  const card = page.locator("exo-floor-planner-card");
  await expect(card.locator("[data-device]").first()).toBeVisible();
  await card.getByRole("button", { name: "Show in 3D" }).click();
  await expect(card.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the same plan in 3D, live, with the sun of Home Assistant", async ({ page }) => {
  test.slow();
  const errors = watchErrors(page);
  const ha = await connect(url);
  const service = (name: string): Promise<unknown> =>
    ha.ws({
      type: "call_service",
      domain: "light",
      service: name,
      target: { entity_id: "light.kitchen_ceiling" },
    });
  await service("turn_off");
  await login(page, "/plan-demo/0");
  await page.getByRole("button", { name: "Show in 3D" }).click();
  const view = page.locator("exo-floor-planner-view-3d");
  await expect(view.locator("canvas")).toBeVisible();
  const frames = (): Promise<number> =>
    view.evaluate((v) => (v as unknown as { scene: { frames: number } }).scene.frames);
  await expect.poll(frames).toBeGreaterThan(0);
  expect(
    await view.evaluate(
      (v) =>
        typeof (v as unknown as { hass: { states: Record<string, { attributes: object }> } }).hass
          .states["sun.sun"]?.attributes,
    ),
  ).toBe("object");

  const marker = view
    .locator("[data-device]")
    .and(page.getByRole("button", { name: /^Kitchen ceiling/ }));
  await expect(marker).not.toHaveClass(/\bon\b/);
  // The flight from above to the side has to be over.
  await page.waitForTimeout(1500);
  const before = await frames();
  await service("turn_on");
  await expect(marker).toHaveClass(/\bon\b/);
  await expect.poll(frames).toBeGreaterThan(before);
  await page.waitForTimeout(500);
  const idle = await frames();
  await page.waitForTimeout(1500);
  expect(await frames()).toBe(idle);

  await page.getByRole("button", { name: "Show in 2D" }).click();
  await expect(page.locator("exo-floor-planner-view-2d")).toBeVisible();
  expect(errors).toEqual([]);
  ha.close();
});

test("the form of the card works in the dashboard editor", async ({ page }) => {
  test.slow();
  await login(page, "/plan-demo/0");
  await expect(page.locator("exo-floor-planner-card exo-floor-planner-view-2d")).toBeVisible();
  await page.goto("/plan-demo/0?edit=1");
  const card = page.locator("hui-card-edit-mode").first();
  await expect(card.locator("exo-floor-planner-view-2d")).toBeVisible();
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  await page.waitForTimeout(500);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const form = page.locator("exo-floor-planner-card-editor");
  await form.getByRole("combobox", { name: /Starting floor/ }).selectOption("First floor");
  await form.getByRole("button", { name: "Bathroom" }).click();
  await form.getByLabel("Room names").uncheck();
  // The preview next to the form follows.
  const preview = page.locator("hui-card exo-floor-planner-card").last();
  await expect(preview.locator("[data-device]")).toHaveCount(3);
  await expect(preview.locator("[data-room]")).toHaveCount(0);
  // Home Assistant shows the same settings as text.
  await page.getByRole("button", { name: "Show code editor" }).click();
  await expect(page.locator("hui-dialog-edit-card")).toContainText("show_room_names: false");
  // Leave the test system as it was.
  await page.getByRole("button", { name: "Cancel" }).click();
});

test("a room lists its devices, and turns off its lights", async ({ page }) => {
  const ha = await connect(url);
  const stateOf = async (id: string): Promise<string | undefined> => {
    const states = await ha.ws<{ entity_id: string; state: string }[]>({ type: "get_states" });
    return states.find((s) => s.entity_id === id)?.state;
  };
  await ha.ws({
    type: "call_service",
    domain: "light",
    service: "turn_on",
    target: { entity_id: ["light.kitchen_ceiling", "light.kitchen_counter"] },
  });
  await login(page, "/plan-demo/0");
  await page.locator("exo-floor-planner-card [data-room]", { hasText: "Kitchen" }).focus();
  await page.keyboard.press("Enter");
  const panel = page.locator("exo-floor-planner-room-panel");
  await expect(panel.locator('[data-entity="light.kitchen_counter"]')).toContainText("Counter");
  await panel.getByRole("button", { name: "All lights off" }).click();
  await expect.poll(() => stateOf("light.kitchen_ceiling")).toBe("off");
  await expect.poll(() => stateOf("light.kitchen_counter")).toBe("off");
  await expect(panel.getByRole("button", { name: "All lights off" })).toBeDisabled();
  ha.close();
});

test("a backup is downloaded, and brings back the plan from before", async ({ page }) => {
  const errors = watchErrors(page);
  const ha = await connect(url);
  type Loaded = { id: string; revision: number; plan: Plan };
  const [{ id }] = await ha.ws<[{ id: string }]>({ type: "exo_floor_planner/plan/list" });
  const load = (): Promise<Loaded> =>
    ha.ws<Loaded>({ type: "exo_floor_planner/plan/get", plan_id: id });
  const before = await load();

  await login(page, "/exo-floor-planner");
  await page.getByRole("button", { name: "Edit" }).click();
  const openDialog = async (): Promise<void> => {
    await page.locator("exo-floor-planner-editor").getByRole("button", { name: "Options" }).click();
    await page.getByRole("menuitem", { name: "Back up all plans" }).click();
  };
  await openDialog();
  const started = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download a backup" }).click();
  const file = await started;
  expect(file.suggestedFilename()).toMatch(/^exo-floor-planner-\d{4}-\d\d-\d\d\.zip$/);
  const buffer = await readFile(await file.path());
  await page.locator("exo-floor-planner-backup").getByRole("button", { name: "Hide" }).click();

  await ha.ws({
    type: "exo_floor_planner/plan/save",
    plan_id: id,
    base_revision: before.revision,
    plan: { ...before.plan, name: "Changed house" },
  });
  const title = page.locator("exo-floor-planner-editor").getByRole("heading", { level: 1 });
  await expect(title).toHaveText("Changed house");

  await openDialog();
  const dialog = page.locator("exo-floor-planner-backup");
  await dialog
    .locator("input[type=file]")
    .setInputFiles({ name: "backup.zip", mimeType: "application/zip", buffer });
  await expect(dialog.getByText("Replaces “Changed house”")).toBeVisible();
  await dialog.getByRole("button", { name: "Restore" }).click();
  await expect(title).toHaveText(before.plan.name);
  const after = await load();
  expect(after.plan).toEqual(before.plan);
  expect(after.revision).toBe(before.revision + 2);
  expect(errors).toEqual([]);
  ha.close();
});

test("the picture of a camera comes from Home Assistant, on the plan and in its room", async ({
  page,
}) => {
  const errors = watchErrors(page);
  await login(page, "/plan-demo/0");
  const card = page.locator("exo-floor-planner-card");
  const onPlan = card.locator("[data-device] exo-floor-planner-camera img");
  await expect(onPlan).toBeVisible();
  const size = await onPlan.evaluate((image) => {
    const { naturalWidth, src } = image as HTMLImageElement;
    return { naturalWidth, own: new URL(src).origin === location.origin };
  });
  expect(size.naturalWidth).toBeGreaterThan(50);
  expect(size.own).toBe(true);
  await card.locator("[data-room]", { hasText: "Garage" }).focus();
  await page.keyboard.press("Enter");
  const picture = page.locator("exo-floor-planner-room-panel exo-floor-planner-camera");
  await expect(picture.locator("img").first()).toBeVisible();
  await picture.first().click();
  await expect(page.locator("ha-more-info-dialog")).toContainText("Demo camera");
  expect(errors).toEqual([]);
});

test("the alarm: arm, a wrong code, disarm, and what the history knows about it", async ({
  page,
}) => {
  test.slow();
  const errors = watchErrors(page);
  const ha = await connect(url);
  const alarm = "alarm_control_panel.alarmo";
  await ha.ws({
    type: "call_service",
    domain: "alarm_control_panel",
    service: "alarm_disarm",
    service_data: { code: "1234" },
    target: { entity_id: alarm },
  });
  await login(page, "/plan-demo/0");
  const card = page.locator("exo-floor-planner-card");
  const shield = card.locator(".alarm-chip button").first();
  await expect(shield).toHaveAccessibleName("Alarmo: Disarmed");
  await shield.click();
  const panel = card.locator("exo-floor-planner-alarm");
  await panel.getByRole("button", { name: "Arm: At home" }).click();
  await page.waitForTimeout(600);
  await page.getByRole("dialog").getByRole("button", { name: "Arm", exact: true }).click();
  await expect(shield).toHaveAccessibleName("Alarmo: Armed: At home", { timeout: 10_000 });

  await panel.getByRole("button", { name: "Disarm" }).click();
  await page.keyboard.type("9999");
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("alert")).toContainText("That did not work");
  await expect(shield).toHaveAccessibleName("Alarmo: Armed: At home");
  await panel.getByRole("button", { name: "Disarm" }).click();
  await page.keyboard.type("1234");
  await page.keyboard.press("Enter");
  await expect(shield).toHaveAccessibleName("Alarmo: Disarmed");

  // From the disk of Home Assistant, with the name of the person who pressed the button.
  const events = panel.locator(".events li");
  await expect(events.nth(0)).toContainText("Disarmed");
  await expect(events.nth(0)).toContainText("by Demo", { timeout: 15_000 });
  await expect(events.nth(1)).toContainText("Armed: At home");
  await expect(events.nth(1)).toContainText("by Demo");

  // This alarm does not tell its sensors, so the ones on the plan show the way.
  const flip = (name: string, on: boolean): Promise<unknown> =>
    ha.ws({
      type: "call_service",
      domain: "input_boolean",
      service: on ? "turn_on" : "turn_off",
      target: { entity_id: `input_boolean.demo_${name}` },
    });
  const alarmService = (service: string, service_data = {}): Promise<unknown> =>
    ha.ws({
      type: "call_service",
      domain: "alarm_control_panel",
      service,
      service_data,
      target: { entity_id: alarm },
    });
  const steps = ["terrace_door", "hall_motion", "front_door"];
  for (const name of steps) await flip(name, false);
  await alarmService("alarm_arm_away");
  await expect(shield).toHaveAccessibleName("Alarmo: Armed: Away", { timeout: 10_000 });
  await alarmService("alarm_trigger");
  await expect(card.locator(".alarm-chip")).toHaveAttribute("role", "alert");
  for (const name of steps) {
    await flip(name, true);
    // Live times end at the millisecond. Nobody runs through three rooms in one.
    await page.waitForTimeout(20);
  }
  await events.nth(0).getByRole("button", { name: "Show route" }).click();
  await expect(panel.locator(".steps li")).toContainText([/Terrace/, /Hall/, /Front/]);
  await alarmService("alarm_disarm", { code: "1234" });
  for (const name of steps) await flip(name, false);
  await expect(shield).toHaveAccessibleName("Alarmo: Disarmed");
  expect(errors).toEqual([]);
  ha.close();
});

test("energy: from the settings of Home Assistant to moving cables on the plan", async ({
  page,
}) => {
  const errors = watchErrors(page);
  const ha = await connect(url);
  const call = (domain: string, service: string, entity_id: string): Promise<unknown> =>
    ha.ws({ type: "call_service", domain, service, target: { entity_id } });
  await call("switch", "turn_off", "switch.washing_machine");
  await login(page, "/plan-demo/0");
  const card = page.locator("exo-floor-planner-card");
  const chip = card.locator("exo-floor-planner-energy-chip button");
  await expect(chip).toHaveAccessibleName("Energy: 2.36 kW");
  await chip.click();
  const panel = card.locator("exo-floor-planner-energy");
  await expect(panel.locator(".sources").first().locator("li")).toHaveText([
    /Solar\s*producing\s*4\.2 kW/,
    /Battery\s*charging[\s\S]*1\.2 kW/,
    /Grid\s*exporting\s*640 W/,
  ]);
  const layer = card.locator("exo-floor-planner-energy-layer");
  await expect(layer.getByRole("button", { name: "Dishwasher, 1.15 kW" })).toBeVisible();

  // Its sensors have no place on the plan, but their area is a room.
  await call("switch", "turn_on", "switch.washing_machine");
  await expect(layer.getByRole("button", { name: "Washing machine, 1.93 kW" })).toBeVisible();
  await expect(card.locator("[data-room]", { hasText: "Utility room" })).toContainText("1.95 kW");
  await expect(layer.getByRole("button", { name: "Grid, 1.29 kW" })).toBeVisible();
  await call("switch", "turn_off", "switch.washing_machine");

  // From the statistics of Home Assistant.
  await panel.getByRole("button", { name: "Last 7 days" }).click();
  await expect(panel.locator(".total")).toContainText(/\d+(\.\d)? kWh used/);
  // docker/setup.mjs invents 15.6 kWh for each day. Today is not over yet.
  const used = Number.parseFloat(await panel.locator(".total strong").innerText());
  expect(used).toBeGreaterThan(6 * 15.6 - 1);
  expect(used).toBeLessThan(7 * 15.6 + 1);
  await expect(panel.locator(".rows li").first()).toContainText(/Heat pump\s*\d.*kWh/);
  expect(errors).toEqual([]);
  ha.close();
});

test("a counter shows this month, from the statistics of Home Assistant", async ({ page }) => {
  const errors = watchErrors(page);
  await login(page, "/plan-demo/0");
  const card = page.locator("exo-floor-planner-card");
  const marker = card
    .locator("[data-device]:not([data-device^='piece:'])")
    .filter({ hasText: "kWh" });
  await expect(marker).toHaveText(/^\s*[\d.]+\s*kWh\s*this month\s*$/);
  // docker/setup.mjs invents 0.08 kWh for every hour from 7 to 19.
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const all = Math.ceil((now.getTime() - first) / 3_600_000);
  const hours = Array.from({ length: all }, (_, i) => new Date(first + i * 3_600_000).getHours());
  const days = hours.filter((h) => h >= 7 && h < 19);
  const shown = Number.parseFloat(await marker.innerText());
  expect(Math.abs(shown - days.length * 0.08)).toBeLessThan(0.3);
  expect(errors).toEqual([]);
});

test("heat maps: sensors of the areas, and energy from the statistics", async ({ page }) => {
  const errors = watchErrors(page);
  await login(page, "/plan-demo/0");
  const card = page.locator("exo-floor-planner-card");
  const room = (name: string): Locator => card.locator("[data-room]", { hasText: name });
  await card.getByRole("button", { name: "Room heat map" }).click();
  const legend = card.locator("exo-floor-planner-heat-legend");
  const kind = legend.getByRole("combobox", { name: "Heat map type" });
  await kind.selectOption({ label: "Temperature" });
  await expect(room("Garage")).toContainText("11.2 °C");
  await expect(room("Living room")).toContainText("21.4 °C");
  await kind.selectOption({ label: "CO₂" });
  await expect(room("Study")).toContainText("1,240 ppm");
  await kind.selectOption({ label: "Current power" });
  await expect(room("Kitchen")).toContainText(/\d W|\d kW/);

  await kind.selectOption({ label: "Energy per m²" });
  await expect(room("Kitchen")).toContainText(/\d+(\.\d)? kWh · \d+(\.\d)?×/);
  await legend.getByRole("button", { name: "Show all rooms" }).click();
  const list = card.locator("exo-floor-planner-heat");
  await expect(list.locator(".room").first()).toContainText(/kWh\/m²/);
  await list.getByRole("button", { name: "Last 30 days" }).click();
  await expect(list.locator(".room").first()).toContainText(/kWh\/m²/);
  expect(errors).toEqual([]);
});

test("people: their room, who is noticed, and the history of Home Assistant", async ({ page }) => {
  const errors = watchErrors(page);
  const ha = await connect(url);
  type Saved = { revision: number; plan: Plan };
  const [{ id }] = (await ha.ws<{ id: string }[]>({ type: "exo_floor_planner/plan/list" })) as [
    { id: string },
  ];
  const load = (): Promise<Saved> => ha.ws({ type: "exo_floor_planner/plan/get", plan_id: id });
  const save = async (people: Plan["people"]): Promise<void> => {
    const { plan, revision } = await load();
    const data = { ...plan, people };
    await ha.ws({
      type: "exo_floor_planner/plan/save",
      plan_id: id,
      base_revision: revision,
      plan: data,
    });
  };
  const motion = (state: "on" | "off"): Promise<unknown> =>
    ha.ws({
      type: "call_service",
      domain: "input_boolean",
      service: `turn_${state}`,
      service_data: {},
      target: { entity_id: "input_boolean.demo_hall_motion" },
    });
  const { people: before } = (await load()).plan;
  try {
    await ha.post("/api/states/person.robin", {
      state: "home",
      attributes: { friendly_name: "Robin" },
    });
    await ha.post("/api/states/sensor.robin_room", {
      state: "Kitchen",
      attributes: { friendly_name: "Robin room" },
    });
    await save([
      {
        entity: "person.robin",
        room_entity: "sensor.robin_room",
        color: null,
        icon: "dog",
        hidden: false,
      },
    ]);
    await motion("on");
    await login(page, "/plan-demo/0");
    const card = page.locator("exo-floor-planner-card");
    await card.getByRole("button", { name: /^People and rooms: 1/ }).click();
    const layer = card.locator("exo-floor-planner-people-layer");
    await expect(layer.getByRole("img", { name: "Robin: Kitchen" })).toBeVisible();
    await expect(layer.getByRole("img", { name: "Hall: Someone is here" })).toBeVisible();
    const list = card.locator("exo-floor-planner-people");
    const hall = list.locator(".rooms > li", { hasText: "Hall" });
    await expect(hall.locator(".bar .on").first()).toBeAttached();
    // Kim has no tracker, so Home Assistant does not know. That is not the same as away.
    await expect(list.locator(".people li", { hasText: "Kim" })).toContainText(/unknown/i);

    await motion("off");
    await expect(hall).toContainText(/now|sec|min/);
    await expect(layer.getByRole("img", { name: "Hall: Someone is here" })).toHaveCount(0);
  } finally {
    await motion("off");
    await save(before);
    await ha.post("/api/states/person.robin", {
      state: "unknown",
      attributes: { friendly_name: "Robin" },
    });
    ha.close();
  }
  expect(errors).toEqual([]);
});

test("the electrical installation: a breaker is live, and the server checks it", async ({
  page,
}) => {
  const errors = watchErrors(page);
  const ha = await connect(url);
  const [{ id }] = (await ha.ws<{ id: string }[]>({ type: "exo_floor_planner/plan/list" })) as [
    { id: string },
  ];
  const load = (): Promise<{ revision: number; plan: Plan }> =>
    ha.ws({ type: "exo_floor_planner/plan/get", plan_id: id });
  const save = async (change: (plan: Plan) => Plan): Promise<void> => {
    const { plan, revision } = await load();
    await ha.ws({
      type: "exo_floor_planner/plan/save",
      plan_id: id,
      base_revision: revision,
      plan: change(plan),
    });
  };
  const turn = (state: "on" | "off"): Promise<unknown> =>
    ha.ws({
      type: "call_service",
      domain: "input_boolean",
      service: `turn_${state}`,
      service_data: {},
      target: { entity_id: "input_boolean.demo_hall_motion" },
    });
  const { plan: before } = await load();
  try {
    await turn("on");
    await save((plan) => ({
      ...plan,
      circuits: [
        {
          id: "c1",
          number: "F1",
          name: "Test",
          color: null,
          amps: 16,
          rcd: "",
          entity: "input_boolean.demo_hall_motion",
          entities: [],
        },
      ],
      floors: plan.floors.map((floor, i) => ({
        ...floor,
        wiring:
          i > 0
            ? []
            : [
                {
                  id: "w1",
                  kind: "socket",
                  x: 1,
                  y: 1,
                  z: 0.3,
                  count: 2,
                  label: null,
                  circuit_id: "c1",
                  controls: [],
                },
              ],
      })),
    }));
    await expect(save((plan) => ({ ...plan, circuits: [] }))).rejects.toThrow(/breaker/);

    await login(page, "/plan-demo/0");
    const card = page.locator("exo-floor-planner-card");
    await card.getByRole("button", { name: "Electrics", exact: true }).click();
    const breaker = card.locator("exo-floor-planner-wiring").getByTitle("Show F1 Test");
    await expect(breaker).toContainText("1 connected");
    await expect(breaker).toContainText("On");
    await turn("off");
    await expect(breaker).toContainText("Off");
    await expect(card.locator("exo-floor-planner-wiring-layer .wire-mark")).toHaveCount(1);
  } finally {
    await turn("off");
    await save((plan) => ({
      ...plan,
      circuits: before.circuits,
      floors: plan.floors.map((floor, i) => ({ ...floor, wiring: before.floors[i]!.wiring })),
    }));
    ha.close();
  }
  expect(errors).toEqual([]);
});

test("the search shows a lamp, and Home Assistant keeps the favourites", async ({ page }) => {
  const errors = watchErrors(page);
  const ha = await connect(url);
  const key = "exo_floor_planner";
  const kept = (): Promise<{ value: { favourites?: string[] } | null }> =>
    ha.ws({ type: "frontend/get_user_data", key });
  try {
    await login(page, "/exo-floor-planner");
    const open = page.getByRole("button", { name: "Search", exact: true });
    const search = page.getByRole("region", { name: "Search" });
    await open.click();
    // Letters must stay in the field. Home Assistant opens its own search with "e" and others.
    await search.getByRole("textbox").click();
    await page.keyboard.type("ce");
    await expect(page.locator("ha-quick-bar[open], ha-adaptive-dialog[open]")).toHaveCount(0);
    await expect(search.getByRole("textbox")).toHaveValue("ce");
    await search.getByRole("textbox").fill("light.");
    await search
      .getByRole("button", { name: /^Favourite: / })
      .first()
      .click();
    await expect.poll(async () => (await kept()).value?.favourites?.length).toBe(1);
    await page.reload();
    await open.click();
    const first = search.getByRole("listitem").first();
    await expect(first.getByRole("button", { name: /^Favourite: / })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await first.getByRole("button", { name: /^Show / }).click();
    await expect(page.locator(".pin")).toHaveCount(1);
    expect(errors).toEqual([]);
  } finally {
    await ha.ws({ type: "frontend/set_user_data", key, value: null });
    ha.close();
  }
});

test("the history of Home Assistant tells what happened", async ({ page }) => {
  const errors = watchErrors(page);
  const ha = await connect(url);
  const lock = "lock.front_door_lock";
  try {
    await login(page, "/exo-floor-planner");
    await ha.ws({
      type: "call_service",
      domain: "lock",
      service: "unlock",
      target: { entity_id: lock },
    });
    await ha.ws({
      type: "call_service",
      domain: "lock",
      service: "lock",
      target: { entity_id: lock },
    });
    const news = page.getByRole("region", { name: "Activity" });
    const day = news.getByRole("button", { name: "Last 24 hours" });
    await page.getByRole("button", { name: "Activity", exact: true }).click();
    // Home Assistant writes its history every few seconds.
    await expect(async () => {
      await day.click();
      await expect(news.getByRole("listitem").filter({ hasText: "Unlocked" }).first()).toBeVisible({
        timeout: 1000,
      });
    }).toPass({ timeout: 30_000 });
    await expect(news.getByText(/couldn't be loaded/)).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    ha.close();
  }
});

test("a button gets an icon from the search of Home Assistant", async ({ page }) => {
  const errors = watchErrors(page);
  const ha = await connect(url);
  type Saved = { revision: number; plan: Plan };
  const get = (id: string): Promise<Saved> =>
    ha.ws<Saved>({ type: "exo_floor_planner/plan/get", plan_id: id });
  const [{ id }] = (await ha.ws<{ id: string }[]>({ type: "exo_floor_planner/plan/list" })) as [
    { id: string },
  ];
  const before = await get(id);
  const device = before.plan.floors[0]!.devices.find((d) => d.entity_id.startsWith("light."))!;
  try {
    await login(page, "/exo-floor-planner");
    await page.getByRole("button", { name: "Edit" }).click();
    const button = page.locator(`exo-floor-planner-editor [data-device="${device.id}"]`);
    // In the editor, the plan itself takes the taps.
    await expect(button).toBeVisible();
    const box = (await button.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const inspector = page.getByRole("complementary", { name: "Properties" });
    await inspector.locator("summary", { hasText: "Text and icon" }).click();
    await inspector.getByLabel("Custom text").fill("Two\nlines");
    const search = inspector.locator("ha-icon-picker", { hasText: "Custom icon" });
    await expect(search).toBeVisible();
    await search.click();
    await expect(page.locator("ha-icon-picker input").last()).toBeFocused();
    await page.keyboard.type("water-boiler");
    await page.getByText("mdi:water-boiler", { exact: true }).first().click();
    await expect(button.locator("ha-icon svg")).toBeVisible();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
    // The server keeps both.
    const { plan } = await get(id);
    expect(plan.floors[0]!.devices.find((d) => d.id === device.id)!.style).toMatchObject({
      text: "Two\nlines",
      icon: "mdi:water-boiler",
    });
  } finally {
    const { revision } = await get(id);
    await ha.ws({
      type: "exo_floor_planner/plan/save",
      plan_id: id,
      base_revision: revision,
      plan: before.plan,
    });
    ha.close();
  }
  expect(errors).toEqual([]);
});

test("a player that is only linked to furniture is shown, and opens its window", async ({
  page,
}) => {
  const errors = watchErrors(page);
  const ha = await connect(url);
  const [{ id }] = (await ha.ws<{ id: string }[]>({ type: "exo_floor_planner/plan/list" })) as [
    { id: string },
  ];
  const link = async (entity: string | null): Promise<void> => {
    const { plan, revision } = await ha.ws<{ revision: number; plan: Plan }>({
      type: "exo_floor_planner/plan/get",
      plan_id: id,
    });
    const [first, ...others] = plan.floors;
    const tv = first!.furniture.find((f) => f.type === "tv")!;
    const furniture = first!.furniture.map((f) => (f === tv ? { ...f, entity } : f));
    await ha.ws({
      type: "exo_floor_planner/plan/save",
      plan_id: id,
      base_revision: revision,
      plan: { ...plan, floors: [{ ...first!, furniture }, ...others] },
    });
  };
  const play = (state: string, media_title: string): Promise<unknown> =>
    ha.post("/api/states/media_player.test_tv", {
      state,
      attributes: { friendly_name: "Test TV", media_title, supported_features: 16385 },
    });
  try {
    await play("playing", "First film");
    await link("media_player.test_tv");
    await login(page, "/plan-demo/0");
    const card = page.locator("exo-floor-planner-card");
    const button = card.getByRole("button", { name: /^Test TV, / });
    await expect(button).toContainText("First film");
    await button.click();
    const panel = card.locator("exo-floor-planner-media");
    await expect(panel.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
    await play("paused", "Second film");
    await expect(panel).toContainText("Second film");
    await expect(panel.getByRole("button", { name: "Play", exact: true })).toBeVisible();
    await panel.getByRole("button", { name: "Open in Home Assistant" }).click();
    await expect(page.locator("ha-more-info-dialog")).toContainText("Test TV");
  } finally {
    await link("media_player.living_room");
    ha.close();
  }
  expect(errors).toEqual([]);
});

test("a planned camera is stored and seen, and a window warns while nobody is at home", async ({
  page,
}) => {
  const errors = watchErrors(page);
  const ha = await connect(url);
  const [{ id }] = (await ha.ws<{ id: string }[]>({ type: "exo_floor_planner/plan/list" })) as [
    { id: string },
  ];
  type Loaded = { revision: number; plan: Plan };
  const load = (): Promise<Loaded> => ha.ws({ type: "exo_floor_planner/plan/get", plan_id: id });
  const save = async (change: (plan: Plan) => Plan): Promise<void> => {
    const { plan, revision } = await load();
    await ha.ws({
      type: "exo_floor_planner/plan/save",
      plan_id: id,
      base_revision: revision,
      plan: change(plan),
    });
  };
  const set = (entity: string, state: string, attributes: object): Promise<unknown> =>
    ha.post(`/api/states/${entity}`, { state, attributes });
  const { plan: before } = await load();
  try {
    await set("binary_sensor.test_window", "on", {
      device_class: "window",
      friendly_name: "Test window",
    });
    await save((plan) => ({
      ...plan,
      warn_open: "always",
      floors: plan.floors.map((floor, i) =>
        i > 0
          ? floor
          : {
              ...floor,
              openings: floor.openings.map((o) =>
                o.type === "window" ? { ...o, contact_entity: "binary_sensor.test_window" } : o,
              ),
              devices: [
                ...floor.devices,
                {
                  ...floor.devices[0]!,
                  id: "planned1",
                  entity_id: "planned.camera",
                  x: 2,
                  y: 2,
                  camera: { direction: 45, angle: 90, range: 6, motion_entity: null },
                },
              ],
            },
      ),
    }));
    const wrong = { ...before, warn_open: "sometimes" } as unknown as Plan;
    await expect(save(() => wrong)).rejects.toThrow();

    await login(page, "/plan-demo/0");
    const card = page.locator("exo-floor-planner-card");
    const warning = card.locator(".warning");
    await expect(warning).toContainText("Test window is open");
    await expect(card.getByRole("button", { name: /Planned camera/ })).toHaveCount(0);
    await set("binary_sensor.test_window", "off", { device_class: "window" });
    await expect(warning).toHaveCount(0);

    await card.getByRole("button", { name: "Security", exact: true }).click();
    const panel = card.locator("exo-floor-planner-security");
    await expect(panel.locator(".row", { hasText: "Planned camera" })).toBeVisible();
    await expect(card.locator("exo-floor-planner-security-layer path.area.planned")).toHaveCount(1);
    await set("binary_sensor.test_smoke", "on", {
      device_class: "smoke",
      friendly_name: "Test smoke",
    });
    await expect(warning).toContainText("Test smoke");
  } finally {
    await set("binary_sensor.test_smoke", "off", { device_class: "smoke" });
    await save((plan) => ({ ...plan, warn_open: before.warn_open, floors: before.floors }));
    ha.close();
  }
  expect(errors).toEqual([]);
});

test("a preset starts its scene, and a wrong one is not saved", async ({ page }) => {
  const errors = watchErrors(page);
  const ha = await connect(url);
  const [{ id }] = (await ha.ws<{ id: string }[]>({ type: "exo_floor_planner/plan/list" })) as [
    { id: string },
  ];
  type Loaded = { revision: number; plan: Plan };
  const { plan, revision } = await ha.ws<Loaded>({
    type: "exo_floor_planner/plan/get",
    plan_id: id,
  });
  try {
    const night = { ...plan.presets[0]!, run: "light.living_room_ceiling" };
    await expect(
      ha.ws({
        type: "exo_floor_planner/plan/save",
        plan_id: id,
        base_revision: revision,
        plan: { ...plan, presets: [night] },
      }),
    ).rejects.toThrow();

    await ha.post("/api/services/light/turn_on", { entity_id: "light.living_room_ceiling" });
    await login(page, "/plan-demo/0");
    const card = page.locator("exo-floor-planner-card");
    const lamp = card.getByRole("button", { name: /Living room ceiling.*On/i }).first();
    await expect(lamp).toBeVisible();
    await card.getByRole("button", { name: /^Presets/ }).click();
    await card
      .locator("exo-floor-planner-presets")
      .getByRole("button", { name: /^Movie/ })
      .click();
    await expect(card.getByRole("button", { name: "Presets: Movie" })).toBeVisible();
    // The real Home Assistant did it, and told the plan.
    await expect(
      card.getByRole("button", { name: /Living room ceiling.*Off/i }).first(),
    ).toBeVisible();
  } finally {
    await ha.post("/api/services/light/turn_on", { entity_id: "light.living_room_ceiling" });
    ha.close();
  }
  expect(errors).toEqual([]);
});

test("somebody else sees less, and may only edit when an administrator allows it", async ({
  page,
}) => {
  const ha = await connect(url);
  type Loaded = { revision: number; plan: Plan; access: { hidden_entities: string[] } };
  const [{ id: plan_id }] = (await ha.ws({ type: "exo_floor_planner/plan/list" })) as [
    { id: string },
  ];
  const get = (): Promise<Loaded> => ha.ws({ type: "exo_floor_planner/plan/get", plan_id });
  const save = async (change: (plan: Plan) => Plan): Promise<void> => {
    const { revision, plan } = await get();
    await ha.ws({
      type: "exo_floor_planner/plan/save",
      plan_id,
      base_revision: revision,
      plan: change(plan),
    });
  };
  const { plan: before } = await get();
  const { user } = await ha.ws<{ user: { id: string } }>({
    type: "config/auth/create",
    name: "Guest",
    group_ids: ["system-users"],
  });
  try {
    await ha.ws({
      type: "config/auth_provider/homeassistant/create",
      user_id: user.id,
      username: "guest",
      password: "guest",
    });
    // The administrator chooses it in the editor.
    await login(page, "/exo-floor-planner");
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByText("Permissions", { exact: true }).click();
    const search = page.getByRole("group", { name: "Search" });
    await search.getByRole("combobox").selectOption({ label: "Selected people" });
    await expect(search.getByRole("checkbox")).toHaveCount(1);
    await search.getByRole("checkbox", { name: "Guest" }).uncheck();
    await page.getByRole("button", { name: "Save" }).click();
    await expect.poll(async () => (await get()).plan.rights.buttons).toEqual({ search: [] });
    await save((plan) => ({
      ...plan,
      floors: plan.floors.map((f, i) => ({
        ...f,
        rooms: f.rooms.map((room) =>
          i === 0 && room.name === "Kitchen" ? { ...room, seen_by: [] } : room,
        ),
      })),
    }));

    // Another person at another device.
    const context = await page.context().browser()!.newContext({ serviceWorkers: "block" });
    const guest = await context.newPage();
    const errors = watchErrors(guest);
    await login(guest, `${url}/exo-floor-planner`, "guest");
    const button = (name: string | RegExp): Locator => guest.getByRole("button", { name });
    await expect(button(/Hall ceiling/i).first()).toBeVisible();
    await expect(button(/Kitchen/i)).toHaveCount(0);
    await expect(button(/Coffee/i)).toHaveCount(0);
    await expect(button("Search")).toHaveCount(0);
    await expect(button("Edit")).toHaveCount(0);

    // What is hidden does not even reach the browser.
    const other = await connect(url, { username: "guest", password: "guest" });
    const seen = await other.ws<Loaded>({ type: "exo_floor_planner/plan/get", plan_id });
    // The name of a circuit breaker is no secret of the room.
    expect(JSON.stringify(seen.plan)).not.toMatch(/\.(kitchen|coffee|fridge)|"Kitchen"/);
    expect(seen.access.hidden_entities.some((id) => id.startsWith("light.kitchen"))).toBe(true);
    const saving = {
      type: "exo_floor_planner/plan/save",
      plan_id,
      base_revision: seen.revision,
      plan: seen.plan,
    };
    await expect(other.ws(saving)).rejects.toMatchObject({ code: "unauthorized" });

    // Allowed to edit: the button comes without loading the page, and everything is there.
    await save((plan) => ({ ...plan, rights: { ...plan.rights, edit: [user.id] } }));
    await expect(button("Edit")).toBeVisible();
    await expect(button(/Kitchen ceiling/i).first()).toBeVisible();
    // Rights stay as they are when an editor saves without them.
    const { revision, plan } = await other.ws<Loaded>({
      type: "exo_floor_planner/plan/get",
      plan_id,
    });
    const rights = { open: null, edit: [], buttons: {} };
    await other.ws({ ...saving, base_revision: revision, plan: { ...plan, name: "New", rights } });
    const after = (await get()).plan;
    expect(after.name).toBe("New");
    expect(after.rights).toEqual({ open: null, edit: [user.id], buttons: { search: [] } });
    other.close();
    expect(errors).toEqual([]);
    await context.close();
  } finally {
    await save(() => before);
    await ha.ws({ type: "config/auth/delete", user_id: user.id });
    ha.close();
  }
});

test("the robot vacuum drives when somebody starts it, and the car leaves", async ({ page }) => {
  test.slow();
  const errors = watchErrors(page);
  const ha = await connect(url);
  const call = (service: string, entity_id: string): Promise<unknown> => {
    const [domain, action] = service.split(".");
    return ha.ws({ type: "call_service", domain, service: action, target: { entity_id } });
  };
  await call("input_boolean.turn_on", "input_boolean.demo_car");
  await login(page, "/plan-demo/0");
  const view = page.locator("exo-floor-planner-view-2d").first();
  const tags = view.locator(".device.notes");
  const robot = view.locator("[data-robot]");
  await expect(tags.filter({ hasText: "72 %" })).toHaveCount(1);
  await expect(robot).toHaveCount(0);
  await call("vacuum.start", "vacuum.robot_vacuum");
  await expect(tags.filter({ hasText: "Cleaning: Kitchen" })).toHaveCount(1);
  const place = (): Promise<string | null> => robot.getAttribute("transform");
  const before = await place();
  await expect.poll(place).not.toBe(before);
  await call("vacuum.return_to_base", "vacuum.robot_vacuum");
  await expect(robot).toHaveCount(0);
  await call("input_boolean.turn_off", "input_boolean.demo_car");
  await expect(tags.filter({ hasText: "Away" })).toHaveCount(1);
  await expect(view.locator("g.away")).toHaveCount(1);
  await call("input_boolean.turn_on", "input_boolean.demo_car");
  await expect(view.locator("g.away")).toHaveCount(0);
  expect(errors).toEqual([]);
  ha.close();
});
