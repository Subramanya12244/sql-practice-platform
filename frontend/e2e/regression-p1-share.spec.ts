/**
 * Regression P1 #6 (security/regression brief 2026-12-25): share links (#share=v1.…) beyond what e2e/share-link.spec.ts covers.
 * share-link.spec.ts already checks: Share button makes a link, another learner opens SQL without running, own-draft banner
 * (Keep mine / Open shared code), Playground ?db=, and one damaged token (v1.damaged!!). Added here: the fixed SQL and Python
 * tokens from the brief, a v1.@@@ token, a v2. token, a link in the other language, and the Python own-draft banner.
 * Nothing may run by itself in any case.
 *   E2E_CHANNEL=chromium E2E_BASE_URL=http://127.0.0.1:4712 npx playwright test e2e/regression-p1-share.spec.ts
 */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { getEditorText, setEditorText, waitForEditor } from "./editor-helpers";

const Q01 = "/questions/q01-product-revenue";
const PY = "/practice/python/cart-line-total";
const SQL_TOKEN = "v1.q1bKUbJSKi7MUdJRSlayUgp29XF1DlEwtFbSUapQslIqtCo0MNQtKMpPKU0u0S1KLUvNK01VqgUA"; // SELECT 1;
const PY_TOKEN = "v1.q1bKUbJSKqgsycjPU9JRSgZxijLzSjQMNWNAAhVgWavkxKIS3ZzMvFTdkvySxBwlHaU0JSul4vyc0pLM_Dy9gkqlWgA"; // print(1)

/** True once anything ran: a SQL execution record, or a Python attempt/run event in the progress log. */
const ranAnything = (page: Page) => page.evaluate(() => {
  if (Object.keys(localStorage).some((k) => k.startsWith("sqlp.exec."))) return true;
  try {
    const p = JSON.parse(localStorage.getItem("sqlp.public.progress") ?? "null") as { events?: { ref: string }[] } | null;
    return (p?.events ?? []).length > 0 || Boolean(localStorage.getItem("sqlp.py.stats") && localStorage.getItem("sqlp.py.stats") !== "{}");
  } catch { return false; }
});

async function open(page: Page, url: string, _isMobile: boolean, _python = false) {
  // No "Jump to the editor" click on phones: that link rewrites the hash (see the test.fail below). On a question page the editor
  // mounts only when its slot nears the viewport (QuestionPage.tsx IntersectionObserver), so scroll to it the way a reader would.
  await page.goto(url, { waitUntil: "domcontentloaded" });
  const slot = page.locator("#editor");
  if (await slot.count()) await slot.scrollIntoViewIfNeeded();
  await waitForEditor(page);
}

const alertWith = (page: Page, text: RegExp) => page.getByRole("alert").filter({ hasText: text });

