// QA performance script (Phase 4D, agent F). One command measures any built dist, so baseline and "after" use identical code.
//   node scripts/qa/perf.mjs --dist <abs dist dir> [--port 5526] [--runs 5] [--profiles desktop,mobile] [--routes /,/dashboard]
//        [--reduced] [--label name] [--out result.json] [--url http://host:port] [--seed-onboarding]
//   PAIRED (use this for baseline vs after on a shared or battery-powered machine):
//        node scripts/qa/perf.mjs --dist <A> --label A --dist-b <B> --label-b B [--port 5526 --port-b 5527] --out both.json
//        Runs alternate A, B, A, B for every route/profile, so load and power-state drift hits both equally, and prints the B/A ratio.
// Every route/profile row records the power state (Low Power Mode, battery) and the load average when it ran: a row with
// lowPowerMode true is capped near 30 fps and slower, and must not be compared with a row measured with it off.
// Per route and profile, `runs` cold loads (fresh browser context, service workers blocked) and the MEDIAN and RANGE of:
//   entryJs / entryCss raw and gzip bytes read from the dist files the route's HTML references (script, stylesheet, modulepreload),
//   requests (all, with transferred JS/CSS/other split), jsLoaded raw and gzip (every JS file actually fetched during the load),
//   LCP, FCP, CLS (layout shifts without recent input), long-task count and total ms, TBT (long-task excess over 50 ms after FCP),
//   DOM node count, JS heap used after load (CDP Performance.getMetrics after a forced GC), and the frame-interval p50/p95/max
//   of a scripted hover sweep plus scroll sweep (rAF timestamps; the sweep is the one in scripts/measure-motion.mjs).
// Profiles: desktop 1440x900 unthrottled; mobile 390x844 dsf 3 touch with CPU slowed 4x (the low-power proxy). Network is
// localhost, so LCP reflects parse and execute cost. Compare medians measured on the same machine in the same session.
// The static server (scripts/serve-dist.mjs) does not compress: gzip sizes are computed here with zlib level 6 (close to
// Cloudflare's), and are the number to compare.
import { chromium } from "playwright-core";
import { spawn, execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import os from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const has = (n) => args.includes(n);

export const DEFAULT_ROUTES = [
  "/", "/dashboard", "/questions", "/questions/q01-product-revenue", "/practice/python/access-log-endpoint-stats",
  "/daily", "/daily/day/3", "/projects-lab", "/settings",
];
const routes = flag("--routes", DEFAULT_ROUTES.join(",")).split(",").filter(Boolean);
const profileNames = flag("--profiles", "desktop,mobile").split(",").filter(Boolean);
const runs = Math.max(1, Number(flag("--runs", "5")));
const port = Number(flag("--port", "5526"));
const dist = flag("--dist") ? resolve(flag("--dist")) : "";
const reduced = has("--reduced");
const label = flag("--label", "run");
const outFile = flag("--out", "");
const distB = flag("--dist-b") ? resolve(flag("--dist-b")) : "";
const labelB = flag("--label-b", "B");
const portB = Number(flag("--port-b", String(port + 1)));
const existingUrl = flag("--url", "");
const seedOnboarding = has("--seed-onboarding");
// --seed-ls '{"sqlp.motionStudio.v1":"{...}"}' writes localStorage keys before the first script (e.g. a motion profile or theme).
const seedLs = flag("--seed-ls") ? JSON.parse(flag("--seed-ls")) : null;
if (!dist && !existingUrl) { console.error("need --dist <dir> (or --url)"); process.exit(2); }

const PROFILES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, cpu: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, cpu: 4 },
};

const nums = (xs) => xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
const median = (xs) => { const s = nums(xs); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (xs, p) => { const s = nums(xs); return s.length ? s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] : null; };
const round = (x, d = 1) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
const range = (xs, d = 1) => { const s = nums(xs); return s.length ? [round(s[0], d), round(s[s.length - 1], d)] : null; };
const stat = (xs, d = 1) => ({ median: round(median(xs), d), range: range(xs, d) });

function powerState() {
  if (process.platform !== "darwin") return {};
  try {
    const low = /lowpowermode\s+1/.test(execFileSync("pmset", ["-g"], { encoding: "utf8" }));
    const batt = execFileSync("pmset", ["-g", "batt"], { encoding: "utf8" });
    return { lowPowerMode: low, onBattery: /Battery Power/.test(batt), battery: (/(\d+)%/.exec(batt) ?? [])[1] ?? null };
  } catch { return {}; }
}

