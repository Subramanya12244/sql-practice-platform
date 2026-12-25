/**
 * Regression P1 #7 (security/regression brief 2026-12-25): SQL Visualizer share links. /query-visualizer?sql=&db=&step=N opens the
 * query on that dataset at step N+1; a data-changing statement in a link is put in the editor but held back; Copy link builds a
 * link that reopens the same query and step.
 *   E2E_CHANNEL=chromium E2E_BASE_URL=http://127.0.0.1:4712 npx playwright test e2e/regression-p1-viz-links.spec.ts
 */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { getEditorText, waitForEditor } from "./editor-helpers";

test.describe.configure({ timeout: 120_000 });

const enc = (sql: string) => Buffer.from(sql, "utf8").toString("base64url");
const GROUP_SQL = "SELECT country, COUNT(*) FROM customers GROUP BY country ORDER BY country;";
const BRIEF_LINK = "/query-visualizer?sql=U0VMRUNUIGNvdW50cnksIENPVU5UKCopIEZST00gY3VzdG9tZXJzIEdST1VQIEJZIGNvdW50cnkgT1JERVIgQlkgY291bnRyeTs&db=northwind&step=2";

/** The visualizer's current-step heading: "Logical step N of M: …". */
const stepText = (page: Page) => page.getByRole("heading", { name: /^Logical step \d+ of \d+/ }).first();

async function openLink(page: Page, url: string) {
  await page.goto(url);
  await waitForEditor(page);
}

test.describe("visualizer share links", () => {
  test("the brief's link opens the GROUP BY query on Northwind at Step 3", async ({ page }) => {
    await openLink(page, BRIEF_LINK);
    await expect.poll(() => getEditorText(page), { timeout: 20_000 }).toBe(GROUP_SQL);
    await expect(page.getByTestId("viz-dataset")).toHaveValue("northwind");
    await expect(stepText(page)).toHaveText(/^Logical step 3 of \d+/, { timeout: 60_000 });
  });

  test("db= picks the dataset and step= other values land on their step", async ({ page }) => {
    await openLink(page, `/query-visualizer?sql=${enc("SELECT department_id, COUNT(*) FROM employees GROUP BY department_id;")}&db=hr&step=1`);
    await expect(page.getByTestId("viz-dataset")).toHaveValue("hr");
    await expect(stepText(page)).toHaveText(/^Logical step 2 of \d+/, { timeout: 60_000 });
  });

  test("a DELETE link is put in the editor but held back, never visualized", async ({ page }) => {
    const del = "DELETE FROM customers WHERE country = 'Germany';";
    await openLink(page, `/query-visualizer?sql=${enc(del)}&db=northwind&step=1`);
    await expect.poll(() => getEditorText(page), { timeout: 20_000 }).toBe(del);
    await expect(page.getByTestId("share-held")).toContainText("This shared statement may change data, so it was not visualized automatically.");
    await expect(page.getByText("Pick an example or write a query, then press Visualize.")).toBeVisible();
    await expect(page.getByTestId("viz-copy-link")).toHaveCount(0);
    await expect(stepText(page)).toHaveCount(0);
  });

  test("Copy link copies a link that reopens the same query and step", async ({ page, context, browser }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openLink(page, BRIEF_LINK);
    await expect(stepText(page)).toHaveText(/^Logical step 3 of \d+/, { timeout: 60_000 });
    await page.getByTestId("viz-copy-link").click();
    const note = page.getByTestId("viz-share-note");
    await expect(note).toContainText("Link copied: it opens this query on Northwind at step 3.");
    const link = await page.evaluate(() => navigator.clipboard.readText());
    const u = new URL(link);
    expect(u.pathname).toBe("/query-visualizer");
    expect(u.searchParams.get("db")).toBe("northwind");
    expect(u.searchParams.get("step")).toBe("2");
    expect(Buffer.from(u.searchParams.get("sql") ?? "", "base64url").toString("utf8")).toBe(GROUP_SQL);
    await expect(note.getByRole("textbox", { name: "Share link" })).toHaveValue(link);

    const other = await browser.newContext();
    const p2 = await other.newPage();
    await p2.goto(link);
    await expect(stepText(p2)).toHaveText(/^Logical step 3 of \d+/, { timeout: 60_000 });
    await other.close();
  });
});