test.describe("share links: fixed tokens and refusals", () => {
  test.beforeEach(({ page }) => { page.on("dialog", (d) => void d.accept()); });

  test("SQL token from the brief opens SELECT 1; on q01 without running, and the hash is removed", async ({ page, isMobile }) => {
    await open(page, `${Q01}#share=${SQL_TOKEN}`, isMobile);
    await expect.poll(() => getEditorText(page), { timeout: 15_000 }).toBe("SELECT 1;");
    await expect(page.getByText(/Opened the shared query\. Nothing has run/)).toBeVisible();
    await expect.poll(() => new URL(page.url()).hash).toBe("");
    await expect(page.getByTestId("verdict")).toHaveCount(0);
    expect(await ranAnything(page)).toBe(false);
  });

  test("Python token from the brief opens print(1) in solution.py without running", async ({ page, isMobile }) => {
    await open(page, `${PY}#share=${PY_TOKEN}`, isMobile, true);
    await expect.poll(() => getEditorText(page), { timeout: 15_000 }).toBe("print(1)\n"); // the token holds a trailing newline
    await expect(page.getByText(/Opened the shared code in solution\.py\. Nothing has run/)).toBeVisible();
    await expect.poll(() => new URL(page.url()).hash).toBe("");
    await expect(page.getByLabel("Console Output")).toContainText("Press “Run Script” to execute the active file.");
    expect(await ranAnything(page)).toBe(false);
  });

  test("tampered v1.@@@ shows the damaged message and keeps the learner's code", async ({ page, isMobile }) => {
    await open(page, `${Q01}#share=v1.@@@`, isMobile);
    await expect(alertWith(page, /This share link is damaged: part of it may be missing\./)).toBeVisible({ timeout: 15_000 });
    expect(await getEditorText(page)).not.toContain("@@@");
    expect(await ranAnything(page)).toBe(false);
  });

  test("a v2. token says it was made by a newer version", async ({ page, isMobile }) => {
    await open(page, `${Q01}#share=v2.${SQL_TOKEN.slice(3)}`, isMobile);
    await expect(alertWith(page, /This share link was made by a newer version of DataForge\. Reload the page and try again\./)).toBeVisible({ timeout: 15_000 });
    expect(await getEditorText(page)).not.toBe("SELECT 1;");
  });

  test("a Python link on a SQL question is refused (and a SQL link on a Python exercise)", async ({ page, isMobile }) => {
    await open(page, `${Q01}#share=${PY_TOKEN}`, isMobile);
    await expect(alertWith(page, /This link holds Python code, so it does not open in this SQL editor\./)).toBeVisible({ timeout: 15_000 });
    expect(await getEditorText(page)).not.toContain("print(1)");

    await open(page, `${PY}#share=${SQL_TOKEN}`, isMobile, true);
    await expect(alertWith(page, /This link holds SQL code, so it does not open in this Python editor\./)).toBeVisible({ timeout: 15_000 });
    expect(await getEditorText(page)).not.toContain("SELECT 1;");
    expect(await ranAnything(page)).toBe(false);
  });

  test("Python: an own draft is protected by the banner (Keep mine, then Open shared code)", async ({ page, isMobile }) => {
    await open(page, PY, isMobile, true);
    const mine = "def cart_total(items):\n    return 42  # mine\n";
    await setEditorText(page, mine);
    await page.waitForTimeout(1200); // the draft saves shortly after the last edit
    await open(page, `${PY}#share=${PY_TOKEN}`, isMobile, true);
    const banner = page.getByTestId("shared-code-banner");
    await expect(banner).toBeVisible({ timeout: 15_000 });
    await expect(banner).toContainText("Someone shared Python code with you.");
    expect(await getEditorText(page)).toBe(mine);
    await banner.getByRole("button", { name: "Keep mine" }).click();
    await expect(banner).toHaveCount(0);
    expect(await getEditorText(page)).toBe(mine);

    await open(page, `${PY}#share=${PY_TOKEN}`, isMobile, true);
    await page.getByTestId("shared-code-banner").getByRole("button", { name: "Open shared code" }).click();
    await expect.poll(() => getEditorText(page)).toBe("print(1)\n");
    expect(new URL(page.url()).hash).toBe("");
    expect(await ranAnything(page)).toBe(false);
  });

  test("phones: a share link survives the Jump to the editor button", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the Jump button is shown below the lg breakpoint only");
    // BUG (found 2026-12-25): QuestionPage.tsx:225 "Jump to the editor" is <a href="#editor">. On a phone the editor mounts only
    // when scrolled near (QuestionPage.tsx:130-148), and useShareIntake (ShareCode.tsx:86-110) reads the hash only after that
    // mount, so tapping Jump first replaces "#share=…" with "#editor" and the shared query is silently dropped (the editor shows
    // the starter, no message). Expected: the shared query opens, as it does when the learner scrolls instead.
    test.fail();
    await page.goto(`${Q01}#share=${SQL_TOKEN}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("link", { name: /Jump to the editor/ }).click();
    await waitForEditor(page);
    await expect.poll(() => getEditorText(page), { timeout: 15_000 }).toBe("SELECT 1;");
  });
});
