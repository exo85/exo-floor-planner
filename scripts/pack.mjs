/**
 * Packs the built integration into exo_floor_planner.zip, the file that the Marketplace installs, and
 * checks that everything is in it and nothing else. Usage: npm run build && npm run pack
 *
 * With a tag (`npm run pack -- v1.2.3`), also checks that all versions are the same, and
 * writes the notes of this version from CHANGELOG.md to release-notes.md.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const folder = join(root, "custom_components/exo_floor_planner");
const zip = join(root, "exo_floor_planner.zip");
const json = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const stop = (message) => {
  console.error(`FAIL ${message}`);
  process.exit(1);
};

const { version } = json("custom_components/exo_floor_planner/manifest.json");
if (json("package.json").version !== version) {
  stop("package.json and manifest.json have different versions");
}

const [tag] = process.argv.slice(2);
if (tag) {
  if (tag !== `v${version}`) stop(`the tag is ${tag}, but the manifest says ${version}`);
  const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
  const [, notes] = changelog.split(new RegExp(`^## ${version.replaceAll(".", "\\.")}\\b.*$`, "m"));
  if (!notes?.trim()) stop(`CHANGELOG.md has nothing about ${version}`);
  writeFileSync(join(root, "release-notes.md"), `${notes.split(/^## /m)[0].trim()}\n`);
}

const built = join(folder, "frontend/entrypoints.json");
if (!existsSync(built)) stop("run npm run build first");
// An old card with a new server refuses every plan.
const source = join(root, "frontend/src");
const newest = readdirSync(source, { recursive: true }).map((file) => statSync(join(source, file)));
if (newest.some((file) => file.isFile() && file.mtimeMs > statSync(built).mtimeMs)) {
  stop("the app has changed since it was built: run npm run build first");
}

rmSync(zip, { force: true });
// The files are at the top level of the zip, without a folder around them.
execFileSync("zip", ["-qr", zip, ".", "-x", "*__pycache__*", "*.pyc", ".*"], { cwd: folder });
const files = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).trim().split("\n");

const entries = Object.values(
  json("custom_components/exo_floor_planner/frontend/entrypoints.json"),
);
const needed = [
  "manifest.json",
  "__init__.py",
  "translations/en.json",
  "translations/pl.json",
  "translations/sv.json",
  "brand/icon.png",
  "brand/logo.png",
  "brand/dark_logo.png",
  "frontend/LICENSES.txt",
  ...entries.map((file) => `frontend/${file}`),
];
for (const file of needed) if (!files.includes(file)) stop(`${file} is missing in the zip`);
const unexpected = files.filter((file) =>
  /\.(ts|map|dxf|pdf|dwg|env|log)$|(^|\/)(local|tests?|node_modules)\//.test(file),
);
if (unexpected.length) stop(`these files do not belong in the zip: ${unexpected.join(", ")}`);
console.log(
  `ok   exo_floor_planner.zip ${version}: ${files.length} files, ${(statSync(zip).size / 1e6).toFixed(1)} MB`,
);
