import { readdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { Editor, open } from "./helpers.ts";

type Texts = Record<string, string>;
const folder = new URL("../../src/i18n/", import.meta.url);
const read = (name: string): unknown => JSON.parse(readFileSync(new URL(name, folder), "utf8"));

/** English texts that must not be on the page any more: all that are not a word there as well. */
function english(code: string): string[] {
  const own = new Set<string>([
    ...Object.values(read(`editor.${code}.json`) as Texts),
    ...Object.values(read(`view.${code}.json`) as Record<string, Texts>).flatMap((part) =>
      Object.values(part),
    ),
  ]);
  return readdirSync(folder)
    .filter((name) => name.endsWith("en.json"))
    .flatMap((name) => Object.entries(read(name) as Texts))
    .filter(([key, text]) => !key.startsWith("words.") && !text.includes("{") && !own.has(text))
    .map(([, text]) => text);
}

/** All texts, names and hints on the page, also in our elements. */
const texts = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const found = new Set<string>();
    const look = (node: Node): void => {
      if (node instanceof Text) found.add(node.data.trim().replace(/\s+/g, " "));
      if (node instanceof Element) {
        if (node.matches("style, script")) return;
        for (const name of ["aria-label", "title", "placeholder"]) {
          found.add(node.getAttribute(name) ?? "");
        }
        if (node.shadowRoot) look(node.shadowRoot);
      }
      node.childNodes.forEach(look);
    };
    look(document.body);
    return [...found];
  });

/** Names that somebody gave in the demo house, and words of Home Assistant. They stay. */
const given = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    const { hass, backend } = window.demo.home;
    const found = new Set<string>();
    const look = (value: unknown, key = ""): void => {
      if (typeof value === "string" && /name|label|title|message|source/.test(key))
        found.add(value);
      if (typeof value === "object" && value) {
        for (const [name, inside] of Object.entries(value)) look(inside, name || key);
      }
    };
    const plans = await backend.handle({ type: "exo_floor_planner/plan/list" });
    const plan = await backend.handle({
      type: "exo_floor_planner/plan/export",
      plan_id: (plans as { id: string }[])[0]!.id,
    });
    for (const part of [plan, hass.states, hass.areas, hass.floors, hass.devices]) look(part);
    for (const state of Object.values(hass.states)) {
      found.add(hass.formatEntityState?.(state) ?? "");
    }
    return [...found];
  });

