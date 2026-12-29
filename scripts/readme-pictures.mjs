/**
 * Takes the pictures for the README from the demo house, so there is never a real home in
 * them. Start the page first: npm run dev. Usage: node scripts/readme-pictures.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const url = process.env.DEMO_URL ?? "http://localhost:5173";
const out = new URL("../docs/images/", import.meta.url).pathname;
const sample = new URL("../tests/fixtures/import/flat-mm.dxf", import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();

/** Opens the demo page, without the lamp that is broken on purpose. */
async function open(query, [width, height], theme = "light") {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(15_000);
  page.on("pageerror", (error) => console.error(query, error.message));
  await page.goto(`${url}/?nobar&theme=${theme}&${query}`);
  await page.evaluate(() => {
    const { home } = window.demo;
    home.set("light.utility_room_light", "off");
    home.set("sun.sun", "above_horizon", { elevation: 38, azimuth: 205 });
  });
  return page;
}

/** The best quality, also on a computer without a graphics chip. */
async function show3d(page) {
  await page.getByRole("button", { name: /^Show (in 3D|it in 3D as well)$/ }).click();
  const view = page.locator("exo-floor-planner-view-3d");
  await view.locator("canvas").waitFor();
  await view.evaluate((v) => {
    v.scene.quality = 0;
    v.scene.applyQuality();
  });
  await page.waitForTimeout(2500);
}

/** WebP is five times smaller than PNG. The browser converts it. */
const save = async (page, name) => {
  const png = await page.screenshot();
  await page.close();
  const converter = await browser.newPage();
  const webp = await converter.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.88).split(",")[1];
  }, png.toString("base64"));
  await converter.close();
  writeFileSync(`${out}${name}.webp`, Buffer.from(webp, "base64"));
  console.log(name);
};

const PICTURES = {
  async "plan-2d"() {
    const page = await open("", [1100, 700]);
    await page.waitForTimeout(600);
    await save(page, "plan-2d");
  },
  async "plan-3d"() {
    const page = await open("", [1100, 700]);
    await show3d(page);
    await save(page, "plan-3d");
  },
  async night() {
    const page = await open("", [1100, 700], "dark");
    await page.evaluate(() =>
      window.demo.home.set("sun.sun", "below_horizon", { elevation: -14, azimuth: 300 }),
    );
    await show3d(page);
    await save(page, "night");
  },
  async editor() {
    const page = await open("page=panel", [1280, 760]);
    await page.getByRole("button", { name: "Edit" }).click();
    await page.locator("exo-floor-planner-editor-canvas").waitFor();
    await show3d(page);
    await save(page, "editor");
  },
  async import() {
    const page = await open("page=panel&plan=none", [1280, 760]);
    await page.locator("input[type=file]").first().setInputFiles(sample);
    await page.getByRole("button", { name: "Yes, it is right" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.waitForTimeout(900);
    await save(page, "import");
  },
  async room() {
    const page = await open("", [390, 780]);
    await page.locator("[data-room]", { hasText: "Living room" }).focus();
    await page.keyboard.press("Enter");
    await page.evaluate(() => document.activeElement.shadowRoot?.activeElement?.blur());
    await page.mouse.click(5, 5);
    await page.waitForTimeout(700);
    await save(page, "room");
  },
};
const wanted = process.argv.slice(2);
const jobs = Object.entries(PICTURES).filter(([name]) => !wanted.length || wanted.includes(name));
// Two at a time: drawing 3D without a graphics chip is hard work.
for (let i = 0; i < jobs.length; i += 2) {
  await Promise.all(jobs.slice(i, i + 2).map(([, take]) => take()));
}
await browser.close();
