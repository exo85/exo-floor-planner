import { readFileSync, readdirSync } from "node:fs";
import { basename, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

const root = import.meta.dirname;
const { version } = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
  version: string;
};

/** Oldest browsers we build for. Old wall tablets with an updated WebView are fine. */
const target = ["chrome90", "edge90", "firefox90", "safari15"];

const pdfjs = resolve(root, "node_modules/pdfjs-dist");
const pdfjsFolder = `pdfjs-${
  (JSON.parse(readFileSync(resolve(pdfjs, "package.json"), "utf8")) as { version: string }).version
}`;

/**
 * Everything that pdf.js loads while it reads a file: its worker, character maps, fonts and
 * image decoders. Without the script engine (quickjs), because we never run scripts.
 */
function pdfjsFiles(): Map<string, string> {
  const files = new Map([["pdf.worker.js", resolve(pdfjs, "legacy/build/pdf.worker.min.mjs")]]);
  for (const folder of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
    for (const name of readdirSync(resolve(pdfjs, folder))) {
      if (!/quickjs/i.test(name)) files.set(`${folder}/${name}`, resolve(pdfjs, folder, name));
    }
  }
  files.set("LICENSE", resolve(pdfjs, "LICENSE"));
  return files;
}

/** Puts the files of pdf.js next to ours, so nothing comes from the internet. */
function pdfjsAssets(): Plugin {
  return {
    name: "exo-floor-planner-pdfjs",
    configureServer(server) {
      const files = pdfjsFiles();
      server.middlewares.use(`/${pdfjsFolder}`, (request, response, next) => {
        const file = files.get((request.url ?? "").replace(/^\/|\?.*$/g, ""));
        if (!file) {
          next();
          return;
        }
        response.setHeader(
          "Content-Type",
          basename(file).endsWith("js") ? "text/javascript" : "application/octet-stream",
        );
        response.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const [name, file] of pdfjsFiles()) {
        this.emitFile({
          type: "asset",
          fileName: `${pdfjsFolder}/${name}`,
          source: readFileSync(file),
        });
      }
    },
  };
}

/** The zip that people install has code of others in it, so their licences go with it. */
function licences(): Plugin {
  const packages = [
    "lit",
    "lit-html",
    "lit-element",
    "@lit/reactive-element",
    "@mdi/js",
    "three",
    "pdfjs-dist",
  ];
  return {
    name: "exo-floor-planner-licences",
    generateBundle() {
      const parts = packages.map((name) => {
        const folder = resolve(root, "node_modules", name);
        const about = JSON.parse(readFileSync(resolve(folder, "package.json"), "utf8")) as {
          version: string;
          license: string;
        };
        const text = readFileSync(resolve(folder, "LICENSE"), "utf8").trim();
        return `${name} ${about.version} (${about.license})\n\n${text}`;
      });
      const own = readFileSync(resolve(root, "LICENSE"), "utf8").trim();
      const neon = readFileSync(resolve(root, "scripts/licences/neonplan3d.txt"), "utf8").trim();
      parts.push(`NeonPlan 3D: colours of the themes (MIT)\n\n${neon}`);
      parts.push(
        "Simple Icons 16.42.0: logos of apps (CC0-1.0)\n\nThe logos are marks of their owners, who have nothing to do with this project.",
      );
      this.emitFile({
        type: "asset",
        fileName: "LICENSES.txt",
        source: `${[`Exo Floor Planner ${version} (PolyForm Noncommercial 1.0.0)\n\n${own}`, ...parts].join(`\n\n${"-".repeat(80)}\n\n`)}\n`,
      });
    },
  };
}

/**
 * One small module for each icon. Together they are one module, and the card would load the
 * icons of the editor and of all windows as well.
 */
function singleIcons(): Plugin {
  const folder = resolve(root, "node_modules/@mdi/js");
  const icons = new Map(
    [
      ...readFileSync(resolve(folder, "mdi.js"), "utf8").matchAll(/export var (\w+) = ("[^"]*");/g),
    ].map(([, name, path]) => [resolve(folder, "icons", `${name!}.js`), path!]),
  );
  return {
    name: "exo-floor-planner-icons",
    enforce: "pre",
    resolveId: (id) => (icons.has(id) ? id : null),
    load: (id) => (icons.has(id) ? `export default ${icons.get(id)!};` : null),
    transform(code, id) {
      if (!id.includes("/frontend/src/") || !code.includes('"@mdi/js"')) return null;
      const replaced = code.replace(
        /import \{([^}]*)\} from "@mdi\/js";/g,
        // In the same number of lines.
        (all, names: string) =>
          names
            .split(",")
            .map((name) => name.trim())
            .filter(Boolean)
            .map(
              (name) =>
                `import ${name} from ${JSON.stringify(resolve(folder, "icons", `${name}.js`))};`,
            )
            .join(" ") + "\n".repeat(all.split("\n").length - 1),
      );
      return { code: replaced, map: null };
    },
  };
}

/** Tells Python which hashed file belongs to which entry. */
function entrypoints(): Plugin {
  return {
    name: "exo-floor-planner-entrypoints",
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

export default defineConfig(({ mode, command, isPreview }) => {
  // Built scripts are one folder deep (chunks/ or assets/). The dev server uses the root.
  const dev = command === "serve" && !isPreview;
  const define = {
    EXO_VERSION: JSON.stringify(version),
    PDFJS_FOLDER: JSON.stringify(dev ? `/${pdfjsFolder}/` : `../${pdfjsFolder}/`),
  };

  // The demo page: `npm run dev`, or a static build for the browser tests.
  if (command === "serve" || mode === "preview") {
    return {
      root: resolve(root, "preview"),
      base: "./",
      define,
      plugins: [pdfjsAssets()],
      // Known from the start, so the page does not reload when the editor opens.
      optimizeDeps: { include: ["@mdi/js", "pdfjs-dist/legacy/build/pdf.mjs", "three"] },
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
    plugins: [singleIcons(), entrypoints(), pdfjsAssets(), licences()],
    build: {
      target,
      outDir: resolve(root, "custom_components/exo_floor_planner/frontend"),
      emptyOutDir: true,
      modulePreload: false,
      sourcemap: false,
      reportCompressedSize: false,
      // pdf.js is large, but only loads for an import. scripts/check-size.mjs has the limits.
      chunkSizeWarningLimit: 1200,
      rolldownOptions: {
        input: {
          card: resolve(root, "frontend/src/card/index.ts"),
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
