import { readdirSync, readFileSync } from "node:fs";
import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

// Phase 6 lab UI against a prerendered build (E2E_BASE_URL), desktop (1440) and mobile (390): one case task solved with its
// reference on the real PGlite worker, one SQL debugging challenge failed then fixed, the pipeline reference run end to end.
// Screenshots (dark and paper) go to the run's --output folder when E2E_SHOTS=1.

test.use({ serviceWorkers: "block" });

const content = (p: string) => JSON.parse(readFileSync(new URL(`../src/site/content/${p}`, import.meta.url), "utf8"));
const CASE = content("cases/sales-top-products.json") as { id: string; tasks: { id: string; reference: string; explanation: string }[] };
const DEBUG = content("debug/sql-region-order-count.json") as { id: string; broken: string; fixed: string; rootCause: string };
// Every Python debugging challenge: pandas and dataset CSVs go through the real Pyodide worker (2026-12-05 import-scan fix).
const PY_DEBUG_FILES = readdirSync(new URL("../src/site/content/debug/", import.meta.url)).filter((f) => /^py-.*\.json$/.test(f)).sort();

function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" || /hydrat/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 240)}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message.slice(0, 240)}`));
  return problems;
}
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Set the Monaco model whose current text starts with `prefix` (several editors can be on one page). */
async function setEditor(page: Page, prefix: string, value: string) {
  // expect.poll + evaluate, not waitForFunction: the site's CSP forbids the string eval waitForFunction polls with.
  await expect.poll(() => page.evaluate((p) => {
    const m = (window as unknown as { monaco?: { editor: { getModels: () => { getValue: () => string }[] } } }).monaco;
    return Boolean(m?.editor.getModels().some((x) => x.getValue().startsWith(p)));
  }, prefix), { timeout: 90_000 }).toBe(true);
  await page.evaluate(([p, v]) => {
    const m = (window as unknown as { monaco: { editor: { getModels: () => { getValue: () => string; setValue: (s: string) => void }[] } } }).monaco;
    m.editor.getModels().find((x) => x.getValue().startsWith(p))!.setValue(v);
  }, [prefix, value] as const);
}

