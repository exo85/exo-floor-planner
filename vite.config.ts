import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

const root = import.meta.dirname;
const { version } = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
  version: string;
};

/** Oldest browsers we build for. Old wall tablets with an updated WebView are fine. */
const target = ["chrome90", "edge90", "firefox90", "safari15"];

/** Tells Python which hashed file belongs to which entry. */
function entrypoints(): Plugin {
  return {
    name: "planhaus-entrypoints",
    generateBundle(_options, bundle) {
      const entries: Record<string, string> = {};
      for (const file of Object.values(bundle)) {
        if (file.type === "chunk" && file.isEntry) entries[file.name] = file.fileName;
      }
      this.emitFile({
        type: "asset",
        fileName: "entrypoints.json",
        source: `${JSON.stringify(entries, null, 2)}\n`,
      });
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const define = { PLANHAUS_VERSION: JSON.stringify(version) };

  // The demo page: `npm run dev`, or a static build for the browser tests.
  if (command === "serve" || mode === "preview") {
    return {
      root: resolve(root, "preview"),
      base: "./",
      define,
      server: { port: 5173, fs: { allow: [root] } },
      preview: { port: 4173 },
      build: { outDir: resolve(root, "dist/preview"), emptyOutDir: true, target },
    };
  }

  // The files that Home Assistant serves.
  return {
    base: "./",
    define,
    publicDir: false,
    plugins: [entrypoints()],
    build: {
      target,
      outDir: resolve(root, "custom_components/planhaus/frontend"),
      emptyOutDir: true,
      modulePreload: false,
      sourcemap: false,
      reportCompressedSize: false,
      rolldownOptions: {
        input: {
          planhaus: resolve(root, "frontend/src/card/index.ts"),
          panel: resolve(root, "frontend/src/panel/index.ts"),
        },
        output: {
          entryFileNames: "[name]-[hash].js",
          chunkFileNames: "chunks/[name]-[hash].js",
          assetFileNames: "assets/[name]-[hash][extname]",
        },
      },
    },
  };
});
