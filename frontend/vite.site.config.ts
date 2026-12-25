import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/** Dev server: serve site.html for every page route (the prerender handles prod). */
function siteHtmlFallback(): Plugin {
  return {
    name: "site-html-fallback",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url ?? "/";
        const isPage = req.headers.accept?.includes("text/html") && !url.split("?")[0].includes(".");
        if (isPage) req.url = "/site.html";
        next();
      });
    },
  };
}

/**
 * `virtual:pglite-files`: URL and size of PGlite's files, for lib/pgliteEngine.ts. The host sends PGlite's file system image
 * (pglite.data, 6.2 MB) uncompressed, so the build also ships it gzipped (1.9 MB) and the worker unpacks it.
 */
function pgliteFiles(): Plugin {
  const ID = "virtual:pglite-files";
  const file = (name: string) => fileURLToPath(new URL(`./node_modules/@electric-sql/pglite/dist/${name}`, import.meta.url));
  let building = false;
  return {
    name: "pglite-files",
    configResolved(c) { building = c.command === "build"; },
    resolveId: (id) => (id === ID ? `\0${ID}` : null),
    load(id) {
      if (id !== `\0${ID}`) return null;
      const url = (name: string) => JSON.stringify(`${file(name)}?url`);
      const size = (name: string) => statSync(file(name)).size;
      let data = { imports: `import data from ${url("pglite.data")};`, url: "data", size: size("pglite.data") };
      if (building) {
        const source = gzipSync(readFileSync(file("pglite.data")), { level: 9 });
        // Named .data, not .gz: some servers answer *.gz with Content-Encoding: gzip.
        const ref = this.emitFile({ type: "asset", name: "pglite.gz.data", source });
        data = { imports: "", url: `import.meta.ROLLUP_FILE_URL_${ref}`, size: source.length };
      }
      return `import wasm from ${url("pglite.wasm")};
import initdb from ${url("initdb.wasm")};
${data.imports}
export const engineFiles = {
  wasm: { url: wasm, size: ${size("pglite.wasm")} },
  initdb: { url: initdb, size: ${size("initdb.wasm")} },
  data: { url: ${data.url}, size: ${data.size} },
};`;
    },
  };
}

export default defineConfig({
  plugins: [react(), siteHtmlFallback(), pgliteFiles(), {
    // A (guest edit, sqlviz stage 2): libpg-query starts loading its wasm when imported, from a URL relative to the page
    // (`/questions/libpg-query.wasm`, a 404 plus console errors on every page that loads the parser). lib/sqlviz/backend.ts
    // hands it the hashed asset's bytes through loadModule({ wasm }), so the import-time load is dropped. Node keeps working:
    // loadModule() without bytes still instantiates on demand.
    name: "libpg-query-no-eager-wasm",
    enforce: "pre",
    transform(code, id) {
      if (!/libpg-query[\\/]wasm[\\/]index\.js$/.test(id.split("?")[0])) return null;
      const out = code.replace(/^instantiate\(\);[ \t]*$/m, "/* eager instantiate() removed by vite.site.config.ts */");
      if (out === code) this.warn("libpg-query: the import-time instantiate() call was not found; the wasm may 404 again");
      return { code: out, map: null };
    },
  }],
  build: {
    outDir: "dist-site",
    emptyOutDir: true,
    rollupOptions: { input: "site.html" },
    // One stylesheet, linked from every prerendered page (audit F-01). Pages are lazy chunks; with per-chunk CSS a page's styles
    // (home.css, learn.css, ...) would arrive only with its JavaScript, so the prerendered HTML would paint unstyled first.
    cssCodeSplit: false,
  },
  optimizeDeps: {
    // PGlite ships its own wasm/data files; pre-bundling breaks their URLs.
    exclude: ["@electric-sql/pglite"],
    // `npm run dev:site` pre-bundles libpg-query with esbuild, where the transform above never runs: the eager instantiate()
    // then fetched `/questions/libpg-query.wasm`, got the HTML fallback, and the SQL parser (visualizer, Debug Studio) failed in
    // dev only. Strip the same line inside the dep optimizer too. (Excluding the package instead breaks its CommonJS glue.)
    esbuildOptions: {
      // Pre-bundled CommonJS deps with a UMD wrapper (moo inside pgsql-ast-parser, emscripten glue) test the global `define`.
      // Monaco's CDN AMD loader leaves `window.define` set, so after Monaco loaded they registered with AMD and exported nothing
      // ("moo_1.keywords is not a function", dev only). Production is unaffected: Rollup's CommonJS plugin already neutralises
      // the check (no built chunk contains `define.amd`).
      define: { define: "undefined" },
      plugins: [{
        name: "libpg-query-no-eager-wasm-dev",
        setup(build) {
          build.onLoad({ filter: /libpg-query[\\/]wasm[\\/]index\.js$/ }, async (args) => {
            const { readFile } = await import("node:fs/promises");
            const code = await readFile(args.path, "utf8");
            return { contents: code.replace(/^instantiate\(\);[ \t]*$/m, "/* eager instantiate() removed by vite.site.config.ts (dev) */"), loader: "js" };
          });
        },
      }],
    },
  },
  worker: { format: "es", plugins: () => [pgliteFiles()] },
  server: { port: 5174 },
  preview: { port: 4174 },
});
