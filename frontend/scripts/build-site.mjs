// Build the public static site: client bundle, SSR bundle, then prerender every route.
// Usage: node scripts/build-site.mjs   (VITE_SITE_URL sets the canonical origin)
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { build, loadEnv } from "vite";
import { Resvg } from "@resvg/resvg-js";
import { BRAND_COLORS, MARK_PATH, WORDMARK, lockupMetrics } from "../src/brandGeometry.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// DF_DIST lets a private or parallel build write to its own directory (never the deployed dist-site); the default is unchanged.
const distName = process.env.DF_DIST || "dist-site";
const out = join(root, distName);
const ssrOut = join(root, `${distName}-server`);
const config = join(root, "vite.site.config.ts");
const siteUrl = (process.env.VITE_SITE_URL || "https://dataforge.dataforge-learn.workers.dev").replace(/\/$/, "");
const attr = (v) => String(v).replace(/[^A-Za-z0-9_\-.:=]/g, "");
// Search Console ownership tag and Cloudflare Web Analytics (cookie-free), both optional.
const extraHead = process.env.VITE_GSC_TOKEN
  ? `<meta name="google-site-verification" content="${attr(process.env.VITE_GSC_TOKEN)}" />`
  : "";
const beacon = process.env.VITE_CF_BEACON
  ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${attr(process.env.VITE_CF_BEACON)}"}'></script>`
  : "";

console.log("[build-site] Starting Vite client and SSR bundles...");
const buildStart = Date.now();
await build({ root, configFile: config, logLevel: "warn", build: { outDir: out, emptyOutDir: true } });
await build({
  root,
  configFile: config,
  logLevel: "warn",
  build: { ssr: "src/site/entry-server.tsx", outDir: ssrOut, emptyOutDir: true, rollupOptions: { input: "src/site/entry-server.tsx" } },
});
console.log(`[build-site] Client and SSR bundles compiled in ${((Date.now() - buildStart) / 1000).toFixed(1)}s`);

const server = await import(pathToFileURL(join(ssrOut, "entry-server.js")).href);
server.setJsonFetcher(async (p) => JSON.parse(await readFile(join(out, p), "utf8")));
// Visual Notes: a dataset without authored notes parses its DDL; read it from the built site, not relative to the cwd.
server.configureDatasetNotes?.({ sqlText: (id) => readFile(join(out, "data", "datasets", `${id}.sql`), "utf8") });

const template = await readFile(join(out, "site.html"), "utf8");
const paths = await server.allPaths();
const indexable = [];
const inlineHashes = new Set(); // executable inline scripts, allowed by hash in the CSP

console.log(`[build-site] Beginning SSG prerendering of ${paths.length} static routes...`);
let renderedCount = 0;
const renderStart = Date.now();

for (const path of paths) {
  try {
    const { html, head, noindex, page } = await server.render(path);
    // index/topics are fetched by the client (shared, cached), so keep them out of each page.
    const { index: _i, topics: _t, ...rest } = page.data;
    const embedded = JSON.stringify({ ...page, data: rest }).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    const doc = template
      // Function replacers: a string replacement would expand "$'" / "$&" found in content.
      .replace("<!--head-->", () => head + extraHead)
      .replace("<!--app-->", () => html)
      .replace("<!--page-data-->", () => `<script type="application/json" id="__PAGE__">${embedded}</script>${beacon}`);
    if (!doc.includes(`id="__PAGE__">${embedded}</script>`) || !doc.includes(html)) {
      throw new Error(`Prerender of ${path} mangled its content`);
    }
    const file = path === "/404" ? join(out, "404.html") : join(out, path, "index.html");
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, doc);
    for (const m of doc.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
      const attrs = m[1] ?? "";
      if (/\bsrc=/.test(attrs) || /type="application\/(ld\+)?json"/.test(attrs)) continue;
      inlineHashes.add(`'sha256-${createHash("sha256").update(m[2]).digest("base64")}'`);
    }
    if (!noindex) indexable.push(path);
    renderedCount++;
    if (renderedCount % 100 === 0 || renderedCount === paths.length) {
      const pct = ((100 * renderedCount) / paths.length).toFixed(0);
      const elapsed = ((Date.now() - renderStart) / 1000).toFixed(1);
      console.log(`[build-site] Prerendered ${renderedCount}/${paths.length} pages (${pct}%) in ${elapsed}s`);
    }
  } catch (err) {
    console.error(`[build-site] Failed to prerender ${path}:`, err);
    throw err;
  }
}

const today = new Date().toISOString().slice(0, 10);
const priority = (p) => (p === "/" ? "1.0" : p.split("/").length === 2 ? "0.8" : "0.6");
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexable
  .map((p) => `  <url><loc>${siteUrl}${p === "/" ? "/" : p}</loc><lastmod>${today}</lastmod><priority>${priority(p)}</priority></url>`)
  .join("\n")}
</urlset>
`;
await writeFile(join(out, "sitemap.xml"), sitemap);

// One 1200×630 social card per question.
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function wrap(text, max = 30) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if ((line + " " + word).trim().length > max && line) {
      lines.push(line);
      line = word;
    } else line = (line + " " + word).trim();
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}
const diffColor = { Easy: "#16a34a", Medium: "#d97706", Hard: "#dc2626" };
const index = JSON.parse(await readFile(join(out, "data", "index.json"), "utf8"));
await mkdir(join(out, "og"), { recursive: true });
console.log(`[build-site] Generating ${index.length} OpenGraph social preview images...`);
const ogStart = Date.now();
const L = lockupMetrics(); // the same outlined lockup as the header and the default card, so the name never depends on the build machine's fonts
let ogCount = 0;
for (const q of index) {
  const title = wrap(q.title).map((l, i) => `<text x="80" y="${300 + i * 76}" font-size="64" font-weight="700" fill="#0f172a">${esc(l)}</text>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<rect width="1200" height="630" fill="#f8fafc"/><rect width="1200" height="12" fill="${BRAND_COLORS.blue}"/>
