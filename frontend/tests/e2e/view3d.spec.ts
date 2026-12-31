import { devices, expect, test, type Page } from "@playwright/test";
import type { Camera } from "../../src/core/camera.ts";
import type { ExoView3d } from "../../src/view3d/exo-floor-planner-view-3d.ts";
import { Editor, calls, device, middleOf, open, setState, silence } from "./helpers.ts";

const view = (page: Page) => page.locator("exo-floor-planner-view-3d");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Opens the demo in 3D and waits until it is still. */
async function show3d(page: Page, query = ""): Promise<string[]> {
  const errors = await open(page, query);
  await button(page, "Show in 3D").click();
  await rests(page);
  return errors;
}

const frames = (page: Page): Promise<number> =>
  view(page).evaluate((v) => (v as ExoView3d).scene?.frames ?? 0);

const camera = (page: Page): Promise<Camera> => view(page).evaluate((v) => (v as ExoView3d).camera);

/** Waits until nothing is drawn any more. */
async function rests(page: Page): Promise<number> {
  await expect(view(page).locator("canvas")).toBeVisible();
  let last = -1;
  await expect
    .poll(
      async () => {
        const now = await frames(page);
        const still = now > 0 && now === last;
        last = now;
        return still;
      },
      { intervals: [250], timeout: 10_000 },
    )
    .toBe(true);
  return last;
}

/** Inside of the scene: how far a door is open. */
const doorOpen = (page: Page, contact: string): Promise<number> =>
  view(page).evaluate((v, id) => {
    type Moving = { open: number[]; g: { opening: { contact_entity: string | null } } };
    const { scene } = v as unknown as {
      scene: { models: { model: { moving: Moving[] } }[] };
    };
    const all = scene.models.flatMap((m) => m.model.moving);
    return all.find((m) => m.g.opening.contact_entity === id)?.open[0] ?? -1;
  }, contact);

test("the door of the fridge opens in 3D, then everything is still again", async ({ page }) => {
  const errors = await show3d(page);
  const doorOf = (sensor: string): Promise<number> =>
    view(page).evaluate((v, id) => {
      type Piece = { open: number; at: { sensor: string } };
      const { scene } = v as unknown as { scene: { models: { model: { pieces: Piece[] } }[] } };
      const all = scene.models.flatMap((m) => m.model.pieces);
      return all.find((p) => p.at.sensor === id)?.open ?? -1;
    }, sensor);
  // What is open from the start does not have to open first.
  expect(await doorOf("binary_sensor.mailbox")).toBe(1);
  expect(await doorOf("binary_sensor.fridge_door")).toBe(0);
  await setState(page, "binary_sensor.fridge_door", "on");
  await expect.poll(() => doorOf("binary_sensor.fridge_door")).toBe(1);
  const after = await rests(page);
  await page.waitForTimeout(600);
  expect(await frames(page)).toBe(after);
  const door = page.getByRole("button", { name: "Fridge door, Open" });
  const { x, y } = await middleOf(door);
  await page.mouse.click(x, y);
  await expect(page.locator("dialog.more-info h2")).toHaveText("Fridge door");
  expect(errors).toEqual([]);
});

test("motion at a camera shows in 3D, and then nothing is drawn any more", async ({ page }) => {
  const errors = await show3d(page);
  const color = (): Promise<number[]> =>
    view(page).evaluate((v) => {
      type Fans = { sights: { geometry: { attributes: { color: { array: number[] } } } } };
      const { scene } = v as unknown as { scene: { models: { model: Fans }[] } };
      return [...scene.models[0]!.model.sights.geometry.attributes.color.array];
    });
  const reds = (all: number[]): number => all.filter((v, i) => i % 4 === 0 && v > 0.6).length;
  expect(reds(await color())).toBe(0);
  await setState(page, "binary_sensor.porch_motion", "on");
  await expect.poll(async () => reds(await color())).toBeGreaterThan(10);
  const after = await rests(page);
  await page.waitForTimeout(1200);
  expect(await frames(page)).toBe(after);
  expect(errors).toEqual([]);
});

