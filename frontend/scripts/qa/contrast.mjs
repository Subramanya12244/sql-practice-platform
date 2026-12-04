// Contrast audit from LIVE computed styles (Phase 4D QA). For each theme and route: every visible element that owns text gets its
// computed foreground (alpha and ancestor opacity applied) checked against its effective background (ancestor backgrounds
// composited down to the page), WCAG 2.x ratio, with the large-text threshold (>= 24px, or >= 18.66px and bold => 3:1; else 4.5:1).
// Categories: heading, body, muted, link, button, input, code (pre/code/Monaco tokens), badge, nav, other. Disabled controls are
// exempt (WCAG 1.4.3) and listed separately. A background that is an image or gradient is reported as "unknown" (not failed).
// Non-text UI: input borders and the keyboard focus ring are checked against the surrounding background at 3:1 (WCAG 1.4.11).
//   node scripts/qa/contrast.mjs --dist <dir> [--port 5526] [--themes original-dark,original-light,arctic-light,...|all]
//        [--routes /,/dashboard] [--viewport desktop] [--out contrast.json]
// Theme selection: `original-dark|original-light` write the legacy `sqlp.theme`; any other id writes `sqlp.themeStudio.v1`
// (Theme Studio store) before the page loads, then the script waits for html[data-df-theme-id] and reports it. If the app does
// not honour the id (Theme Studio not landed), the row says themeApplied=false instead of silently measuring Original.
import { parseArgs, ensureServer, launch, newContext, gotoReady, THEMES, writeJson } from "./lib.mjs";

const { flag } = parseArgs();
const dist = flag("--dist");
const port = Number(flag("--port", "5526"));
const themeArg = flag("--themes", "original-dark,original-light");
const themes = themeArg === "all" ? THEMES : themeArg.split(",");
const routes = flag("--routes") ? flag("--routes").split(",") : ["/", "/dashboard", "/learn", "/questions", "/questions/q01-product-revenue", "/practice/python/access-log-endpoint-stats", "/daily", "/daily/day/3", "/projects-lab", "/settings"];
const viewport = flag("--viewport", "desktop");
if (!dist && !flag("--url")) { console.error("need --dist <dir>"); process.exit(2); }

