import { expect, test, type Page } from "@playwright/test";
import { calls, device, Editor, onPlan, open, savedPlan, silence } from "./helpers.ts";
import type { Plan, SeenBy } from "../../src/core/types.ts";

interface Hidden {
  /** Names of rooms, and entities of devices, for these people only. */
  readonly rooms?: Readonly<Record<string, readonly string[]>>;
  readonly devices?: Readonly<Record<string, readonly string[]>>;
  readonly floors?: Readonly<Record<string, readonly string[]>>;
  readonly rights?: Partial<Plan["rights"]>;
}

/** As if an administrator had saved this on another computer. */
const setRights = (page: Page, hidden: Hidden): Promise<void> =>
  page.evaluate((h) => {
    const { backend } = window.demo.home;
    const { summary, plan } = backend.current()[0]!;
    const seen = (names: Readonly<Record<string, readonly string[]>> = {}, name: string): SeenBy =>
      names[name] ?? null;
    backend.put(summary.id, {
      ...plan,
      rights: { ...plan.rights, ...h.rights },
      floors: plan.floors.map((f) => ({
        ...f,
        seen_by: seen(h.floors, f.name),
        rooms: f.rooms.map((room) => ({ ...room, seen_by: seen(h.rooms, room.name) })),
        devices: f.devices.map((d) => ({ ...d, seen_by: seen(h.devices, d.entity_id) })),
      })),
    });
  }, hidden);

const plan2d = (page: Page) => page.locator("exo-floor-planner-view-2d");
const roomName = (page: Page, name: string) =>
  plan2d(page).locator(".room-name", { hasText: name });

