import { expect, type Locator, type Page } from "@playwright/test";
import type { Plan } from "../../src/core/types.ts";
import { SECTIONS } from "../../src/data/device-settings.ts";
import type { FakeHome, ServiceCall } from "../../../preview/fake-ha/fake-hass.ts";

declare global {
  interface Window {
    demo: { home: FakeHome };
  }
}

/** As if somebody had opened all boxes of the editor before, so that a test finds every field. */
const openBoxes = (page: Page): Promise<unknown> =>
  page.addInitScript((names) => {
    const key = "exo-floor-planner";
    try {
      const old = JSON.parse(localStorage.getItem(key) ?? "{}") as { sections?: unknown };
      if (old.sections) return;
      const sections = Object.fromEntries(names.map((name) => [name, true]));
      localStorage.setItem(key, JSON.stringify({ ...old, sections }));
    } catch {
      // A page without a place to store something.
    }
  }, SECTIONS);

/** Opens the demo page and fails the test on any error in the page. */
export async function open(page: Page, query = ""): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await openBoxes(page);
  await page.goto(`/?nobar&${query}`);
  return errors;
}

export const calls = (page: Page): Promise<ServiceCall[]> =>
  page.evaluate(() => window.demo.home.calls);

export const setState = (
  page: Page,
  id: string,
  state: string,
  attributes: Record<string, unknown> = {},
): Promise<void> =>
  page.evaluate(([i, s, a]) => window.demo.home.set(i, s, a), [id, state, attributes] as const);

/** Without the cards of the players, which lie on top of the plan. */
export async function silence(page: Page): Promise<void> {
  await setState(page, "media_player.living_room", "off");
  await setState(page, "media_player.study_speaker", "off");
  await expect(page.locator("exo-floor-planner-players section")).toHaveCount(0);
}

export const device = (page: Page, name: string | RegExp): Locator =>
  page.locator("[data-device]").and(page.getByRole("button", { name }));

export const lookOf = (
  button: Locator,
): Promise<{ background: string; text: string; shadow: string }> =>
  button.evaluate((element) => {
    const { backgroundColor, color, boxShadow } = getComputedStyle(element);
    return { background: backgroundColor, text: color, shadow: boxShadow };
  });

export async function middleOf(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

/** Where a point of the plan, in metres, is on the screen. Only for the 2D view. */
export async function onPlan(page: Page, x: number, y: number): Promise<[number, number]> {
  const view = page.locator("exo-floor-planner-view-2d");
  const box = (await view.boundingBox())!;
  const [sx, sy] = await view.evaluate(
    (element, [px, py]) => {
      const { view: v, size } = element as unknown as {
        view: { center: [number, number]; zoom: number };
        size: { width: number; height: number };
      };
      return [
        size.width / 2 + (px - v.center[0]) * v.zoom,
        size.height / 2 + (py - v.center[1]) * v.zoom,
      ] as const;
    },
    [x, y] as const,
  );
  return [box.x + sx, box.y + sy];
}

/** A day on which today, this week, this month, this quarter and this year begin at other times. */
export const onPlainDay = (page: Page): Promise<void> =>
  page.clock.install({ time: new Date("2026-05-21T12:00:00") });

/** The plan as the server has it. */
export const savedPlan = (page: Page): Promise<Plan> =>
  page.evaluate(async () => {
    const { backend } = window.demo.home;
    const plans = (await backend.handle({ type: "exo_floor_planner/plan/list" })) as {
      id: string;
    }[];
    return backend.handle({
      type: "exo_floor_planner/plan/export",
      plan_id: plans[plans.length - 1]!.id,
    }) as Promise<never>;
  });

/** Drives the editor in canvas pixels. */
export class Editor {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  get canvas(): Locator {
    return this.page.locator("exo-floor-planner-editor-canvas");
  }

  async start(query = ""): Promise<string[]> {
    const errors = await open(this.page, `page=panel&${query}`);
    await this.page.getByRole("button", { name: /^(Edit|Start drawing)$/ }).click();
    await expect(this.canvas).toBeVisible();
    return errors;
  }

  tool(name: string): Promise<void> {
    return this.page.locator("nav.tools").getByRole("button", { name }).click();
  }

  button(name: string | RegExp): Locator {
    return this.page.locator("exo-floor-planner-editor").getByRole("button", { name, exact: true });
  }

  /** Screen position of a plan point in metres. */
  async at(x: number, y: number): Promise<{ x: number; y: number }> {
    const box = (await this.canvas.boundingBox())!;
    const [sx, sy] = await this.canvas.evaluate(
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
    return { x: box.x + sx, y: box.y + sy };
  }

  async tap(x: number, y: number): Promise<void> {
    const p = await this.at(x, y);
    await this.page.mouse.click(p.x, p.y);
    // Two taps in a row are not meant as a double tap.
    await this.page.waitForTimeout(340);
  }

  async drag(x1: number, y1: number, x2: number, y2: number): Promise<void> {
    const a = await this.at(x1, y1);
    const b = await this.at(x2, y2);
    await this.page.mouse.move(a.x, a.y);
    await this.page.mouse.down();
    await this.page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 });
    await this.page.mouse.move(b.x, b.y, { steps: 3 });
    await this.page.mouse.up();
  }

  /** Chooses one of the colours that are offered, and closes the choice again. */
  async color(label: string, color: string): Promise<void> {
    const field = this.page.getByRole("group", { name: label, exact: true });
    await field.getByRole("button", { name: "Standard colour" }).click();
    await field.getByRole("button", { name: color }).click();
    await field.locator(".now").click();
  }

  async save(): Promise<Plan> {
    await this.button("Save").click();
    await expect(this.button("Saved")).toBeVisible();
    return savedPlan(this.page);
  }
}

export const sample = (name: string): string =>
  new URL(`../../../tests/fixtures/import/${name}`, import.meta.url).pathname;
