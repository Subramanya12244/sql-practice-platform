import { expect, test } from "./fixtures";
import { getEditorText } from "./editor-helpers";
import { attemptsOf, openQuestion, referenceOf, results, showEditor, submitCounted, verdict, verdictLabel } from "./regression-p0-helpers";

/** P0-2 and P0-3 (security-regression brief §2.2): no verdict carries into the next question; join type and exact arithmetic. */

test("q01 correct, then Next question: q02 opens with no verdict, its own starter and no results", async ({ page }) => {
  test.setTimeout(240_000);
  const ref = await referenceOf(page, "q01-product-revenue");
  await openQuestion(page, "q01-product-revenue");
  await submitCounted(page, 1, ref);
  await expect(verdictLabel(page)).toHaveText(/^ROWS MATCH 75\/75$/i);
  // The solved banner's link (the header arrow is labelled "Next question: Q2 ...").
  await page.getByRole("link", { name: "Next question", exact: true }).click();
  await expect(page).toHaveURL(/\/questions\/q02-category-revenue$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Category Revenue");
  await showEditor(page);
  await expect.poll(() => getEditorText(page), { timeout: 30_000 }).toMatch(/^-- Q2: Category Revenue/);
  expect(await getEditorText(page)).not.toContain("total_revenue DESC");
  await expect(verdict(page)).toHaveCount(0);
  await expect(results(page)).toContainText("Run a query to see results here.");
  await expect(page.getByText("Nice — solved!")).toHaveCount(0);
  expect(await attemptsOf(page, 2)).toBe(0);
});

test("outer join (Q35): the same query with INNER JOIN fails on the hidden data", async ({ page }) => {
  test.setTimeout(240_000);
  const slug = "q35-categories-and-number-of-products";
  const ref = await referenceOf(page, slug);
  expect(ref).toMatch(/left join/i);
  const inner = ref.replace(/left\s+join/i, "JOIN");
  await openQuestion(page, slug);
  // Every category has products in the sample data, so only the hidden data (an empty category) tells the joins apart.
  await submitCounted(page, 35, inner);
  await expect(verdictLabel(page)).toHaveText(/^ROWS DIFFER ON HIDDEN DATA$/i);
  await expect(verdict(page)).toContainText("an INNER JOIN drops them; did you mean LEFT JOIN");
  // Control: the LEFT JOIN reference passes.
  await submitCounted(page, 35, ref);
  await expect(verdictLabel(page)).toHaveText(/^ROWS MATCH 8\/8$/i);
  await expect(verdict(page)).toContainText("Correct!");
});

test("discount (Q1): exact numeric arithmetic, discount::numeric before the sum, is accepted", async ({ page }) => {
  test.setTimeout(240_000);
  const ref = await referenceOf(page, "q01-product-revenue");
  const exact = ref.replace("(1 - od.discount))::numeric", "(1 - od.discount::numeric))");
  expect(exact).not.toBe(ref);
  await openQuestion(page, "q01-product-revenue");
  await submitCounted(page, 1, exact);
  await expect(verdictLabel(page)).toHaveText(/^ROWS MATCH 75\/75$/i);
  await expect(verdict(page)).toContainText("Correct! Your query produces the expected result.");
});
