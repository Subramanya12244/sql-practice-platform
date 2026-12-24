/**
 * SQL editor upgrade on the real question page (/questions/q01-product-revenue), against a prerendered build:
 *   E2E_BASE_URL=http://localhost:58NN npx playwright test e2e/sqlviz-editor.spec.ts --project=desktop --project=mobile
 * Completion (aliases, CTE names), the Cmd/Ctrl+Enter focus rule, the formatter (loaded on demand), and the phone layout.
 * Decisions: docs/SQL_EDITOR_VISUALIZER_AUDIT.md S10, S13–S16. Gating: see sqlviz-helpers.ts (READY / needs()).
 */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { focusEditorEnd, getSql, needs, openQuestion, setSql, small } from "./sqlviz-helpers";
import { EDITOR_SELECTOR, editorEngine } from "./editor-helpers";

/** Open the suggestion widget at the caret and return the labels it shows. */
async function suggestions(page: Page): Promise<string[]> {
  await page.keyboard.press("Control+Space");
  const rows = page.locator(".monaco-editor .suggest-widget .monaco-list-row");
  await rows.first().waitFor({ timeout: 10_000 });
  const labels = await rows.evaluateAll((els) => els.map((e) => (e.getAttribute("aria-label") ?? e.textContent ?? "").trim()));
  await page.keyboard.press("Escape");
  return labels;
}

