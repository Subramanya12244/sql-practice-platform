/**
 * The upgraded SQL Practice visualizer on the real question page, against a prerendered build and an independent Node PGlite:
 *   E2E_BASE_URL=http://localhost:58NN npx playwright test e2e/sqlviz-visualizer.spec.ts --project=desktop --project=mobile
 * Learning | Database plan switch, timeline controls with CTE steps, structure tree <-> editor sync, correlated view, join
 * matched/unmatched, the UNION ALL label, refusal of data-changing SQL in Learning mode and of EXPLAIN ANALYZE for DML.
 * Queries are F_CASES cases (docs/sqlviz-audit/F_CASES.md); every number is checked against `reference()`, never against the page.
 * Decisions: docs/SQL_EDITOR_VISUALIZER_AUDIT.md S3, S4, S7, S8. Gating: see sqlviz-helpers.ts (READY / needs()).
 */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { CASES } from "../src/test/sqlvizCases.data";
import { closeReference, needs, openQuestion, openVisualizer, railLabels, reference, runAll, setSql, small, visualize } from "./sqlviz-helpers";

const sqlOf = (id: string) => CASES.find((c) => c.id === id)!.sql;
test.afterAll(async () => { await closeReference(); });

/** Monaco decorations whose text is `text` (the highlight the visualizer asked the editor for). */
async function highlighted(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    type M = { getAllDecorations(): { range: object; options: { className?: string | null; inlineClassName?: string | null } }[]; getValueInRange(r: object): string };
    const ed = (window as unknown as { monaco: { editor: { getEditors: () => { getModel(): M }[] } } }).monaco.editor.getEditors()[0];
    const m = ed.getModel();
    return m.getAllDecorations().filter((d) => d.options.className || d.options.inlineClassName).map((d) => m.getValueInRange(d.range));
  });
}

