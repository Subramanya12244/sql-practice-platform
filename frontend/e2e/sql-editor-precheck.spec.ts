/**
 * The editor's semantic pre-run check (lib/sqlEditor/sqlCheck.ts) and the learner hint after a failed run, on a real question page.
 *   E2E_BASE_URL=http://localhost:5192 npx playwright test e2e/sql-editor-precheck.spec.ts --project=desktop
 *
 * Before Run: typing a query with an unknown column puts a "df-prepare" marker on that column (PREPARE against the page's own
 * PGlite database, never executed), with the hint in the marker message. After Run: the results panel shows PostgreSQL's raw
 * message and the hint under it.
 */
import { expect, test, type Page } from "@playwright/test";

type Marker = { owner: string; message: string; startLineNumber: number; startColumn: number; endColumn: number };
type MonacoWin = { monaco: { editor: { getEditors(): { setValue(v: string): void; focus(): void; getModel(): { getValueInRange(r: unknown): string } }[]; getModelMarkers(f: { owner?: string }): Marker[] } } };

async function openQ01(page: Page) {
  await page.goto("/questions/q01-product-revenue");
  await page.locator(".monaco-editor").first().waitFor({ timeout: 60_000 });
  await page.waitForFunction(() => (window as unknown as { monaco?: { editor: { getModels(): { getLanguageId(): string }[] } } }).monaco?.editor.getModels()[0]?.getLanguageId() === "dfsql", null, { timeout: 30_000 });
}

const prepareMarkers = (page: Page) => page.evaluate(() => {
  const w = window as unknown as MonacoWin;
  const model = w.monaco.editor.getEditors()[0].getModel();
  return w.monaco.editor.getModelMarkers({ owner: "df-prepare" }).map((m) => ({
    message: m.message,
    text: model.getValueInRange({ startLineNumber: m.startLineNumber, startColumn: m.startColumn, endLineNumber: m.startLineNumber, endColumn: m.endColumn }),
  }));
});

test.describe("SQL editor pre-run check", () => {
  test.beforeEach(({ page }) => { test.skip((page.viewportSize()?.width ?? 1440) < 1024, "desktop only (touch devices get the CodeMirror editor)"); });

  test("marks an unknown column before running, then shows the hint after running", async ({ page }) => {
    test.setTimeout(150_000);
    await openQ01(page);
    // Focus starts the page's database; the check waits for it (it never starts one itself).
    await page.locator(".monaco-editor .view-lines").first().click();

    const sql = "SELECT product_name, prodct_id\nFROM products\nLIMIT 3;";
    await page.evaluate((text) => {
      const ed = (window as unknown as MonacoWin).monaco.editor.getEditors()[0];
      ed.setValue(text);
      ed.focus();
    }, sql);

    // Before Run: a df-prepare marker on the misspelt column, raw message first, the hint (with the likely fix) after.
    await expect.poll(async () => (await prepareMarkers(page)).map((m) => m.text), { timeout: 45_000, intervals: [500] }).toEqual(["prodct_id"]);
    const [marker] = await prepareMarkers(page);
    expect(marker.message.split("\n")[0]).toBe('column "prodct_id" does not exist');
    expect(marker.message).toMatch(/Unknown column: Did you mean product_id\?/);
    // Nothing ran: the results panel still invites a first run.
    await expect(page.getByText("Run a query to see results here.")).toBeVisible();

    // After Run: the raw PostgreSQL message and the hint in the results panel.
    await page.getByRole("button", { name: /Run All/ }).click();
    await expect(page.getByText('column "prodct_id" does not exist').first()).toBeVisible({ timeout: 45_000 });
    const hint = page.getByTestId("sql-error-hint");
    await expect(hint).toBeVisible();
    await expect(hint).toContainText("Unknown column.");
    await expect(hint).toContainText("Did you mean product_id?");
    // One message per spot: the run's own marker replaces the pre-run one on the same token.
    await expect.poll(async () => (await prepareMarkers(page)).length).toBe(0);
  });
});
