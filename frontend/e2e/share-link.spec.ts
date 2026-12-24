/**
 * Share links on a real SQL question page (q01): make a link with the Share button, then open it in a second browser profile
 * (another learner, no draft) and in the same profile (own draft differs: the banner asks first). Nothing may run by itself.
 *   E2E_BASE_URL=http://localhost:5194 npx playwright test e2e/share-link.spec.ts --project=desktop
 */
import { expect, test, type Page } from "@playwright/test";
import { getEditorText, setEditorText, waitForEditor } from "./editor-helpers";

const desktop = (page: Page) => (page.viewportSize()?.width ?? 1440) >= 1024;
const Q01 = "/questions/q01-product-revenue";
const SHARED = "-- shared ✓ ünï\nSELECT product_name, unit_price\nFROM products\nWHERE unit_price > 50\nORDER BY unit_price DESC;";

async function openEditor(page: Page, url: string) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await waitForEditor(page);
}
const editorValue = (page: Page) => getEditorText(page);
const setEditor = (page: Page, v: string) => setEditorText(page, v);
const ranAnything = (page: Page) => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("sqlp.exec.")));

test.describe("share links", () => {
  test.beforeEach(({ page }) => { test.skip(!desktop(page), "checked once, on the desktop project"); });

  test("Share copies a link; another learner opens it without running; own draft is protected by the banner", async ({ page, browser, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openEditor(page, Q01);
    await setEditor(page, SHARED);
    await page.getByRole("button", { name: "Share code as a link" }).click();
    await expect(page.getByText(/Share link copied/)).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(new RegExp(`${Q01}#share=v1\\.[A-Za-z0-9_-]+$`));

    // Another learner (fresh profile, no draft): the shared query opens directly, nothing runs, and the hash is removed.
    const other = await browser.newContext();
    const p2 = await other.newPage();
    await openEditor(p2, link);
    await expect.poll(() => editorValue(p2), { timeout: 15_000 }).toBe(SHARED);
    await expect(p2.getByText(/Opened the shared query\. Nothing has run/)).toBeVisible();
    await expect(p2.getByTestId("shared-code-banner")).toHaveCount(0);
    expect(new URL(p2.url()).hash).toBe("");
    expect(new URL(p2.url()).pathname).toBe(Q01);
    expect(await ranAnything(p2)).toBe(false);
    await other.close();

    // The sharer edits their own draft, then opens the link: the banner asks. Keep mine keeps the draft.
    await setEditor(page, "SELECT 'mine';");
    await page.waitForTimeout(900); // the draft saves 600 ms after the last edit
    const p3 = await context.newPage();
    await openEditor(p3, link);
    const banner = p3.getByTestId("shared-code-banner");
    await expect(banner).toBeVisible({ timeout: 15_000 });
    expect(await editorValue(p3)).toBe("SELECT 'mine';");
    await banner.getByRole("button", { name: "Keep mine" }).click();
    await expect(banner).toHaveCount(0);
    expect(await editorValue(p3)).toBe("SELECT 'mine';");
    expect(new URL(p3.url()).hash).toBe("");

    // Same link again: Open shared code replaces the draft in the editor, still without running.
    await openEditor(p3, link);
    await p3.getByTestId("shared-code-banner").getByRole("button", { name: "Open shared code" }).click();
    await expect.poll(() => editorValue(p3)).toBe(SHARED);
    expect(new URL(p3.url()).hash).toBe("");
    expect(await ranAnything(p3)).toBe(false);
  });

  test("Playground: a link keeps its database (?db=) and the query survives the dataset switch", async ({ page, browser, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openEditor(page, "/playground?db=hr");
    await expect.poll(() => editorValue(page), { timeout: 20_000 }).toContain("FROM");
    const q = "SELECT 1 AS shared_from_hr;";
    await setEditor(page, q);
    await page.getByRole("button", { name: "Share code as a link" }).click();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/\/playground\?db=hr#share=v1\./);
    const other = await browser.newContext();
    const p2 = await other.newPage();
    await openEditor(p2, link);
    await expect.poll(() => editorValue(p2), { timeout: 20_000 }).toBe(q);
    await expect(p2.getByText(/Opened the shared query/)).toBeVisible();
    await p2.waitForTimeout(1500); // a late dataset switch would have replaced it by now
    expect(await editorValue(p2)).toBe(q);
    expect(new URL(p2.url()).search).toBe("?db=hr");
    expect(new URL(p2.url()).hash).toBe("");
    await other.close();
  });

  test("a damaged link shows a message and leaves the editor on the learner's code", async ({ page }) => {
    await openEditor(page, `${Q01}#share=v1.damaged!!`);
    await expect(page.getByRole("alert").filter({ hasText: /share link is damaged/ })).toBeVisible({ timeout: 15_000 });
    expect(await editorValue(page)).not.toContain("damaged");
  });
});
