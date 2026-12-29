/**
 * Makes the icon, the logos and the banner from the exo logo (scripts/brand/).
 * Usage: npm run brand [-- quick]. "quick" is good enough to try something out.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const root = new URL("..", import.meta.url).pathname;
const inside = `${root}custom_components/exo_floor_planner/brand/`;
const quick = process.argv.includes("quick");
mkdirSync(`${root}docs/brand`, { recursive: true });

const server = await createServer({
  configFile: false,
  root,
  logLevel: "error",
  server: { port: 5198 },
  plugins: [
    {
      name: "brand-page",
      configureServer({ middlewares, transformIndexHtml }) {
        middlewares.use("/brand", async (_request, response) => {
          response.setHeader("content-type", "text/html");
          const page = '<body><script type="module" src="/scripts/brand/index.ts"></script>';
          response.end(await transformIndexHtml("/brand", page));
        });
      },
    },
  ],
});
await server.listen();
const browser = await chromium.launch();

/** The house from above, without a background. */
async function house(view) {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error.message));
  await page.goto("http://localhost:5198/brand");
  await page.waitForFunction(() => window.brand);
  const picture = await page.evaluate((v) => window.brand.render(v), view);
  return { page, picture };
}

/** Draws an SVG, and writes it as PNG or WebP. */
async function write(svg, path, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(
    `<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`,
  );
  await page.waitForTimeout(300);
  let file = await page.screenshot({ omitBackground: true });
  if (path.endsWith(".webp")) {
    const data = await page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [image.naturalWidth, image.naturalHeight];
      canvas.getContext("2d").drawImage(image, 0, 0);
      return canvas.toDataURL("image/webp", 0.93).split(",")[1];
    }, file.toString("base64"));
    file = Buffer.from(data, "base64");
  }
  writeFileSync(path, file);
  await page.close();
  console.log(`${path.replace(root, "")}: ${Math.round(file.length / 1000)} kB`);
}

// For the banner, a little from the front
const front = await house({
  width: quick ? 1100 : 2400,
  height: quick ? 500 : 1090,
  samples: quick ? 24 : 120,
  from: [0, 11.5, 5.4],
  to: [0, 0, 0.05],
  fov: 20,
  sky: 1.6,
});
const wide = await front.page.evaluate((p) => window.brand.banner(p), front.picture);
await write(wide, `${root}docs/images/banner.webp`, 2560, 1280);
await write(wide, `${root}docs/brand/social-preview.png`, 1280, 640);

// For the icon, from higher up
const { page, picture } = await house({
  width: 1100,
  height: 550,
  samples: quick ? 24 : 160,
  from: [0, 15, 3.2],
  to: [0, 0, 0.03],
  fov: 13.6,
  sky: 1.2,
});
const square = await page.evaluate((p) => window.brand.icon(p), picture);
await write(square, `${inside}icon.png`, 256, 256);
await write(square, `${inside}icon@2x.png`, 512, 512);

const size = await page.evaluate(() => window.brand.LOGO_SIZE);
for (const [color, start, file] of [
  ["#0e0e0e", "", "logo.svg"],
  ["#ffffff", "dark_", "logo-dark.svg"],
]) {
  const svg = await page.evaluate((c) => window.brand.logo(c), color);
  writeFileSync(`${root}docs/brand/${file}`, svg);
  for (const [height, end] of [
    [160, ""],
    [320, "@2x"],
  ]) {
    const width = Math.round((height * size.width) / size.height);
    await write(svg, `${inside}${start}logo${end}.png`, width, height);
  }
}
await browser.close();
await server.close();
