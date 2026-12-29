/**
 * Takes screenshots of the demo page at phone, tablet and desktop size, light and dark.
 * Start the page first: npm run dev. Usage: node scripts/screenshot.mjs [name] [query]
 */
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const [, , name = "card", query = ""] = process.argv;
const url = process.env.DEMO_URL ?? "http://localhost:5173";
const SIZES = { phone: [390, 844], tablet: [1024, 700], desktop: [1440, 900] };

mkdirSync("screenshots", { recursive: true });
const browser = await chromium.launch();
await Promise.all(
  Object.entries(SIZES).flatMap(([size, [width, height]]) =>
    ["light", "dark"].map(async (theme) => {
      const page = await browser.newPage({ viewport: { width, height } });
      page.on("pageerror", (error) => console.error(size, theme, error.message));
      page.on("console", (m) => m.type() === "error" && console.error(size, theme, m.text()));
      await page.goto(`${url}/?nobar&theme=${theme}&${query}`);
      await page.waitForTimeout(700);
      await page.screenshot({ path: `screenshots/${name}-${size}-${theme}.png` });
    }),
  ),
);
await browser.close();
