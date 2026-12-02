// Per-route performance and motion measurements for the production site (Phase 4 baseline and re-runs).
//   node scripts/measure-motion.mjs [--dist dist-site] [--port 5411] [--runs 3] [--out result.json]
//        [--profiles desktop,mobile] [--routes /,/dashboard] [--reduced] [--gsap-pattern "3\\.15\\.1"] [--label name]
// What it does: serves --dist with scripts/serve-dist.mjs (or use --url http://host:port for a server that is already running),
// then for each route and profile loads the page cold (fresh browser context, service workers blocked) --runs times and records
//   LCP, CLS (layout shifts without recent input), long tasks and TBT (sum of long-task time over 50 ms from first contentful
//   paint to the end of the window), JS requested (raw bytes and gzip-estimated bytes: the static server does not compress),
//   whether a GSAP chunk was requested, and a frame-time sample from a scripted mouse-hover sweep followed by a scroll sweep.
// Profiles: desktop 1440x900 unthrottled; mobile 390x844, device scale 3, touch, CPU slowed 4x (network not throttled: it is
// localhost, so LCP and transfer reflect parse and execute cost, not the network).
// The numbers depend on the machine and what else is running; re-run before and after on the same machine and compare medians.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import os from "node:os";
import { execFileSync } from "node:child_process";

/** macOS only: Low Power Mode and battery caps frame rate to 30 Hz and slows pages 5x or more; such a run is not comparable. */
function powerState() {
  if (process.platform !== "darwin") return {};
  try {
    const low = /lowpowermode\s+1/.test(execFileSync("pmset", ["-g"], { encoding: "utf8" }));
    const batt = execFileSync("pmset", ["-g", "batt"], { encoding: "utf8" });
    return { lowPowerMode: low, onBattery: /Battery Power/.test(batt), battery: (/(\d+)%/.exec(batt) ?? [])[1] ?? null };
  } catch { return {}; }
}

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const has = (name) => args.includes(name);

const DEFAULT_ROUTES = ["/", "/dashboard", "/questions", "/questions/q01-product-revenue", "/practice/python/chunk-generator", "/daily", "/projects"];
const routes = flag("--routes", DEFAULT_ROUTES.join(",")).split(",").filter(Boolean);
const profileNames = flag("--profiles", "desktop,mobile").split(",").filter(Boolean);
const runs = Math.max(1, Number(flag("--runs", "3")));
const port = Number(flag("--port", "5411"));
const dist = resolve(flag("--dist", join(here, "..", "dist-site")));
const reduced = has("--reduced");
const gsapPattern = new RegExp(flag("--gsap-pattern", "ScrollTrigger[\\s\\S]{0,4000}3\\.15\\.1|3\\.15\\.1[\\s\\S]{0,4000}ScrollTrigger"));
const label = flag("--label", "run");
const outFile = flag("--out", "");
const existingUrl = flag("--url", "");

const PROFILES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, cpu: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, cpu: 4 },
};

const median = (xs) => { const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] : null; };
const round = (x, d = 1) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);

// Runs inside every page before its scripts: collect LCP, CLS, long tasks, first contentful paint.
const INIT = () => {
  const m = { lcp: 0, cls: 0, fcp: 0, longtasks: [], frames: null };
  window.__m = m;
  const obs = (type, cb) => { try { new PerformanceObserver((l) => l.getEntries().forEach(cb)).observe({ type, buffered: true }); } catch { /* unsupported */ } };
  obs("largest-contentful-paint", (e) => { m.lcp = e.startTime; });
  obs("layout-shift", (e) => { if (!e.hadRecentInput) m.cls += e.value; });
  obs("longtask", (e) => { m.longtasks.push({ start: e.startTime, duration: e.duration }); });
  obs("paint", (e) => { if (e.name === "first-contentful-paint") m.fcp = e.startTime; });
};

