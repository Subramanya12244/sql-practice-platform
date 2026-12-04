// Phase 5 QA: rendered review screenshots.  node scripts/qa/phase5-shots.mjs <baseUrl> <outDir> [--only=name,name] [--viewports=1440,820,390] [--themes=dark,light]
// Chrome, service workers blocked. Theme key is "sqlp.theme" ("dark" | "light"; light is the paper theme). Step 0 produces a
// populated learner by really running an adaptive SQL assessment on PGlite (so the events have the real format), dumps its
// localStorage to <outDir>/state.json, and every populated shot starts from that dump.
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";

const [base, out] = process.argv.slice(2);
const opt = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) ?? `--${n}=${d}`).split("=")[1];
const only = opt("only", "").split(",").filter(Boolean);
const VIEWS = opt("viewports", "1440,820,390").split(",").map(Number);
const THEMES = opt("themes", "dark,light").split(",");
const SIZE = { 1440: [1440, 900], 820: [820, 1180], 390: [390, 844] };
mkdirSync(out, { recursive: true });
const KEY = "sqlp.public.progress";
const browser = await chromium.launch({ channel: "chrome" });
const log = [];
const problems = [];

async function ctx(w, theme, ls) {
  const [width, height] = SIZE[w];
  const c = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block", hasTouch: w === 390, isMobile: w === 390, reducedMotion: "reduce" });
  await c.addInitScript(([t, items]) => {
    try {
      localStorage.setItem("df.help.v1", JSON.stringify({ version: 1, onboarding: "skipped", tours: {} }));
      localStorage.setItem("sqlp.theme", t);
      if (items && !sessionStorage.getItem("qa5.seeded")) { sessionStorage.setItem("qa5.seeded", "1"); for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v); }
    } catch { /* storage unavailable */ }
  }, [theme, ls]);
  return c;
}
async function open(c, path) {
  const p = await c.newPage();
  p.on("console", (m) => { if (m.type() === "error" || /hydrat/i.test(m.text())) problems.push(`${path} console: ${m.text().slice(0, 160)}`); });
  p.on("pageerror", (e) => problems.push(`${path} pageerror: ${e.message.slice(0, 160)}`));
  p.on("dialog", (d) => void d.accept());
  await p.goto(base + path, { waitUntil: "load" });
  await p.waitForSelector("html[data-hydrated]", { timeout: 60000 });
  return p;
}
const shot = async (p, name, w, theme, full = true) => {
  await p.waitForTimeout(700);
  const file = `${out}/${name}-${w}-${theme === "light" ? "paper" : "dark"}.png`;
  await p.screenshot({ path: file, fullPage: full });
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  log.push(`${file} overflow=${ov}`);
};
const idx = await (await fetch(`${base}/data/index.json`)).json();
const refOf = async (slug) => (await (await fetch(`${base}/data/q/${slug}.json`)).json()).referenceQuery;
const setSql = async (p, sql) => {
  await p.locator(".monaco-editor").first().waitFor();
  const ok = await p.evaluate((q) => { const m = window.monaco; if (!m || !m.editor.getModels().length) return false; m.editor.getModels()[0].setValue(q); return true; }, sql);
  if (!ok) { await p.locator(".monaco-editor").first().click(); await p.keyboard.press("ControlOrMeta+A"); await p.keyboard.insertText(sql); }
};