/** Entry assets a route's prerendered HTML references, with raw and gzip size from the dist directory. */
function entryAssetsIn(dist, route) {
  if (!dist) return null;
  const cands = route === "/" ? ["index.html"] : [`${route.slice(1)}/index.html`, `${route.slice(1)}.html`];
  const file = cands.map((c) => join(dist, c)).find((p) => existsSync(p));
  if (!file) return { missing: true };
  const html = readFileSync(file, "utf8");
  const refs = { js: [], css: [], preload: [] };
  for (const m of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) refs.js.push(m[1]);
  for (const m of html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)) refs.css.push(m[1]);
  for (const m of html.matchAll(/<link[^>]*rel="modulepreload"[^>]*href="([^"]+)"/g)) refs.preload.push(m[1]);
  const size = (list) => {
    let raw = 0, gz = 0;
    for (const u of list) { const p = join(dist, u.split("?")[0]); if (existsSync(p)) { const b = readFileSync(p); raw += b.length; gz += gzipSync(b, { level: 6 }).length; } }
    return { files: list.length, raw, gzip: gz };
  };
  return { html: file.replace(dist, ""), htmlBytes: readFileSync(file).length, entryJs: size(refs.js), entryCss: size(refs.css), preloadJs: size(refs.preload), names: refs };
}

const INIT = () => {
  const m = { lcp: 0, cls: 0, fcp: 0, longtasks: [] };
  window.__m = m;
  const obs = (type, cb) => { try { new PerformanceObserver((l) => l.getEntries().forEach(cb)).observe({ type, buffered: true }); } catch { /* unsupported */ } };
  obs("largest-contentful-paint", (e) => { m.lcp = e.startTime; });
  obs("layout-shift", (e) => { if (!e.hadRecentInput) m.cls += e.value; });
  obs("longtask", (e) => { m.longtasks.push({ start: e.startTime, duration: e.duration }); });
  obs("paint", (e) => { if (e.name === "first-contentful-paint") m.fcp = e.startTime; });
};
const START_FRAMES = () => {
  const frames = []; let last = 0; let on = true;
  const tick = (t) => { if (last) frames.push(t - last); last = t; if (on) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  window.__stopFrames = () => { on = false; return frames; };
};

async function hoverAndScroll(page, vp) {
  await page.evaluate(START_FRAMES);
  const cols = 6, rows = 6;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const cc = r % 2 ? cols - 1 - c : c;
    await page.mouse.move(Math.round(((cc + 0.5) / cols) * vp.width), Math.round(((r + 0.5) / rows) * vp.height), { steps: 2 });
    await page.waitForTimeout(25);
  }
  await page.mouse.move(vp.width / 2, vp.height / 2);
  for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, 260); await page.waitForTimeout(60); }
  await page.waitForTimeout(150);
  for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, -260); await page.waitForTimeout(60); }
  await page.waitForTimeout(150);
  return page.evaluate(() => window.__stopFrames());
}