for (const [code, words] of Object.entries({
  pl: { edit: "Edytuj", options: "Opcje", in3d: "Pokaż w 3D", shown: "Opcje widoku" },
  sv: { edit: "Redigera", options: "Alternativ", in3d: "Visa i 3D", shown: "Visningsalternativ" },
})) {
  test(`nothing is left in English when Home Assistant speaks ${code}`, async ({ page }) => {
    test.slow();
    const left = new Set<string>();
    const look = async (): Promise<void> => {
      for (const text of await texts(page)) if (wrong.has(text)) left.add(text);
    };
    const view = (read(`view.${code}.json`) as Record<string, Texts>)["base"]!;
    const errors = await open(page, `language=${code}`);
    const names = new Set(await given(page));
    const wrong = new Set(english(code).filter((text) => !names.has(text)));
    await expect(page.getByRole("button", { name: words.in3d })).toBeVisible();
    await expect(page.locator("exo-floor-planner-card")).toHaveAttribute("lang", code);
    await look();

    // Every window of the plan.
    for (const key of [
      "energy.open",
      "heat.open",
      "wiring.open",
      "security.open",
      "presets.open",
      "find.open",
      "news.open",
      "people.open",
    ]) {
      const button = page.getByRole("button", {
        name: new RegExp(`^${view[key]!.replace("?", "\\?")}`),
      });
      await button.first().click();
      await page.waitForTimeout(250);
      await look();
      await page.keyboard.press("Escape");
      await page.reload();
      await expect(page.getByRole("button", { name: words.in3d })).toBeVisible();
    }
    await page.getByRole("button", { name: words.in3d }).click();
    await expect(page.locator("exo-floor-planner-view-3d canvas")).toBeVisible();
    await page.getByRole("button", { name: words.shown }).click();
    await look();

    // The editor, with something of every kind selected.
    await open(page, `page=panel&language=${code}`);
    await page.getByRole("button", { name: words.edit, exact: true }).click();
    const editor = new Editor(page);
    await expect(editor.canvas).toBeVisible();
    await look();
    await page.getByRole("button", { name: words.options, exact: true }).click();
    await look();
    await page.keyboard.press("Escape");
    await page.reload();
    await page.getByRole("button", { name: words.edit, exact: true }).click();
    const tools = page.locator("nav.tools").getByRole("button");
    for (let i = 0; i < (await tools.count()) - 1; i++) {
      await tools.nth(i).click();
      await look();
    }
    await tools.first().click();
    const kinds = await page.locator("exo-floor-planner-editor").evaluate((element) => {
      const { state } = element as unknown as {
        state: { floor: Record<string, unknown>; select(items: object[]): void };
      };
      return Object.entries(state.floor).flatMap(([kind, items]) =>
        Array.isArray(items) && (items as { id?: string }[])[0]?.id
          ? (items as { id: string }[]).map(({ id }) => ({ kind, id }))
          : [],
      );
    });
    const kindOf: Record<string, string> = {
      rooms: "room",
      walls: "wall",
      holes: "hole",
      wiring: "wiring",
      openings: "opening",
      furniture: "furniture",
      devices: "device",
      grounds: "ground",
    };
    for (const { kind, id } of kinds) {
      if (!kindOf[kind]) continue;
      await page.locator("exo-floor-planner-editor").evaluate(
        (element, item) => {
          (element as unknown as { state: { select(items: object[]): void } }).state.select([item]);
        },
        { kind: kindOf[kind], id },
      );
      await page.waitForTimeout(20);
      await look();
    }
    expect([...left]).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("the options have a choice of the language, which stays on this device", async ({ page }) => {
  const editor = new Editor(page);
  const errors = await editor.start();
  // Something that is not saved yet, and must not get lost.
  await editor.tool("Wall");
  await editor.drag(1, 1, 3, 1);
  await expect(editor.button("Save")).toBeEnabled();
  await page.getByRole("button", { name: "Options", exact: true }).click();
  const choice = page.getByRole("combobox", { name: "Language" });
  await expect(choice.locator("option")).toHaveText(["Automatic", "English", "Polski", "Svenska"]);
  await choice.selectOption("Polski");
  await expect(page.getByRole("combobox", { name: "Język" })).toHaveValue("pl");
  await expect(editor.button("Zapisz")).toBeEnabled();

  await page.reload();
  await page.getByRole("button", { name: "Edytuj", exact: true }).click();
  // Nothing was lost: the question about the wall that was not saved is in Polish as well.
  await page.getByRole("button", { name: "Kontynuuj" }).click();
  await page.getByRole("button", { name: "Opcje", exact: true }).click();
  await page.getByRole("combobox", { name: "Język" }).selectOption("Auto");
  await expect(page.getByRole("combobox", { name: "Language" })).toHaveValue("");
  expect(errors).toEqual([]);
});

test("the language can also be chosen in 3D", async ({ page }) => {
  const errors = await open(page, "language=sv");
  await page.getByRole("button", { name: "Visa i 3D" }).click();
  await page.getByRole("button", { name: "Visningsalternativ" }).click();
  await page.getByRole("group", { name: "Språk" }).getByRole("button", { name: "Polski" }).click();
  await expect(
    page.getByRole("group", { name: "Język" }).getByRole("button", { name: "Polski" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Pokaż w 2D" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("without the file of the language, everything is there in English", async ({ page }) => {
  await page.route(/view\.pl|\/pl-/, (route) => route.abort());
  await page.goto("/?nobar&language=pl");
  await expect(page.getByRole("button", { name: "Show in 3D" })).toBeVisible();
});

test("long words fit on a phone, and nothing lies on top of the options", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "language=pl");
  await page.getByRole("button", { name: "Pokaż w 3D" }).click();
  await expect(page.locator("exo-floor-planner-players section").first()).toBeVisible();
  await page.getByRole("button", { name: "Opcje widoku" }).click();
  const buttons = page.locator("exo-floor-planner-view-3d .choice button");
  await expect(buttons.first()).toBeVisible();
  const hidden = await buttons.evaluateAll((all) =>
    all
      .filter((button) => {
        const { left, right, top, height } = button.getBoundingClientRect();
        const root = button.getRootNode() as ShadowRoot;
        return [left + 4, right - 4].some((x) => {
          const y = top + height / 2;
          const deepest = document.elementFromPoint(x, y)?.closest("exo-floor-planner-card");
          const at = (from: DocumentOrShadowRoot): Element | null => {
            const found = from.elementFromPoint(x, y);
            const inside = found?.shadowRoot;
            return inside && inside !== from ? (at(inside) ?? found) : found;
          };
          return (
            left < 0 ||
            !deepest ||
            at(document) !== root.elementFromPoint(x, y) ||
            !button.contains(at(document))
          );
        });
      })
      .map((button) => button.textContent.trim()),
  );
  expect(hidden).toEqual([]);

  await open(page, "page=panel&language=pl");
  await page.getByRole("button", { name: "Edytuj", exact: true }).click();
  const tight = await page
    .locator("nav.tools button")
    .evaluateAll((all) =>
      all
        .filter((button) => button.scrollWidth > button.clientWidth)
        .map((button) => button.textContent.trim()),
    );
  expect(tight).toEqual([]);
});
