import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "vitest";

const SRC = new URL("../../src/", import.meta.url);

test("no pattern looks behind: Safari before 16.4 would not load the whole file", () => {
  const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) =>
    f.endsWith(".ts"),
  );
  expect(files.length).toBeGreaterThan(100);
  const wrong = files.filter((f) => /\(\?<[!=]/.test(readFileSync(new URL(f, SRC), "utf8")));
  expect(wrong).toEqual([]);
});
