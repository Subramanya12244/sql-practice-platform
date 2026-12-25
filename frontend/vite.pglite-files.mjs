import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/**
 * `virtual:pglite-files`: URL and size of PGlite's files, for lib/pgliteEngine.ts. The host sends PGlite's file system image
 * (pglite.data, 6.2 MB) uncompressed, so the build also ships it gzipped (1.9 MB) and the worker unpacks it.
 *
 * Every Vite build that bundles the site needs it in `plugins` and in `worker.plugins` (vite.site.config.ts, scripts/check-anim-lazy.mjs).
 * @returns {import("vite").Plugin}
 */
export function pgliteFiles() {
  const ID = "virtual:pglite-files";
  const file = (name) => fileURLToPath(new URL(`./node_modules/@electric-sql/pglite/dist/${name}`, import.meta.url));
  let building = false;
  return {
    name: "pglite-files",
    configResolved(c) { building = c.command === "build"; },
    resolveId: (id) => (id === ID ? `\0${ID}` : null),
    load(id) {
      if (id !== `\0${ID}`) return null;
      const url = (name) => JSON.stringify(`${file(name)}?url`);
      const size = (name) => statSync(file(name)).size;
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
