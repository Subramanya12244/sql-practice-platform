// Fail when the entry bundle every visitor downloads grows past its budget (audit F-01).
//   node scripts/check-bundle-size.mjs [dist-dir]        (default dist-site)
// The entry is what the prerendered home page loads up front: its <script type="module"> and its stylesheet(s). Sizes are gzip level 6,
// the figure every QA note since Phase 5 reports. Lazy page chunks are not counted: they load only on the page that needs them.
//
// Budgets: set at the size after route-level code splitting (2026-12-06: JS 253,630 B, CSS 41,956 B) plus about 12 % headroom.
// Raise them only on purpose, with the reason in the commit message. Override for an experiment: BUNDLE_BUDGET_JS / BUNDLE_BUDGET_CSS.
import { readFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(root, process.argv[2] ?? "dist-site");
const BUDGET = {
  js: Number(process.env.BUNDLE_BUDGET_JS ?? 285_000),
  css: Number(process.env.BUNDLE_BUDGET_CSS ?? 47_000),
};

const html = join(dist, "index.html");
if (!existsSync(html)) {
  console.error(`[bundle-size] ${html} not found: build the site first (node scripts/build-site.mjs).`);
  process.exit(2);
}
const page = readFileSync(html, "utf8");
const assets = (re) => [...new Set([...page.matchAll(re)].map((m) => m[1]))];
const scripts = assets(/<script[^>]*type="module"[^>]*src="(\/assets\/[^"]+\.js)"/g);
const styles = assets(/<link[^>]*rel="stylesheet"[^>]*href="(\/assets\/[^"]+\.css)"/g);
if (!scripts.length) {
  console.error("[bundle-size] no module script found in index.html");
  process.exit(2);
}

const gz = (p) => gzipSync(readFileSync(join(dist, p)), { level: 6 }).length;
const sum = (files) => files.reduce((n, f) => n + gz(f), 0);
const js = sum(scripts);
const css = sum(styles);
const fmt = (n) => n.toLocaleString("en-US");

let ok = true;
for (const [kind, size, files] of [["js", js, scripts], ["css", css, styles]]) {
  const over = size > BUDGET[kind];
  if (over) ok = false;
  console.log(`[bundle-size] entry ${kind}: ${fmt(size)} B gzip (budget ${fmt(BUDGET[kind])}) ${over ? "OVER BUDGET" : "ok"}  ${files.join(", ")}`);
}
if (!ok) {
  console.error("[bundle-size] The entry bundle is over budget. Load the new code lazily (lib/lazyPage.tsx, a dynamic import) or raise the budget on purpose.");
  process.exit(1);
}