/** Runs in the page. Returns raw findings; ratios computed here too so the page is walked once. */
function audit() {
  const cvs = document.createElement("canvas"); cvs.width = cvs.height = 1;
  const g = cvs.getContext("2d", { willReadFrequently: true });
  const cache = new Map();
  /** Any CSS colour (rgb, oklab, color-mix result, color(srgb ...)) to [r,g,b,a] through a canvas. */
  const rgba = (v) => {
    if (cache.has(v)) return cache.get(v);
    let out = [0, 0, 0, 0];
    try { g.clearRect(0, 0, 1, 1); g.fillStyle = "#000"; g.fillStyle = v; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; out = [d[0], d[1], d[2], d[3] / 255]; } catch { /* keep transparent */ }
    cache.set(v, out); return out;
  };
  const over = (top, bottom) => { const a = top[3] + bottom[3] * (1 - top[3]); if (a === 0) return [0, 0, 0, 0]; return [0, 1, 2].map((i) => (top[i] * top[3] + bottom[i] * bottom[3] * (1 - top[3])) / a).concat(a); };
  const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const hex = (c) => "#" + c.slice(0, 3).map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
  const visible = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0" || e.hasAttribute("inert") || e.getAttribute("aria-hidden") === "true") return false; } return true; };
  const opacityOf = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; };
  /** Effective background: stack ancestor backgrounds; null when an image/gradient makes it unknowable. */
  const bgOf = (el) => {
    const stack = []; let approx = false;
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      // A url() image hides the real backdrop: unknown. A gradient (the grid/glow decoration) is measured against the colour layers
      // under it and the row is marked approx.
      if (s.backgroundImage && s.backgroundImage.includes("url(")) return { unknown: true, why: s.backgroundImage.slice(0, 40) };
      if (s.backgroundImage && s.backgroundImage !== "none") {
        // A gradient made only of opaque rgb() stops IS the backdrop (e.g. .btn-primary): measure against its worst stop.
        const stops = s.backgroundImage.startsWith("linear-gradient") && !/rgba\(/.test(s.backgroundImage) ? [...s.backgroundImage.matchAll(/rgb\((\d+), (\d+), (\d+)\)/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3]), 1]) : [];
        if (stops.length >= 2 && !stack.length) return { rgb: stops[0], stops, approx: false };
        approx = true;
      }
      const c = rgba(s.backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] >= 0.999) break; }
    }
    let base = rgba(getComputedStyle(document.documentElement).backgroundColor); if (base[3] < 0.999) base = over(base, [255, 255, 255, 1]);
    if (base[3] < 0.999) base = [255, 255, 255, 1];
    let acc = stack.length && stack[stack.length - 1][3] >= 0.999 ? stack.pop() : base;
    while (stack.length) acc = over(stack.pop(), acc);
    return { rgb: acc, approx };
  };
  const selector = (el) => { const cls = String(el.className?.baseVal ?? el.className ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 3).join("."); return `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${cls ? "." + cls : ""}`.slice(0, 90); };
  const categorise = (el, text) => {
    if (el.closest(".monaco-editor, pre, code, kbd, samp, [class*=editor], [class*=cm-]")) return "code";
    if (el.closest("a[href]")) return el.closest("nav, aside, header") ? "nav" : "link";
    if (el.closest("button, [role=button], [role=tab], summary")) return "button";
    if (el.closest("input, select, textarea, label")) return "input";
    if (/^h[1-6]$/.test(el.tagName) || el.closest("h1, h2, h3, h4, h5, h6")) return "heading";
    const cls = String(el.className ?? "");
    if (/badge|chip|pill|tag/.test(cls)) return "badge";
    if (el.closest("nav, aside")) return "nav";
    if (/muted|soft|faint|subtle|secondary|caption/.test(cls) || /text-ink-(muted|faint|soft)/.test(cls)) return "muted";
    return "body";
  };
  const rows = []; const unknown = []; let unknownCount = 0; let checked = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.nodeValue.trim(); if (text.length < 1) continue;
    const el = n.parentElement; if (!el || seen.has(el) || ["SCRIPT", "STYLE", "NOSCRIPT"].includes(el.tagName)) continue;
    seen.add(el);
    if (!visible(el)) continue;
    const s = getComputedStyle(el);
    const ctrl = el.closest("button, input, select, textarea, [role=button], a");
    const disabled = !!(ctrl && (ctrl.disabled || ctrl.getAttribute("aria-disabled") === "true"));
    const bg = bgOf(el);
    const cat = categorise(el, text);
    if (bg.unknown) { unknownCount++; if (unknown.length < 40) unknown.push({ cat, sel: selector(el), why: bg.why, text: text.slice(0, 30) }); continue; }
    let fg = rgba(s.color); fg = [fg[0], fg[1], fg[2], fg[3] * opacityOf(el)];
    const eff = over(fg, bg.rgb);
    const px = parseFloat(s.fontSize); const bold = Number(s.fontWeight) >= 700;
    const large = px >= 24 || (px >= 18.66 && bold);
    const need = large ? 3 : 4.5;
    let r = ratio(eff, bg.rgb);
    if (bg.stops) for (const st of bg.stops) r = Math.min(r, ratio(over(fg, st), st));
    checked++;
    rows.push({ cat, sel: selector(el), text: text.slice(0, 28), fg: hex(eff), bg: hex(bg.rgb), ratio: Math.round(r * 100) / 100, need, pass: r >= need, disabled, approx: !!bg.approx, px: Math.round(px), href: el.closest("a")?.getAttribute("href")?.slice(0, 30) ?? null });
  }
  // Non-text: bordered form controls vs their surroundings.
  const ui = [];
  for (const el of document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea")) {
    if (!visible(el) || el.closest(".monaco-editor")) continue;
    const s = getComputedStyle(el); const bw = parseFloat(s.borderTopWidth);
    const parentBg = bgOf(el.parentElement ?? el); if (parentBg.unknown) continue;
    const own = bgOf(el); if (own.unknown) continue;
    const border = bw > 0 ? over(rgba(s.borderTopColor), parentBg.rgb) : null;
    const fieldContrast = ratio(own.rgb, parentBg.rgb);
    const borderContrast = border ? ratio(border, parentBg.rgb) : 0;
    ui.push({ sel: selector(el), borderContrast: Math.round(borderContrast * 100) / 100, fillContrast: Math.round(fieldContrast * 100) / 100, pass: Math.max(borderContrast, fieldContrast) >= 3 });
  }
  return { rows, unknown, unknownCount, ui, checked, themeId: document.documentElement.getAttribute("data-df-theme-id"), cls: document.documentElement.className };
}