async function measure(browser, base, route, profileName) {
  const p = PROFILES[profileName];
  const context = await browser.newContext({
    viewport: p.viewport, deviceScaleFactor: p.deviceScaleFactor, isMobile: p.isMobile, hasTouch: p.hasTouch,
    serviceWorkers: "block", reducedMotion: reduced ? "reduce" : "no-preference", colorScheme: "dark",
  });
  if (seedOnboarding) await context.addInitScript(() => { try { localStorage.setItem("df.help.v1", JSON.stringify({ version: 1, onboarding: "skipped", tours: {} })); } catch { /* */ } });
  if (seedLs) await context.addInitScript((kv) => { try { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); } catch { /* */ } }, seedLs);
  const page = await context.newPage();
  await page.bringToFront();
  await page.addInitScript(INIT);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message ?? e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  const files = []; const failed = []; const pending = [];
  page.on("requestfailed", (r) => failed.push(r.url().replace(base, "").slice(0, 120)));
  page.on("response", (res) => {
    const url = res.url();
    if (!url.startsWith(base)) { files.push({ kind: "external", url: url.slice(0, 100), raw: 0, gzip: 0 }); return; }
    if (res.status() >= 400) failed.push(`${res.status()} ${url.replace(base, "").slice(0, 100)}`);
    const kind = /\.m?js(\?|$)/.test(url) ? "js" : /\.css(\?|$)/.test(url) ? "css" : /\.(woff2?|ttf)(\?|$)/.test(url) ? "font" : "other";
    pending.push((async () => {
      try { const body = await res.body(); files.push({ kind, url: url.replace(base, ""), raw: body.length, gzip: kind === "js" || kind === "css" ? gzipSync(body, { level: 6 }).length : body.length }); }
      catch { files.push({ kind, url: url.replace(base, ""), raw: 0, gzip: 0 }); }
    })());
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable").catch(() => {});
  if (p.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: p.cpu });
  await page.goto(base + route, { waitUntil: "load" });
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const snap = await page.evaluate(() => ({
    ...window.__m, overflowX: document.documentElement.scrollWidth - window.innerWidth,
    nodes: document.getElementsByTagName("*").length,
  }));
  await cdp.send("HeapProfiler.collectGarbage").catch(() => {});
  const metrics = await cdp.send("Performance.getMetrics").catch(() => ({ metrics: [] }));
  const heap = (metrics.metrics.find((m) => m.name === "JSHeapUsedSize") ?? {}).value ?? null;
  const tbt = snap.longtasks.filter((t) => t.start + t.duration > snap.fcp).reduce((a, t) => a + Math.max(0, t.duration - 50), 0);
  const frames = await hoverAndScroll(page, p.viewport);
  const after = await page.evaluate(() => window.__m.cls);
  await Promise.all(pending);
  await context.close();
  const sum = (k, f) => files.filter((x) => x.kind === k).reduce((a, x) => a + x[f], 0);
  return {
    lcp: snap.lcp, fcp: snap.fcp, cls: snap.cls, clsAfterSweep: after, tbt,
    longTasks: snap.longtasks.length, longTaskMs: snap.longtasks.reduce((a, t) => a + t.duration, 0),
    requests: files.length, jsRequests: files.filter((x) => x.kind === "js").length,
    jsLoadedRaw: sum("js", "raw"), jsLoadedGzip: sum("js", "gzip"), cssLoadedRaw: sum("css", "raw"), cssLoadedGzip: sum("css", "gzip"),
    fontFiles: files.filter((x) => x.kind === "font").length, externalRequests: files.filter((x) => x.kind === "external").length,
    nodes: snap.nodes, heapBytes: heap,
    frameP50: pct(frames, 0.5), frameP95: pct(frames, 0.95), frameMax: Math.max(0, ...frames), dropped: frames.filter((f) => f > 25).length, frameCount: frames.length,
    overflowX: snap.overflowX, errors: errors.slice(0, 3), failedReqs: failed.slice(0, 5),
  };
}


const serveScript = join(here, "..", "serve-dist.mjs");
const children = [];
async function startServer(d, p) {
  const b = `http://127.0.0.1:${p}`;
  let up = false;
  try { up = (await fetch(b + "/")).ok; } catch { /* not running */ }
  if (up) console.warn(`port ${p} already answers: reusing it (make sure it serves ${d})`);
  else children.push(spawn(process.execPath, [serveScript, d, "--port", String(p)], { stdio: "ignore" }));
  for (let i = 0; i < 50; i++) { try { if ((await fetch(b + "/")).ok) break; } catch { /* */ } await new Promise((r) => setTimeout(r, 200)); }
  return b;
}
const targets = [];
if (existingUrl) targets.push({ name: label, dist: "", base: existingUrl });
else {
  targets.push({ name: label, dist, base: await startServer(dist, port) });
  if (distB) targets.push({ name: labelB, dist: distB, base: await startServer(distB, portB) });
}
const stop = () => { for (const c of children) { try { c.kill("SIGTERM"); } catch { /* */ } } };
process.on("SIGINT", () => { stop(); process.exit(130); });

const browser = await chromium.launch({ channel: "chrome" });
const machine = { ...powerState(), cpus: os.cpus().length, model: os.cpus()[0]?.model, loadAvgAtStart: os.loadavg().map((x) => round(x, 2)), chrome: browser.version() };
const results = targets.map((t) => ({ label: t.name, date: new Date().toISOString(), reducedMotion: reduced, runs, dist: t.dist || t.base, seedOnboarding, machine, routes: {} }));
console.log(`machine ${JSON.stringify(machine)}`);
if (machine.lowPowerMode) console.warn("WARNING: Low Power Mode is ON (about 30 fps cap, slower CPU). Numbers are only comparable with other runs made in the same state; prefer --dist-b paired runs.");

