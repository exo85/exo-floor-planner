import { defineConfig } from "vitest/config";

export default defineConfig({
  define: { PLANHAUS_VERSION: JSON.stringify("test") },
  test: {
    include: ["frontend/tests/unit/**/*.test.ts"],
    environment: "node",
  },
});
