import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

// Phase 5 (agent E): the dashboard answers three questions from the learner model: what have I learned, what am I struggling with,
// what should I do next. Seeds saved progress in localStorage (no account), checks the three sections, that every link in them goes
// to a real route, that /progress shows the same topic states, and that a phone has no horizontal scroll.

const KEY = "sqlp.public.progress";
const SECTIONS = ["What you have learned", "What you are struggling with", "What to do next"];

/** Problems a visitor would call broken: console errors, page errors, hydration warnings. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" || /hydrat/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 200)}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message.slice(0, 200)}`));
  return problems;
}

/**
 * A learner who solved five Aggregations questions (some after a retry), failed a LEFT JOIN question repeatedly and has
 * attempt events for both. Built in the page so the dates are relative to the real clock (events older than 120 days are pruned).
 */
async function seedMid(page: Page) {
  const index = (await (await page.request.get("/data/index.json")).json()) as { number: number; topic: string }[];
  const agg = index.filter((q) => q.topic === "aggregations").slice(0, 5).map((q) => q.number);
  const join = index.filter((q) => q.topic === "left-join").slice(0, 4).map((q) => q.number);
  await page.addInitScript(([key, a, j]: [string, number[], number[]]) => {
    const day = 86_400_000;
    const iso = (d: number) => new Date(Date.now() - d * day).toISOString();
    const questions: Record<number, unknown> = {};
    a.forEach((n, i) => { questions[n] = { attempts: 1 + (i % 2), practiced: true, solvedAt: iso(9 + i), startedAt: iso(10 + i) }; });
    j.forEach((n, i) => { questions[n] = { attempts: 4, practiced: true, startedAt: iso(2 + i), errorKinds: { "Wrong result": 3, "Ambiguous column": 1 } }; });
    const events: unknown[] = [];
    j.forEach((n, i) => { for (let k = 0; k < 4; k++) events.push({ id: `seed-j${i}-${k}`, at: iso(2 + i - k * 0.05), ref: `sql:${n}`, t: "attempt", ok: false }); });
    a.forEach((n, i) => events.push({ id: `seed-a${i}`, at: iso(9 + i), ref: `sql:${n}`, t: "attempt", ok: true }));
    localStorage.setItem(key, JSON.stringify({ version: 1, questions, activeDays: [iso(1).slice(0, 10), iso(2).slice(0, 10)], cards: {}, events }));
  }, [KEY, agg, join] as [string, number[], number[]]);
}

const section = (page: Page, name: string) => page.getByRole("region", { name });

/** Every internal link in the three sections points at a route that renders (not the 404 page). */
async function expectRealLinks(page: Page) {
  const hrefs = new Set<string>();
  for (const name of SECTIONS) {
    for (const a of await section(page, name).getByRole("link").all()) {
      const h = await a.getAttribute("href");
      if (h?.startsWith("/")) hrefs.add(h);
    }
  }
  expect(hrefs.size).toBeGreaterThan(0);
  for (const h of hrefs) {
    const res = await page.goto(h);
    expect(res?.status(), h).toBeLessThan(400);
    await expect(page.getByRole("heading", { name: "Page not found" }), `${h} must not be the 404 page`).toHaveCount(0);
  }
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("new learner", () => {
  test("three honest sections, first steps, no fake numbers, real links, no overflow", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/dashboard");
    for (const name of SECTIONS) await expect(section(page, name)).toBeVisible();
    await expect(page.getByText("Nothing learned yet")).toBeVisible();
    await expect(page.getByText("Nothing flagged")).toBeVisible();
    const next = section(page, "What to do next");
    await expect(next.getByRole("link", { name: /Read the first SQL lesson/ })).toBeVisible();
    await expect(next.getByRole("link", { name: /Solve a first SQL question/ })).toBeVisible();
    // no domain ledger or progress bar pretending to be data in the learned section
    await expect(section(page, "What you have learned").getByTestId("heat-bar")).toHaveCount(0);
    await expect(section(page, "What you have learned").getByText(/not started/i)).toHaveCount(0);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    await expectRealLinks(page);
    expect(problems).toEqual([]);
  });
});

test.describe("learner with progress", () => {
  test.beforeEach(async ({ page }) => { await seedMid(page); });

  test("learned: SQL ledger with a reason per row; struggling: LEFT JOIN with its evidence; next: a recommendation with its why", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/dashboard");
    const learned = section(page, "What you have learned");
    const sql = learned.getByRole("region", { name: "SQL topics" });
    await expect(sql).toBeVisible();
    await expect(sql.getByRole("link", { name: "Aggregations" })).toBeVisible();
    await expect(sql.getByRole("link", { name: "LEFT JOIN" })).toBeVisible();
    await expect(sql.getByText(/items solved/).first()).toBeVisible(); // the model's own reason line
    await expect(learned.getByText(/Nothing learned yet/)).toHaveCount(0);

    const struggling = section(page, "What you are struggling with");
    await expect(struggling.getByRole("link", { name: /LEFT JOIN/ })).toBeVisible();
    await expect(struggling.getByText(/of recent attempts passed/).first()).toBeVisible();

    const next = section(page, "What to do next");
    await expect(next.getByText(/next\.\w+ {2}\w+/).first()).toBeVisible(); // kind and rule id, the mono key
    expect(await next.getByRole("link").count()).toBeGreaterThan(0);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    expect(problems).toEqual([]);
  });

  test("every link in the three sections goes to a real route; the first recommendation navigates", async ({ page }) => {
    await page.goto("/dashboard");
    const first = section(page, "What to do next").getByRole("link").first();
    const to = await first.getAttribute("href");
    expect(to).toMatch(/^\//);
    await first.click();
    await page.waitForURL((u) => u.pathname === to!.split("?")[0].split("#")[0]);
    await expect(page.getByRole("heading", { name: "Page not found" })).toHaveCount(0);
    await page.goto("/dashboard");
    await expectRealLinks(page);
  });

  test("/progress shows the same state for a topic as the dashboard", async ({ page }) => {
    await page.goto("/dashboard");
    const row = section(page, "What you have learned").getByRole("region", { name: "SQL topics" }).getByRole("listitem").filter({ has: page.getByRole("link", { name: "LEFT JOIN" }) });
    const state = (await row.locator(".df-status").first().innerText()).trim();
    expect(state).toMatch(/Not started|Learning|Practising|Improving|Proficient|Mastered/);
    await page.goto("/progress");
    const prow = page.getByRole("region", { name: "SQL topics" }).getByRole("listitem").filter({ has: page.getByRole("link", { name: "LEFT JOIN" }) });
    await expect(prow.locator(".df-status").first()).toHaveText(state);
    // the page keeps its export, import and reset controls
    for (const name of ["Export", "Import", "Reset"]) await expect(page.getByRole("button", { name: new RegExp(name) }).or(page.getByText(name, { exact: true })).first()).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(1);
  });
});
