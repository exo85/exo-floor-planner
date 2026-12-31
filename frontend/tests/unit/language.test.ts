import { beforeEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";

const stored = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
});

const load = async () => {
  vi.resetModules();
  const language = await import("../../src/i18n/language.ts");
  const { t } = await import("../../src/i18n/index.ts");
  return { ...language, t };
};

const folder = new URL("../../src/i18n/", import.meta.url);
type Texts = Record<string, string>;
const read = (name: string): unknown => JSON.parse(readFileSync(new URL(name, folder), "utf8"));
/** The English texts of the plan and its windows, by window. */
const windows = (): Record<string, Texts> =>
  Object.fromEntries(
    readdirSync(folder)
      .filter((f) => f.endsWith("en.json") && f !== "editor.en.json")
      .map((f) => [f === "en.json" ? "base" : f.replace(".en.json", ""), read(f) as Texts]),
  );
const holes = (text: string): string[] => [...(text.match(/\{\w+\}/g) ?? [])].sort();

describe("the language", () => {
  beforeEach(() => stored.clear());

  it("follows Home Assistant", async () => {
    const { speak, t, language } = await load();
    expect(t("view.floors")).toBe("Floors");
    await speak("pl");
    expect(language()).toBe("pl");
    expect(t("view.floors")).toBe("Piętra");
    await speak("sv-SE");
    expect(t("view.floors")).toBe("Våningar");
  });

  it("is English when we do not have the one of Home Assistant", async () => {
    const { speak, t } = await load();
    await speak("fr");
    expect(t("view.floors")).toBe("Floors");
    await speak(undefined);
    expect(t("view.floors")).toBe("Floors");
  });

  it("can be chosen on this device, and is remembered next to its other choices", async () => {
    stored.set("exo-floor-planner", JSON.stringify({ walls: "low" }));
    const first = await load();
    await first.speak("en");
    await first.chooseLanguage("sv");
    expect(first.t("view.floors")).toBe("Våningar");
    const later = await load();
    expect(later.chosenLanguage()).toBe("sv");
    await later.speak("pl");
    expect(later.t("view.floors")).toBe("Våningar");
    await later.chooseLanguage(null);
    expect(later.t("view.floors")).toBe("Piętra");
    expect(JSON.parse(stored.get("exo-floor-planner")!)).toEqual({ walls: "low", language: null });
  });

  it("ignores a choice that it does not know", async () => {
    stored.set("exo-floor-planner", JSON.stringify({ language: "klingon" }));
    expect((await load()).chosenLanguage()).toBeNull();
  });

  it("says when the texts are there, and tells everybody", async () => {
    const { speak, isReady, onLanguage } = await load();
    const seen: string[] = [];
    onLanguage(() => seen.push("changed"));
    expect(isReady("en")).toBe(true);
    expect(isReady("pl")).toBe(false);
    await speak("pl");
    expect(isReady("pl")).toBe(true);
    await speak("pl");
    expect(seen).toEqual(["changed"]);
  });

  it("the last choice wins, also when the texts of an earlier one arrive later", async () => {
    const { speak, t } = await load();
    await Promise.all([speak("pl"), speak("sv"), speak("en")]);
    expect(t("view.floors")).toBe("Floors");
  });

  it("loads the texts of the editor only with the editor", async () => {
    const { speak } = await load();
    await speak("pl");
    const editor = await import("../../src/i18n/editor.ts");
    await editor.editorTexts();
    expect(editor.t("editor.save")).toBe("Zapisz");
    await speak("sv");
    expect(editor.t("editor.save")).toBe("Spara");
  });

  it("gives dates the chosen language too", async () => {
    const { chooseLanguage, inLanguage } = await load();
    const hass = { language: "en", states: {} } as never;
    expect(inLanguage(hass)).toBe(hass);
    await chooseLanguage("pl");
    expect(inLanguage(hass)).toMatchObject({ language: "pl" });
    expect(inLanguage(hass)).toBe(inLanguage(hass));
  });
});

describe.each(["pl", "sv"])("the texts in %s", (code) => {
  const editorEnglish = read("editor.en.json") as Texts;
  const parts: [string, Texts, Texts][] = [
    ["editor", editorEnglish, read(`editor.${code}.json`) as Texts],
    ...Object.entries(windows()).map(([name, english]): [string, Texts, Texts] => [
      name,
      english,
      (read(`view.${code}.json`) as Record<string, Texts>)[name] ?? {},
    ]),
  ];

  it.each(parts)("%s has all of them, and no others", (_name, english, own) => {
    // Other words for the search are only there where they help.
    const needed = Object.keys(english).filter((key) => !key.startsWith("words."));
    expect(needed.filter((key) => !own[key]?.trim())).toEqual([]);
    const extra = Object.keys(own).filter(
      (key) => !(key in english) && !(key.replace("words.", "piece.") in english),
    );
    expect(extra).toEqual([]);
  });

  it.each(parts)("%s has the same places for values", (_name, english, own) => {
    const wrong = Object.keys(own).filter(
      (key) => key in english && holes(own[key]!).join() !== holes(english[key]!).join(),
    );
    expect(wrong).toEqual([]);
  });

  it.each(parts)("%s has the quotation marks of the language", (_name, _english, own) => {
    const wrong = code === "pl" ? /["“]/ : /["“„]/;
    expect(Object.values(own).filter((text) => wrong.test(text))).toEqual([]);
  });
});

/** Who knows a piece by the name of an earlier version still finds it. */
it.each([
  ["en", "own_kitchen", "parts"],
  ["en", "folding_tent", "folding tent"],
  ["en", "table_tennis", "table tennis"],
  ["en", "waste_bins", "waste bins"],
  ["pl", "natural_pool", "staw kąpielowy"],
  ["pl", "toy_car", "autko"],
  ["sv", "natural_pool", "baddamm"],
  ["sv", "sun_shell", "solö"],
])("%s: finds a piece by its earlier name", (code, type, words) => {
  const own = read(`editor.${code}.json`) as Texts;
  const text = `${own[`piece.${type}`]} ${own[`words.${type}`]}`.toLowerCase();
  expect(words.split(" ").filter((word) => !text.includes(word))).toEqual([]);
});
