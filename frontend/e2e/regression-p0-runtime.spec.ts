import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { setEditorText } from "./editor-helpers";
import { RUNAWAY, openQuestion, results, runButton, stopButton, stored, submitButton, verdict } from "./regression-p0-helpers";

/**
 * P0-4 (security-regression brief §2.2): Stop, the 8 s query limit and a database that does not start. None of them says
 * anything about the learner's SQL, so none may count as an attempt or a mistake (PracticePanel.tsx onRun/onSubmit,
 * dbStatus.runtimeFailureOf), and no verdict is shown.
 */
const SLUG = "q01-product-revenue";

async function expectNothingCounted(page: Page) {
  const p = await stored(page);
  expect(p.questions?.["1"]?.attempts ?? 0, "attempts").toBe(0);
  expect(p.mistakes?.["sql:1"], "mistake notebook").toBeUndefined();
  expect((p.events ?? []).filter((e) => e.ref === "sql:1" && e.t === "attempt"), "attempt events").toEqual([]);
  await expect(verdict(page)).toHaveCount(0);
}

/** Start `action` on the runaway query, press Stop while it runs, and expect the "Stopped" result. */
async function stopRunaway(page: Page, action: "run" | "submit") {
  await setEditorText(page, RUNAWAY);
  await (action === "run" ? runButton(page) : submitButton(page)).click();
  await expect(stopButton(page)).toBeVisible();
  await page.waitForTimeout(500); // let the query reach the database
  await stopButton(page).click();
  // Stop goes once this query has ended (a previous "Stopped" result may still be on screen until then).
  await expect(stopButton(page)).toHaveCount(0, { timeout: 15_000 });
  const box = results(page);
  await expect(box.getByText("Stopped", { exact: true })).toBeVisible();
  await expect(box).toContainText("Query stopped. The next run starts a fresh copy of the database.");
}

/** Start `action` on the runaway query and wait for the 8 s limit. */
async function timeOutRunaway(page: Page, action: "run" | "submit") {
  await setEditorText(page, RUNAWAY);
  const t0 = Date.now();
  await (action === "run" ? runButton(page) : submitButton(page)).click();
  // A previous Timeout may still be on screen: wait for this query to start (Stop shows) and to end (Stop goes).
  await expect(stopButton(page)).toBeVisible();
  await expect(stopButton(page)).toHaveCount(0, { timeout: 60_000 });
  const box = results(page);
  await expect(box.getByText("Timeout", { exact: true })).toBeVisible();
  await expect(box).toContainText("Query took longer than 8s and was stopped.");
  expect(Date.now() - t0, "not before the 8 s limit").toBeGreaterThanOrEqual(8_000);
}

test("Stop ends a runaway Run and a runaway Submit: neither is an attempt or a mistake", async ({ page }) => {
  test.setTimeout(240_000);
  await openQuestion(page, SLUG);
  await stopRunaway(page, "run");
  await stopRunaway(page, "submit");
  await expectNothingCounted(page);
  // The next run starts a fresh database and works.
  await setEditorText(page, "SELECT count(*) AS n FROM order_details;");
  await runButton(page).click();
  await expect(results(page)).toContainText("1 row", { timeout: 60_000 });
  await expect(results(page).getByRole("cell", { name: "250", exact: true })).toBeVisible();
});

test("8 s limit: a runaway Run and a runaway Submit show Timeout and are neither an attempt nor a mistake", async ({ page }) => {
  test.setTimeout(240_000);
  await openQuestion(page, SLUG);
  await timeOutRunaway(page, "run");
  await timeOutRunaway(page, "submit");
  await expectNothingCounted(page);
});

test.describe("database start failure", () => {
  // The service worker would answer asset requests from its cache; with it blocked page.route sees the worker's fetches too.
  test.use({ serviceWorkers: "block" });
  /** The PGlite engine assets and the dataset the worker downloads at start-up. */
  const PGLITE_ASSETS = /\/data\/northwind\.sql(\?|$)|\/assets\/(pglite|initdb)[^/]*\.(wasm|data)(\?|$)/;

  test("assets blocked: Run and Submit show Database not started, nothing is counted", async ({ page }) => {
    test.setTimeout(240_000);
    const blocked: string[] = [];
    await page.context().route(PGLITE_ASSETS, (r) => { blocked.push(r.request().url()); return r.abort(); });
    await openQuestion(page, SLUG, { waitDb: false });
    await setEditorText(page, "SELECT 1;");
    await runButton(page).click();
    const box = results(page);
    await expect(box.getByText("Database not started", { exact: true })).toBeVisible({ timeout: 90_000 });
    await expect(box).toContainText("The practice database could not start, so your query was not run. Try again.");
    expect(blocked.length, "a PGlite asset request was blocked").toBeGreaterThan(0);
    await expectNothingCounted(page);

    await setEditorText(page, "SELECT 2;");
    await expect(submitButton(page)).toBeEnabled();
    await submitButton(page).click();
    await expect(box).toContainText("The practice database could not start", { timeout: 90_000 });
    await expect(box.getByText("Database not started", { exact: true })).toBeVisible();
    await expect(submitButton(page)).toBeEnabled();
    await expectNothingCounted(page);
  });

  test("60 s start limit: a dataset download that never finishes ends as Database not started, nothing is counted", async ({ page }) => {
    test.setTimeout(240_000);
    // Hold the dataset request open: start-up runs into STARTUP_TIMEOUT_MS (dbStatus.ts), not the 8 s query limit.
    await page.context().route(/\/data\/northwind\.sql(\?|$)/, () => new Promise<void>(() => undefined));
    await openQuestion(page, SLUG, { waitDb: false });
    await setEditorText(page, "SELECT 1;");
    const t0 = Date.now();
    await runButton(page).click();
    const box = results(page);
    await expect(box.getByText("Database not started", { exact: true })).toBeVisible({ timeout: 120_000 });
    await expect(box).toContainText("The practice database took longer than 60 s to load");
    expect(Date.now() - t0).toBeGreaterThanOrEqual(55_000);
    await expectNothingCounted(page);
  });
});