<g transform="translate(80 50) scale(1.5)"><g transform="scale(${L.scale})"><path fill="${BRAND_COLORS.blue}" d="${MARK_PATH}"/></g><g fill="${BRAND_COLORS.inkSoft}" transform="translate(${L.textX} ${L.baseline})"><path d="${WORDMARK.data}"/><path d="${WORDMARK.forge}"/></g></g>
<text x="1120" y="100" text-anchor="end" font-size="32" font-weight="600" fill="#475569">SQL practice · Q${q.number}</text>
<rect x="80" y="160" rx="20" width="${q.difficulty.length * 20 + 40}" height="44" fill="${diffColor[q.difficulty] ?? "#475569"}"/>
<text x="100" y="191" font-size="26" font-weight="700" fill="#ffffff">${esc(q.difficulty)}</text>
<text x="${q.difficulty.length * 20 + 140}" y="191" font-size="28" fill="#475569">${esc(q.topicLabel)}</text>
${title}
<text x="80" y="560" font-size="30" fill="#475569">Solve it free in your browser — real PostgreSQL</text>
</svg>`;
  const png = new Resvg(svg, { font: { loadSystemFonts: true, defaultFontFamily: "Helvetica" } }).render().asPng();
  await writeFile(join(out, "og", `${q.slug}.png`), png);
  ogCount++;
  if (ogCount % 50 === 0 || ogCount === index.length) {
    console.log(`[build-site] Generated ${ogCount}/${index.length} OG social images in ${((Date.now() - ogStart) / 1000).toFixed(1)}s`);
  }
}
await writeFile(join(out, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
// Content-Security-Policy. Inline scripts are allowed only by hash; data scripts are JSON and never run.
// Outside origins: jsdelivr (Pyodide, Monaco), Supabase, GitHub API (portfolio push),
// Cloudflare Web Analytics. 'wasm-unsafe-eval' lets PGlite and Pyodide compile WebAssembly.
if (inlineHashes.size > 5) throw new Error(`Unexpected inline scripts: ${inlineHashes.size} distinct (page data must stay JSON)`);
const supabase = (process.env.VITE_SUPABASE_URL || loadEnv("production", root, "VITE_").VITE_SUPABASE_URL || "").replace(/\/$/, "");
const supa = supabase ? new URL(supabase).origin : "";
// jsdelivr is allowed only under the two pinned package paths the app loads (audit F-13), not the whole CDN (any npm package).
// Read from the source constants so a version bump cannot leave the policy behind.
const cdnPath = async (file, re) => {
  const m = re.exec(await readFile(join(root, file), "utf8"));
  if (!m) throw new Error(`CSP: no pinned jsdelivr URL found in ${file}`);
  return m[1];
};
const monacoCdn = await cdnPath("src/site/lib/monacoLoad.ts", /"(https:\/\/cdn\.jsdelivr\.net\/npm\/monaco-editor@[\d.]+\/)min\/vs"/);
const pyodideCdn = await cdnPath("src/site/lib/pyodide.worker.ts", /"(https:\/\/cdn\.jsdelivr\.net\/pyodide\/v[\d.]+\/)full\/"/);
const cdn = `${monacoCdn} ${pyodideCdn}`;
const csp = [
  "default-src 'self'",
  `script-src 'self' 'wasm-unsafe-eval' ${[...inlineHashes].join(" ")} ${cdn} https://static.cloudflareinsights.com`,
  `style-src 'self' 'unsafe-inline' ${monacoCdn}`,
  `font-src 'self' data: ${monacoCdn}`,
  "img-src 'self' data: blob: https:",
  `connect-src 'self' ${cdn} https://api.github.com https://cloudflareinsights.com${supa ? ` ${supa} ${supa.replace(/^https/, "wss")}` : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");
const headersFile = join(out, "_headers");
const headers = await readFile(headersFile, "utf8");
if (!headers.includes("\n/*\n")) throw new Error("_headers has no /* block for the CSP");
await writeFile(headersFile, headers.replace("\n/*\n", `\n/*\n  Content-Security-Policy: ${csp}\n`));
// Offline cache: stamp the build id into the service worker's cache names (public/sw.js keeps the placeholder).
const buildId = (process.env.GITHUB_SHA ? process.env.GITHUB_SHA.slice(0, 12) : `t${Date.now().toString(36)}`).replace(/[^A-Za-z0-9]/g, "");
const swFile = join(out, "sw.js");
const sw = await readFile(swFile, "utf8");
if (!sw.includes('"__BUILD_ID__"')) throw new Error("sw.js has no __BUILD_ID__ placeholder to stamp");
await writeFile(swFile, sw.replace('"__BUILD_ID__"', `"${buildId}"`));
await rm(join(out, "site.html"));
await rm(ssrOut, { recursive: true, force: true });

console.log(`Prerendered ${paths.length} pages (${indexable.length} in sitemap) → ${distName}/`);
