import { expect, test } from "../fixtures";
import { focusEditorAt, setEditorText, waitForEditor } from "../editor-helpers";
import { attemptsOf, results, runButton, showEditor, submitButton, verdict } from "../regression-p0-helpers";
import { startTiming } from "./timing";

/**
 * Timing probe for q01-product-revenue (docs/production/PRODUCTION_PERFORMANCE.md). It splits one pass of the q01 grade matrix
 * into page load, editor ready, database ready, each grade and each assertion, and records how long the PGlite assets took to
 * download. It checks only that each submit is graded (the verdicts themselves are asserted by e2e/regression-p0-grading.spec.ts).
 * PGlite starts only when the workspace gets focus or a pointer press (PracticePanel `wantDb`); Submit is enabled before that, so
 * "Submit enabled" is not a database-ready signal. The probe focuses the editor and waits for the status pill's "Ready ·".
 * Opt-in, so the nightly full suite does not run it:
 *   E2E_TIMING=1 E2E_CHANNEL=chrome E2E_BASE_URL=https://dataforge.dataforge-learn.workers.dev \
 *     npx playwright test e2e/support/timing-q01.spec.ts --project=desktop --retries=0
 * Read-only against the site: it writes nothing but browser-local state.
 */
test.skip(!process.env.E2E_TIMING, "timing probe: set E2E_TIMING=1 to run it");

const SLUG = "q01-product-revenue";
const BODY = `SELECT
    p.product_id,
    p.product_name,
    ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS total_revenue
FROM products p
JOIN order_details od ON od.product_id = p.product_id
GROUP BY p.product_id, p.product_name`;
const ORDER = "\nORDER BY total_revenue DESC";
// The same eight inputs as the P0 grade matrix, in the same order.
const SUBMITS: [string, string][] = [
  ["reference", `${BODY}${ORDER};`],
  ["without ORDER BY", `${BODY};`],
  ["ORDER BY ASC", `${BODY}\nORDER BY total_revenue ASC;`],
  ["discount dropped", `${BODY.replace(" * (1 - od.discount)", "")}${ORDER};`],
  ["SELECT 1 AS x", "SELECT 1 AS x;"],
  ["LIMIT 5", `${BODY}${ORDER}\nLIMIT 5;`],
  ["hard-coded WHERE", `${BODY.replace("GROUP BY", "WHERE p.product_id < 78\nGROUP BY")}${ORDER};`],
  ["DELETE", "DELETE FROM products;"],
];

test("q01 timing: page load, database ready, grading, assertions", async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  page.on("dialog", (d) => void d.accept());
  const t = startTiming(page, testInfo);
  try {
    await t.phase("page load (goto + hydration)", () => page.goto(`/questions/${SLUG}`));
    await t.navigation();
    await t.phase("editor ready", async () => { await showEditor(page); await waitForEditor(page); });
    await t.phase("Submit enabled (not a database signal)", () => expect(submitButton(page)).toBeEnabled({ timeout: 60_000 }));
    await t.phase("database ready (focus editor -> status Ready)", async () => {
      await focusEditorAt(page);
      await expect(page.getByRole("status").filter({ hasText: "Ready ·" }).first()).toBeVisible({ timeout: 180_000 });
    });
    await t.phase("invalid SQL Run after engine ready: SQL Error shown", async () => {
      await setEditorText(page, "SELEC 1;");
      await runButton(page).click();
      await expect(results(page).getByText("SQL Error", { exact: true })).toBeVisible({ timeout: 60_000 });
    });
    for (const [i, [name, sql]] of SUBMITS.entries()) {
      await t.phase(`grade ${i + 1}: ${name}`, async () => {
        await setEditorText(page, sql);
        await submitButton(page).click();
        await expect.poll(() => attemptsOf(page, 1), { timeout: 60_000, intervals: [50] }).toBe(i + 1);
      });
      await t.phase(`assert ${i + 1}: verdict visible`, () => expect(verdict(page)).toBeVisible());
    }
  } finally {
    await t.finish();
  }
});
