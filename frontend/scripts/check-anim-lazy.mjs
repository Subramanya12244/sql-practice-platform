// Proves GSAP stays out of the entry chunk. Builds the client bundle (no prerender) into a scratch directory with a probe that
// STATICALLY imports the whole animation foundation (lib/anim and components/anim) from the entry, the worst case for a page that
// uses it, then checks:
//   1. the entry chunk contains no GSAP code (marker: the version string 3.15.1),
//   2. GSAP and ScrollTrigger live in their own chunk(s),
//   3. no chunk the entry (or site.html) loads eagerly contains GSAP (static imports and modulepreload links are followed),
//   4. optionally, the entry chunk size against a baseline dist (--baseline <dist-site dir>): raw and gzip delta.
//   node scripts/check-anim-lazy.mjs [--out <dir>] [--baseline <dist dir>] [--no-probe]     (--no-probe = build as-is)
// Exit code 1 if any check fails.
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { gzipSync } from "node:zlib";
import { pgliteFiles } from "../vite.pglite-files.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const out = resolve(flag("--out") ?? mkdtempSync(join(tmpdir(), "anim-lazy-")));
const baseline = flag("--baseline");
const probe = !args.includes("--no-probe");

const probePlugin = {
  name: "anim-probe",
  enforce: "pre",
  transform(code, id) {
    if (!probe || !id.endsWith("/src/site/entry-client.tsx")) return null;
    return `import * as __animLib from "./lib/anim/index.ts";\nimport * as __animUi from "./components/anim/index.ts";\nwindow.__animProbe = [__animLib, __animUi];\n${code}`;
  },
};

await build({
  root,
  configFile: false,
  logLevel: "warn",
  plugins: [react(), pgliteFiles(), probePlugin],
  build: { outDir: out, emptyOutDir: true, rollupOptions: { input: join(root, "site.html") } },
  optimizeDeps: { exclude: ["@electric-sql/pglite"] },
  worker: { format: "es", plugins: () => [pgliteFiles()] },
});

const assets = join(out, "assets");
const html = readFileSync(join(out, "site.html"), "utf8");
const entryName = /src="\/assets\/(site-[^"]+\.js)"/.exec(html)?.[1];
if (!entryName) throw new Error("entry chunk not found in site.html");
const files = readdirSync(assets).filter((f) => f.endsWith(".js"));
const read = (f) => readFileSync(join(assets, f), "utf8");
const MARK = /3\.15\.1/;
const gsapChunks = files.filter((f) => MARK.test(read(f)));

// Eager closure: entry + its static imports (transitively) + modulepreload links in the page.
const staticDeps = (src) => [...src.matchAll(/\bimport\s*(?:\{[^}]*\}|\*\s*as\s*\w+|\w+)?\s*(?:,\s*\{[^}]*\})?\s*(?:from)?\s*["']\.\/([^"']+\.js)["']/g)].map((m) => m[1]);
const eager = new Set([entryName]);
for (const m of html.matchAll(/rel="modulepreload"[^>]*href="\/assets\/([^"]+\.js)"/g)) eager.add(m[1]);
for (const f of eager) for (const d of staticDeps(read(f))) if (!eager.has(d)) eager.add(d);
const eagerGsap = [...eager].filter((f) => gsapChunks.includes(f));

const size = (dir, f) => { const b = readFileSync(join(dir, "assets", f)); return { raw: b.length, gzip: gzipSync(b).length }; };
const kb = (n) => (n / 1024).toFixed(1) + " KB";
const entry = size(out, entryName);
const result = { probe, entry: entryName, entrySize: entry, gsapChunks: gsapChunks.map((f) => ({ file: f, ...size(out, f) })), eagerChunks: [...eager], checks: {} };
result.checks.entryHasNoGsap = !gsapChunks.includes(entryName);
// With the probe, GSAP must exist as separate chunks. Without it nothing imports the foundation yet, so none is expected.
result.checks.gsapInOwnChunk = probe ? gsapChunks.length > 0 && !gsapChunks.includes(entryName) : !gsapChunks.includes(entryName);
result.checks.noEagerChunkHasGsap = eagerGsap.length === 0;
if (baseline) {
  const bHtml = readFileSync(join(resolve(baseline), "index.html"), "utf8");
  const bEntry = /src="\/assets\/(site-[^"]+\.js)"/.exec(bHtml)?.[1];
  const b = size(resolve(baseline), bEntry);
  result.baseline = { entry: bEntry, ...b };
  result.delta = { raw: entry.raw - b.raw, gzip: entry.gzip - b.gzip };
}
console.log(JSON.stringify(result, null, 1));
console.log(`\nentry ${entryName}: ${kb(entry.raw)} raw, ${kb(entry.gzip)} gzip`);
for (const g of result.gsapChunks) console.log(`gsap chunk ${g.file}: ${kb(g.raw)} raw, ${kb(g.gzip)} gzip (lazy)`);
if (result.delta) console.log(`vs baseline ${result.baseline.entry}: raw ${result.delta.raw >= 0 ? "+" : ""}${result.delta.raw} B, gzip ${result.delta.gzip >= 0 ? "+" : ""}${result.delta.gzip} B`);
const failed = Object.entries(result.checks).filter(([, ok]) => !ok).map(([k]) => k);
console.log(failed.length ? `FAILED: ${failed.join(", ")}` : "OK: gsap is lazy");
if (!flag("--out")) rmSync(out, { recursive: true, force: true });
process.exit(failed.length ? 1 : 0);
