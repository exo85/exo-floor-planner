/** Small forms that are shown in a dialog. */
import { currentUnit } from "./lengths.ts";
import { html, type TemplateResult } from "lit";
import { t } from "../i18n/editor.ts";

/** Asks for the real length between two points. */
export const distanceForm = (apply: (value: string) => void): TemplateResult =>
  html`<form
    @submit=${(event: SubmitEvent) => {
      event.preventDefault();
      const form = new FormData(event.target as HTMLFormElement);
      apply(String(form.get("distance")));
    }}
  >
    <p class="help">${t("picture.scale_text")}</p>
    <label class="field">
      <span class="with-unit">
        <input
          name="distance"
          type="text"
          inputmode=${currentUnit() === "ft" ? "text" : "decimal"}
          autocomplete="off"
          autofocus
          aria-label=${t("picture.scale_text")}
        />
        <span class="unit">${currentUnit()}</span>
      </span>
    </label>
    <div class="buttons end">
      <button type="submit" class="button main">${t("picture.scale_apply")}</button>
    </div>
  </form>`;
