import { test, expect } from "./fixtures";
import type { Page, Dialog } from "@playwright/test";
import { readFileSync } from "node:fs";

// Phase 5 QA: the acceptance criteria end to end with real interactions, seeded localStorage and the real PGlite grader.
// Python items are NOT exercised here (Pyodide is a large download); see docs/roadmap/PHASE5_QA_NOTES.md.

const KEY = "sqlp.public.progress";
type Idx = { number: number; slug: string; title: string; topic: string; topicLabel: string };
type Prog = {
  version: 1;
  questions: Record<string, { attempts: number; solvedAt?: string; hintLevel?: number; assisted?: boolean; revealed?: boolean; errorKinds?: Record<string, number> }>;
  events?: { id: string; at: string; ref: string; t: string; ok?: boolean; lvl?: number; sid?: string; kind?: string }[];
  mistakes?: Record<string, { count: number; understood?: string; solved?: string }>;
  revision?: Record<string, { due: string; stage?: number; history: { ok: boolean }[]; understoodAt?: string }>;
  [k: string]: unknown;
};

function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" || /hydrat/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 240)}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message.slice(0, 240)}`));
  return problems;
}
const acceptDialogs = (page: Page) => page.on("dialog", (d: Dialog) => { void d.accept(); });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const stored = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null") as Prog | null, KEY);

async function index(page: Page): Promise<Idx[]> { return (await (await page.request.get("/data/index.json")).json()) as Idx[]; }
async function reference(page: Page, slug: string): Promise<string> { return ((await (await page.request.get(`/data/q/${slug}.json`)).json()) as { referenceQuery: string }).referenceQuery; }

async function setSql(page: Page, isMobile: boolean | undefined, sql: string) {
  if (isMobile) { const jump = page.getByRole("link", { name: /Jump to the editor/ }); if (await jump.count()) await jump.first().click(); }
  await page.locator(".monaco-editor").first().waitFor();
  // Typing multi-line SQL into Monaco lets its auto-closing brackets add stray ")" characters, so set the model value directly
  // (the same approach as e2e/sql-practice-stale.spec.ts); fall back to typing when the global is absent.
  const set = await page.evaluate((q) => {
    const m = (window as unknown as { monaco?: { editor: { getModels: () => { setValue: (v: string) => void }[] } } }).monaco;
    if (!m || !m.editor.getModels().length) return false;
    m.editor.getModels()[0].setValue(q);
    return true;
  }, sql);
  if (!set) { await page.locator(".monaco-editor").first().click(); await page.keyboard.press("ControlOrMeta+A"); await page.keyboard.insertText(sql); }
}
const submit = (page: Page) => page.getByRole("button", { name: "Submit", exact: true });

/** Local calendar day keys, computed in the page so the seed matches the learner's clock. */
const DAYS = `const dk=(o)=>{const d=new Date(Date.now()+o*86400000);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");};const iso=(o)=>new Date(Date.now()+o*86400000).toISOString();`;

async function seed(page: Page, build: string, args: unknown) {
  // Run once per context (a reload must keep what the app wrote, not re-seed it).
  await page.addInitScript(`(()=>{try{if(sessionStorage.getItem("qa5.seeded"))return;sessionStorage.setItem("qa5.seeded","1");${DAYS}const args=${JSON.stringify(args)};const out=(${build})(args,{dk,iso});localStorage.setItem(${JSON.stringify(KEY)},JSON.stringify(out));}catch(e){}})();`);
}

