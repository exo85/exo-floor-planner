/**
 * Fails when the browser has to load more than we allow.
 * Counts an entry together with everything it imports right away, uncompressed.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const root = new URL("../custom_components/exo_floor_planner/frontend/", import.meta.url).pathname;
const entries = JSON.parse(readFileSync(join(root, "entrypoints.json"), "utf8"));

/** Chunks that load later, by the start of their name. The texts of the editor have the same. */
const chunk = (name) => {
  const size = (file) => statSync(join(root, "chunks", file)).size;
  const files = readdirSync(join(root, "chunks")).filter((file) => file.startsWith(`${name}-`));
  return `chunks/${files.toSorted((a, b) => size(b) - size(a))[0]}`;
};

const worker = `assets/${readdirSync(join(root, "assets")).find((f) => f.startsWith("worker-"))}`;

const LIMITS = [
  { name: "Card with 2D view", file: entries.card, limit: 605 },
  { name: "Sidebar page", file: entries.panel, limit: 740 },
  { name: "Editor", file: chunk("editor"), limit: 1115, later: true },
  { name: "3D view", file: chunk("view3d"), limit: 1315, later: true },
  { name: "Reader for own 3D models", file: chunk("gltf"), limit: 300, later: true },
  { name: "Alarm window", file: chunk("alarm"), limit: 616, later: true },
  { name: "Heat maps", file: chunk("heat"), limit: 608, later: true },
  { name: "People in rooms", file: chunk("people"), limit: 620, later: true },
  { name: "Electrical installation", file: chunk("wiring"), limit: 633, later: true },
  { name: "Security window", file: chunk("security"), limit: 620, later: true },
  { name: "List of presets", file: chunk("presets"), limit: 592, later: true },
  { name: "What happened", file: chunk("news"), limit: 603, later: true },
  { name: "Search", file: chunk("find"), limit: 598, later: true },
  { name: "Media player", file: chunk("media"), limit: 610, later: true },
  { name: "Energy window", file: chunk("energy"), limit: 640, later: true },
  { name: "PDF import", file: chunk("pdf"), limit: 1665, later: true },
  // Only the language that somebody uses gets loaded, on top of the others.
  { name: "Polish: editor", file: chunk("editor.pl"), limit: 100, later: true },
  { name: "Polish: views", file: chunk("view.pl"), limit: 25, later: true },
  { name: "Swedish: editor", file: chunk("editor.sv"), limit: 100, later: true },
  { name: "Swedish: views", file: chunk("view.sv"), limit: 25, later: true },
  { name: "Import worker", file: worker, limit: 308, later: true },
];
const later = new Set(LIMITS.filter((l) => l.later).map((l) => l.file));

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
for (const { name, file, limit, later: onDemand } of LIMITS) {
  const files = [...closure(file)];
  const wrong = onDemand ? [] : files.filter((f) => later.has(f));
  if (wrong.length) {
    console.log(`FAIL ${name} always loads ${wrong.join(", ")}`);
    failed = true;
  }
  const size = files.reduce((sum, f) => sum + readFileSync(join(root, f)).length, 0) / 1000;
  const ok = size <= limit;
  failed ||= !ok;
  console.log(
    `${ok ? "ok  " : "FAIL"} ${name}: ${size.toFixed(1)} kB of ${limit} kB (${files.length} files)`,
  );
}
process.exit(failed ? 1 : 0);
