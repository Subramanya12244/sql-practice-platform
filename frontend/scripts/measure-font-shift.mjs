// Layout shift caused by the web-font swap (Phase 4B). Loads each route cold, once with the fonts served at once and once with every
// .woff2 held back DELAY ms so the page paints in the size-adjusted fallback first, then records CLS (shifts without recent input).
//   node scripts/measure-font-shift.mjs --url http://127.0.0.1:5511 [--delay 1500] [--routes /,/dashboard]
// Needs a server that is already running (node scripts/serve-dist.mjs <dir> --port 5511). Compare the two rows: a swap that moves
// nothing leaves them equal. Shifts that appear in both rows come from hydration or data, not from fonts.
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const base = flag("--url", "http://127.0.0.1:5511");
const delay = Number(flag("--delay", "1500"));
const routes = flag("--routes", "/,/dashboard,/questions,/learn,/daily,/practice/python/chunk-generator,/settings,/projects-lab").split(",");

const browser = await chromium.launch({ channel: "chrome" });
for (const [label, hold] of [["fonts at once", 0], [`fonts held ${delay} ms`, delay]]) {
  for (const [vw, vh, mobile] of [[1440, 900, false], [390, 844, true]]) {
    const row = [];
    for (const r of routes) {
      const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block", colorScheme: "dark", reducedMotion: "reduce" });
      await ctx.addInitScript(() => {
        try { localStorage.setItem("df.help.v1", JSON.stringify({ version: 1, tours: {}, onboarding: "skipped" })); } catch { /* storage blocked */ }
        window.__cls = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
      });
      if (hold) await ctx.route(/\.woff2$/, async (route) => { await new Promise((res) => setTimeout(res, hold)); route.continue(); });
      const page = await ctx.newPage();
      await page.goto(base + r, { waitUntil: "load" });
      await page.waitForTimeout(hold + 1800);
      row.push(`${r}=${(await page.evaluate(() => window.__cls)).toFixed(4)}`);
      await ctx.close();
    }
    console.log(`${label} @${vw}: ${row.join("  ")}`);
  }
}
await browser.close();