// ---- step 0: the populated learner --------------------------------------------------------------------------------------
let state = existsSync(`${out}/state.json`) ? JSON.parse(readFileSync(`${out}/state.json`, "utf8")) : null;
if (!state) {
  const topics = [...new Set(idx.map((q) => q.topic))];
  const by = (t) => idx.filter((q) => q.topic === t).map((q) => q.number);
  const t1 = by(topics[0]).slice(0, 6), t2 = by(topics[1]).slice(0, 4), lj = by("left-join").slice(0, 3);
  const seedArgs = { t1, t2, lj, assisted: by(topics[2] ?? topics[0]).slice(0, 2) };
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
  await c.addInitScript((a) => {
    try {
      if (sessionStorage.getItem("qa5.seeded")) return; sessionStorage.setItem("qa5.seeded", "1");
      localStorage.setItem("df.help.v1", JSON.stringify({ version: 1, onboarding: "skipped", tours: {} }));
      const day = 86400000, iso = (o) => new Date(Date.now() + o * day).toISOString();
      const dk = (o) => { const d = new Date(Date.now() + o * day); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
      const q = {}, ev = [], rev = {}, mis = {};
      a.t1.forEach((n, i) => { q[n] = { attempts: 1 + (i % 2), practiced: true, solvedAt: iso(-12 + i), startedAt: iso(-13 + i) }; ev.push({ id: "s1-" + n, at: iso(-12 + i), ref: "sql:" + n, t: "attempt", ok: true }); });
      a.t2.forEach((n, i) => { q[n] = { attempts: 2, practiced: true, solvedAt: iso(-8 + i), startedAt: iso(-9 + i) }; ev.push({ id: "s2f-" + n, at: iso(-8.1 + i), ref: "sql:" + n, t: "attempt", ok: false }, { id: "s2-" + n, at: iso(-8 + i), ref: "sql:" + n, t: "attempt", ok: true }); });
      a.assisted.forEach((n) => { q[n] = { attempts: 1, practiced: true, solvedAt: iso(-3), hintLevel: 4, assisted: true, startedAt: iso(-3.1) }; ev.push({ id: "h-" + n, at: iso(-3.05), ref: "sql:" + n, t: "hint", lvl: 3 }, { id: "sa-" + n, at: iso(-3), ref: "sql:" + n, t: "attempt", ok: true }); });
      a.lj.forEach((n, i) => { q[n] = { attempts: 4, practiced: true, startedAt: iso(-2 - i), errorKinds: { "Wrong result": 3, "Ambiguous column": 1 } }; for (let k = 0; k < 4; k++) ev.push({ id: "lj-" + n + "-" + k, at: iso(-2 - i + k * 0.01), ref: "sql:" + n, t: "attempt", ok: false }); mis["sql:" + n] = { ref: "sql:" + n, kind: "sql", topic: "left-join", categories: { join: 3, "group-by": 1 }, count: 4, runErrors: 0, firstAt: iso(-5), lastAt: iso(-2 - i) }; rev["sql:" + n] = { due: dk(-1 - i), interval: 1, streak: 0, stage: 0, last: iso(-3 - i), history: [{ at: iso(-3 - i), ok: false }] }; });
      a.t1.slice(0, 3).forEach((n, i) => { rev["sql:" + n] = { due: dk(i - 1), interval: 3, streak: 1, stage: 1, last: iso(-4), history: [{ at: iso(-12), ok: true }, { at: iso(-4), ok: true, rev: true }], }; });
      a.t1.slice(3).forEach((n, i) => { rev["sql:" + n] = { due: dk(4 + i * 3), interval: 7, streak: 2, stage: 2, last: iso(-1), history: [{ at: iso(-8), ok: true }, { at: iso(-1), ok: true, rev: true }] }; });
      localStorage.setItem("sqlp.public.progress", JSON.stringify({ version: 1, questions: q, activeDays: [dk(-1), dk(-2), dk(-3), dk(-8), dk(-9)], cards: {}, events: ev, revision: rev, mistakes: mis }));
    } catch { /* storage unavailable */ }
  }, seedArgs);
  const p = await c.newPage();
  p.on("dialog", (d) => void d.accept());
  await p.goto(base + "/assessment/practice", { waitUntil: "load" });
  await p.waitForSelector("html[data-hydrated]");
  await p.getByRole("heading", { name: "Set up an assessment" }).waitFor({ timeout: 60000 });
  for (const d of ["Python", "Pandas", "NumPy"]) { const b = p.getByRole("checkbox", { name: new RegExp(`^${d}`) }); if (await b.count() && await b.isChecked()) await b.uncheck(); }
  await p.getByLabel("Number of items").selectOption("5");
  await p.getByRole("button", { name: "Start assessment" }).click();
  for (let n = 1; n <= 3; n++) {
    await p.getByTestId("assess-position").waitFor({ timeout: 60000 });
    await p.locator(".monaco-editor").first().waitFor({ timeout: 90000 });
    const title = (await p.locator("h3").first().innerText()).trim();
    const slug = idx.find((x) => x.title === title).slug;
    if (n === 2) { await setSql(p, "SELECT 1 AS x;"); await p.getByRole("button", { name: "Submit", exact: true }).click(); await p.getByText(/1 try, not passed yet/).waitFor({ timeout: 45000 }); }
    if (n === 3) { await setSql(p, "SELECT 1 AS x;"); await p.getByRole("button", { name: "Submit", exact: true }).click(); await p.getByText(/1 try, not passed yet/).waitFor({ timeout: 45000 }); }
    else { await setSql(p, await refOf(slug)); await p.getByRole("button", { name: "Submit", exact: true }).click(); await p.getByText(/Passed\. Move on/).waitFor({ timeout: 45000 }); }
    if (n < 3) await p.getByRole("button", { name: "Next item" }).click();
  }
  await p.getByRole("button", { name: /Finish now/ }).click();
  await p.getByRole("heading", { name: "Results" }).waitFor({ timeout: 30000 });
  state = await p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  writeFileSync(`${out}/state.json`, JSON.stringify(state));
  await c.close();
  log.push(`populated state written (${Object.keys(state).length} keys)`);
}
const POP = { ...state };
delete POP["df.help.v1"]; delete POP["sqlp.theme"];

// ---- step 1: the shots ---------------------------------------------------------------------------------------------------
const SHOTS = {
  "dash-new": async (w, t) => { const c = await ctx(w, t, null); const p = await open(c, "/dashboard"); await p.waitForTimeout(1200); await shot(p, "dash-new", w, t); await c.close(); },
  "dash-pop": async (w, t) => { const c = await ctx(w, t, POP); const p = await open(c, "/dashboard"); await p.waitForTimeout(1500); await shot(p, "dash-pop", w, t); await c.close(); },
  "review-empty": async (w, t) => { const c = await ctx(w, t, null); const p = await open(c, "/review"); await shot(p, "review-empty", w, t); await c.close(); },
  "review-queue": async (w, t) => { const c = await ctx(w, t, POP); const p = await open(c, "/review"); await p.waitForTimeout(1200); await shot(p, "review-queue", w, t); await c.close(); },
  "review-mid": async (w, t) => {
    const c = await ctx(w, t, POP); const p = await open(c, "/review");
    await p.getByRole("button", { name: /Start session/ }).click();
    await p.locator(".monaco-editor").first().waitFor({ timeout: 90000 });
    await setSql(p, "SELECT 1 AS x;"); await p.getByRole("button", { name: "Submit", exact: true }).click();
    await p.getByTestId("review-outcome").waitFor({ timeout: 45000 });
    await shot(p, "review-mid", w, t); await c.close();
  },
  "assess-setup": async (w, t) => { const c = await ctx(w, t, null); const p = await open(c, "/assessment/practice"); await p.getByRole("heading", { name: "Set up an assessment" }).waitFor({ timeout: 60000 }); await shot(p, "assess-setup", w, t); await c.close(); },
  "assess-run": async (w, t) => {
    const c = await ctx(w, t, { [KEY]: POP[KEY] }); const p = await open(c, "/assessment/practice");
    await p.getByRole("heading", { name: "Set up an assessment" }).waitFor({ timeout: 60000 });
    for (const d of ["Python", "Pandas", "NumPy"]) { const b = p.getByRole("checkbox", { name: new RegExp(`^${d}`) }); if (await b.count() && await b.isChecked()) await b.uncheck(); }
    await p.getByLabel("Number of items").selectOption("5");
    await p.getByRole("button", { name: "Start assessment" }).click();
    await p.locator(".monaco-editor").first().waitFor({ timeout: 90000 });
    await setSql(p, "SELECT 1 AS x;"); await p.getByRole("button", { name: "Submit", exact: true }).click(); await p.getByText(/1 try, not passed yet/).waitFor({ timeout: 45000 });
    await shot(p, "assess-run", w, t); await c.close();
  },
  "assess-results": async (w, t) => { const c = await ctx(w, t, POP); const p = await open(c, "/assessment/practice"); await p.getByRole("heading", { name: "Results" }).waitFor({ timeout: 60000 }); await shot(p, "assess-results", w, t); await c.close(); },
  "question-hints": async (w, t) => {
    const c = await ctx(w, t, null); const p = await open(c, "/questions/q28-customers-with-no-orders");
    await p.getByRole("tab", { name: "Hints" }).click();
    const ladder = p.locator('[data-help="hint-ladder"]');
    for (let i = 0; i < 3; i++) await ladder.getByRole("button", { name: /^Show level/ }).click();
    await ladder.scrollIntoViewIfNeeded();
    await shot(p, "question-hints", w, t); await c.close();
  },
  progress: async (w, t) => { const c = await ctx(w, t, POP); const p = await open(c, "/progress"); await p.waitForTimeout(1500); await shot(p, "progress", w, t); await c.close(); },
  analytics: async (w, t) => { const c = await ctx(w, t, POP); const p = await open(c, "/analytics"); await p.waitForTimeout(2000); await shot(p, "analytics", w, t); await c.close(); },
  planner: async (w, t) => { const c = await ctx(w, t, POP); const p = await open(c, "/career/planner"); await p.waitForTimeout(1500); await shot(p, "planner", w, t); await c.close(); },
};
for (const [name, fn] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue;
  for (const w of VIEWS) for (const t of THEMES) {
    try { await fn(w, t); } catch (e) { log.push(`FAILED ${name} ${w} ${t}: ${String(e).slice(0, 200)}`); }
  }
}
await browser.close();
writeFileSync(`${out}/shots.log`, log.join("\n") + "\n\nPROBLEMS\n" + problems.join("\n") + "\n");
console.log(log.join("\n")); console.log("problems:", problems.length); problems.slice(0, 20).forEach((x) => console.log(x));
