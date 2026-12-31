/** Texts of the editor. In an own file, so that dashboards do not load them. */
import en from "./editor.en.json" with { type: "json" };
import { fill } from "./index.ts";
import { needEditorTexts, textOf } from "./language.ts";

export type EditorTextKey = keyof typeof en;

/** Works like `t`, for the texts of the editor. */
export const t = (key: EditorTextKey, values?: Record<string, string | number>): string =>
  fill(textOf("editor", key, en), values);

/** Who opens the editor waits for its texts. Until then, they would be English. */
export const editorTexts = needEditorTexts;
void editorTexts();
