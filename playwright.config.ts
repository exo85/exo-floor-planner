import { defineConfig, devices } from "@playwright/test";

const ci = Boolean(process.env["CI"]);

export default defineConfig({
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [["list"], ["github"]] : [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    actionTimeout: 10_000,
    trace: ci ? "retain-on-failure" : "off",
  },
  projects: [
    {
      // The demo page with a fake `hass` object.
      name: "demo",
      testDir: "frontend/tests/e2e",
      use: { baseURL: "http://localhost:4173" },
    },
    {
      // A real Home Assistant in Docker. Start it with `npm run ha`.
      name: "ha",
      testDir: "frontend/tests/e2e-ha",
      use: { baseURL: process.env["HA_URL"] ?? "http://localhost:8123" },
      fullyParallel: false,
    },
  ],
  ...(process.argv.includes("--project=ha")
    ? {}
    : {
        webServer: {
          command: "npm run build:preview && npx vite preview --mode preview --strictPort",
          url: "http://localhost:4173",
          reuseExistingServer: !ci,
        },
      }),
});
