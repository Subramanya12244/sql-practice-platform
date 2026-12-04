// Shared helpers for the QA scripts in this folder (Phase 4D, agent F). Dependency free apart from playwright-core.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { existsSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export const VIEWPORTS = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  tablet: { width: 820, height: 1180, deviceScaleFactor: 1, isMobile: false, hasTouch: true },
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

/** Themes the QA scripts know. `original-dark` / `original-light` use the legacy key; the others the Theme Studio store. */
export const THEMES = ["original-dark", "original-light", "arctic-light", "ocean-dark", "forest-technical", "minimal-light", "midnight", "forge-ember", "custom"];

export function parseArgs(argv = process.argv.slice(2)) {
  const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 && i + 1 < argv.length && !argv[i + 1].startsWith("--") ? argv[i + 1] : d; };
  const has = (n) => argv.includes(n);
  return { flag, has, argv };
}

/** Start scripts/serve-dist.mjs for `dist` on `port` unless something already answers there (or `url` is given). */
export async function ensureServer({ dist, port, url }) {
  if (url) return { base: url.replace(/\/$/, ""), stop() {} };
  const base = `http://127.0.0.1:${port}`;
  let up = false;
  try { up = (await fetch(base + "/")).ok; } catch { /* not running */ }
  let child = null;
  if (up) console.warn(`[qa] port ${port} already answers; reusing it (make sure it serves ${dist})`);
  else {
    child = spawn(process.execPath, [join(here, "..", "serve-dist.mjs"), resolve(dist), "--port", String(port)], { stdio: "ignore" });
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base + "/")).ok) break; } catch { /* */ } await new Promise((r) => setTimeout(r, 200)); }
  }
  return { base, stop() { try { child?.kill("SIGTERM"); } catch { /* */ } } };
}

export async function launch() { return chromium.launch({ channel: "chrome" }); }

/** A fresh context; the first-visit welcome card is marked seen (as e2e/fixtures.ts does) unless `onboarding` is true. */
export async function newContext(browser, { viewport = "desktop", theme = "original-dark", reduced = false, onboarding = false, extraInit } = {}) {
  const v = VIEWPORTS[viewport];
  const ctx = await browser.newContext({
    viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.deviceScaleFactor, isMobile: v.isMobile, hasTouch: v.hasTouch,
    serviceWorkers: "block", reducedMotion: reduced ? "reduce" : "no-preference", colorScheme: theme.endsWith("light") ? "light" : "dark",
  });
  await ctx.addInitScript(seedStorage, { theme, onboarding });
  if (extraInit) await ctx.addInitScript(extraInit);
  return ctx;
}

/** Runs before every page script. Theme seeding: `original-*` sets the legacy key; a preset id writes the Theme Studio prefs. */
function seedStorage({ theme, onboarding }) {
  try {
    if (!onboarding && !localStorage.getItem("df.help.v1")) localStorage.setItem("df.help.v1", JSON.stringify({ version: 1, onboarding: "skipped", tours: {} }));
    if (sessionStorage.getItem("__qa_seeded")) return; // seed once per tab so a reload keeps what the app wrote
    sessionStorage.setItem("__qa_seeded", "1");
    if (theme === "original-dark" || theme === "original-light") { localStorage.setItem("sqlp.theme", theme.endsWith("light") ? "light" : "dark"); localStorage.removeItem("sqlp.themeStudio.v1"); localStorage.removeItem("sqlp.themeStudio.css"); }
    else if (theme === "custom") { // one hand-made theme (amber on slate) to prove derived tokens hold for a learner-made palette
      const colors = { primary: "#f5a524", secondary: "#c084fc", accent: "#fbbf24", background: "#111a24", surface: "#18242f", text: "#e9eef4", textMuted: "#a3b3c4", border: "#2b3a49", editorBackground: "#0e161e", editorForeground: "#e3e9ef", editorKeyword: "#fbbf24", editorString: "#86efac", editorNumber: "#fda4af", editorComment: "#74869a" };
      localStorage.setItem("sqlp.theme", "dark");
      localStorage.setItem("sqlp.themeStudio.v1", JSON.stringify({ version: 1, activeId: "custom-qatheme1", customThemes: [{ id: "custom-qatheme1", name: "QA custom", mode: "dark", builtIn: false, colors }] }));
    }
    else if (theme) { localStorage.setItem("sqlp.theme", "dark"); localStorage.setItem("sqlp.themeStudio.v1", JSON.stringify({ version: 1, activeId: theme, customThemes: [] })); }
  } catch { /* storage unavailable */ }
}

/** Wait for the app's own hydration marker (e2e/fixtures.ts does the same). */
export async function gotoReady(page, base, route, { timeout = 30000 } = {}) {
  const res = await page.goto(base + route, { waitUntil: "load", timeout });
  await page.waitForSelector("html[data-hydrated]", { timeout }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  return res;
}

/** Prerendered routes found in a dist directory (every index.html and *.html), as URL paths, sorted. */
export function routesFromDist(dist) {
  const out = [];
  const walk = (dir, rel) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) { if (name === "assets" || name === "brand") continue; walk(p, `${rel}/${name}`); continue; }
      if (!name.endsWith(".html") || name === "404.html") continue;
      out.push(name === "index.html" ? (rel || "/") : `${rel}/${name.slice(0, -5)}`);
    }
  };
  walk(resolve(dist), "");
  return [...new Set(out)].sort();
}

/** Keep every route of a small family; sample `n` (first, evenly spread, last) of a large one (> `limit` siblings). */
export function sampleRoutes(routes, { n = 3, limit = 6 } = {}) {
  const groups = new Map();
  for (const r of routes) { const parent = r.slice(0, r.lastIndexOf("/")) || "/"; (groups.get(parent) ?? groups.set(parent, []).get(parent)).push(r); }
  const keep = [];
  for (const [, list] of groups) {
    if (list.length <= limit) { keep.push(...list); continue; }
    for (let i = 0; i < n; i++) keep.push(list[Math.round((i * (list.length - 1)) / Math.max(1, n - 1))]);
  }
  return [...new Set(keep)].sort();
}

export const SAMPLE_ROUTES = [
  "/", "/dashboard", "/learn", "/questions", "/questions/q01-product-revenue", "/practice/python", "/practice/python/access-log-endpoint-stats",
  "/daily", "/daily/day/3", "/projects-lab", "/settings", "/query-visualizer", "/workspace", "/playground", "/career/planner", "/progress", "/etl-builder",
];

export function writeJson(file, data) { mkdirSync(dirname(resolve(file)), { recursive: true }); writeFileSync(resolve(file), JSON.stringify(data, null, 1)); }
export const round = (x, d = 1) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export { existsSync };
