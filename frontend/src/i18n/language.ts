/**
 * Which language we speak: the one of Home Assistant, or what somebody chose on this device.
 * English is always there. The others are only loaded where they are needed, and the texts of
 * the editor only together with the editor.
 */
import type { HomeAssistant } from "../data/hass.ts";
import { readSettings, writeSettings } from "../data/device-settings.ts";

type Texts = Readonly<Record<string, string>>;
type Parts = Readonly<Record<string, Texts>>;

/** By their own names, so that everybody finds the right one. */
export const LANGUAGES = { en: "English", pl: "Polski", sv: "Svenska" } as const;
export type Language = keyof typeof LANGUAGES;

/** For a list to choose from. */
export const languageChoices = (): readonly (readonly [Language, string])[] =>
  Object.entries(LANGUAGES) as [Language, string][];

const isLanguage = (value: unknown): value is Language =>
  Object.keys(LANGUAGES).some((name) => name === value);

interface File {
  readonly default: unknown;
}
const FILES: Record<
  Exclude<Language, "en">,
  { readonly view: () => Promise<File>; readonly editor: () => Promise<File> }
> = {
  pl: {
    view: () => import("./view.pl.json", { with: { type: "json" } }),
    editor: () => import("./editor.pl.json", { with: { type: "json" } }),
  },
  sv: {
    view: () => import("./view.sv.json", { with: { type: "json" } }),
    editor: () => import("./editor.sv.json", { with: { type: "json" } }),
  },
};

const started = new Map<string, Promise<Parts>>();
const listeners = new Set<() => void>();
/** What Home Assistant speaks. */
let home: string | undefined;
let chosen: Language | null | undefined;
let withEditor = false;
let current: Language = "en";
let hasEditor = true;
let texts: Parts = {};

/** `sv-SE` is `sv`. What we do not have is English. */
const known = (code: string | undefined): Language => {
  const [short] = (code ?? "").toLowerCase().split(/[-_]/);
  return isLanguage(short) ? short : "en";
};
const wanted = (): Language => chosenLanguage() ?? known(home);
const speaks = (name: Language): boolean => current === name && (hasEditor || !withEditor);

/** What somebody chose on this device. Without a choice, it is the one of Home Assistant. */
export function chosenLanguage(): Language | null {
  if (chosen === undefined) {
    const { language: saved } = readSettings();
    chosen = isLanguage(saved) ? saved : null;
  }
  return chosen;
}

export function chooseLanguage(language: Language | null): Promise<void> {
  chosen = language;
  writeSettings({ language });
  return change();
}

/** The one that is shown now. */
export const language = (): Language => current;

/** Whether the texts are there for somebody whose Home Assistant speaks this. */
export const isReady = (code: string | undefined): boolean =>
  speaks(chosenLanguage() ?? known(code));

/** Speaks like Home Assistant, as soon as the texts are there. */
export function speak(code: string | undefined): Promise<void> {
  home = code;
  return change();
}

/** From now on, also the texts of the editor. */
export function needEditorTexts(): Promise<void> {
  withEditor = true;
  return change();
}

/** Returns how to stop it. */
export function onLanguage(tell: () => void): () => void {
  listeners.add(tell);
  return () => listeners.delete(tell);
}

/** A text in our language, or in English when it is missing. */
export const textOf = (part: string, key: string, english: Texts): string =>
  texts[part]?.[key] ?? english[key] ?? key;

function load(name: Exclude<Language, "en">, kind: "view" | "editor"): Promise<Parts> {
  const key = `${name}.${kind}`;
  let file = started.get(key);
  if (!file) {
    file = FILES[name][kind]().then(
      ({ default: found }) => (kind === "view" ? found : { editor: found }) as Parts,
      // Without a connection it stays English, until the page is loaded again.
      (): Parts => ({}),
    );
    started.set(key, file);
  }
  return file;
}

async function change(): Promise<void> {
  const name = wanted();
  const both = withEditor;
  if (speaks(name)) return;
  const parts =
    name === "en"
      ? []
      : await Promise.all([load(name, "view"), ...(both ? [load(name, "editor")] : [])]);
  // Somebody chose another one in the meantime.
  if (name !== wanted() || (withEditor && !both) || speaks(name)) return;
  current = name;
  hasEditor = name === "en" || both;
  texts = Object.assign({}, ...parts) as Parts;
  for (const tell of listeners) tell();
}

const translated = new WeakMap<HomeAssistant, HomeAssistant>();

/** With the chosen language, for dates and numbers. */
export function inLanguage(hass: HomeAssistant): HomeAssistant {
  const own = chosenLanguage();
  if (!own || known(hass.language) === own) return hass;
  let other = translated.get(hass);
  if (other?.language !== own) {
    other = { ...hass, language: own };
    translated.set(hass, other);
  }
  return other;
}