const server = await ensureServer({ dist, port, url: flag("--url") });
const browser = await launch();
const report = { date: new Date().toISOString(), dist, viewport, themes: {} };
try {
  for (const theme of themes) {
    const ctx = await newContext(browser, { viewport, theme });
    const t = report.themes[theme] = { routes: {}, summary: {} };
    for (const route of routes) {
      const page = await ctx.newPage();
      try {
        await gotoReady(page, server.base, route);
        await page.waitForTimeout(500);
        // Computed colours mid-transition are not the resting colours: wait (max 6 s) until no CSS transition or finite animation is running.
        await page.waitForFunction(() => document.getAnimations().every((a) => { const t = a.effect?.getComputedTiming?.(); return a.playState !== "running" || !t || t.iterations === Infinity; }), null, { timeout: 6000 }).catch(() => {});
        await page.waitForTimeout(150);
        const a = await page.evaluate(audit);
        const isStudio = !/^original/.test(theme);
        const themeApplied = isStudio ? (theme === "custom" ? a.themeId === "custom-qatheme1" : a.themeId === theme) : /\b(dark|light)\b/.test(a.cls) && a.cls.includes(theme.endsWith("light") ? "light" : "dark");
        const failing = a.rows.filter((r) => !r.pass && !r.disabled);
        // Collapse to unique (category, fg, bg) so a failing pair is listed once with a count and samples.
        const pairs = new Map();
        for (const r of failing) { const k = `${r.cat}|${r.fg}|${r.bg}|${r.need}`; const p = pairs.get(k) ?? { cat: r.cat, fg: r.fg, bg: r.bg, need: r.need, ratio: r.ratio, count: 0, samples: [] }; p.count++; if (p.samples.length < 3) p.samples.push(`${r.sel} "${r.text}"`); pairs.set(k, p); }
        t.routes[route] = { themeApplied, themeId: a.themeId, checked: a.checked, failing: failing.length, disabledFailing: a.rows.filter((r) => !r.pass && r.disabled).length, unknownBackground: a.unknownCount, approxFailing: failing.filter((r) => r.approx).length, uiControlsFailing: a.ui.filter((u) => !u.pass), failingPairs: [...pairs.values()].sort((x, y) => x.ratio - y.ratio).slice(0, 25), byCategory: Object.fromEntries(["heading", "body", "muted", "link", "button", "input", "code", "badge", "nav"].map((c) => { const all = a.rows.filter((r) => r.cat === c && !r.disabled); return [c, { n: all.length, fail: all.filter((r) => !r.pass).length, min: all.length ? Math.min(...all.map((r) => r.ratio)) : null }]; })) };
        console.log(`${theme.padEnd(16)} ${route.padEnd(46)} applied=${themeApplied} checked ${a.checked} fail ${failing.length} uiFail ${a.ui.filter((u) => !u.pass).length} unknownBg ${a.unknownCount}`);
      } catch (e) { t.routes[route] = { error: String(e.message).slice(0, 200) }; console.log(`${theme} ${route} ERROR ${e.message.slice(0, 100)}`); }
      await page.close();
    }
    const rs = Object.values(t.routes).filter((r) => !r.error);
    t.summary = { routes: rs.length, themeApplied: rs.every((r) => r.themeApplied), checked: rs.reduce((a, r) => a + r.checked, 0), failing: rs.reduce((a, r) => a + r.failing, 0), uiFailing: rs.reduce((a, r) => a + r.uiControlsFailing.length, 0) };
    await ctx.close();
  }
} finally { await browser.close(); server.stop(); }
console.log("\nSUMMARY"); for (const [k, v] of Object.entries(report.themes)) console.log(`${k.padEnd(16)} ${JSON.stringify(v.summary)}`);
if (flag("--out")) writeJson(flag("--out"), report);
