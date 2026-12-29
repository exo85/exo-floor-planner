import { expect, test, type Page } from "@playwright/test";
import { connect } from "../../../docker/ha-client.mjs";

const url = process.env["HA_URL"] ?? "http://localhost:8123";

async function login(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.locator('input[name="username"]').fill("demo");
  await page.locator('input[name="password"]').fill("demo");
  await page.keyboard.press("Enter");
  await page.waitForURL(`**${path}**`);
}

test("the sidebar page loads", async ({ page }) => {
  await login(page, "/planhaus");
  await expect(page.locator("planhaus-panel")).toBeVisible();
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
