import { expect, type Locator, type Page } from "@playwright/test";
import type { FakeHome, ServiceCall } from "../../../preview/fake-ha/fake-hass.ts";

declare global {
  interface Window {
    demo: { home: FakeHome };
  }
}

/** Opens the demo page and fails the test on any error in the page. */
export async function open(page: Page, query = ""): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(`/?${query}`);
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

export const device = (page: Page, name: string | RegExp): Locator =>
  page.locator("[data-device]").and(page.getByRole("button", { name }));

export async function middleOf(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}