// Frame-time recorder: rAF timestamps while a scripted sweep runs; the sweep itself is driven from Node.
const START_FRAMES = () => {
  const frames = [];
  let last = 0;
  let on = true;
  const tick = (t) => { if (last) frames.push(t - last); last = t; if (on) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  window.__stopFrames = () => { on = false; return frames; };
};

async function hoverAndScroll(page, vp) {
  // Hover: a zigzag across the viewport, 36 mouse moves, ~25 ms apart, so hover states on cards, buttons and links fire.
  await page.evaluate(START_FRAMES);
  const cols = 6, rows = 6;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cc = r % 2 ? cols - 1 - c : c;
      await page.mouse.move(Math.round(((cc + 0.5) / cols) * vp.width), Math.round(((r + 0.5) / rows) * vp.height), { steps: 2 });
      await page.waitForTimeout(25);
    }
  }
  // Scroll: wheel steps of 260 px down for up to 10 steps (stops at the bottom), 60 ms apart, then back up.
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
  const page = await context.newPage();
  await page.bringToFront();
  await page.addInitScript(INIT);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message ?? e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  const scripts = [];
  let gsapRequested = false;
  const pending = [];
  page.on("response", (res) => {
    const url = res.url();
    if (!/\.m?js(\?|$)/.test(url)) return;
    pending.push((async () => {
      try {
        const body = await res.body();
        scripts.push({ url: url.replace(base, ""), raw: body.length, gzip: gzipSync(body).length });
        if (gsapPattern.test(body.toString("latin1"))) gsapRequested = true;
      } catch { /* a response that was cancelled */ }
    })());
  });
  if (p.cpu > 1) { const cdp = await context.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: p.cpu }); }

  const t0 = Date.now();
  await page.goto(base + route, { waitUntil: "load" });
  // Let hydration, lazy chunks and late layout settle: network idle (best effort) then a fixed window.
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const loadMs = Date.now() - t0;
  const snap = await page.evaluate(() => ({ ...window.__m, now: performance.now(), overflowX: document.documentElement.scrollWidth - window.innerWidth }));
  // Long tasks and TBT are counted up to here (before the interaction sweep).
  const tbt = snap.longtasks.filter((t) => t.start + t.duration > snap.fcp).reduce((a, t) => a + Math.max(0, t.duration - 50), 0);
  const frames = await hoverAndScroll(page, p.viewport);
  const after = await page.evaluate(() => ({ cls: window.__m.cls, long: window.__m.longtasks }));
  await Promise.all(pending);
  await context.close();
  const dropped = frames.filter((f) => f > 25).length;
  return {
    lcp: snap.lcp, cls: snap.cls, clsAfterSweep: after.cls, fcp: snap.fcp, tbt,
    longTasks: snap.longtasks.length, longTaskMs: snap.longtasks.reduce((a, t) => a + t.duration, 0),
    jsRawBytes: scripts.reduce((a, s) => a + s.raw, 0), jsGzipBytes: scripts.reduce((a, s) => a + s.gzip, 0), jsRequests: scripts.length,
    gsapRequested, frameCount: frames.length, frameP50: pct(frames, 0.5), frameP95: pct(frames, 0.95), frameMax: Math.max(0, ...frames),
    dropped, loadMs, overflowX: snap.overflowX, errors: errors.slice(0, 3),
  };
}

let server = null;
let base = existingUrl;
if (!base) {
  server = spawn(process.execPath, [join(here, "serve-dist.mjs"), dist, "--port", String(port)], { stdio: "ignore" });
  base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(base + "/")).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
}
const stop = () => { try { server?.kill("SIGTERM"); } catch { /* already gone */ } };
process.on("SIGINT", () => { stop(); process.exit(130); });

const browser = await chromium.launch({ channel: "chrome" });
if (powerState().lowPowerMode) console.warn("WARNING: macOS Low Power Mode is on. Chrome is capped near 30 fps and pages load several times slower. Turn it off (and plug in) before measuring.");
const result = {
  label, date: new Date().toISOString(), reducedMotion: reduced, runs, dist: existingUrl ? existingUrl : dist,
  machine: { ...powerState(), cpus: os.cpus().length, model: os.cpus()[0]?.model, loadAvgAtStart: os.loadavg().map((x) => round(x, 2)), chrome: browser.version() },
  routes: {},
};
try {
  for (const route of routes) {
    result.routes[route] = {};
    for (const prof of profileNames) {
      const samples = [];
      for (let i = 0; i < runs; i++) {
        // Chrome sometimes reports no LCP entry for a page in an automated context; load again (up to 3 tries) instead of recording 0.
        let sample = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try { sample = await measure(browser, base, route, prof); sample.lcpTries = attempt + 1; } catch (e) { sample = { failed: String(e.message).slice(0, 200) }; break; }
          if (sample.lcp > 0) break;
        }
        samples.push(sample);
      }
      const ok = samples.filter((s) => !s.failed);
      const lcpMissing = ok.filter((s) => !(s.lcp > 0)).length;
      const col = (k) => ok.map((s) => s[k]);
      result.routes[route][prof] = {
        samples: ok.length,
        lcp: round(median(ok.filter((s) => s.lcp > 0).map((s) => s.lcp))), lcpMissing, cls: round(median(col("cls")), 4), clsAfterSweep: round(median(col("clsAfterSweep")), 4),
        fcp: round(median(col("fcp"))), tbt: round(median(col("tbt"))), longTasks: median(col("longTasks")), longTaskMs: round(median(col("longTaskMs"))),
        jsRawKB: round(median(col("jsRawBytes")) / 1024, 0), jsGzipKB: round(median(col("jsGzipBytes")) / 1024, 0), jsRequests: median(col("jsRequests")),
        gsapRequested: ok.some((s) => s.gsapRequested),
        frameP50: round(median(col("frameP50")), 1), frameP95: round(median(col("frameP95")), 1), frameP95Max: round(Math.max(0, ...col("frameP95")), 1),
        frameMax: round(median(col("frameMax"))), dropped: median(col("dropped")), frameCount: median(col("frameCount")),
        overflowX: Math.max(0, ...col("overflowX")), errors: [...new Set(ok.flatMap((s) => s.errors))].slice(0, 3),
        failed: samples.filter((s) => s.failed).map((s) => s.failed),
        raw: ok,
      };
      const r = result.routes[route][prof];
      console.log(`${prof.padEnd(7)} ${route.padEnd(36)} LCP ${r.lcp} CLS ${r.cls} TBT ${r.tbt} JS ${r.jsRawKB}KB (gz ${r.jsGzipKB}KB) frame p95 ${r.frameP95} dropped ${r.dropped} gsap ${r.gsapRequested}${r.errors.length ? " ERR " + r.errors[0] : ""}`);
    }
  }
} finally {
  await browser.close();
  stop();
}
if (outFile) writeFileSync(resolve(outFile), JSON.stringify(result, null, 1));