/** A Phase 4 shaped record: no events, no revision-session fields. */
const old = `(a,h)=>({version:1,
    questions:{1:{attempts:2,solvedAt:h.iso(-6),practiced:true,startedAt:h.iso(-7),solveSec:300},2:{attempts:3,practiced:true,errorKinds:{"Wrong result":3}},5:{attempts:1,solvedAt:h.iso(-3),practiced:true,hintLevel:2,assisted:true},9:{attempts:1,solvedAt:h.iso(-1),imported:true}},
    activeDays:[h.dk(-6),h.dk(-3),h.dk(-1)],cards:{"1":{box:2,due:h.dk(2)}},lessons:{"sql-basics#0":h.iso(-5)},bookmarks:["note:joins"],read:{"joins":h.iso(-4)},dailyGoal:3,dayCounts:{[h.dk(-1)]:2},
    mocks:[{date:h.dk(-8),solved:2,total:3,usedSec:900,durationMin:30}],
    revision:{"sql:1":{due:h.dk(1),interval:1,streak:1,last:h.iso(-6),history:[{at:h.iso(-6),ok:true}],stage:0}},
    mistakes:{"sql:2":{ref:"sql:2",kind:"sql",topic:"aggregations",categories:{"Wrong result":3},count:3,runErrors:0,firstAt:h.iso(-5),lastAt:h.iso(-2)}},
    migrations:[],reviews:{},tutor:{maxLevel:5,confirmSolution:true}})`;

