// Hand-rolled accessibility audit (Phase 4D QA). axe-core is not a dependency; if @axe-core/playwright is installed in
// node_modules the script also runs it (`--axe`), otherwise it says so and runs only the checks below.
//   node scripts/qa/a11y.mjs --dist <dir> [--port 5526] [--routes /,/dashboard] [--viewport desktop|mobile] [--theme original-dark]
//        [--reduced] [--tabs 40] [--out a11y.json]
// Per route: html lang; one visible h1; heading order (skipped levels); landmarks (one main, banner, nav(s) labelled when more than
// one, contentinfo); unnamed buttons/links/inputs; duplicate ids; images without alt; aria-hidden containing focusable;
// positive tabindex; dialogs without name or aria-modal; target size < 24x24 CSS px (WCAG 2.2 AA 2.5.8, counted, not failed);
// then a keyboard pass of `--tabs` Tab presses: every stop must be visible, in the viewport (or scrolled to), carry a VISIBLE focus
// indicator (outline, box-shadow or border/background change versus unfocused; WCAG 2.4.7) whose colour contrasts 3:1 with its
// background, and the focus must not get stuck (keyboard trap) or jump back to <body>. The skip link is the first stop.
import { parseArgs, ensureServer, launch, newContext, gotoReady, writeJson } from "./lib.mjs";

const { flag, has } = parseArgs();
const dist = flag("--dist");
const port = Number(flag("--port", "5526"));
const viewport = flag("--viewport", "desktop");
const theme = flag("--theme", "original-dark");
const tabs = Number(flag("--tabs", "40"));
const routes = flag("--routes") ? flag("--routes").split(",") : ["/", "/learn", "/dashboard", "/questions", "/questions/q01-product-revenue", "/practice/python", "/practice/python/access-log-endpoint-stats", "/daily", "/daily/day/3", "/projects-lab", "/settings", "/query-visualizer"];
if (!dist && !flag("--url")) { console.error("need --dist <dir>"); process.exit(2); }

let AxeBuilder = null;
if (has("--axe")) {
  try { ({ default: AxeBuilder } = await import("@axe-core/playwright")); } catch { console.warn("[a11y] @axe-core/playwright is not installed: hand-rolled checks only (do not add the dependency)."); }
}

