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
async function best3d(page) {
  const view = page.locator("exo-floor-planner-view-3d");
  await view.locator("canvas").first().waitFor();
  await view.evaluate((v) => {
    v.scene.quality = 0;
    v.scene.applyQuality();
  });
  await page.waitForTimeout(2500);
  return view;
}

async function show3d(page) {
  await page.getByRole("button", { name: /^Show (in 3D|it in 3D as well)$/ }).click();
  return best3d(page);
}

/** The cards of players would hide half of a small picture. */
const withoutCards = (page) =>
  page.evaluate(() =>
    document
      .querySelector("exo-floor-planner-card")
      .setConfig({ type: "custom:exo-floor-planner-card", show_player_cards: false }),
  );

/** Only the picture: no buttons, no names, no devices. */
const only3d = (page, config = {}) =>
  page.evaluate(
    (more) =>
      document.querySelector("exo-floor-planner-card").setConfig({
        type: "custom:exo-floor-planner-card",
        view: "3d",
        kiosk: true,
        show_view_toggle: false,
        show_room_names: false,
        show_devices: false,
        show_alarm: false,
        show_wiring: false,
        show_security: false,
        show_player_cards: false,
        ...more,
      }),
    config,
  );

/** Goes closer than "Show everything" does. */
const closer = (view, factor) =>
  view.evaluate((v, by) => v.setCamera({ ...v.camera, distance: v.camera.distance * by }), factor);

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
    await withoutCards(page);
    await page.waitForTimeout(600);
    await save(page, "plan-2d");
  },
  async "plan-3d"() {
    const page = await open("", [1100, 700]);
    await withoutCards(page);
    await show3d(page);
    await save(page, "plan-3d");
  },
  async garden() {
    const page = await open("", [1100, 560]);
    await only3d(page, { surroundings: "all", camera: { azimuth: -38, polar: 58 } });
    const view = await best3d(page);
    await closer(view, 0.68);
    await page.waitForTimeout(800);
    await save(page, "garden");
  },
  async kitchen() {
    const page = await open("", [1100, 560]);
    await only3d(page, { camera: { azimuth: 14, polar: 62 } });
    const view = await best3d(page);
    await view.evaluate((v) =>
      v.setCamera({ ...v.camera, target: [8.5, 1.1, 0.8], distance: 5.4 }),
    );
    await page.waitForTimeout(800);
    await save(page, "kitchen");
  },
  async themes() {
    const pictures = [];
    for (const theme of ["neon", "synthwave", "blueprint", "evening", "model", "paper"]) {
      const page = await open("", [520, 340]);
      await only3d(page, { theme });
      const view = await best3d(page);
      pictures.push((await view.screenshot()).toString("base64"));
      await page.close();
    }
    const page = await browser.newPage({
      viewport: { width: 1100, height: 470 },
      deviceScaleFactor: 2,
    });
    await page.setContent(`<style>
      body { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 0; }
      img { width: 100%; height: 230px; object-fit: cover; border-radius: 12px; }
    </style>${pictures.map((p) => `<img src="data:image/png;base64,${p}">`).join("")}`);
    await page.waitForTimeout(300);
    await save(page, "themes");
  },
  async night() {
    const page = await open("", [1100, 700], "dark");
    await page.evaluate(() =>
      window.demo.home.set("sun.sun", "below_horizon", { elevation: -14, azimuth: 300 }),
    );
    await withoutCards(page);
    await show3d(page);
    await save(page, "night");
  },
  async editor() {
    const page = await open("page=panel", [1280, 760]);
    await page.getByRole("button", { name: "Edit" }).click();
    const canvas = page.locator("exo-floor-planner-editor-canvas");
    await canvas.waitFor();
    const view = await show3d(page);
    // The house and a part of its garden, with a sofa that somebody has just chosen.
    await canvas.evaluate((c) => {
      c.setView({ ...c.view, center: [4.6, 1.9], zoom: 43 });
      c.editor.select([
        {
          kind: "furniture",
          id: c.editor.floor.furniture.find((f) => f.type === "corner_sofa").id,
        },
      ]);
    });
    await closer(view, 0.52);
    await page.waitForTimeout(1200);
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
  async cameras() {
    const page = await open("", [1100, 560]);
    await page.evaluate(() => window.demo.home.set("binary_sensor.porch_motion", "on"));
    await page.locator("exo-floor-planner-view-2d").evaluate((v) =>
      // The garage and the front door, with some of the garden.
      v.setView({ ...v.view, center: [9.4, 8.2], zoom: 66 }),
    );
    await page.locator("[data-room]", { hasText: "Garage" }).focus();
    await page.keyboard.press("Enter");
    await page.evaluate(() => document.activeElement.shadowRoot?.activeElement?.blur());
    await page.mouse.click(5, 5);
    await page.waitForTimeout(900);
    await save(page, "cameras");
  },
  async alarm() {
    const page = await open("theme=dark", [900, 620], "dark");
    const view = await show3d(page);
    await page.evaluate(() => {
      const { home } = window.demo;
      home.set("sun.sun", "below_horizon", { elevation: -20, azimuth: 20 });
      home.set("alarm_control_panel.alarmo", "armed_night", { arm_mode: "armed_night" });
      home.set("binary_sensor.terrace_door", "on");
    });
    await page.locator(".alarm-chip .show").click();
    await page.waitForTimeout(400);
    await closer(view, 1.35);
    await page.waitForTimeout(1200);
    await save(page, "alarm");
  },
  async energy() {
    const page = await open("", [1180, 720]);
    await show3d(page);
    // Moving cables, not the arrows for people who do not want that.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.locator("exo-floor-planner-energy-chip button").click();
    await page.locator("exo-floor-planner-energy .rows").waitFor();
    await page.mouse.click(5, 5);
    await page.waitForTimeout(1800);
    await save(page, "energy");
  },
  async heat() {
    const page = await open("", [1180, 720]);
    await page.getByRole("button", { name: "Heat map of the rooms" }).click();
    const legend = page.locator("exo-floor-planner-heat-legend");
    await legend.locator("select").selectOption("temperature");
    await legend.getByRole("button", { name: "Show all rooms" }).click();
    await page.mouse.click(5, 5);
    await page.waitForTimeout(700);
    await save(page, "heat");
  },
  async people() {
    const page = await open("", [1180, 720]);
    await page.getByRole("button", { name: /^People and rooms/ }).click();
    await page.locator("exo-floor-planner-people .bar").first().waitFor();
    await page.mouse.click(5, 5);
    await page.waitForTimeout(700);
    await save(page, "people");
  },
  async walk() {
    const page = await open("", [1180, 720]);
    await withoutCards(page);
    const view = await show3d(page);
    await page.getByRole("button", { name: "Walk through the house" }).click();
    // In the kitchen, with the window behind the sink.
    await view.evaluate((v) => v.put({ at: [6.5, 3.5], azimuth: 330, polar: 86 }));
    await page.mouse.move(5, 5);
    await page.waitForTimeout(2500);
    await save(page, "walk");
  },
  async media() {
    const page = await open("", [1180, 720]);
    await show3d(page);
    await page.locator("exo-floor-planner-players img").nth(1).waitFor();
    await page.mouse.click(5, 5);
    await page.waitForTimeout(700);
    await save(page, "media");
  },
  async wiring() {
    const page = await open("", [1180, 720]);
    await page.getByRole("button", { name: "Electrical installation" }).click();
    await page.locator("exo-floor-planner-wiring-layer .cable").first().waitFor();
    await page.mouse.click(5, 5);
    await page.waitForTimeout(700);
    await save(page, "wiring");
  },
  async security() {
    const page = await open("", [1180, 720]);
    await page.getByRole("button", { name: "Security", exact: true }).click();
    await page.locator("exo-floor-planner-security-layer .area").first().waitFor();
    await page.mouse.click(5, 5);
    await page.waitForTimeout(700);
    await save(page, "security");
  },
  async roof() {
    const page = await open("page=panel", [1200, 700]);
    await page.evaluate(() =>
      localStorage.setItem("exo-floor-planner", JSON.stringify({ floors: "outside" })),
    );
    await show3d(page);
    await save(page, "roof");
  },

  async menus() {
    const page = await open("", [1180, 760], "dark");
    await page.evaluate(() => {
      const key = "exo-floor-planner";
      const old = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem(key, JSON.stringify({ ...old, menus: "modern" }));
    });
    await page.reload();
    await withoutCards(page);
    await page.locator("[data-room]", { hasText: "Living room" }).first().focus();
    await page.keyboard.press("Enter");
    await page.locator("exo-floor-planner-room-panel[modern]").waitFor();
    await page.mouse.click(5, 5);
    await page.waitForTimeout(700);
    await save(page, "menus");
  },
  async presets() {
    const page = await open("", [1180, 720]);
    const presets = page.getByRole("button", { name: /^Presets/ });
    await presets.click();
    const list = page.locator("exo-floor-planner-presets");
    await list.getByRole("button", { name: /^Security/ }).click();
    await page.locator("exo-floor-planner-security-layer .area").first().waitFor();
    await presets.click();
    await list.waitFor();
    await page.mouse.click(5, 5);
    await page.waitForTimeout(700);
    await save(page, "presets");
  },
  async "alarm-history"() {
    const page = await open("", [900, 620]);
    // In the demo, its name also tells the code.
    await page.evaluate(() =>
      window.demo.home.set("alarm_control_panel.alarmo", "disarmed", { friendly_name: "Alarm" }),
    );
    await page.locator(".alarm-chip button").first().click();
    const panel = page.locator("exo-floor-planner-alarm");
    const night = panel.locator(".events li.alarm");
    await night.getByRole("button", { name: "Show the way" }).click();
    await night.locator(".steps").waitFor();
    await night.evaluate((element) => {
      const { host } = element.getRootNode();
      host.scrollTop = element.offsetTop - 64;
    });
    await page.mouse.click(5, 5);
    await page.waitForTimeout(700);
    await save(page, "alarm-history");
  },
};
const wanted = process.argv.slice(2);
const jobs = Object.entries(PICTURES).filter(([name]) => !wanted.length || wanted.includes(name));
// Two at a time: drawing 3D without a graphics chip is hard work.
for (let i = 0; i < jobs.length; i += 2) {
  await Promise.all(jobs.slice(i, i + 2).map(([, take]) => take()));
}
await browser.close();
