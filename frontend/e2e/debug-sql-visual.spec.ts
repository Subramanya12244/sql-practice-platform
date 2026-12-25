import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { setEditorText, waitForEditor } from "./editor-helpers";
import { useCdnCache } from "./cdnCache";

// Monaco and Pyodide come from their CDN; cache them on disk for the run so a slow connection does not decide the result.
useCdnCache(test);

/**
 * SQL Debug Studio visuals (components/debug/sql, workstream E5) on real pages, desktop and mobile:
 *  - Question page, JOIN + GROUP BY: Step over reaches the JOIN checkpoint; its input counts, matched pairs and output are numbers.
 *  - Playground, window query: selecting an output row highlights that row's frame rows.
 *  - Plan tab: Show plan renders tree nodes.
 * Each view is checked with axe (WCAG 2.1 A/AA) and for horizontal overflow at the viewport width. No screenshots.
 * Run: E2E_BASE_URL=http://localhost:5205 npx playwright test e2e/debug-sql-visual.spec.ts --workers=1 (needs the PGlite CDN).
 */
test.describe.configure({ timeout: 300_000 });

/**
 * Optional editor override (E2E_EDITOR=codemirror adds `?editor=codemirror`, the engine switch meant for tests). Default runs use
 * each device's own editor (Monaco on desktop). The override lets the wide layout be checked on a dev server without Monaco.
 */
const withEditor = (url: string) => (process.env.E2E_EDITOR ? `${url}?editor=${process.env.E2E_EDITOR}` : url);

const studio = (page: Page) => page.getByTestId("debug-studio");
const status = (page: Page) => page.getByTestId("debug-status");

async function expectAxeClean(page: Page, label: string) {
  const res = await new AxeBuilder({ page }).include('[data-testid="debug-studio"]').exclude(".monaco-editor").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const list = res.violations.map((v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(list, `${label}: axe violations`).toEqual([]);
}

async function expectNoPageOverflow(page: Page) {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(o.sw, "no horizontal page overflow").toBeLessThanOrEqual(o.cw + 1);
}

async function openStudio(page: Page, url: string, sql: string, isMobile: boolean) {
  await page.goto(withEditor(url));
  if (isMobile && url.startsWith("/questions/")) await page.getByRole("navigation", { name: "Page sections" }).getByRole("link", { name: "Editor" }).click();
  await waitForEditor(page);
  await setEditorText(page, sql);
  await page.getByRole("button", { name: "Debug", exact: true }).click();
  await expect(studio(page)).toBeVisible();
  // Wait for the first checkpoint or a failure; a failure is reported with the Errors tab's text so the cause is readable.
  await expect(status(page)).toContainText(/Stage 1 of \d+|Stopped with an error/, { timeout: 120_000 });
  const text = (await status(page).textContent()) ?? "";
  if (/Stopped with an error/.test(text)) {
    await studio(page).getByRole("tab", { name: /^Errors/ }).click();
    const err = await studio(page).getByRole("tabpanel").textContent();
    throw new Error(`Debug session failed: ${text} ${err ?? ""}`);
  }
}

/** The tab that holds the stage detail (phones show the checkpoint list in its own tab first). */
async function showDetail(page: Page) {
  const tab = studio(page).getByRole("tab", { name: "Detail" });
  if (await tab.getAttribute("aria-selected") !== "true") await tab.click();
}

test("JOIN + GROUP BY: step to the JOIN checkpoint and read its numbers", async ({ page, isMobile }) => {
  const sql = "SELECT c.category_name, count(*) AS products\nFROM products p\nJOIN categories c ON c.category_id = p.category_id\nGROUP BY c.category_name;";
  await openStudio(page, "/questions/q01-product-revenue/", sql, isMobile);
  if (!isMobile) await expect(studio(page).getByText("Logical inspection checkpoints (not PostgreSQL breakpoints)")).toBeVisible();
  await studio(page).getByRole("button", { name: "Step over" }).click();
  await expect(status(page)).toContainText(/Stage 2 of \d+/);
  await showDetail(page);
  const detail = studio(page).getByTestId("debug-stage-detail");
  await expect(detail.getByRole("heading", { name: "JOIN", exact: true })).toBeVisible();
  const nums = studio(page).getByTestId("debug-join-numbers");
  await expect(nums).toBeVisible();
  for (const label of ["Left input", "Right input", "Matched pairs", "Output rows"]) {
    await expect(nums.getByText(label, { exact: true }).locator("xpath=following-sibling::dd")).toHaveText(/^\d[\d,]*$/);
  }
  await expect(studio(page).getByTestId("debug-join")).toContainText(/matched pairs? = \d+ rows/);
  await expectNoPageOverflow(page);
  await expectAxeClean(page, "JOIN checkpoint");
});

test("window query: selecting a row highlights its frame rows; Plan tab renders nodes", async ({ page, isMobile }) => {
  const sql = "SELECT order_id, employee_id, freight,\n  SUM(freight) OVER (PARTITION BY employee_id ORDER BY order_id) AS running\nFROM orders\nWHERE order_id < 10300;";
  await openStudio(page, "/playground/", sql, isMobile);
  // Go to the window checkpoint through the checkpoint list.
  if (isMobile) await studio(page).getByRole("tab", { name: "Stages" }).click();
  await studio(page).getByTestId("debug-units").getByRole("button", { name: /Window/ }).click();
  await expect(studio(page).locator('[data-current="true"]')).toContainText("Window");
  await showDetail(page);
  const rows = studio(page).getByTestId("debug-window-rows");
  await expect(rows).toBeVisible();
  await rows.getByRole("button", { name: /^Select row 4\b/ }).click();
  await expect(rows.locator('tbody tr[data-mark="selected"]')).toHaveCount(1);
  expect(await rows.locator('tbody tr[data-mark="frame"]').count()).toBeGreaterThan(0);
  await expect(studio(page).getByTestId("debug-window-summary")).toContainText(/Row 4; partition of \d+ rows?; frame holds \d+ rows?/);
  await expectNoPageOverflow(page);
  await expectAxeClean(page, "window inspector");

  await studio(page).getByRole("tab", { name: "Plan" }).click();
  await expect(studio(page).getByText("This is PostgreSQL's physical plan; the Stages tab shows logical order.")).toBeVisible();
  await studio(page).getByRole("button", { name: "Show plan (EXPLAIN)" }).click();
  const tree = studio(page).getByRole("tree", { name: "Execution plan" });
  await expect(tree).toBeVisible({ timeout: 60_000 });
  expect(await tree.getByRole("treeitem").count()).toBeGreaterThan(0);
  await expectNoPageOverflow(page);
  await expectAxeClean(page, "plan tab");
});