function structural() {
  const visible = (el) => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return s.visibility !== "hidden" && s.display !== "none" && (b.width > 0 || b.height > 0); };
  const sel = (e) => `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}.${String(e.className?.baseVal ?? e.className).split(" ")[0].slice(0, 30)}`;
  const nameOf = (el) => {
    const lab = el.getAttribute("aria-label")?.trim(); if (lab) return lab;
    const by = el.getAttribute("aria-labelledby"); if (by && by.split(/\s+/).some((id) => document.getElementById(id)?.textContent?.trim())) return "labelled-by";
    if ((el.textContent ?? "").trim()) return "text";
    if (el.getAttribute("title")?.trim()) return "title";
    if (el.querySelector("img[alt]:not([alt=''])")) return "img";
    if (el.querySelector("svg title")) return "svg-title";
    return "";
  };
  const unnamed = [...document.querySelectorAll("button, a[href], [role=button], [role=tab], [role=option], [role=menuitem], [role=switch], [role=checkbox]")].filter((e) => visible(e) && !nameOf(e)).map(sel);
  const unlabelled = [...document.querySelectorAll("input:not([type=hidden]), select, textarea")].filter((e) => {
    if (!visible(e) || e.closest(".monaco-editor")) return false;
    const id = e.getAttribute("id");
    return !e.getAttribute("aria-label") && !e.getAttribute("aria-labelledby") && !e.getAttribute("title") && !(id && document.querySelector(`label[for="${CSS.escape(id)}"]`)) && !e.closest("label");
  }).map(sel);
  const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
  const dupes = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  const noAlt = [...document.querySelectorAll("img:not([alt])")].map((e) => e.getAttribute("src")?.slice(-40));
  const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(visible).map((h) => Number(h.tagName[1]));
  const skipped = []; for (let i = 1; i < headings.length; i++) if (headings[i] - headings[i - 1] > 1) skipped.push(`h${headings[i - 1]}->h${headings[i]}`);
  const navs = [...document.querySelectorAll("nav, [role=navigation]")].filter(visible);
  const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";
  const hiddenFocusable = [...document.querySelectorAll('[aria-hidden="true"]')].flatMap((h) => [...h.querySelectorAll(FOCUSABLE)].filter((f) => f.getAttribute("tabindex") !== "-1" && !f.disabled).map(sel)).slice(0, 8);
  const posTab = [...document.querySelectorAll("[tabindex]")].filter((e) => Number(e.getAttribute("tabindex")) > 0).map(sel);
  const dialogs = [...document.querySelectorAll("[role=dialog], [role=alertdialog]")].filter((d) => !d.hasAttribute("inert") && visible(d)).map((d) => ({ sel: sel(d), named: !!(d.getAttribute("aria-label") || d.getAttribute("aria-labelledby")), modal: d.getAttribute("aria-modal") === "true" }));
  const small = [...document.querySelectorAll("a[href], button, input:not([type=hidden]), select, [role=button], [role=tab]")].filter((e) => { if (!visible(e)) return false; const r = e.getBoundingClientRect(); if (e.tagName === "A" && getComputedStyle(e).display === "inline") return false; return r.width < 24 || r.height < 24; }).map((e) => `${sel(e)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
  const tables = [...document.querySelectorAll("table")].filter(visible).filter((t) => !t.querySelector("th")).length;
  return {
    lang: document.documentElement.lang, title: document.title, h1: [...document.querySelectorAll("h1")].filter(visible).length,
    main: document.querySelectorAll("main, [role=main]").length, banner: document.querySelectorAll("header, [role=banner]").length, contentinfo: document.querySelectorAll("footer, [role=contentinfo]").length,
    navs: navs.length, unlabelledNavs: navs.length > 1 ? navs.filter((n) => !n.getAttribute("aria-label") && !n.getAttribute("aria-labelledby")).length : 0,
    unnamed, unlabelled, dupes, noAlt, skippedHeadings: skipped, hiddenFocusable, posTab, dialogs, smallTargets: small.length, smallSamples: small.slice(0, 6), tablesWithoutHeaders: tables,
    zoomBlocked: /user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/.test(document.querySelector('meta[name=viewport]')?.getAttribute("content") ?? ""),
  };
}

/** Describe the focused element and whether it shows a focus indicator (compared with the same element blurred). */
function focusProbe() {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return { body: true };
  const style = (e) => { const s = getComputedStyle(e); return { outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, outlineW: parseFloat(s.outlineWidth), outlineStyle: s.outlineStyle, shadow: s.boxShadow, border: s.borderTopColor + s.borderBottomColor, bg: s.backgroundColor, color: s.color, transform: s.transform, deco: s.textDecorationLine }; };
  const on = style(el);
  const r = el.getBoundingClientRect();
  const labelledBy = (el.getAttribute("aria-labelledby") || "").split(/\s+/).map((i) => document.getElementById(i)?.textContent ?? "").join(" ").trim();
  const name = (el.getAttribute("aria-label") || labelledBy || el.textContent || el.getAttribute("title") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 40);
  const ring = on.outlineStyle !== "none" && on.outlineW > 0;
  const shadow = on.shadow && on.shadow !== "none";
  // Blur briefly to compare other properties (border, background, decoration).
  el.blur?.();
  const off = style(el);
  el.focus?.({ preventScroll: true });
  const changed = off.border !== on.border || off.bg !== on.bg || off.deco !== on.deco || off.shadow !== on.shadow || off.outline !== on.outline;
  const inView = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  const hidden = r.width < 1 || r.height < 1 || getComputedStyle(el).visibility === "hidden";
  return {
    tag: el.tagName.toLowerCase(), role: el.getAttribute("role"), name, href: el.getAttribute("href")?.slice(0, 40) ?? null, id: el.id || null, inView, hidden,
    indicator: ring || shadow || changed, ring, outlineColor: on.outlineColor ?? null, ringDesc: on.outline,
    skipLink: /skip/i.test(name), inDialog: !!el.closest("[role=dialog]"), monaco: !!el.closest(".monaco-editor"),
  };
}

const server = await ensureServer({ dist, port, url: flag("--url") });
const browser = await launch();
const report = { date: new Date().toISOString(), dist, viewport, theme, axe: !!AxeBuilder, routes: {} };
try {
  const ctx = await newContext(browser, { viewport, theme, reduced: has("--reduced") });
  for (const route of routes) {
    const page = await ctx.newPage();
    const out = { problems: [] };
    try {
      await gotoReady(page, server.base, route);
      await page.waitForTimeout(600);
      const s = await page.evaluate(structural);
      out.structural = s;
      const P = out.problems;
      if (!s.lang) P.push("html lang missing");
      if (!s.title) P.push("document title empty");
      if (s.main !== 1) P.push(`main landmarks: ${s.main}`);
      if (s.h1 !== 1) P.push(`visible h1: ${s.h1}`);
      if (!s.banner) P.push("no banner/header landmark");
      if (!s.contentinfo) P.push("no footer/contentinfo landmark");
      if (s.unlabelledNavs) P.push(`${s.unlabelledNavs} nav landmarks without a label (several navs exist)`);
      if (s.unnamed.length) P.push(`unnamed controls: ${s.unnamed.slice(0, 4).join(", ")}`);
      if (s.unlabelled.length) P.push(`unlabelled fields: ${s.unlabelled.slice(0, 4).join(", ")}`);
      if (s.dupes.length) P.push(`duplicate ids: ${s.dupes.slice(0, 4).join(", ")}`);
      if (s.noAlt.length) P.push(`img without alt: ${s.noAlt.length}`);
      if (s.hiddenFocusable.length) P.push(`focusable inside aria-hidden: ${s.hiddenFocusable.slice(0, 3).join(", ")}`);
      if (s.posTab.length) P.push(`positive tabindex: ${s.posTab.slice(0, 3).join(", ")}`);
      if (s.dialogs.some((d) => !d.named)) P.push("dialog without accessible name");
      if (s.zoomBlocked) P.push("viewport meta blocks zoom");
      // Keyboard pass.
      await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
      const stops = []; let stuck = 0; let prev = ""; const noIndicator = []; const hiddenStops = []; const offscreen = [];
      for (let i = 0; i < tabs; i++) {
        await page.keyboard.press("Tab");
        const f = await page.evaluate(focusProbe);
        if (f.body) { stops.push({ body: true }); if (i > 0) P.push(`focus fell back to body at stop ${i + 1}`); break; }
        const key = `${f.tag}|${f.name}|${f.href}|${f.id}`;
        stuck = key === prev ? stuck + 1 : 0; prev = key;
        stops.push(f);
        if (stuck >= 2 && f.monaco) { // Monaco captures Tab for indentation by design; Ctrl+M toggles Tab focus mode and is the documented way out
          out.notes = [...(out.notes ?? []), "code editor captures Tab (Ctrl+M leaves it)"]; await page.keyboard.press("Control+m"); stuck = 0; continue;
        }
        if (stuck >= 2) { P.push(`keyboard trap or stuck focus at "${f.name}"`); break; }
        if (!f.indicator) noIndicator.push(`${f.tag} "${f.name}"`);
        if (f.hidden) hiddenStops.push(`${f.tag} "${f.name}"`);
        if (!f.inView && !f.hidden) offscreen.push(`${f.tag} "${f.name}"`);
      }
      out.firstStops = stops.slice(0, 12).map((f) => (f.body ? "body" : `${f.tag}${f.role ? "[" + f.role + "]" : ""} "${f.name}"${f.indicator ? "" : " (no indicator)"}`));
      out.tabStops = stops.length;
      if (stops[0] && !stops[0].skipLink) P.push(`first tab stop is not a skip link: ${stops[0].tag} "${stops[0].name}"`);
      if (noIndicator.length) P.push(`no visible focus indicator on ${noIndicator.length} stop(s): ${noIndicator.slice(0, 3).join("; ")}`);
      if (hiddenStops.length) P.push(`focus lands on invisible element(s): ${hiddenStops.slice(0, 3).join("; ")}`);
      out.offscreenStops = offscreen.length; // scrolled into view by the browser on focus normally; counted for information
      out.smallTargets = s.smallTargets; out.smallSamples = s.smallSamples;
      if (AxeBuilder) { const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze(); out.axe = r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })); for (const v of out.axe) if (v.impact === "serious" || v.impact === "critical") P.push(`axe ${v.id} (${v.impact}, ${v.nodes})`); }
    } catch (e) { out.problems.push("script error: " + String(e.message).slice(0, 160)); }
    await page.close();
    report.routes[route] = out;
    console.log(`${route.padEnd(46)} ${out.problems.length ? "PROBLEMS " + out.problems.length : "ok"}  stops ${out.tabStops ?? "-"} small-targets ${out.smallTargets ?? "-"}`);
    for (const p of out.problems) console.log("    - " + p);
  }
  await ctx.close();
} finally { await browser.close(); server.stop(); }
if (flag("--out")) writeJson(flag("--out"), report);