for (const view of ["2d", "3d"] as const) {
  test(`${view}: a hidden room is empty, without a name, and does not open`, async ({ page }) => {
    const errors = await open(page, "page=panel&user=visitor");
    await silence(page);
    if (view === "3d") {
      await page.getByRole("button", { name: "Show in 3D" }).click();
      await expect(page.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
    }
    await expect(device(page, /Kitchen ceiling/)).toBeVisible();
    await setRights(page, { rooms: { Kitchen: ["grandma"] } });
    await expect(device(page, /Kitchen ceiling/)).toHaveCount(0);
    await expect(device(page, /Coffee machine/)).toHaveCount(0);
    await expect(page.getByText("Kitchen", { exact: true })).toHaveCount(0);
    await expect(device(page, /Hall ceiling/)).toBeVisible();
    if (view === "2d") {
      await page.mouse.click(...(await onPlan(page, 9.6, 1.2)));
      await page.mouse.dblclick(...(await onPlan(page, 9.6, 1.2)));
      await page.waitForTimeout(500);
      await expect(page.locator("exo-floor-planner-room-panel")).toHaveCount(0);
      expect(await calls(page)).toEqual([]);
    }
    // And back again, without loading the page.
    await setRights(page, { rooms: { Kitchen: ["visitor"] } });
    await expect(device(page, /Kitchen ceiling/)).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("a hidden device is also not in the search", async ({ page }) => {
  await open(page, "page=panel&user=visitor");
  await setRights(page, { devices: { "light.hall_ceiling": [] } });
  await expect(device(page, /Hall ceiling/)).toHaveCount(0);
  await page.getByRole("button", { name: "Where is…?" }).click();
  await page.getByRole("textbox", { name: "Search for a device" }).fill("ceiling");
  const list = page.locator("exo-floor-planner-find");
  await expect(list.getByText("Kitchen ceiling")).toBeVisible();
  await expect(list.getByText("Hall ceiling")).toHaveCount(0);
});

test("a hidden floor and hidden buttons are gone", async ({ page }) => {
  await open(page, "page=panel&user=visitor");
  await expect(page.getByRole("tab", { name: "Attic" })).toBeVisible();
  const names = [/^Alarm/, /Energy|using|W$/, "Heat map", "Security", "Where is…?"];
  const chips = page.locator(".chips");
  const before = await chips.locator("button").count();
  expect(before).toBeGreaterThan(names.length);
  await setRights(page, {
    floors: { Attic: [] },
    rights: {
      buttons: {
        alarm: [],
        energy: [],
        heat: [],
        people: [],
        wiring: [],
        security: [],
        presets: [],
        search: ["grandma"],
      },
    },
  });
  await expect(page.getByRole("tab", { name: "Attic" })).toHaveCount(0);
  // Only warnings are left, for example about open windows.
  for (const name of names) await expect(chips.getByRole("button", { name })).toHaveCount(0);
});

test("a plan that is not for somebody is not there", async ({ page }) => {
  await open(page, "page=panel&user=visitor");
  await expect(roomName(page, "Kitchen")).toBeVisible();
  await setRights(page, { rights: { open: ["grandma"] } });
  await expect(page.getByText(/no floor plan/i)).toBeVisible();
  await setRights(page, { rights: { open: ["visitor"] } });
  await expect(roomName(page, "Kitchen")).toBeVisible();
});

test("a chosen person edits the plan, but not the rights", async ({ page }) => {
  await open(page, "page=panel&user=visitor");
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await setRights(page, {
    rooms: { Kitchen: ["grandma"] },
    rights: { edit: ["visitor"] },
  });
  await page.getByRole("button", { name: "Edit" }).click();
  const editor = new Editor(page);
  await expect(editor.canvas).toBeVisible();
  await expect(page.getByText("Who may do what")).toHaveCount(0);
  await page.getByRole("button", { name: "Options" }).click();
  await expect(page.getByRole("menuitem", { name: "Earlier versions" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /Delete/ })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: /Import/ })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: /Backup/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  const name = page.getByLabel("Name", { exact: true }).first();
  await name.fill("Downstairs");
  await editor.button("Save").click();
  await expect.poll(async () => (await savedPlan(page)).floors[0]!.name).toBe("Downstairs");
  const saved = await savedPlan(page);
  expect(saved.floors[0]!.rooms[1]!.seen_by).toEqual(["grandma"]);
  expect(saved.rights.edit).toEqual(["visitor"]);
});

test("an administrator chooses who sees a room, who edits, and who sees a button", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  await page.mouse.click(...(await canvasPoint(page, 9.6, 1.2)));
  const panel = page.locator("aside.panel, .panel").first();
  const who = panel.getByRole("group", { name: "Who sees it" });
  await who.getByRole("combobox").selectOption({ label: "Only some people" });
  // Administrators always see it, and Home Assistant's own users are not people.
  await expect(who.getByRole("checkbox")).toHaveCount(2);
  await who.getByRole("checkbox", { name: "Visitor" }).uncheck();
  await page.getByRole("button", { name: "Options" }).click();
  await page.getByRole("menuitem", { name: /^Home/ }).click();
  const edit = panel.getByRole("group", { name: "Who can edit this plan" });
  await edit.getByRole("checkbox", { name: "Grandma" }).check();
  const alarm = panel.getByRole("group", { name: "Alarm", exact: true });
  await alarm.getByRole("combobox").selectOption({ label: "Only some people" });
  await alarm.getByRole("checkbox", { name: "Grandma" }).uncheck();
  await editor.button("Save").click();
  await expect
    .poll(async () => (await savedPlan(page)).rights)
    .toEqual({
      open: null,
      edit: ["grandma"],
      buttons: { alarm: ["visitor"] },
    });
  expect((await savedPlan(page)).floors[0]!.rooms[1]!.seen_by).toEqual(["grandma"]);
  expect(errors).toEqual([]);
});

/** Where a point of the plan is in the editor. */
async function canvasPoint(page: Page, x: number, y: number): Promise<[number, number]> {
  const canvas = page.locator("exo-floor-planner-editor-canvas");
  const box = (await canvas.boundingBox())!;
  const [sx, sy] = await canvas.evaluate(
    (element, [px, py]) => {
      const { view, size } = element as unknown as {
        view: { center: [number, number]; zoom: number };
        size: { width: number; height: number };
      };
      return [
        size.width / 2 + (px - view.center[0]) * view.zoom,
        size.height / 2 + (py - view.center[1]) * view.zoom,
      ] as const;
    },
    [x, y] as const,
  );
  return [box.x + sx, box.y + sy];
}
