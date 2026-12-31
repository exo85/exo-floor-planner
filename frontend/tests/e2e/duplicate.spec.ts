import { expect, test } from "@playwright/test";
import { buildDemoPlan } from "../../../preview/demo/build-plan.ts";
import { Editor } from "./helpers.ts";

test("a button on the plan duplicates furniture, next to the one that deletes", async ({
  page,
}) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  const lamps = async (): Promise<number> =>
    (await editor.save()).floors[0]!.furniture.filter((f) => f.type === "floor_lamp").length;
  const copy = editor.canvas.getByRole("button", { name: "Duplicate: Floor lamp" });
  const remove = editor.canvas.getByRole("button", { name: "Delete: Floor lamp" });

  await expect(copy).toHaveCount(0);
  await editor.tap(4.15, 2.35);
  await expect(copy).toBeVisible();
  const [left, right] = [(await copy.boundingBox())!, (await remove.boundingBox())!];
  expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);

  await copy.click();
  // The new one is selected. Two quick taps never delete it.
  const moved = (await remove.boundingBox())!;
  expect(moved.x).toBeGreaterThan(left.x + left.width / 2);
  await expect(copy).toBeVisible();
  expect(await lamps()).toBe(2);
  await remove.click();
  expect(await lamps()).toBe(1);
  expect(errors).toEqual([]);
});

test("a door cannot be duplicated without its wall, so there is only the delete button", async ({
  page,
}) => {
  const editor = new Editor(page);
  await editor.start();
  const { walls, openings } = buildDemoPlan().floors[0]!;
  const door = openings.find((o) => o.type === "door")!;
  const wall = walls.find((w) => w.id === door.wall_id)!;
  const long = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
  const at = (door.offset + door.width / 2) / long;
  await editor.tap(
    wall.a[0] + (wall.b[0] - wall.a[0]) * at,
    wall.a[1] + (wall.b[1] - wall.a[1]) * at,
  );
  await expect(editor.canvas.getByRole("button", { name: /^Delete: / })).toBeVisible();
  await expect(editor.canvas.getByRole("button", { name: /^Duplicate: / })).toHaveCount(0);
});
