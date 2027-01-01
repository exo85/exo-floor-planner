import { expect, test } from "@playwright/test";
import { Editor, savedPlan } from "./helpers.ts";

/** A cabinet with a strip of light below it, both around the same place. */
async function cabinetWithStrip(editor: Editor): Promise<void> {
  const { page } = editor;
  const add = async (name: string): Promise<void> => {
    await editor.tool("Furniture");
    await page.getByPlaceholder("Search furniture").fill(name);
    await editor
      .button(new RegExp(`^${name}`))
      .first()
      .click();
    await editor.tap(3, 2);
  };
  await add("LED strip");
  await page.getByLabel("Height above the floor").fill("1");
  await add("Wardrobe");
  // Nothing is selected at first.
  await editor.tool("Select");
  await editor.tap(7, 6);
  await expect(page.getByText(/Tap something to change it/).first()).toBeVisible();
}

test("one selects and moves a light strip below a cabinet, and the cabinet stays", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start("plan=none");
  await cabinetWithStrip(editor);
  const head = page.getByRole("complementary", { name: "Properties" }).getByRole("heading").first();
  const places = async (): Promise<Record<string, [number, number]>> =>
    Object.fromEntries(
      (await savedPlan(page)).floors[0]!.furniture.map((f) => [f.type, [f.x, f.y]]),
    );
  await editor.save();
  const before = await places();
  const [x, y] = before["led_strip"]!;

  await editor.tap(x, y);
  await expect(head).toHaveText("Wardrobe");
  await expect(page.getByText(/Tap the same spot again/)).toBeVisible();
  await editor.tap(x, y);
  await expect(head).toHaveText("LED strip");
  await editor.tap(x, y);
  await expect(head).toHaveText("Wardrobe");

  // Or by its name.
  await editor.button("LED strip").click();
  await expect(head).toHaveText("LED strip");
  await editor.drag(x, y, x + 1, y + 1);
  await editor.save();
  const after = await places();
  expect(after["wardrobe"]).toEqual(before["wardrobe"]);
  expect(after["led_strip"]![0]).toBeGreaterThan(x + 0.5);

  // Now nothing lies on the other.
  await expect(page.getByText(/Tap the same spot again/)).toBeHidden();
  await expect(page.getByRole("heading", { name: "Overlapping items" })).toBeHidden();
  expect(errors).toEqual([]);
});

test("two quick taps reach it as well", async ({ page }) => {
  const editor = new Editor(page);
  await editor.start("plan=none");
  await cabinetWithStrip(editor);
  const strip = (await editor.save()).floors[0]!.furniture.find((f) => f.type === "led_strip")!;
  const at = await editor.at(strip.x, strip.y);
  await page.mouse.dblclick(at.x, at.y);
  const side = page.getByRole("complementary", { name: "Properties" });
  await expect(side.getByRole("heading").first()).toHaveText("LED strip");
});

test("with a finger, the strip moves as well, and not the plan or the cabinet", async ({
  page,
}) => {
  const editor = new Editor(page);
  await editor.start("plan=none");
  await cabinetWithStrip(editor);
  const old = (await editor.save()).floors[0]!.furniture;
  const strip = old.find((f) => f.type === "led_strip")!;
  await editor.tap(strip.x, strip.y);
  await editor.button("LED strip").click();
  const from = await editor.at(strip.x, strip.y);
  const client = await page.context().newCDPSession(page);
  const touch = (type: string, x: number, y: number): Promise<unknown> =>
    client.send("Input.dispatchTouchEvent", {
      type: type as "touchStart",
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  await touch("touchStart", from.x, from.y);
  for (const i of [1, 2, 3, 4]) await touch("touchMove", from.x + i * 20, from.y + i * 20);
  await touch("touchEnd", 0, 0);
  const now = (await editor.save()).floors[0]!.furniture;
  const placeOf = (all: typeof now, type: string): number[] => {
    const f = all.find((one) => one.type === type)!;
    return [f.x, f.y];
  };
  expect(placeOf(now, "wardrobe")).toEqual(placeOf(old, "wardrobe"));
  expect(placeOf(now, "led_strip")).not.toEqual(placeOf(old, "led_strip"));
});