test.describe("sqlviz editor", () => {
  test("completion after an alias offers that table's columns, qualified by the alias, and nothing from other tables", async ({ page }) => {
    needs("completion");
    test.skip(small(page), "desktop: the suggestion widget is checked once");
    await openQuestion(page);
    await setSql(page, "SELECT p.\nFROM products p");
    await page.evaluate(() => {
      const ed = (window as unknown as { monaco: { editor: { getEditors: () => { setPosition(p: object): void; focus(): void }[] } } }).monaco.editor.getEditors()[0];
      ed.setPosition({ lineNumber: 1, column: 10 });
      ed.focus();
    });
    const got = (await suggestions(page)).join("\n");
    for (const col of ["product_name", "unit_price", "category_id"]) expect(got).toContain(col);
    expect(got, "customers columns are not offered after p.").not.toContain("company_name");
    expect(got, "never the unaliased table name (PostgreSQL rejects products.x under FROM products p)").not.toMatch(/products\.\w/);
  });

  test("completion offers CTE names in FROM and the CTE's own columns after its alias", async ({ page }) => {
    needs("completion");
    test.skip(small(page), "desktop only");
    await openQuestion(page);
    await setSql(page, "WITH order_totals AS (SELECT order_id, SUM(quantity) AS qty FROM order_details GROUP BY order_id)\nSELECT t.\nFROM order_t");
    await focusEditorEnd(page);
    expect((await suggestions(page)).join("\n")).toContain("order_totals");
    await setSql(page, "WITH order_totals AS (SELECT order_id, SUM(quantity) AS qty FROM order_details GROUP BY order_id)\nSELECT t.\nFROM order_totals t");
    await page.evaluate(() => {
      const ed = (window as unknown as { monaco: { editor: { getEditors: () => { setPosition(p: object): void; focus(): void }[] } } }).monaco.editor.getEditors()[0];
      ed.setPosition({ lineNumber: 2, column: 10 });
      ed.focus();
    });
    const got = (await suggestions(page)).join("\n");
    expect(got).toContain("qty");
    expect(got).toContain("order_id");
    expect(got).not.toContain("unit_price");
  });

  test("Cmd/Ctrl+Enter runs only when the editor has focus, never from another text field", async ({ page }) => {
    needs("run-shortcut");
    test.skip(small(page), "desktop: hardware keyboard");
    await openQuestion(page);
    // Another text field: before a run the question page has no text input outside Monaco, so run once with the button (5 rows),
    // then use the Results panel's "Filter rows…" box. Cmd/Ctrl+Enter typed there must not run the edited query (7 rows).
    await setSql(page, "SELECT product_id FROM products ORDER BY product_id LIMIT 5");
    await page.getByRole("button", { name: /Run All/ }).click();
    await expect(page.getByText(/^5 rows?$/).filter({ visible: true }).first()).toBeVisible({ timeout: 90_000 });
    await setSql(page, "SELECT product_id FROM products ORDER BY product_id LIMIT 7");
    const field = page.getByPlaceholder("Filter rows…").filter({ visible: true }).first();
    await field.click();
    await page.keyboard.press("ControlOrMeta+Enter");
    await page.waitForTimeout(1500);
    await expect(page.getByText(/^7 rows?$/)).toHaveCount(0);
    await expect(page.getByText(/^5 rows?$/).filter({ visible: true }).first()).toBeVisible();
    await focusEditorEnd(page);
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(page.getByText(/^7 rows?$/).filter({ visible: true }).first()).toBeVisible({ timeout: 90_000 });
  });

  test("Format reformats the query without changing it, and the formatter is downloaded only when asked for", async ({ page }) => {
    needs("format-lazy");
    test.skip(small(page), "desktop only");
    const formatterRequests: string[] = [];
    page.on("request", (r) => { if (/sql-formatter|formatSql|format-/i.test(new URL(r.url()).pathname)) formatterRequests.push(r.url()); });
    await openQuestion(page);
    await page.waitForLoadState("networkidle");
    expect(formatterRequests, "no formatter chunk on first load").toEqual([]);
    const sql = "select p.product_name, sum(od.quantity) as qty from products p join order_details od on od.product_id = p.product_id group by p.product_name order by qty desc limit 5";
    await setSql(page, sql);
    await page.getByRole("button", { name: /^Format/ }).first().click();
    await expect.poll(() => getSql(page)).not.toBe(sql);
    const formatted = await getSql(page);
    const tokens = (s: string) => s.toLowerCase().replace(/\s+/g, " ").replace(/\s*([(),])\s*/g, "$1").trim();
    expect(tokens(formatted)).toBe(tokens(sql));
    expect(formatted.split("\n").length).toBeGreaterThan(3);
    expect(formatterRequests.length, "the formatter chunk arrives on the first Format").toBeGreaterThan(0);
    // Run the formatted query: same rows as before.
    await page.getByRole("button", { name: /Run All/ }).click();
    await expect(page.getByText(/^5 rows?$/).filter({ visible: true }).first()).toBeVisible({ timeout: 90_000 });
  });

  // S10 (lead decision 2026-12-08): phones get A's sticky "Page sections" switcher (Problem / Editor / Results), not hidden tabs.
  // Every section stays in the page; a link scrolls to it and marks itself current.
  // Hybrid editor (owner decision 2026-12-15): the phone's editor is CodeMirror 6 (touch device), not Monaco.
  test("phone: the sticky Page sections switcher jumps to Problem, Editor and Results; nothing is hidden; the editor is CodeMirror", async ({ page }) => {
    needs("mobile-tabs");
    test.skip(!small(page), "mobile project only");
    await openQuestion(page);
    const nav = page.getByRole("navigation", { name: "Page sections" });
    await expect(nav).toBeVisible();
    for (const name of ["Problem", "Editor", "Results"]) await expect(nav.getByRole("link", { name })).toBeVisible();
    await expect(page.locator(EDITOR_SELECTOR).first()).toBeVisible();
    expect(await editorEngine(page)).toBe("codemirror");
    await expect(page.locator(".monaco-editor")).toHaveCount(0);
    await setSql(page, "SELECT product_id FROM products ORDER BY product_id LIMIT 4");
    await page.getByRole("button", { name: /Run All/ }).click();
    await nav.getByRole("link", { name: "Results" }).click();
    await expect(nav.getByRole("link", { name: "Results" })).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#pp-results")).toBeInViewport();
    await expect(page.locator("#pp-results table:has(th:text-is('#')) tbody tr")).toHaveCount(4, { timeout: 90_000 });
    // F3-04: once the scroll settles the underline stays on "Results" (it used to fall back to "Editor").
    await page.waitForTimeout(1500);
    await expect(nav.getByRole("link", { name: "Results" })).toHaveAttribute("aria-current", "true");
    // The switcher stays on screen while scrolled (sticky), and the other sections are still in the page, not hidden.
    await expect(nav).toBeInViewport();
    await nav.getByRole("link", { name: "Problem" }).click();
    await expect(page.locator("#question-pane")).toBeInViewport();
    await nav.getByRole("link", { name: "Editor" }).click();
    await expect(page.locator(EDITOR_SELECTOR).first()).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });
});