test("switching keeps the floor and the room, and is remembered", async ({ page }) => {
  const errors = await open(page);
  await page.getByRole("tab", { name: "First floor" }).click();
  await page.locator("[data-room]", { hasText: "Bathroom" }).focus();
  await page.keyboard.press("Enter");
  const shown = await page.locator("[data-device]").count();

  await button(page, "Show in 3D").click();
  await rests(page);
  await expect(page.locator("exo-floor-planner-view-2d")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "First floor" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.locator("[data-device]")).toHaveCount(shown);
  await expect(page.locator("[data-room]", { hasText: "Bathroom" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // The camera is close to the room. Without it, it goes back.
  const near = (await camera(page)).distance;
  await view(page).locator(".stage").press("Escape");
  await rests(page);
  expect((await camera(page)).distance).toBeGreaterThan(near * 1.5);

  await page.reload();
  await rests(page);
  await button(page, "Show in 2D").click();
  await expect(page.locator("exo-floor-planner-view-2d")).toBeVisible();
  await page.reload();
  await expect(page.locator("exo-floor-planner-view-2d")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a tap on a lamp switches it, and nothing is drawn while nothing happens", async ({
  page,
}) => {
  const errors = await show3d(page);
  const lamp = device(page, /^Kitchen ceiling/);
  const at = await middleOf(lamp);
  await page.mouse.click(at.x, at.y);
  expect(await calls(page)).toMatchObject([
    { domain: "homeassistant", service: "toggle", entity_id: ["light.kitchen_ceiling"] },
  ]);
  await expect(lamp).toHaveClass(/\bon\b/);
  const before = await rests(page);

  // Idle: not a single frame, and no timer that asks for one.
  await page.evaluate(() => {
    const count = window as unknown as { asked: number };
    count.asked = 0;
    const original = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      count.asked++;
      return original(callback);
    };
  });
  // Something that is not on the plan does not count.
  await setState(page, "sensor.somewhere_else", "17");
  await page.waitForTimeout(1200);
  expect(await frames(page)).toBe(before);
  expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(0);

  // One change of a lamp is one or two frames.
  await setState(page, "light.kitchen_ceiling", "off");
  const after = await rests(page);
  expect(after).toBeGreaterThan(before);
  expect(after - before).toBeLessThan(4);
  expect(errors).toEqual([]);
});

test("doors move with their sensor, and day and night follow the sun", async ({ page }) => {
  const errors = await show3d(page);
  const contact = await view(page).evaluate(
    (v) =>
      (v as ExoView3d).floor!.openings.find((o) => o.type === "door" && o.contact_entity)!
        .contact_entity!,
  );
  await setState(page, contact, "off");
  await expect.poll(() => doorOpen(page, contact)).toBe(0);
  const before = await rests(page);
  await setState(page, contact, "on");
  await expect.poll(() => doorOpen(page, contact)).toBe(1);
  // It turned step by step, and then stopped.
  expect((await rests(page)) - before).toBeGreaterThan(3);

  const light = (): Promise<number> =>
    view(page).evaluate(
      (v) => (v as unknown as { scene: { sky: { intensity: number } } }).scene.sky.intensity,
    );
  await setState(page, "sun.sun", "above_horizon", { elevation: 40, azimuth: 180 });
  await expect.poll(light).toBeGreaterThan(2);
  await setState(page, "sun.sun", "below_horizon", { elevation: -20, azimuth: 0 });
  await expect.poll(light).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test("one can have daylight in the rooms while it is dark outside", async ({ page }) => {
  const errors = await open(page);
  await setState(page, "sun.sun", "below_horizon", { elevation: -30, azimuth: 0 });
  await button(page, "Show in 3D").click();
  await rests(page);
  const light = (): Promise<number> =>
    view(page).evaluate(
      (v) => (v as unknown as { scene: { sky: { intensity: number } } }).scene.sky.intensity,
    );
  expect(await light()).toBeLessThan(1);
  await button(page, "What is shown").click();
  const choice = page.getByRole("group", { name: "Light" });
  await expect(choice.getByRole("button", { name: "Automatic" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await choice.getByRole("button", { name: "Day" }).click();
  await expect.poll(light).toBeGreaterThan(2);
  // The sun has nothing to say any more, and this screen remembers it.
  await setState(page, "sun.sun", "above_horizon", { elevation: 1, azimuth: 90 });
  await rests(page);
  expect(await light()).toBeGreaterThan(2);
  await page.reload();
  await expect(view(page).locator("canvas")).toBeVisible();
  await expect.poll(light).toBeGreaterThan(2);
  await button(page, "What is shown").click();
  await choice.getByRole("button", { name: "Night" }).click();
  await expect.poll(light).toBeLessThan(1);
  await choice.getByRole("button", { name: "Automatic" }).click();
  await expect.poll(light).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test("the sun is right at once, also when it moved while the plan was in 2D", async ({ page }) => {
  await open(page);
  await setState(page, "sun.sun", "below_horizon", { elevation: -30, azimuth: 0 });
  await button(page, "Show in 3D").click();
  await rests(page);
  const light = await view(page).evaluate(
    (v) => (v as unknown as { scene: { sky: { intensity: number } } }).scene.sky.intensity,
  );
  expect(light).toBeLessThan(1);
});

test("one finger or the mouse turns, the wheel zooms, keys work as well", async ({ page }) => {
  await show3d(page);
  const start = await camera(page);
  const box = (await view(page).boundingBox())!;
  // Next to the lamp of the terrace: on it, the finger would dim it.
  const [x, y] = [box.x + box.width * 0.45, box.y + box.height * 0.12];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 100, y, { steps: 4 });
  await page.mouse.up();
  const turned = await camera(page);
  expect(turned.azimuth - start.azimuth).toBeCloseTo(35, 0);
  await page.waitForTimeout(300);
  await page.mouse.wheel(0, -400);
  await expect.poll(async () => (await camera(page)).distance).toBeLessThan(start.distance * 0.7);
  // With the right button, the plan moves.
  await page.mouse.down({ button: "right" });
  await page.mouse.move(x - 40, y + 60, { steps: 3 });
  await page.mouse.up({ button: "right" });
  expect((await camera(page)).target).not.toEqual(turned.target);
  expect((await camera(page)).azimuth).toBeCloseTo(turned.azimuth);

  await view(page).locator(".stage").focus();
  await page.keyboard.press("ArrowRight");
  expect((await camera(page)).azimuth).toBeCloseTo(turned.azimuth + 10);
  await page.keyboard.press("0");
  await rests(page);
  expect((await camera(page)).distance).toBeGreaterThan(start.distance * 0.8);
});

test("walls, floors and the view from above can be chosen", async ({ page }) => {
  const errors = await show3d(page);
  const heights = (): Promise<number[]> =>
    view(page).evaluate((v) => {
      const { scene } = v as unknown as {
        scene: {
          models: {
            model: { wantedLooks: { height: number }[]; geometry: { walls: unknown[] } };
          }[];
        };
      };
      // After the walls come the fences, and they have other heights.
      return scene.models.flatMap(({ model }) =>
        model.wantedLooks.slice(0, model.geometry.walls.length).map((look) => look.height),
      );
    });
  expect(new Set(await heights()).size).toBeGreaterThan(1);
  await button(page, "What is shown").click();
  await button(page, "Full").click();
  await rests(page);
  expect(new Set(await heights()).size).toBe(1);
  await button(page, "Above").click();
  await rests(page);
  expect((await camera(page)).polar).toBe(0);
  const one = (await heights()).length;
  await button(page, "Apart").click();
  await rests(page);
  expect((await heights()).length).toBeGreaterThan(one * 2);
  // Remembered on this device.
  await page.reload();
  await rests(page);
  expect((await heights()).length).toBeGreaterThan(one * 2);
  expect(errors).toEqual([]);
});

test("a hedge goes down when it is in the way", async ({ page }) => {
  const errors = await show3d(page);
  /** The hedges of the demo are at the top of the plan. */
  const hedges = (): Promise<number[]> =>
    view(page).evaluate((v) => {
      const { scene } = v as unknown as {
        scene: {
          models: {
            model: { wantedLooks: { height: number }[]; geometry: { walls: unknown[] } };
          }[];
        };
      };
      const { wantedLooks, geometry } = scene.models[0]!.model;
      return wantedLooks.slice(geometry.walls.length).map((look) => look.height);
    });
  const before = await hedges();
  expect(before).toHaveLength(2);
  for (const height of before) expect(height).toBeGreaterThan(1);
  await view(page).locator(".stage").focus();
  for (let i = 0; i < 18; i++) await page.keyboard.press("ArrowRight");
  await rests(page);
  for (const height of await hedges()) expect(height).toBeLessThan(0.5);
  expect(errors).toEqual([]);
});

test("20 times in and out: everything is given back", async ({ page }) => {
  // Twenty times a whole house, without a graphics chip.
  test.slow();
  const errors = await show3d(page);
  const left = await page.evaluate(async () => {
    const card = document.querySelector("exo-floor-planner-card")!;
    const parent = card.parentElement!;
    const find = (): ExoView3d => card.shadowRoot!.querySelector("exo-floor-planner-view-3d")!;
    const wait = (ms: number): Promise<void> =>
      new Promise((resolve) => {
        setTimeout(resolve, ms);
      });
    const result = { geometries: 0, textures: 0, open: 0, canvases: 0 };
    for (let i = 0; i < 20; i++) {
      for (let n = 0; n < 40 && !(find()?.scene && find().scene!.frames > 0); n++) await wait(25);
      const { scene } = find();
      if (!scene) throw new Error(`no scene in round ${i}`);
      const gl = scene.canvas.getContext("webgl2")!;
      // Home Assistant does this when somebody edits a dashboard.
      card.remove();
      await wait(0);
      const { geometries, textures } = scene.memory;
      result.geometries += geometries;
      result.textures += textures;
      if (!gl.isContextLost()) result.open++;
      parent.append(card);
      await wait(20);
      result.canvases = Math.max(
        result.canvases,
        find().renderRoot.querySelectorAll("canvas").length,
      );
    }
    return result;
  });
  expect(left).toEqual({ geometries: 0, textures: 0, open: 0, canvases: 1 });
  await rests(page);
  expect(errors).toEqual([]);
});

test("slow graphics get less to do, step by step", async ({ page }) => {
  await show3d(page);
  const levels = await view(page).evaluate((v) => {
    const { scene } = v as unknown as {
      scene: {
        quality: number;
        slow: number[];
        applyQuality(): void;
        judge(milliseconds: number): void;
      };
    };
    const after = (milliseconds: number, count: number): number => {
      scene.slow = [];
      for (let i = 0; i < count; i++) scene.judge(milliseconds);
      return scene.quality;
    };
    scene.quality = 0;
    scene.applyQuality();
    return [after(16, 60), after(70, 14), after(70, 14), after(70, 60)];
  });
  expect(levels).toEqual([0, 1, 2, 2]);
  await rests(page);
});

test("without WebGL there is a short message, and the plan stays in 2D", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext as (...args: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: unknown[]
    ) {
      return String(args[0]).startsWith("webgl") ? null : original.apply(this, args);
    } as never;
  });
  const errors = await open(page);
  await button(page, "Show in 3D").click();
  await expect(page.getByText("This device can not show the plan in 3D.")).toBeVisible();
  await expect(page.locator("exo-floor-planner-view-2d")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the graphics chip goes away: it comes back, or 2D takes over", async ({ page }) => {
  await show3d(page);
  const lose = (): Promise<void> =>
    view(page).evaluate((v) => {
      const canvas = (v as ExoView3d).scene!.canvas;
      const extension = canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
      (window as unknown as { restore: () => void }).restore = () => extension.restoreContext();
      extension.loseContext();
    });
  const before = await frames(page);
  await lose();
  await page.waitForTimeout(200);
  await page.evaluate(() => (window as unknown as { restore: () => void }).restore());
  await expect.poll(() => frames(page)).toBeGreaterThan(before);
  await rests(page);

  await lose();
  await expect(page.locator("exo-floor-planner-view-2d")).toBeVisible({ timeout: 8000 });
  await expect(page.getByText("This device can not show the plan in 3D.")).toBeVisible();
});

test("the plan has a useful size when the dashboard gives the card no height", async ({ page }) => {
  await open(page);
  await page.addStyleTag({ content: "body { display: block; } #stage { height: auto; }" });
  const height = async (name: string): Promise<number> =>
    (await page.locator(name).boundingBox())?.height ?? 0;
  await expect.poll(() => height("exo-floor-planner-view-2d")).toBeGreaterThan(250);
  await button(page, "Show in 3D").click();
  await rests(page);
  expect(await height("exo-floor-planner-view-3d")).toBeGreaterThan(250);
  expect(await height("exo-floor-planner-view-3d canvas")).toBeGreaterThan(250);
});

test("the card can choose the view, and hide the button", async ({ page }) => {
  const errors = await open(page);
  const configure = (config: object): Promise<void> =>
    page.evaluate((c) => {
      const card = document.querySelector("exo-floor-planner-card") as unknown as {
        setConfig(config: object): void;
      };
      card.setConfig({ type: "custom:exo-floor-planner-card", ...c });
    }, config);
  await configure({ view: "3d", show_view_toggle: false });
  await rests(page);
  await expect(button(page, "Show in 2D")).toHaveCount(0);
  // This test computer has no graphics chip, so `auto` takes 2D.
  await configure({ view: "auto" });
  await expect(page.locator("exo-floor-planner-view-2d")).toBeVisible();
  await expect(button(page, "Show in 3D")).toBeVisible();
  await expect(configure({ view: "4d" })).rejects.toThrow('"view" must be one of');
  expect(errors).toEqual([]);
});

test("the editor shows the same plan in 3D while drawing", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await editor.button("Show it in 3D as well").click();
  await expect(view(page).locator("canvas")).toBeVisible();
  const rooms = (): Promise<number> =>
    view(page).evaluate((v) => {
      const { scene } = v as unknown as {
        scene: { models: { floor: { geometry: { rooms: unknown[] } } }[] };
      };
      return scene.models[0]!.floor.geometry.rooms.length;
    });
  expect(await rooms()).toBe(0);
  await page.waitForTimeout(300);
  await editor.tool("Room");
  await editor.drag(0, 0, 4, 3);
  await expect.poll(rooms).toBe(1);
  await editor.drag(4, 0, 7, 3);
  await expect.poll(rooms).toBe(2);
  await page.keyboard.press("Control+z");
  await expect.poll(rooms).toBe(1);
  await rests(page);
  await editor.button("Show it in 3D as well").click();
  await expect(view(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  const { defaultBrowserType: _type, ...phone } = devices["Pixel 7"];
  test.use(phone);

  test("up and down scrolls the page, from side to side turns the plan", async ({ page }) => {
    await show3d(page);
    await silence(page);
    await page.addStyleTag({
      content: "body { display: block; height: 3000px; } #stage { height: 600px; }",
    });
    await rests(page);
    const box = (await view(page).boundingBox())!;
    const session = await page.context().newCDPSession(page);
    const swipe = async (dx: number, dy: number): Promise<void> => {
      const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.85];
      const send = (type: "touchStart" | "touchMove" | "touchEnd", points: object[]) =>
        session.send("Input.dispatchTouchEvent", { type, touchPoints: points as never });
      await send("touchStart", [{ x, y }]);
      for (let i = 1; i <= 8; i++) {
        await send("touchMove", [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }]);
      }
      await send("touchEnd", []);
    };
    const start = await camera(page);
    await swipe(120, 0);
    const turned = await camera(page);
    expect(Math.abs(turned.azimuth - start.azimuth)).toBeGreaterThan(20);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await swipe(0, -160);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(60);
    expect((await camera(page)).azimuth).toBeCloseTo(turned.azimuth, 0);
  });
});

test("every theme works in 3D, and gives back what the one before used", async ({ page }) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await open(page);
  await button(page, "Show in 3D").click();
  await rests(page);
  const memory = (): Promise<{ geometries: number; textures: number; calls: number }> =>
    view(page).evaluate(
      (v) =>
        (
          v as unknown as {
            scene: { memory: { geometries: number; textures: number; calls: number } };
          }
        ).scene.memory,
    );
  const start = await memory();
  await button(page, "What is shown").click();
  for (const [theme, text] of [
    ["neon", "rgb(232, 238, 252)"],
    ["blueprint"],
    ["model"],
    ["pastel"],
    ["evening"],
    ["ink", "rgb(0, 0, 0)"],
    ["night"],
    ["home"],
  ] as const) {
    await page.locator("exo-floor-planner-card").evaluate(
      (card, name) =>
        (card as unknown as { setConfig(config: object): void }).setConfig({
          type: "custom:exo-floor-planner-card",
          theme: name,
        }),
      theme,
    );
    await rests(page);
    // One of them is the picture on the TV, and some are the car and the robot, which can move.
    expect((await memory()).calls).toBeLessThan(46);
    // Also readable when Home Assistant itself is light.
    if (text) await expect(button(page, "Stacked")).toHaveCSS("color", text);
  }
  const end = await memory();
  expect(end.geometries).toBeLessThanOrEqual(start.geometries + 1);
  expect(errors).toEqual([]);
});

test("one looks through a hole to the floor below, and only there", async ({ page }) => {
  const errors = await open(page, "page=panel");
  await page.getByRole("tab", { name: "Attic" }).click();
  await button(page, "Show in 3D").click();
  await expect(view(page).locator("canvas")).toBeVisible();
  const models = (): Promise<(number | null)[]> =>
    view(page).evaluate((v) => {
      const { scene } = v as unknown as {
        scene: { models: { floor: { z: number; through?: unknown[] } }[] };
      };
      return scene.models.map(({ floor }) => (floor.through ? floor.z : null));
    });
  // The first floor is drawn too, one storey lower.
  await expect.poll(models).toEqual([-2.8, null]);
  // It does not count for the size of the picture.
  const height = await view(page).evaluate((v) => {
    const { scene } = v as unknown as { scene: { box: { minZ: number } } };
    return scene.box.minZ;
  });
  expect(height).toBe(0);
  await page.getByRole("tab", { name: "Ground floor" }).click();
  await expect.poll(models).toEqual([null]);
  expect(errors).toEqual([]);
});
