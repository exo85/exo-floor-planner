/** Renders docs/brand/icon.svg to the PNG files that Home Assistant shows. */
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const root = new URL("..", import.meta.url).pathname;
const svg = await readFile(`${root}docs/brand/icon.svg`, "utf8");
const browser = await chromium.launch();
for (const [size, name] of [
  [256, "icon.png"],
  [512, "icon@2x.png"],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  );
  await page.screenshot({
    path: `${root}custom_components/exo_floor_planner/brand/${name}`,
    omitBackground: true,
  });
}
await browser.close();
