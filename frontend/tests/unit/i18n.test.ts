import { expect, test } from "vitest";
import { t } from "../../src/i18n/index.ts";

test("returns the English text", () => {
  expect(t("card.name")).toBe("Exo Floor Planner");
});
