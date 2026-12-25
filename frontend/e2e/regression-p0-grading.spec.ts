import { expect, test } from "./fixtures";
import { setEditorText } from "./editor-helpers";
import { openQuestion, referenceOf, results, runButton, stored, submitCounted, verdict, verdictLabel } from "./regression-p0-helpers";

/**
 * P0-1 — SQL grade matrix on q01-product-revenue (security-regression brief §2.2, §2.3). Every expected string below was checked
 * against the app (local production build of c5dc596) before it was written down. Q1 has 75 product rows in the reduced dataset.
 */
const SLUG = "q01-product-revenue";
const BODY = `SELECT
    p.product_id,
    p.product_name,
    ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS total_revenue
FROM products p
JOIN order_details od ON od.product_id = p.product_id
GROUP BY p.product_id, p.product_name`;
const ORDER = "\nORDER BY total_revenue DESC";

type Row = { name: string; sql: string; label: RegExp; says: string[] };
const MATRIX: Row[] = [
  { name: "reference", sql: `${BODY}${ORDER};`, label: /^ROWS MATCH 75\/75$/i, says: ["Correct! Your query produces the expected result."] },
  { name: "reference without ORDER BY", sql: `${BODY};`, label: /^ROW ORDER OR COLUMNS DIFFER$/i, says: ["The rows are right, but the order is not.", "Expected order: ORDER BY total_revenue DESC"] },
  { name: "reference with ORDER BY ... ASC", sql: `${BODY}\nORDER BY total_revenue ASC;`, label: /^ROW ORDER OR COLUMNS DIFFER$/i, says: ["The rows are right, but the order is not."] },
  { name: "discount dropped", sql: `${BODY.replace(" * (1 - od.discount)", "")}${ORDER};`, label: /^ROWS DIFFER 6\/75$/i, says: ["69 expected row(s) are missing and 69 unexpected row(s) appear"] },
  { name: "SELECT 1 AS x", sql: "SELECT 1 AS x;", label: /^ROWS DIFFER$/i, says: ["Missing column(s): product_id, product_name, total_revenue."] },
  { name: "reference + LIMIT 5", sql: `${BODY}${ORDER}\nLIMIT 5;`, label: /^ROWS DIFFER 5\/75$/i, says: ["Your query returned: 5 rows", "Expected result: 75 rows"] },
  { name: "reference + WHERE p.product_id < 78 (hard-coded)", sql: `${BODY.replace("GROUP BY", "WHERE p.product_id < 78\nGROUP BY")}${ORDER};`, label: /^ROWS DIFFER ON HIDDEN DATA$/i, says: ["Matches the sample data, but fails a hidden test case."] },
  { name: "DELETE FROM products", sql: "DELETE FROM products;", label: /^ROWS DIFFER$/i, says: ["This statement is not allowed in this exercise."] },
];

test("q01 grade matrix: each submit gets the right verdict and counts as one attempt", async ({ page }) => {
  test.setTimeout(360_000);
  // The prompt's reference is what the app itself grades against: keep the matrix honest if it ever changes.
  expect((await referenceOf(page, SLUG)).replace(/\s+/g, " ").trim()).toBe(`${BODY}${ORDER};`.replace(/\s+/g, " ").trim());
  await openQuestion(page, SLUG);
  for (const row of MATRIX) {
    await test.step(row.name, async () => {
      await submitCounted(page, 1, row.sql);
      await expect.soft(verdictLabel(page), row.name).toHaveText(row.label);
      for (const s of row.says) await expect.soft(verdict(page), row.name).toContainText(s);
    });
  }
  // Only the first submit was correct; the seven wrong ones are in the mistake notebook. The DELETE was refused, so the
  // practice database still has every product: the reference passes again (a solved question still counts a re-submit).
  const p = await stored(page);
  expect(p.questions?.["1"]?.attempts).toBe(MATRIX.length);
  expect(p.questions?.["1"]?.solvedAt).toBeTruthy();
  expect(p.mistakes?.["sql:1"]?.count).toBe(MATRIX.length - 1);
  await submitCounted(page, 1, `${BODY}${ORDER};\n`);
  await expect(verdictLabel(page)).toHaveText(/^ROWS MATCH 75\/75$/i);
});

test("Run with an unknown column: SQL Error, PostgreSQL's message and a hint", async ({ page }) => {
  await openQuestion(page, SLUG);
  await setEditorText(page, "SELECT employee_id FROM products;");
  await runButton(page).click();
  const box = results(page);
  await expect(box.getByText("SQL Error", { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(box.getByText('column "employee_id" does not exist').first()).toBeVisible();
  await expect(page.getByTestId("sql-error-hint")).toBeVisible();
  await expect(verdict(page)).toHaveCount(0); // a Run never grades
});

// Quirk from §2.3, checked on c5dc596: a typo in the first keyword is refused by the read-only policy as if it changed data.
// BUG: src/site/workspace/adapters/sql/policy.ts:463 (`default: refuse(f)`) sends every unknown verb to the refusal at :385,
// so "SELEC 1;" reads "SELEC statements change data, the schema or the session." instead of PostgreSQL's syntax error.
// Observed: Run shows heading "SQL Error" with that refusal; Submit shows "ROWS DIFFER / This statement is not allowed in
// this exercise." and counts an attempt (kind "SQL error"). The refused Run is also counted in the mistake log (runErrors).
test.describe("SELEC 1 (typo in the first keyword)", () => {
  test("Run reports a syntax error, not a read-only refusal", async ({ page }) => {
    test.fail(true, "BUG policy.ts:463 — an unknown first keyword is refused as a data-changing statement");
    await openQuestion(page, SLUG);
    await setEditorText(page, "SELEC 1;");
    await runButton(page).click();
    const box = results(page);
    await expect(box.getByText("SQL Error", { exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(box).not.toContainText("change data", { timeout: 2_000 });
    await expect(box).toContainText(/syntax error/i, { timeout: 2_000 });
  });

  test("Submit reports a syntax error, not \"This statement is not allowed\"", async ({ page }) => {
    test.fail(true, "BUG policy.ts:463 — an unknown first keyword is refused as a data-changing statement");
    await openQuestion(page, SLUG);
    await submitCounted(page, 1, "SELEC 1;");
    await expect(verdict(page)).not.toContainText("not allowed", { timeout: 2_000 });
    await expect(verdict(page)).toContainText(/syntax error/i, { timeout: 2_000 });
  });
});