test("prerendered HTML: metadata only, no reference, fix or root cause", async ({ page }) => {
  const c = await (await page.request.get(`/lab/cases/${CASE.id}`)).text();
  expect(c).toContain("Which products earn the revenue?");
  expect(c).not.toContain("<!--$!-->");
  for (const t of CASE.tasks) expect(c).not.toContain(t.reference.split("\n")[0]);
  const d = await (await page.request.get(`/lab/debug/${DEBUG.id}`)).text();
  expect(d).not.toContain(DEBUG.fixed.split("\n")[0].replace(/'/g, "&#x27;"));
  expect(d).not.toContain(DEBUG.rootCause.slice(0, 40));
  for (const p of ["/lab/cases", "/lab/debug", "/lab/pipeline"]) expect((await page.request.get(p)).status()).toBe(200);
});

test("case study: a task solved with the reference on real PGlite, finding filled", async ({ page }) => {
  const problems = watch(page);
  await page.goto(`/lab/cases/${CASE.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Which products earn the revenue?");
  const t = CASE.tasks[0];
  await expect(page.getByTestId(`case-task-panel-${t.id}`)).toBeVisible({ timeout: 60_000 });
  await setEditor(page, "-- Task 1:", t.reference);
  await expect(page.getByTestId("case-check")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("case-check").click();
  await expect(page.getByTestId("case-verdict")).toHaveAttribute("data-ok", "true", { timeout: 60_000 });
  await expect(page.getByTestId("case-verdict")).toContainText("ROWS MATCH");
  await expect(page.getByTestId("case-explanation")).toBeVisible();
  await expect(page.getByTestId(`case-finding-${t.id}`)).toHaveAttribute("data-filled", "true");
  await expect(page.getByTestId("case-task-status")).toContainText("passed");
  const stored = await page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k) ?? "").join("\n"));
  expect(stored).toContain(`case:${CASE.id}#${t.id}`);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(problems).toEqual([]);
});

test("SQL debugging: the broken code fails, the fix passes, the root cause appears", async ({ page }) => {
  const problems = watch(page);
  await page.goto(`/lab/debug/${DEBUG.id}`);
  await expect(page.getByTestId("debug-check")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("debug-run").click();
  await expect(page.getByTestId("debug-symptom")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("debug-check").click();
  await expect(page.getByTestId("debug-verdict")).toHaveAttribute("data-ok", "false", { timeout: 60_000 });
  await expect(page.getByTestId("debug-mistake-note")).toBeVisible();
  await expect(page.getByTestId("debug-root-cause")).toHaveCount(0);
  await setEditor(page, DEBUG.broken.slice(0, 20), DEBUG.fixed);
  await page.getByTestId("debug-check").click();
  await expect(page.getByTestId("debug-verdict")).toHaveAttribute("data-ok", "true", { timeout: 60_000 });
  await expect(page.getByTestId("debug-root-cause")).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(problems).toEqual([]);
});

for (const file of PY_DEBUG_FILES) {
  test(`Python debugging in Pyodide: ${file}: the broken code fails without a missing-module error, the fix passes (desktop only)`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "Pyodide and pandas download once; the desktop run covers the Python path");
    test.setTimeout(300_000);
    const d = content(`debug/${file}`) as { id: string; broken: string; fixed: string };
    const problems = watch(page);
    await page.goto(`/lab/debug/${d.id}`);
    await expect(page.getByTestId("debug-check")).toBeEnabled({ timeout: 60_000 });
    await page.getByTestId("debug-check").click();
    await expect(page.getByTestId("debug-verdict")).toHaveAttribute("data-ok", "false", { timeout: 240_000 });
    await expect(page.getByTestId("debug-verdict")).not.toContainText(/No module named|could not start|Failed to load/);
    await setEditor(page, d.broken.slice(0, 20), d.fixed);
    await page.getByTestId("debug-check").click();
    await expect(page.getByTestId("debug-verdict")).toHaveAttribute("data-ok", "true", { timeout: 120_000 });
    expect(problems).toEqual([]);
  });
}

test("debug index filters by language", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/lab/debug");
  const all = await page.getByTestId("debug-list").getByRole("listitem").count();
  await page.getByRole("button", { name: /^Python/ }).click();
  const py = await page.getByTestId("debug-list").getByRole("listitem").count();
  expect(py).toBeGreaterThan(0);
  expect(py).toBeLessThan(all);
  expect(await page.locator('[data-testid=debug-list] li[data-lang="sql"]').count()).toBe(0);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(problems).toEqual([]);
});

test("pipeline: the reference SQL transform and query pass all five stages", async ({ page }) => {
  test.setTimeout(180_000);
  const problems = watch(page);
  await page.goto("/lab/pipeline");
  await expect(page.getByTestId("pipe-run")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("pipe-ref-ask").click();
  await page.getByTestId("pipe-ref-yes").click();
  const [transform, analyse] = await page.getByTestId("pipe-reference").locator("pre").allTextContents();
  await setEditor(page, "-- Every column", transform);
  await setEditor(page, "SELECT status\nFROM orders", analyse);
  await page.getByTestId("pipe-run").click();
  await expect(page.getByTestId("pipe-outcome")).toBeVisible({ timeout: 120_000 });
  for (const s of ["extract", "validate", "transform", "load", "analyse"]) await expect(page.getByTestId(`stage-${s}`)).toHaveAttribute("data-status", "passed");
  await expect(page.getByTestId("pipe-outcome")).toContainText("Every stage passed");
  await expect(page.getByTestId("pipe-live")).toContainText("Analyse: PASSED");
  await expect(page.getByTestId("pipe-live")).toContainText("Every stage passed its checks.");
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(problems).toEqual([]);
});

test("pipeline: the reference Python transform runs in Pyodide and passes all five stages (desktop only)", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Pyodide and pandas download once; the desktop run covers the Python path");
  // Was fixme until 2026-12-05: pyodide.worker.ts scanned code + tests + CSV text joined for imports; CSV text broke the parse and
  // pandas was never loaded. The worker now scans each Python source separately.
  test.setTimeout(300_000);
  const problems = watch(page);
  await page.goto("/lab/pipeline");
  await expect(page.getByTestId("pipe-run")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("pipe-lang-python").click();
  await page.getByTestId("pipe-ref-ask").click();
  await page.getByTestId("pipe-ref-yes").click();
  const [transform, analyse] = await page.getByTestId("pipe-reference").locator("pre").allTextContents();
  await setEditor(page, "import pandas as pd", transform);
  await setEditor(page, "SELECT status\nFROM orders", analyse);
  await page.getByTestId("pipe-run").click();
  await expect(page.getByTestId("pipe-outcome")).toBeVisible({ timeout: 240_000 });
  for (const s of ["extract", "validate", "transform", "load", "analyse"]) await expect(page.getByTestId(`stage-${s}`)).toHaveAttribute("data-status", "passed");
  expect(problems).toEqual([]);
});

test("pipeline: the untouched starter transform fails Transform's result checks (review B1)", async ({ page }) => {
  test.setTimeout(180_000);
  const problems = watch(page);
  await page.goto("/lab/pipeline");
  await expect(page.getByTestId("pipe-run")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("pipe-run").click();
  await expect(page.getByTestId("pipe-outcome")).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId("stage-transform")).toHaveAttribute("data-status", "failed");
  await expect(page.getByTestId("stage-error-transform")).toContainText("CHECK FAILED");
  await expect(page.getByTestId("stage-status-load")).toContainText("blocked by Transform");
  await expect(page.getByTestId("pipe-live")).toContainText("Transform: FAILED");
  await expect(page.getByTestId("pipe-outcome")).toContainText("1 stage result recorded as attempts");
  expect(problems).toEqual([]);
});

test("pipeline: a broken transform fails at Transform and blocks the rest", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/lab/pipeline");
  await expect(page.getByTestId("pipe-run")).toBeEnabled({ timeout: 60_000 });
  await setEditor(page, "-- Every column", "SELECT no_such_column FROM orders_raw");
  await page.getByTestId("pipe-run").click();
  await expect(page.getByTestId("pipe-outcome")).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId("stage-transform")).toHaveAttribute("data-status", "failed");
  await expect(page.getByTestId("stage-status-load")).toContainText("blocked by Transform");
  await expect(page.getByTestId("stage-status-analyse")).toContainText("blocked by Transform");
  await expect(page.getByTestId("stage-error-transform")).toContainText("no_such_column");
  await expect(page.getByTestId("stage-help-transform")).toBeVisible();
  // The PGlite worker logs the learner's own failing statement to the console (the same exemption as
  // sql-practice-release-matrix.spec.ts); anything else is a problem.
  expect(problems.filter((p) => !/column "no_such_column" does not exist/.test(p))).toEqual([]);
});

test("screenshots, dark and paper", async ({ page }, info) => {
  test.skip(!process.env.E2E_SHOTS, "E2E_SHOTS=1 turns screenshots on");
  test.setTimeout(240_000);
  for (const theme of ["dark", "light"]) {
    await page.addInitScript((t) => localStorage.setItem("sqlp.theme", t), theme);
    for (const [name, url] of [["cases", "/lab/cases"], ["case", `/lab/cases/${CASE.id}`], ["debug-index", "/lab/debug"], ["debug", `/lab/debug/${DEBUG.id}`], ["pipeline", "/lab/pipeline"]] as const) {
      await page.goto(url);
      if (name === "case") await expect(page.getByTestId("case-check")).toBeEnabled({ timeout: 60_000 });
      if (name === "debug") { await expect(page.getByTestId("debug-check")).toBeEnabled({ timeout: 60_000 }); await page.getByTestId("debug-check").click(); await expect(page.getByTestId("debug-verdict")).toBeVisible({ timeout: 60_000 }); }
      if (name === "pipeline") { await expect(page.getByTestId("pipe-run")).toBeEnabled({ timeout: 60_000 }); await page.getByTestId("pipe-run").click(); await expect(page.getByTestId("pipe-outcome")).toBeVisible({ timeout: 120_000 }); }
      await page.waitForTimeout(800);
      await page.screenshot({ path: info.outputPath(`lab-${name}-${theme}-${info.project.name}.png`), fullPage: true });
    }
  }
});
