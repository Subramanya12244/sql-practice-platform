// Reduced-motion audit (Phase 4D QA). With `prefers-reduced-motion: reduce` emulated, per route:
//   1. no running animation: document.getAnimations() entries that are running or pending (infinite ones are the worst; finite ones
//      of <= 1 ms, the "instant" state, are ignored), after load and after a scripted scroll plus pointer sweep;
//   2. no transform changes: every element's computed transform is snapshotted, then the page is scrolled and the pointer moved over
//      cards/buttons; any element whose transform changed (tilt, parallax, lift, scroll-linked movement) is listed;
//   3. content visible: headings, paragraphs, links and buttons are not left at opacity 0 / visibility hidden / off-screen-translated
//      once the page has settled (nothing hidden waiting for a reveal that reduced motion disabled);
//   4. markers: <html data-df-motion>, data-df-profile, data-df-fx-* and --motion-scale are reported;
//   5. control run: the same route without the preference, so "zero" can be told apart from "this harness sees nothing".
//   node scripts/qa/reduced-motion.mjs --dist <dir> [--port 5526] [--routes ...] [--viewport desktop] [--theme original-dark] [--out f.json]
import { parseArgs, ensureServer, launch, newContext, gotoReady, writeJson } from "./lib.mjs";

const { flag } = parseArgs();
const dist = flag("--dist"); const port = Number(flag("--port", "5526"));
const profile = flag("--profile", null); // e.g. "reduced": no OS preference, the Motion Studio profile is the only signal
const viewport = flag("--viewport", "desktop"); const theme = flag("--theme", "original-dark");
const routes = flag("--routes") ? flag("--routes").split(",") : ["/", "/dashboard", "/learn", "/questions", "/questions/q01-product-revenue", "/practice/python/access-log-endpoint-stats", "/daily", "/daily/day/3", "/projects-lab", "/settings"];
if (!dist && !flag("--url")) { console.error("need --dist <dir>"); process.exit(2); }

const running = () => document.getAnimations().filter((a) => {
  if (a.playState !== "running" && a.playState !== "pending") return false;
  const t = a.effect?.getComputedTiming?.(); if (!t) return true;
  return !(Number.isFinite(t.endTime) && t.endTime <= 1);
}).map((a) => { const t = a.effect?.getComputedTiming?.(); const tgt = a.effect?.target; return { name: a.animationName || a.transitionProperty || "script", infinite: t?.iterations === Infinity, ms: Math.round(Number(t?.endTime) || 0), target: tgt ? `${tgt.tagName.toLowerCase()}.${String(tgt.className?.baseVal ?? tgt.className).split(" ")[0].slice(0, 28)}` : "?" }; });

const snapshot = () => {
  window.__els = window.__els ?? [...document.body.querySelectorAll("*")].slice(0, 4000);
  return window.__els.map((e) => (e.isConnected ? getComputedStyle(e).transform : "gone"));
};
const diffTransforms = () => {
  const now = window.__els.map((e) => (e.isConnected ? getComputedStyle(e).transform : "gone"));
  const before = window.__snap; const out = [];
  now.forEach((t, i) => { if (t !== before[i] && t !== "gone" && before[i] !== "gone") { const e = window.__els[i]; out.push(`${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(" ")[0].slice(0, 28)}: ${before[i]} -> ${t}`.slice(0, 140)); } });
  return out;
};
const hiddenContent = () => {
  const bad = [];
  for (const e of document.querySelectorAll("main h1, main h2, main h3, main p, main a, main button, main li")) {
    const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || !(e.textContent ?? "").trim()) continue;
    let o = 1; let hiddenBy = null;
    for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); o *= Number(s.opacity); if (s.visibility === "hidden" && !hiddenBy) hiddenBy = "visibility"; if (x.hasAttribute("hidden") && !hiddenBy) hiddenBy = "hidden attr"; }
    if (o < 0.3 || hiddenBy) { const probe = getComputedStyle(e); if (probe.display === "none" || e.closest("[disabled], [aria-disabled=true]")) continue; bad.push(`${e.tagName.toLowerCase()} "${(e.textContent ?? "").trim().slice(0, 24)}" opacity ${o.toFixed(2)}${hiddenBy ? " " + hiddenBy : ""}`); }
  }
  return bad.slice(0, 12);
};
const markers = () => { const d = document.documentElement; const o = {}; for (const a of d.attributes) if (a.name.startsWith("data-df-")) o[a.name] = a.value; o["--motion-scale"] = d.style.getPropertyValue("--motion-scale") || getComputedStyle(d).getPropertyValue("--motion-scale").trim() || null; return o; };