const summarise = (samples, power, loadStart) => {
  const ok = samples.filter((s) => !s.failed);
  const col = (k) => ok.map((s) => s[k]);
  return {
    samples: ok.length, power, loadAvgStart: loadStart, loadAvgEnd: os.loadavg().map((x) => round(x, 2)),
    lcp: stat(ok.filter((s) => s.lcp > 0).map((s) => s.lcp)), lcpMissing: ok.filter((s) => !(s.lcp > 0)).length,
    fcp: stat(col("fcp")), cls: stat(col("cls"), 4), clsAfterSweep: stat(col("clsAfterSweep"), 4),
    tbt: stat(col("tbt")), longTasks: stat(col("longTasks"), 0), longTaskMs: stat(col("longTaskMs")),
    requests: stat(col("requests"), 0), jsRequests: stat(col("jsRequests"), 0), externalRequests: stat(col("externalRequests"), 0), fontFiles: stat(col("fontFiles"), 0),
    jsLoadedRawKB: stat(col("jsLoadedRaw").map((x) => x / 1024), 0), jsLoadedGzipKB: stat(col("jsLoadedGzip").map((x) => x / 1024), 0),
    cssLoadedGzipKB: stat(col("cssLoadedGzip").map((x) => x / 1024), 1),
    nodes: stat(col("nodes"), 0), heapMB: stat(col("heapBytes").map((x) => x / 1048576), 1),
    frameP50: stat(col("frameP50")), frameP95: stat(col("frameP95")), frameMax: stat(col("frameMax"), 0), dropped: stat(col("dropped"), 0),
    overflowX: Math.max(0, ...col("overflowX")), errors: [...new Set(ok.flatMap((s) => s.errors))].slice(0, 3),
    failedRequests: [...new Set(ok.flatMap((s) => s.failedReqs))].slice(0, 5), failedRuns: samples.filter((s) => s.failed).map((s) => s.failed),
    raw: ok,
  };
};
const line = (prof, route, tag, r) => `${prof.padEnd(7)} ${route.padEnd(44)} ${tag.padEnd(8)} LCP ${r.lcp.median} [${r.lcp.range}] CLS ${r.cls.median} TBT ${r.tbt.median} req ${r.requests.median} JS ${r.jsLoadedGzipKB.median}KB gz nodes ${r.nodes.median} heap ${r.heapMB.median}MB frame p95 ${r.frameP95.median}${r.power.lowPowerMode ? " LPM" : ""}${r.errors.length ? " ERR " + r.errors[0] : ""}`;
try {
  for (const route of routes) {
    for (const t of results) t.routes[route] = { entry: null };
    targets.forEach((tg, i) => { results[i].routes[route].entry = (() => { return entryAssetsIn(tg.dist, route); })(); });
    for (const prof of profileNames) {
      const samples = targets.map(() => []);
      const power = powerState(); const loadStart = os.loadavg().map((x) => round(x, 2));
      for (let i = 0; i < runs; i++) {
        for (let ti = 0; ti < targets.length; ti++) {
          let s = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            try { s = await measure(browser, targets[ti].base, route, prof); s.lcpTries = attempt + 1; } catch (e) { s = { failed: String(e?.stack ?? e).slice(0, 300) }; break; }
            if (s.lcp > 0) break;
          }
          samples[ti].push(s);
        }
      }
      const powerEnd = powerState();
      const rows = targets.map((tg, ti) => { const r = summarise(samples[ti], { ...power, endLowPowerMode: powerEnd.lowPowerMode, endBattery: powerEnd.battery }, loadStart); results[ti].routes[route][prof] = r; console.log(line(prof, route, tg.name, r)); return r; });
      if (rows.length === 2) {
        const ratio = (a, b) => (a && b ? round(b / a, 2) : null);
        results[0].routes[route][prof].vs = { against: targets[1].name, lcpRatio: ratio(rows[0].lcp.median, rows[1].lcp.median), tbtDeltaMs: round(rows[1].tbt.median - rows[0].tbt.median), jsGzipRatio: ratio(rows[0].jsLoadedGzipKB.median, rows[1].jsLoadedGzipKB.median), nodesRatio: ratio(rows[0].nodes.median, rows[1].nodes.median), heapRatio: ratio(rows[0].heapMB.median, rows[1].heapMB.median), frameP95Delta: round(rows[1].frameP95.median - rows[0].frameP95.median) };
        console.log(`        ratio ${targets[1].name}/${targets[0].name}: ${JSON.stringify(results[0].routes[route][prof].vs)}`);
      }
    }
  }
} finally {
  await browser.close();
  stop();
  if (outFile) writeFileSync(resolve(outFile), JSON.stringify(results.length === 1 ? results[0] : { paired: true, a: results[0], b: results[1] }, null, 1));
}
