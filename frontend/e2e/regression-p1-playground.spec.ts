/**
 * Regression P1 #5 (security/regression brief 2026-12-25): the Playground rolls every run back. A DELETE is visible inside its
 * own run and gone at the next run; transaction-control statements are refused, so a learner cannot COMMIT past the rollback.
 *   E2E_CHANNEL=chromium E2E_BASE_URL=http://127.0.0.1:4712 npx playwright test e2e/regression-p1-playground.spec.ts
 */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { setEditorText, waitForEditor } from "./editor-helpers";

test.describe.configure({ timeout: 150_000 });

async function openPlayground(page: Page) {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/playground?db=northwind");
  await waitForEditor(page);
}

async function run(page: Page, sql: string) {
  await setEditorText(page, sql);
  // The button reads "Run All" ("Run" on phones, with " All" for screen readers) and "Running…" while busy.
  const btn = page.getByRole("button", { name: "Run All", exact: true }).first();
  await btn.click();
  await expect(btn).toBeEnabled({ timeout: 90_000 });
}

/** The single value of a one-row, one-column result (column 1 of the table is the row number "#"). */
const firstCell = (page: Page) => page.getByLabel("Query result rows").locator("tbody tr").first().locator("td").nth(1);

test.describe("Playground isolation", () => {
  test("DELETE is seen inside its run and rolled back before the next run", async ({ page }) => {
    await openPlayground(page);
    await run(page, "DELETE FROM order_details;\nSELECT count(*) AS n FROM order_details;");
    await expect(firstCell(page)).toHaveText("0", { timeout: 90_000 });
    await run(page, "SELECT count(*) AS n FROM order_details;");
    await expect(firstCell(page)).toHaveText("250", { timeout: 60_000 });
  });

  for (const sql of [
    "BEGIN;\nDELETE FROM order_details;\nCOMMIT;",
    "COMMIT;",
    "DELETE FROM order_details;\nCOMMIT;\nSELECT count(*) FROM order_details;",
    "ROLLBACK;",
    "START TRANSACTION;",
    "END;",
  ]) {
    test(`transaction control is refused: ${sql.replace(/\n/g, " ")}`, async ({ page }) => {
      await openPlayground(page);
      await run(page, sql);
      await expect(page.getByText("Transaction control statements are not allowed here.").first()).toBeVisible({ timeout: 90_000 });
      await run(page, "SELECT count(*) AS n FROM order_details;");
      await expect(firstCell(page)).toHaveText("250", { timeout: 60_000 });
    });
  }
});
