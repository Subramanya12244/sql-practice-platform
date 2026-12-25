import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";

// Short post-deploy check against the deployed site (run by .github/workflows/deploy.yml, job "live-check").
// It creates no accounts and writes nothing but browser-local state. It is skipped when E2E_BASE_URL is not set, so a
// local `npx playwright test` never runs it against the dev server by accident.
//   E2E_BASE_URL=https://dataforge.dataforge-learn.workers.dev E2E_CHANNEL=chromium npx playwright test e2e/live-check.spec.ts --project=desktop
test.skip(!process.env.E2E_BASE_URL, "E2E_BASE_URL is not set: nothing to check");

const editor = async (p: Page, text: string) => {
  // Its own limit, so a slow editor download fails with this message instead of as a whole-test timeout.
  await expect(p.locator(".monaco-editor").first(), "code editor loaded").toBeVisible({ timeout: 120_000 });
  await p.locator(".monaco-editor").first().click();
  await p.keyboard.press("ControlOrMeta+A");
  await p.keyboard.insertText(text);
};

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => { throw new Error(`page error: ${e.message}`); }); // includes React hydration errors #418/#423/#425
});

test("home loads and is hydrated", async ({ page }) => {
  const res = await page.goto("/");
  expect(res?.status()).toBeLessThan(400);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
});

test("first SQL question: the reference solution runs and is accepted", async ({ page, request }) => {
  test.setTimeout(240_000);
  const index = (await (await request.get("/data/index.json")).json()) as { slug: string }[];
  expect(index.length).toBeGreaterThan(0);
  const slug = index[0].slug;
  const ref = (await (await request.get(`/data/q/${slug}.json`)).json()).referenceQuery as string;
  expect(ref.length).toBeGreaterThan(0);

  await page.goto(`/questions/${slug}`);
  await editor(page, ref);
  // PGlite starts when the workspace gets focus (the click in editor() above), not on page load, and Submit is enabled before
  // it has started. Wait for the status pill's "Ready" first, so engine start-up (downloads ~10 MB on a cold cache) and grading
  // have separate limits and a slow download fails here with a clear message instead of as a missing verdict.
  await expect(page.getByRole("status").filter({ hasText: "Ready ·" }).first(), "in-browser database ready").toBeVisible({ timeout: 180_000 });
  // Submit runs the query in the browser database and compares its rows with the reference result.
  const submit = page.getByRole("button", { name: "Submit", exact: true });
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByTestId("verdict").getByText(/Correct!/)).toBeVisible({ timeout: 30_000 }); // the live region repeats the verdict for screen readers
});

test("a Python practice page runs Python in the browser", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/practice/python/cart-line-total");
  await editor(page, "print('live' + str(6 * 7))\n");
  await page.getByRole("button", { name: /Run Script/ }).click();
  await expect(page.getByLabel("Console Output")).toContainText("live42", { timeout: 120_000 }); // first run downloads Pyodide
});
