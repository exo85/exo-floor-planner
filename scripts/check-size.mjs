/**
 * Fails when the browser has to load more than we allow.
 * Counts an entry together with everything it imports right away, uncompressed.
 */
import { readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const root = new URL("../custom_components/planhaus/frontend/", import.meta.url).pathname;
const entries = JSON.parse(readFileSync(join(root, "entrypoints.json"), "utf8"));

const LIMITS = [
  { name: "Card with 2D view", file: entries.planhaus, limit: 350 },
  { name: "Sidebar page with editor", file: entries.panel, limit: 600 },
];

/** Files that load together with `file`: static imports only, not `import()`. */
function closure(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const code = readFileSync(join(root, file), "utf8");
  for (const [, path] of code.matchAll(/(?:\bfrom|\bimport)\s*["'](\.[^"']+\.js)["']/g)) {
    closure(normalize(join(dirname(file), path)), seen);
  }
  return seen;
}

let failed = false;
for (const { name, file, limit } of LIMITS) {
  const files = [...closure(file)];
  const size = files.reduce((sum, f) => sum + readFileSync(join(root, f)).length, 0) / 1000;
  const ok = size <= limit;
  failed ||= !ok;
  console.log(
    `${ok ? "ok  " : "FAIL"} ${name}: ${size.toFixed(1)} kB of ${limit} kB (${files.length} files)`,
  );
}
process.exit(failed ? 1 : 0);