async function sweep(page, vp) {
  for (let y = 0; y < 8; y++) { await page.mouse.wheel(0, 320); await page.waitForTimeout(60); }
  for (let y = 0; y < 8; y++) { await page.mouse.wheel(0, -320); await page.waitForTimeout(40); }
  const cols = 5, rows = 5;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { await page.mouse.move(Math.round(((c + 0.5) / cols) * vp.width), Math.round(((r + 0.5) / rows) * vp.height), { steps: 3 }); await page.waitForTimeout(30); }
  await page.waitForTimeout(400);
}

const server = await ensureServer({ dist, port, url: flag("--url") });
const browser = await launch();
const report = { date: new Date().toISOString(), dist, viewport, theme, routes: {} };
const vp = viewport === "mobile" ? { width: 390, height: 844 } : viewport === "tablet" ? { width: 820, height: 1180 } : { width: 1440, height: 900 };
try {
  for (const route of routes) {
    const row = { problems: [] };
    for (const mode of ["reduce", "control"]) {
      const prof = profile && mode === "reduce" ? { version: 1, profile, speed: "normal", customised: false, effects: { scrollReveal: false, parallax: false, hover: false, pageTransitions: false, animatedBackgrounds: false, tilt: false, scrollStory: false, cursorEffects: false } } : null;
      const ctx = await newContext(browser, { viewport, theme, reduced: !profile && mode === "reduce", extraInit: prof ? `try { if (!sessionStorage.getItem("__qa_mot")) { sessionStorage.setItem("__qa_mot", "1"); localStorage.setItem("sqlp.motionStudio.v1", ${JSON.stringify(JSON.stringify(prof))}); } } catch (e) {}` : undefined });
      const page = await ctx.newPage();
      try {
        await gotoReady(page, server.base, route);
        await page.waitForTimeout(1200);
        const loadAnims = await page.evaluate(running);
        await page.evaluate(snapshot).then((s) => page.evaluate((x) => { window.__snap = x; }, s));
        await sweep(page, vp);
        const afterAnims = await page.evaluate(running);
        const moved = await page.evaluate(diffTransforms);
        await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
        const hidden = await page.evaluate(hiddenContent);
        const mk = await page.evaluate(markers);
        row[mode] = { runningAfterLoad: loadAnims.length, infiniteAfterLoad: loadAnims.filter((a) => a.infinite).length, runningAfterSweep: afterAnims.length, samples: [...loadAnims, ...afterAnims].slice(0, 6), transformsChanged: moved.length, transformSamples: moved.slice(0, 6), hiddenContent: hidden, markers: mk };
      } catch (e) { row[mode] = { error: String(e.message).slice(0, 160) }; }
      await ctx.close();
    }
    const r = row.reduce;
    if (r && !r.error) {
      if (r.runningAfterLoad) row.problems.push(`${r.runningAfterLoad} animation(s) running after load: ${r.samples.slice(0, 3).map((a) => `${a.name}@${a.target}`).join(", ")}`);
      if (r.runningAfterSweep) row.problems.push(`${r.runningAfterSweep} animation(s) running after scroll/hover sweep`);
      if (r.transformsChanged) row.problems.push(`${r.transformsChanged} element transform(s) changed: ${r.transformSamples.slice(0, 2).join(" | ")}`);
      if (r.hiddenContent.length) row.problems.push(`content not visible: ${r.hiddenContent.slice(0, 3).join("; ")}`);
    } else row.problems.push("script error: " + (r?.error ?? "no result"));
    report.routes[route] = row;
    console.log(`${route.padEnd(46)} ${row.problems.length ? "PROBLEMS" : "ok"}  reduce: anims ${r?.runningAfterLoad ?? "-"}/${r?.runningAfterSweep ?? "-"} transforms ${r?.transformsChanged ?? "-"} | control: anims ${row.control?.runningAfterLoad ?? "-"}/${row.control?.runningAfterSweep ?? "-"} transforms ${row.control?.transformsChanged ?? "-"}`);
    for (const p of row.problems) console.log("    - " + p);
  }
} finally { await browser.close(); server.stop(); }
if (flag("--out")) writeJson(flag("--out"), report);