// ---------------------------------------------------------------------------------------------------------------------
test.describe("a. new learner", () => {
  test("dashboard shows first steps and no fake numbers", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/dashboard");
    for (const name of ["What you have learned", "What you are struggling with", "What to do next"]) await expect(page.getByRole("region", { name })).toBeVisible();
    await expect(page.getByText("Nothing learned yet")).toBeVisible();
    const next = page.getByRole("region", { name: "What to do next" });
    await expect(next.getByRole("link", { name: /Read the first SQL lesson/ })).toBeVisible();
    await expect(next.getByRole("link", { name: /Solve a first SQL question/ })).toBeVisible();
    // The stat deck and the three sections show no figure the learner has not earned: every number left after the fixed
    // denominators (goal, totals, XP step) are removed is 0.
    const readings = (await page.getByRole("region", { name: "Your readings" }).innerText()).replace(/\/\d+/g, "").replace(/100 XP to Explorer|goal \d+/g, "");
    expect(readings.match(/\b[1-9]\d*\b/g) ?? [], `non-zero figures in "Your readings": ${readings.replace(/\s+/g, " ")}`).toEqual([]);
    const three = (await Promise.all(["What you have learned", "What you are struggling with"].map((n) => page.getByRole("region", { name: n }).innerText()))).join(" ");
    expect(three).not.toMatch(/\b[1-9]\d* (items? |questions? |exercises? )?(solved|passed)\b/i);
    await expect(page.getByRole("region", { name: "What you have learned" }).getByTestId("heat-bar")).toHaveCount(0);
    for (const bad of [/Mastered/, /Proficient/, /Improving/]) await expect(page.getByRole("region", { name: "What you have learned" }).getByText(bad)).toHaveCount(0);
    // nothing was written to storage just by looking
    const p = await stored(page);
    expect(p === null || (Object.keys(p.questions ?? {}).length === 0 && (p.events ?? []).length === 0), "viewing the dashboard must not create progress").toBe(true);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    expect(problems).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe("b. struggling topic and recommendation", () => {
  test("failures in LEFT JOIN: listed as struggling with evidence; a recommendation opens a real question", async ({ page }) => {
    test.setTimeout(150_000);
    const problems = watch(page);
    const idx = await index(page);
    const join = idx.filter((q) => q.topic === "left-join").slice(0, 3).map((q) => q.number);
    const agg = idx.filter((q) => q.topic === "aggregations").slice(0, 4).map((q) => q.number);
    await seed(page, `(a,h)=>{const q={},ev=[];a.agg.forEach((n,i)=>{q[n]={attempts:1,practiced:true,solvedAt:h.iso(-9-i),startedAt:h.iso(-10-i)};ev.push({id:"qa-a"+n,at:h.iso(-9-i),ref:"sql:"+n,t:"attempt",ok:true});});
      a.join.forEach((n,i)=>{q[n]={attempts:4,practiced:true,startedAt:h.iso(-2-i),errorKinds:{"Wrong result":4}};for(let k=0;k<4;k++)ev.push({id:"qa-j"+n+"-"+k,at:h.iso(-2-i+k*0.01),ref:"sql:"+n,t:"attempt",ok:false});});
      return {version:1,questions:q,activeDays:[h.dk(-1),h.dk(-2)],cards:{},events:ev};}`, { agg, join });
    await page.goto("/dashboard");
    const struggling = page.getByRole("region", { name: "What you are struggling with" });
    await expect(struggling.getByRole("link", { name: /LEFT JOIN/ }).first()).toBeVisible();
    await expect(struggling.getByText(/of recent attempts passed|failed|attempts/).first()).toBeVisible();
    const evidence = (await struggling.innerText()).replace(/\s+/g, " ");
    test.info().annotations.push({ type: "struggling-text", description: evidence.slice(0, 300) });
    const next = page.getByRole("region", { name: "What to do next" });
    const hrefs = await next.getByRole("link").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
    test.info().annotations.push({ type: "next-hrefs", description: hrefs.join(" ") });
    const q = hrefs.find((h) => /^\/questions\/q\d/.test(h));
    expect(q, `a question recommendation among ${hrefs.join(", ")}`).toBeTruthy();
    await next.locator(`a[href="${q}"]`).first().click();
    await page.waitForURL((u) => u.pathname === q);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Page not found" })).toHaveCount(0);
    // On a phone the editor sits below the description and mounts once the learner jumps to it.
    if (test.info().project.name === "mobile") await page.getByRole("link", { name: /Jump to the editor/ }).click();
    await page.locator(".monaco-editor").first().waitFor({ state: "attached", timeout: 60_000 });
    expect(problems).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe("c. hint ladder", () => {
  test("one stage per click, solution absent until asked, usage persists and is recorded", async ({ page }) => {
    const problems = watch(page);
    acceptDialogs(page);
    const slug = "q01-product-revenue";
    const ref = await reference(page, slug);
    const fragment = ref.split("\n").map((s) => s.trim()).filter((s) => s.length > 22).sort((a, b) => b.length - a.length)[0];
    await page.goto(`/questions/${slug}`);
    await page.getByRole("tab", { name: "Hints" }).click();
    const ladder = page.locator('[data-help="hint-ladder"]');
    await expect(ladder).toBeVisible();
    await expect(ladder.locator("li[data-level]")).toHaveCount(0);
    const norm = (s: string) => s.replace(/\s+/g, " ");
    expect(norm(await page.locator("body").innerText())).not.toContain(norm(fragment));
    test.info().annotations.push({ type: "solution-in-html-source", description: String(norm(await page.content()).includes(norm(fragment).replace(/</g, "&lt;").replace(/>/g, "&gt;")) || norm(await page.content()).includes(norm(fragment))) });
    let shown = 0;
    for (let step = 0; step < 5; step++) {
      const btn = ladder.getByRole("button", { name: /^Show level \d/ });
      if (!(await btn.count())) break;
      const label = await btn.innerText();
      await btn.click();
      shown = await ladder.locator("li[data-level]").count();
      expect(shown, `after clicking "${label}"`).toBe(step + 1);
      if (!/level 5/.test(label)) expect(norm(await page.locator("body").innerText()), `solution text must stay hidden at ${label}`).not.toContain(norm(fragment));
    }
    expect(shown).toBe(5);
    await expect(ladder.getByText("Why it works")).toBeVisible();
    const p = await stored(page);
    expect(p?.questions["1"]?.hintLevel).toBe(5);
    expect(p?.questions["1"]?.revealed || p?.questions["1"]?.assisted || (p?.events ?? []).some((e) => e.t === "reveal")).toBeTruthy();
    const kinds = (p?.events ?? []).filter((e) => e.ref === "sql:1").map((e) => e.t);
    expect(kinds).toContain("hint");
    expect(kinds).toContain("reveal");
    await page.reload();
    await page.getByRole("tab", { name: "Hints" }).click();
    await expect(page.locator('[data-help="hint-ladder"]').getByText(/highest used: 5\/5/)).toBeVisible();
    expect((await stored(page))?.questions["1"]?.hintLevel).toBe(5);
    await page.goto("/progress");
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    expect(problems).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe("d. wrong then right submission", () => {
  test("attempts recorded once, double click does not double count, mistake in notebook and review", async ({ page, isMobile }) => {
    const problems = watch(page);
    const slug = "q01-product-revenue";
    const ref = await reference(page, slug);
    await page.goto(`/questions/${slug}`);
    await setSql(page, isMobile, "SELECT 1 AS x;");
    await submit(page).dblclick();
    await expect.poll(async () => (await stored(page))?.mistakes?.["sql:1"]?.count ?? 0, { timeout: 45_000 }).toBeGreaterThanOrEqual(1);
    await page.waitForTimeout(1500);
    let p = await stored(page);
    expect(p?.questions["1"]?.attempts, "one wrong submit (double clicked) counts once").toBe(1);
    expect(p?.mistakes?.["sql:1"]?.count).toBe(1);
    expect((p?.events ?? []).filter((e) => e.ref === "sql:1" && e.t === "attempt" && e.ok === false)).toHaveLength(1);
    await setSql(page, isMobile, ref);
    await submit(page).click();
    await expect(page.getByText(/Correct!/)).toBeVisible({ timeout: 45_000 });
    await page.waitForTimeout(1000);
    p = await stored(page);
    expect(p?.questions["1"]?.attempts).toBe(2);
    expect(p?.questions["1"]?.solvedAt).toBeTruthy();
    expect((p?.events ?? []).filter((e) => e.ref === "sql:1" && e.t === "attempt").map((e) => e.ok)).toEqual([false, true]);
    expect(p?.revision?.["sql:1"], "a schedule entry exists").toBeTruthy();
    await page.goto("/mistakes");
    await expect(page.getByRole("link", { name: /Q1 Product/ })).toBeVisible();
    await page.goto("/review");
    await expect(page.getByText(/Product Revenue/).first()).toBeVisible();
    expect(problems).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe("e. review session", () => {
  test("start, answer, retry, summary, mark understood, schedule changes", async ({ page, isMobile }) => {
    test.setTimeout(180_000);
    const problems = watch(page);
    const idx = await index(page);
    const [a, b] = [idx.find((q) => q.number === 1)!, idx.find((q) => q.number === 2)!];
    const refA = await reference(page, a.slug);
    const refB = await reference(page, b.slug);
    await seed(page, `(a,h)=>{const r={},m={};[1,2].forEach(n=>{r["sql:"+n]={due:h.dk(-3),interval:1,streak:0,stage:0,last:h.iso(-4),history:[{at:h.iso(-4),ok:false}]};
      m["sql:"+n]={ref:"sql:"+n,kind:"sql",topic:"aggregations",categories:{"Wrong result":2},count:2,runErrors:0,firstAt:h.iso(-5),lastAt:h.iso(-4)};});
      return {version:1,questions:{1:{attempts:2,practiced:true},2:{attempts:2,practiced:true}},activeDays:[h.dk(-4)],cards:{},revision:r,mistakes:m,events:[]};}`, {});
    await page.goto("/review");
    const start = page.getByRole("button", { name: /Start session/ });
    await expect(start).toBeEnabled();
    await expect(start).toContainText("(2)");
    const before = (await stored(page))!.revision!;
    await start.click();
    const session = page.getByRole("region", { name: "Revision session" });
    await expect(session.getByRole("heading", { level: 2 }).first()).toBeVisible();
    // item 1: wrong first, retry with the reference query
    const titleOf = async () => (await session.getByRole("heading", { level: 2 }).first().innerText()).trim();
    const t1 = await titleOf();
    const first = t1.includes(a.title) ? { ref: refA, num: 1 } : { ref: refB, num: 2 };
    const second = first.num === 1 ? { ref: refB, num: 2 } : { ref: refA, num: 1 };
    await setSql(page, isMobile, "SELECT 1 AS x;");
    await submit(page).click();
    await expect(page.getByTestId("review-outcome")).toContainText(/Not quite/, { timeout: 45_000 });
    await expect(page.getByTestId("review-outcome")).toContainText(/next review/);
    await setSql(page, isMobile, first.ref); // retry in session
    await submit(page).click();
    await expect.poll(async () => (await stored(page))?.questions[String(first.num)]?.attempts, { timeout: 45_000 }).toBeGreaterThanOrEqual(3);
    await page.getByRole("button", { name: "I understand this now" }).click();
    await expect.poll(async () => Boolean((await stored(page))?.mistakes?.[`sql:${first.num}`]?.understood)).toBe(true);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    // item 2: remembered first try
    await expect(session.getByRole("heading", { level: 2 }).first()).not.toHaveText(t1);
    await setSql(page, isMobile, second.ref);
    await submit(page).click();
    await expect(page.getByTestId("review-outcome")).toBeVisible({ timeout: 45_000 });
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Session summary" })).toBeVisible();
    const after = (await stored(page))!.revision!;
    for (const k of ["sql:1", "sql:2"]) {
      expect(after[k].due, `${k} schedule moved from the overdue seed`).not.toBe(before[k].due);
      expect(after[k].history.length, `${k} history grew`).toBeGreaterThan(before[k].history.length);
    }
    const summary = (await page.getByRole("heading", { name: "Session summary" }).locator("xpath=..").innerText()).replace(/\s+/g, " ");
    test.info().annotations.push({ type: "summary", description: summary.slice(0, 400) });
    expect((await stored(page))!.events!.filter((e) => e.t === "review").length, "graded reviews wrote review events").toBeGreaterThanOrEqual(1);
    expect(problems).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe("f. adaptive SQL assessment", () => {
  test("3 items run on PGlite, results with topic breakdown and next steps, event recorded, dashboard shows it", async ({ page, isMobile }) => {
    test.setTimeout(240_000);
    const problems = watch(page);
    acceptDialogs(page);
    const idx = await index(page);
    await page.goto("/assessment/practice");
    await expect(page.getByRole("heading", { name: "Set up an assessment" })).toBeVisible({ timeout: 60_000 });
    for (const d of ["Python", "Pandas", "NumPy"]) { const box = page.getByRole("checkbox", { name: new RegExp(`^${d}`) }); if (await box.count() && await box.isChecked()) await box.uncheck(); }
    await page.getByLabel("Number of items").selectOption("5"); // the smallest the UI offers; the run is ended after 3 items
    await page.getByRole("radio", { name: /Adaptive/ }).check();
    await page.getByRole("button", { name: "Start assessment" }).click();
    for (let n = 1; n <= 3; n++) {
      await expect(page.getByTestId("assess-position")).toHaveText(`Item ${n} of 5`, { timeout: 60_000 });
      await page.locator(".monaco-editor").first().waitFor({ timeout: 90_000 });
      const title = (await page.locator("h3").first().innerText()).trim();
      const q = idx.find((x) => x.title === title)!;
      expect(q, `index entry for "${title}"`).toBeTruthy();
      const ref = await reference(page, q.slug);
      test.info().annotations.push({ type: `item${n}`, description: `${q.slug} (${q.topic})` });
      if (n === 2) { await setSql(page, isMobile, "SELECT 1 AS x;"); await submit(page).click(); await expect(page.getByText(/1 try, not passed yet/)).toBeVisible({ timeout: 45_000 }); }
      await setSql(page, isMobile, ref);
      await submit(page).click();
      await expect(page.getByText(/Passed\. Move on/)).toBeVisible({ timeout: 45_000 });
      if (n < 3) await page.getByRole("button", { name: "Next item" }).click();
    }
    await page.getByRole("button", { name: /Finish now/ }).click();
    await expect(page.getByRole("heading", { name: "Results", exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "By topic" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Items and explanations" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Recommended next steps" })).toBeVisible();
    const results = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    test.info().annotations.push({ type: "results", description: results.slice(0, 500) });
    const p = await stored(page);
    const assess = (p?.events ?? []).filter((e) => e.t === "assess");
    expect(assess.length, "one assess event per answered item").toBe(3);
    expect(new Set(assess.map((e) => e.sid)).size).toBe(1);
    expect(assess.filter((e) => e.ok).length, "the item passed on a second try is not 'correct'").toBe(2);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Results", exact: true }).first()).toBeVisible({ timeout: 60_000 }); // results survive a reload
    await page.goto("/dashboard");
    await expect(page.locator("main").getByText(/practice assessment|assessment/i).first()).toBeVisible();
    const dash = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    test.info().annotations.push({ type: "dashboard-assessment", description: (dash.match(/.{0,80}assessment.{0,120}/i)?.[0] ?? "none") });
    expect(problems).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe("g. back-compat and round trip", () => {
  test("a Phase 4 progress object loads, nothing is lost, activity adds events, export and import round-trip", async ({ page, isMobile }, info) => {
    const problems = watch(page);
    await seed(page, old, {});
    await page.goto("/progress");
    await expect(page.getByRole("heading", { name: "Your progress", level: 1 })).toBeVisible();
    const loaded = (await stored(page))!;
    expect(Object.keys(loaded.questions).sort()).toEqual(["1", "2", "5", "9"]);
    expect(loaded.events ?? []).toEqual([]); // loading alone creates no events
    await page.goto("/dashboard");
    await expect(page.getByRole("region", { name: "What you have learned" })).toBeVisible();
    const idx = await index(page);
    const q2 = idx.find((q) => q.number === 2)!;
    await page.goto(`/questions/${q2.slug}`);
    await setSql(page, isMobile, "SELECT 1 AS x;");
    await submit(page).click();
    await expect.poll(async () => (await stored(page))?.questions["2"]?.attempts, { timeout: 45_000 }).toBe(4);
    const after = (await stored(page))!;
    expect((after.events ?? []).length, "new activity adds an event").toBeGreaterThanOrEqual(1);
    for (const k of ["lessons", "bookmarks", "read", "mocks", "cards", "dailyGoal", "dayCounts", "tutor"]) expect(after[k], `${k} untouched`).toEqual(loaded[k]);
    expect(after.questions["1"]).toEqual(loaded.questions["1"]);
    expect(after.questions["9"]).toEqual(loaded.questions["9"]);
    expect(after.questions["5"]).toEqual(loaded.questions["5"]);
    expect(after.mistakes?.["sql:2"]?.count).toBe(4);
    for (const d of loaded.activeDays as string[]) expect(after.activeDays as string[]).toContain(d);
    // export
    await page.goto("/progress");
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: /Export/ }).click();
    const file = info.outputPath("progress-export.json");
    await (await dl).saveAs(file);
    const exported = JSON.parse(readFileSync(file, "utf8")) as Prog;
    expect(exported.events?.length, "export includes events").toBe(after.events!.length);
    expect(Object.keys(exported.questions).sort()).toEqual(Object.keys(after.questions).sort());
    // wipe, import with Replace, compare
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ version: 1, questions: {}, activeDays: [], cards: {} })), KEY);
    await page.reload();
    await page.locator('input[type="file"]').setInputFiles(file);
    await page.getByRole("button", { name: "Replace everything here" }).click();
    await expect(page.getByText(/Replaced/)).toBeVisible();
    const back = (await stored(page))!;
    expect(back.events!.map((e) => e.id).sort()).toEqual(after.events!.map((e) => e.id).sort());
    expect(back.questions).toEqual(after.questions);
    expect(back.mistakes).toEqual(after.mistakes);
    expect(back.revision).toEqual(after.revision);
    // merge import twice is idempotent for events
    await page.locator('input[type="file"]').setInputFiles(file);
    await page.getByRole("button", { name: /Merge/ }).click();
    expect((await stored(page))!.events!.length).toBe(after.events!.length);
    expect(problems).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe("h. no console errors, hydration errors or horizontal scroll at 390", () => {
  for (const route of ["/dashboard", "/review", "/assessment/practice", "/progress", "/analytics", "/questions/q01-product-revenue", "/mistakes", "/career/planner"]) {
    test(`${route}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const problems = watch(page);
      await page.goto(route);
      await page.waitForTimeout(2500);
      expect(await overflow(page), "horizontal overflow in px").toBeLessThanOrEqual(1);
      expect(problems).toEqual([]);
    });
  }
  test("same routes with progress seeded (populated learner)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const problems = watch(page);
    await seed(page, old, {});
    const offenders: string[] = [];
    for (const route of ["/dashboard", "/review", "/progress", "/analytics", "/mistakes"]) {
      await page.goto(route);
      await page.waitForTimeout(2000);
      if ((await overflow(page)) > 1) offenders.push(route);
    }
    expect(offenders, "routes with horizontal overflow").toEqual([]);
    expect(problems).toEqual([]);
  });
});
