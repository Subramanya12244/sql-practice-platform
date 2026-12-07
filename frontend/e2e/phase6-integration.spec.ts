import { readFileSync } from "node:fs";
import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

// Phase 6 stage 5 (integration) against a prerendered build (E2E_BASE_URL), desktop (1440) and mobile (390): lab evidence reaches the
// dashboard (lab line and topic mastery), a failed debugging check is listed in the Mistake Notebook with a link back to the lab,
// and the navigation reaches the four lab pages. No console errors, no horizontal overflow.

test.use({ serviceWorkers: "block" });

const content = (p: string) => JSON.parse(readFileSync(new URL(`../src/site/content/${p}`, import.meta.url), "utf8"));
const CASE = content("cases/sales-top-products.json") as { id: string; tasks: { id: string; reference: string; topic: string }[] };
const DEBUG = content("debug/sql-region-order-count.json") as { id: string; title: string; broken: string; fixed: string; topic: string };
const FAILING = content("debug/sql-paid-revenue.json") as { id: string; title: string };

function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" || /hydrat/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 240)}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message.slice(0, 240)}`));
  return problems;
}
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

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

test("a case task and a debugging challenge solved: the dashboard shows the lab line and the topic's evidence", async ({ page }) => {
  test.setTimeout(240_000);
  expect(CASE.tasks[0].topic).toBe("sql:aggregations");
  expect(DEBUG.topic).toBe("sql:aggregations");
  const problems = watch(page);

  await page.goto("/dashboard");
  await expect(page.getByTestId("dash-lab-cases")).toHaveText("0 of 60", { timeout: 60_000 });
  await expect(page.getByTestId("dash-lab-debug")).toHaveText("0 of 30");
  await expect(page.locator('[data-domain="sql"] .df-topic__name', { hasText: /^Aggregations$/ })).toHaveCount(0);

  // Case task 1 with its reference, on the real PGlite worker.
  await page.goto(`/lab/cases/${CASE.id}`);
  await expect(page.getByTestId(`case-task-panel-${CASE.tasks[0].id}`)).toBeVisible({ timeout: 60_000 });
  await setEditor(page, "-- Task 1:", CASE.tasks[0].reference);
  await expect(page.getByTestId("case-check")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("case-check").click();
  await expect(page.getByTestId("case-verdict")).toHaveAttribute("data-ok", "true", { timeout: 60_000 });

  // Debugging challenge: the broken code fails once, the fix passes.
  await page.goto(`/lab/debug/${DEBUG.id}`);
  await expect(page.getByTestId("debug-check")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("debug-check").click();
  await expect(page.getByTestId("debug-verdict")).toHaveAttribute("data-ok", "false", { timeout: 60_000 });
  await setEditor(page, DEBUG.broken.slice(0, 20), DEBUG.fixed);
  await page.getByTestId("debug-check").click();
  await expect(page.getByTestId("debug-verdict")).toHaveAttribute("data-ok", "true", { timeout: 60_000 });

  await page.goto("/dashboard");
  await expect(page.getByTestId("dash-lab-cases")).toHaveText("1 of 60", { timeout: 60_000 });
  await expect(page.getByTestId("dash-lab-debug")).toHaveText("1 of 30");
  await expect(page.getByTestId("dash-lab")).toContainText("lab.capstones");
  // The topic now has evidence: the SQL ledger lists Aggregations as started, with the engine's reason (2 lab solves).
  const row = page.locator('[data-domain="sql"] .df-topic', { has: page.locator(".df-topic__name", { hasText: /^Aggregations$/ }) });
  await expect(row).toHaveCount(1);
  await expect(row.locator(".df-topic__reason")).toContainText(/2/);
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  // Solved after one failure: the notebook lists it as fixed, with a link back to the lab page.
  await page.goto("/mistakes");
  const fixed = page.locator('[data-help="mistake-row"]', { hasText: DEBUG.title });
  await expect(fixed).toBeVisible({ timeout: 60_000 });
  await expect(fixed).toContainText("Solved since");
  await expect(fixed.getByRole("link", { name: DEBUG.title })).toHaveAttribute("href", `/lab/debug/${DEBUG.id}`);
  expect(problems).toEqual([]);
});

test("a failed debugging check is listed in /mistakes, still open, with a link back to the challenge", async ({ page }) => {
  test.setTimeout(180_000);
  const problems = watch(page);
  await page.goto(`/lab/debug/${FAILING.id}`);
  await expect(page.getByTestId("debug-check")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("debug-check").click();
  await expect(page.getByTestId("debug-verdict")).toHaveAttribute("data-ok", "false", { timeout: 60_000 });

  await page.goto("/mistakes");
  const row = page.locator('[data-help="mistake-row"]', { hasText: FAILING.title });
  await expect(row).toBeVisible({ timeout: 60_000 });
  await expect(row).toContainText("Still open");
  await expect(row.getByRole("link", { name: FAILING.title })).toHaveAttribute("href", `/lab/debug/${FAILING.id}`);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await row.getByRole("link", { name: /Try it again in the lab/ }).click();
  await expect(page).toHaveURL(new RegExp(`/lab/debug/${FAILING.id}$`));
  await expect(page.getByTestId("debug-check")).toBeVisible({ timeout: 60_000 });
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(problems).toEqual([]);
});

test("the navigation reaches Datasets, SQL case studies, Debugging challenges and the Pipeline playground", async ({ page, isMobile }) => {
  const problems = watch(page);
  const links: [string, string][] = [["Datasets", "/datasets"], ["SQL case studies", "/lab/cases"], ["Debugging challenges", "/lab/debug"], ["Pipeline playground", "/lab/pipeline"]];
  for (const [name, href] of links) {
    await page.goto("/etl-builder"); // a Labs page: the Labs group is the open one
    let nav = page.getByRole("navigation", { name: "Main" });
    if (isMobile) {
      await page.getByRole("button", { name: "Open menu" }).click();
      nav = page.locator("#mobile-nav");
    }
    const link = nav.getByRole("link", { name, exact: true });
    // Open the Labs group only if it is closed. Reading aria-expanded (not isVisible) avoids a race with the drawer's opening
    // animation, where an instant visibility check said "hidden" and the click then closed the already open group (stage 3 QA).
    const labs = nav.getByRole("button", { name: "Labs", exact: true });
    await expect(labs).toBeVisible();
    if ((await labs.getAttribute("aria-expanded")) !== "true") await labs.click();
    await expect(link).toHaveAttribute("href", href);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // The header trail (navigation.ts breadcrumbFor) is shown from md up; the lab pages also render their own trail below it.
    if (!isMobile) await expect(page.getByRole("banner").getByTestId("breadcrumbs")).toContainText("Labs");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  }
  expect(problems).toEqual([]);
});
