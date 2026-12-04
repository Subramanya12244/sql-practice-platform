// Route sweep (Phase 4D QA). Loads every static prerendered route plus a sample of each large dynamic family and records, per route:
// HTTP status, console errors, page errors, failed or 4xx/5xx same-origin requests (missing assets), horizontal overflow (and the
// widest offenders), missing document title, empty <main>.
//   node scripts/qa/sweep.mjs --dist <dir> [--port 5526] [--viewport desktop|tablet|mobile] [--theme original-dark] [--reduced]
//        [--sample 3] [--limit 6] [--all] [--routes /a,/b] [--out sweep.json]
// Routes come from the dist directory (so new routes need no list). A family with more than --limit siblings in one folder is
// sampled (--sample entries); --all visits everything (1000+ pages, slow).
import { parseArgs, ensureServer, launch, newContext, gotoReady, routesFromDist, sampleRoutes, writeJson } from "./lib.mjs";

const { flag, has } = parseArgs();
const dist = flag("--dist");
const port = Number(flag("--port", "5526"));
const viewport = flag("--viewport", "desktop");
const theme = flag("--theme", "original-dark");
if (!dist && !flag("--url")) { console.error("need --dist <dir>"); process.exit(2); }

const all = flag("--routes") ? flag("--routes").split(",") : routesFromDist(dist);
const routes = flag("--routes") || has("--all") ? all : sampleRoutes(all, { n: Number(flag("--sample", "3")), limit: Number(flag("--limit", "6")) });
const server = await ensureServer({ dist, port, url: flag("--url") });
const browser = await launch();
const results = [];
// Known noise that is not a defect of the page: the static server has no Supabase, no analytics.
const IGNORE = [/supabase/i, /cloudflareinsights/i, /ERR_NAME_NOT_RESOLVED/, /Failed to load resource.*(supabase|cdn\.jsdelivr)/i];

try {
  const ctx = await newContext(browser, { viewport, theme, reduced: has("--reduced") });
  console.log(`[sweep] ${routes.length} of ${all.length} routes, ${viewport}, ${theme}`);
  for (const route of routes) {
    const page = await ctx.newPage();
    const errors = []; const failed = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e.message ?? e).slice(0, 220)));
    page.on("console", (m) => { if (m.type() === "error" && !IGNORE.some((r) => r.test(m.text()))) errors.push(m.text().slice(0, 220)); });
    page.on("requestfailed", (r) => { if (!IGNORE.some((x) => x.test(r.url()))) failed.push(`FAILED ${r.url().replace(server.base, "").slice(0, 110)} ${r.failure()?.errorText ?? ""}`); });
    page.on("response", (res) => { if (res.url().startsWith(server.base) && res.status() >= 400 && res.request().resourceType() !== "document") failed.push(`${res.status()} ${res.url().replace(server.base, "").slice(0, 110)}`); });
    let status = 0; let info = {};
    try {
      const res = await gotoReady(page, server.base, route);
      status = res?.status() ?? 0;
      await page.waitForTimeout(400);
      info = await page.evaluate(() => {
        const de = document.documentElement;
        const over = de.scrollWidth - window.innerWidth;
        const offenders = over > 1 ? [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.right > window.innerWidth + 1 && r.width > 0 && getComputedStyle(e).position !== "fixed"; }).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}.${String(e.className).split(" ")[0].slice(0, 30)} right=${Math.round(e.getBoundingClientRect().right)}`) : [];
        const main = document.querySelector("main");
        return { overflowX: over, offenders, title: document.title, mainChars: (main?.textContent ?? "").trim().length, hydrated: de.hasAttribute("data-hydrated"), themeId: de.getAttribute("data-df-theme-id"), cls: de.className };
      });
    } catch (e) { errors.push("navigation: " + String(e.message).slice(0, 160)); }
    await page.close();
    const r = { route, status, ...info, errors, failed };
    r.problems = [
      status !== 200 && `status ${status}`, errors.length && `${errors.length} console/page error(s)`, failed.length && `${failed.length} failed request(s)`,
      info.overflowX > 1 && `overflow ${info.overflowX}px`, !info.title && "no title", info.mainChars < 20 && "empty main", info.hydrated === false && "not hydrated",
    ].filter(Boolean);
    results.push(r);
    if (r.problems.length) console.log(`  ${route}: ${r.problems.join("; ")}${errors[0] ? "  | " + errors[0].slice(0, 100) : ""}`);
  }
  await ctx.close();
} finally { await browser.close(); server.stop(); }

const bad = results.filter((r) => r.problems.length);
console.log(`[sweep] ${results.length} routes, ${bad.length} with problems, ${results.filter((r) => r.status === 200).length} status 200`);
const out = flag("--out");
if (out) writeJson(out, { date: new Date().toISOString(), dist, viewport, theme, total: results.length, problems: bad.length, results });