test.describe("sqlviz visualizer", () => {
  test("Learning | Database plan switch: plan mode shows the real EXPLAIN tree, labelled as estimates; learning mode comes back unchanged", async ({ page }) => {
    needs("mode-switch");
    await visualize(page, sqlOf("C04"));
    const modes = page.getByRole("radiogroup", { name: /mode/i });
    // The radios were renamed (S8): Learning is now "How SQL defines it", Database plan "How PostgreSQL ran it".
    await expect(modes.getByRole("radio", { name: "How SQL defines it" })).toBeChecked();
    const before = await railLabels(page);
    await modes.getByRole("radio", { name: "How PostgreSQL ran it" }).click();
    // The existing Execution plan test ids are kept (S8). Plain EXPLAIN = estimates, never "actual".
    const plan = page.getByTestId("classic-viz");
    await expect(plan.getByText(/Hash Join|Nested Loop|Merge Join|Seq Scan/).first()).toBeVisible({ timeout: 60_000 });
    await expect(plan.getByText(/estimate/i).first()).toBeVisible();
    await expect(page.getByTestId("plan-actual")).toHaveCount(0);
    await modes.getByRole("radio", { name: "How SQL defines it" }).click();
    expect(await railLabels(page)).toEqual(before);
  });

  test("timeline: a 3-CTE query gets a step per CTE plus the main query; Next/Previous/rail/Home/End keep every region in sync", async ({ page }) => {
    needs("timeline");
    await visualize(page, sqlOf("C12"));
    const labels = (await railLabels(page)).join(" | ");
    for (const cte of ["line", "order_totals", "big_orders"]) expect(labels, `a step for CTE ${cte}`).toContain(cte);
    const count = Number(await page.getByTestId("classic-viz").getAttribute("data-step-count"));
    expect(count, "more steps than the 4 main-query clauses (S7)").toBeGreaterThan(4);
    const at = async () => Number(await page.getByTestId("classic-viz").getAttribute("data-step-index"));
    expect(await at()).toBe(0);
    await page.getByRole("button", { name: "Next step" }).click();
    await expect.poll(at).toBe(1);
    await page.getByRole("button", { name: "Previous step" }).click();
    await expect.poll(at).toBe(0);
    await page.getByTestId("classic-step-rail").locator("button").nth(count - 1).click();
    await expect.poll(at).toBe(count - 1);
    for (const id of ["classic-sql", "classic-step-rail", "classic-explain", "classic-tables", "classic-progress"]) {
      await expect(page.getByTestId(id)).toHaveAttribute("data-step-index", String(count - 1));
    }
    await page.getByTestId("classic-viz").focus();
    await page.keyboard.press("Home");
    await expect.poll(at).toBe(0);
    // Row counts on the CTE steps are the real ones.
    const bigRows = (await reference("SELECT count(*) FROM (SELECT order_id FROM (SELECT order_id, SUM(unit_price*quantity*(1-discount)) t FROM order_details GROUP BY order_id) x WHERE t > (SELECT AVG(t) FROM (SELECT SUM(unit_price*quantity*(1-discount)) t FROM order_details GROUP BY order_id) y)) z")).rows[0][0];
    expect(labels + (await page.getByTestId("classic-viz").innerText())).toContain(String(bigRows));
  });

  test("structure tree <-> editor: selecting a CTE highlights its text in the editor, and the caret in a CTE selects its node", async ({ page }) => {
    needs("structure-sync");
    test.skip(small(page), "desktop: editor and visualizer side by side (the highlight is read from Monaco decorations; touch devices get CodeMirror)");
    await visualize(page, sqlOf("C12"));
    const tree = page.getByRole("tree");
    await tree.getByRole("treeitem", { name: /order_totals/ }).click();
    await expect.poll(() => highlighted(page).then((h) => h.join("\n"))).toContain("SUM(amount) AS total");
    await tree.getByRole("treeitem", { name: /big_orders/ }).click();
    await expect.poll(() => highlighted(page).then((h) => h.join("\n"))).toContain("WHERE total > (SELECT AVG(total) FROM order_totals)");
  });

  test("correlated subquery (C08): per-outer-row values are the real category averages, labelled as logical evaluation", async ({ page }) => {
    needs("correlated-view", "timeline");
    await visualize(page, sqlOf("C08"));
    const labels = await railLabels(page);
    const i = labels.findIndex((l) => /subquery|correlated|per (outer )?row/i.test(l));
    expect(i, `a correlated step in ${labels.join(" | ")}`).toBeGreaterThanOrEqual(0);
    await page.getByTestId("classic-step-rail").locator("button").nth(i).click();
    const view = page.getByTestId("classic-viz");
    await expect(view.getByText(/for each outer row|per outer row/i).first()).toBeVisible();
    await expect(view.getByText(/runs first|evaluates it again/i)).toHaveCount(0);
    const avgs = (await reference("SELECT ROUND(AVG(unit_price), 2)::text FROM products GROUP BY category_id")).rows.map((r) => String(r[0]));
    const text = await view.innerText();
    expect(avgs.some((a) => text.replace(/,/g, "").includes(a)), `one of the real averages ${avgs.join(", ")} is shown`).toBe(true);
  });

  test("LEFT JOIN (C03): the join step shows matched pairs and the 2 unmatched customers with NULLs", async ({ page }) => {
    needs("join-view", "timeline");
    await visualize(page, sqlOf("C03"));
    const labels = await railLabels(page);
    const i = labels.findIndex((l) => /join/i.test(l));
    await page.getByTestId("classic-step-rail").locator("button").nth(Math.max(i, 0)).click();
    const view = page.getByTestId("classic-viz");
    await expect(view.getByText(/unmatched/i).first()).toBeVisible();
    const text = await view.innerText();
    expect(text).toContain("FISSA");
    expect(text).toContain("PARIS");
    const matched = (await reference("SELECT count(*) FROM customers c JOIN orders o ON o.customer_id = c.customer_id")).rows[0][0];
    expect(text.replace(/,/g, "")).toContain(String(matched));
  });

  test("UNION ALL (C18) is labelled UNION ALL, not UNION, and keeps the duplicate rows", async ({ page }) => {
    needs("setop-label");
    await visualize(page, sqlOf("C18"));
    const labels = (await railLabels(page)).join(" | ");
    expect(labels).toMatch(/UNION ALL/);
    const n = (await reference(sqlOf("C18"))).rows.length;
    await expect(page.getByTestId("classic-viz").getByText(new RegExp(`\\b${n}\\b`)).first()).toBeVisible();
  });

  test("Learning mode refuses data-changing SQL (DML and a data-modifying CTE) with an honest message, and runs nothing", async ({ page }) => {
    needs("dml-refusal");
    await openQuestion(page);
    for (const sql of ["DELETE FROM orders WHERE order_id = 10248", "WITH gone AS (DELETE FROM orders WHERE order_id = 10248 RETURNING *) SELECT count(*) FROM gone"]) {
      await setSql(page, sql);
      await runAll(page).catch(() => undefined);
      await openVisualizer(page).catch(() => undefined);
      const view = page.getByTestId("classic-viz");
      await expect(view.getByText(/change[sd]? data|data-changing|read-only|not visuali[sz]/i).first()).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId("classic-step-rail").locator("button")).toHaveCount(0);
    }
    // Nothing was deleted: the page's own database still has the row.
    await setSql(page, "SELECT count(*) AS n FROM orders WHERE order_id = 10248");
    await runAll(page);
    await expect(page.locator("table:has(th:text-is('#')) tbody tr").first()).toContainText("1");
  });

  test("Database plan mode: plain EXPLAIN works for DML, but EXPLAIN ANALYZE is refused for it (S4)", async ({ page }) => {
    needs("mode-switch", "analyze-refusal");
    await openQuestion(page);
    await setSql(page, "UPDATE products SET unit_price = unit_price * 2 WHERE category_id = 1");
    await runAll(page).catch(() => undefined);
    await openVisualizer(page).catch(() => undefined);
    await page.getByRole("radio", { name: "How PostgreSQL ran it" }).click();
    const view = page.getByTestId("classic-viz");
    await expect(view.getByText(/Update on products|ModifyTable/).first()).toBeVisible({ timeout: 60_000 });
    const analyze = view.getByRole("button", { name: /EXPLAIN ANALYZE|actual/i });
    if (await analyze.count()) await expect(analyze.first()).toBeDisabled();
    await expect(view.getByText(/only for read-only|changes data|read-only queries/i).first()).toBeVisible();
    await expect(page.getByTestId("plan-actual")).toHaveCount(0);
    // A read-only query may be analysed, and the actual rows are labelled per loop.
    await setSql(page, sqlOf("C04"));
    await runAll(page);
    await openVisualizer(page);
    await page.getByRole("radio", { name: "How PostgreSQL ran it" }).click();
    page.once("dialog", (d) => d.accept());
    await page.getByTestId("classic-viz").getByRole("button", { name: /EXPLAIN ANALYZE|actual/i }).first().click();
    await expect(page.getByTestId("plan-actual").first()).toBeVisible({ timeout: 60_000 });
  });
});
